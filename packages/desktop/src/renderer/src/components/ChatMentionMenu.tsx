// Modified for Curia; see MODIFICATIONS.md.
import { getLocale, t, tr } from '../i18n'
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode, type RefObject, type HTMLAttributes } from 'react'
import type { EditorView } from '@codemirror/view'
import { forChannels, canDelegate, callerReadOnly } from '@antumi/protocol'
import type { AgentKind, DelegationTarget, SquadCallTarget, ProjectFileMatch, RpcParams } from '@antumi/protocol'
import { planningTeamAvailable } from '../team-planning-mentions'
import { useCore, useFileMentionsSupported } from '../core-store'
import { fileTarget, insertMention, matchConversations, matchProjects, mentionQuery, placeMention, type MentionedText, type MentionTarget } from '../chat-mentions'
import type { SetText } from './ChatMentionField'
import { projectName } from './ProjectPicker'
import { internalWorkspace } from '../project-choices'
import { baseName } from '../file-tree-rows'
import { AgentAvatar, TeamAvatar } from './AgentAvatar'
import { ModelBrandIcon } from './ModelBrandIcon'
import { AgentIcon, ChatIcon, FolderIcon } from './icons'
import { FileTypeIcon } from './FileTypeIcon'
import { isDarkTheme, onThemeChange } from '../appearance'
import { agentLabel } from '../labels'
import { usePreferences } from '../preferences'
import { SlidingSegments } from './SlidingSegments'
import { useNow } from '../usage-format'
import { delegationQuotaText } from './AgentQuota'
import { mentionChoice, mentionPhase, mentionRequestKey, mentionValue, requestMention, type MentionAnswer } from './chat-mention-menu'
import './chat-mention-menu.css'

// Long enough that a word typed at speed asks once.
const SEARCH_DELAY_MS = 80

type InputProps = Pick<HTMLAttributes<HTMLDivElement>, 'aria-autocomplete' | 'aria-expanded' | 'aria-controls' | 'aria-activedescendant'> & {
  input: RefObject<EditorView | null>
  onSelectionChange: () => void
}

// `opens`: what Tab puts after the @ to look inside a folder, its path under its project.
type MentionGroup = 'files' | 'projects' | 'profiles' | 'conversations' | 'squads'
type MentionEntry = { key: string; group: MentionGroup; target: MentionTarget | null; name: string; detail: string; opens: string | null; icon: ReactNode; disabled?: boolean }
type MentionTargets = { agents: readonly DelegationTarget[]; squads: readonly SquadCallTarget[]; agentsFailed: boolean; squadsFailed: boolean }
const NO_FILES: readonly ProjectFileMatch[] = []
const NO_PROJECTS: readonly string[] = []
const NO_TARGETS: readonly DelegationTarget[] = []
const NO_TEAMS: readonly SquadCallTarget[] = []

function fileEntry(match: ProjectFileMatch, cwd: string | null, manyRoots: boolean, dark: boolean): MentionEntry {
  const folder = match.relative.includes('/') ? match.relative.slice(0, match.relative.lastIndexOf('/')) : ''
  const detail = manyRoots ? [projectName(match.root), folder].filter(Boolean).join('/') : folder
  const opens = match.kind === 'directory' ? `${match.relative}/` : null
  return { key: `file:${match.path}`, group: 'files', target: fileTarget(match, cwd), name: baseName(match.relative), detail, opens,
    icon: <FileTypeIcon path={match.path} directory={match.kind === 'directory'} dark={dark} /> }
}

function MentionOption({ entry, id, active, onHover, onPick }: {
  entry: MentionEntry
  id: string
  active: boolean
  onHover: () => void
  onPick: () => void
}) {
  const row = useRef<HTMLLIElement>(null)
  useEffect(() => {
    if (active) row.current?.scrollIntoView({ block: 'nearest' })
  }, [active])
  return (
    <li
      ref={row}
      id={id}
      role="option"
      aria-selected={active}
      aria-disabled={entry.disabled || undefined}
      className="chat-mention-option"
      data-detail={Boolean(entry.detail) || undefined}
      title={[entry.name, entry.detail].filter(Boolean).join('\n')}
      // Keeps the focus in the input, which goes on taking the keys.
      onMouseDown={(event) => event.preventDefault()}
      // Only a pointer that moves picks a row, as in the command menu.
      onMouseMove={(event) => {
        if (!active && (event.movementX !== 0 || event.movementY !== 0)) onHover()
      }}
      onClick={onPick}
    >
      <span className="chat-mention-option-icon" data-reference-kind={entry.target?.kind} aria-hidden="true">{entry.icon}</span>
      <span className={`chat-mention-option-name${entry.group === 'files' || entry.group === 'projects' ? ' mono' : ''}`}>{entry.name}{entry.target?.kind === 'directory' ? '/' : ''}</span>
      {entry.detail && <span className="chat-mention-option-description">{entry.detail}</span>}
    </li>
  )
}

// Agents, files, projects and conversations matching the @word above the input. Enter puts the
// one picked in as a mention, its icon and short name, written out for the agent as the message goes
// (see writeMentions); Tab on a folder opens it to pick inside, and elsewhere picks too; Esc puts
// the list away until the text changes.
export function useChatMentionMenu({ value, setText, setValue, roots, cwd, agent, conversationId, draft }: {
  conversationId?: string
  draft?: RpcParams<'conversations.mentionTargets'>
  value: MentionedText
  setText: SetText
  setValue: (value: MentionedText) => void
  // The folders the agent works in, its working folder first.
  roots: readonly string[]
  cwd: string | null
  agent: AgentKind | null
}): {
  menu: ReactNode
  inputProps: InputProps
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => boolean
  openAgents: () => void
} {
  const listId = useId()
  const { text } = value
  const input = useRef<EditorView>(null)
  const [caret, setCaret] = useState(0)
  // Where the caret goes once a pick's text is in the input.
  const placed = useRef<number | null>(null)
  const [highlight, setHighlight] = useState(0)
  const [closedAt, setClosedAt] = useState<string | null>(null)
  const [group, setGroup] = useState<MentionGroup | null>(null)
  const fileMentions = useFileMentionsSupported()
  const rpc = useCore((s) => s.rpc)
  const conversations = useCore((s) => s.conversations)
  const readHistory = useCore((s) => s.rpc?.features.includes('history-consent')
    && (s.chatSettings?.historyAccess === 'ask' || s.chatSettings?.historyAccess === 'all'))
  const references = Boolean(rpc?.features.includes('conversation-references') && readHistory)
  const profiles = useCore((s) => s.agentProfiles)
  const squadConfigs = useCore((s) => s.squads)
  const conversation = useCore((s) => conversationId ? s.conversations[conversationId] : null)
  const tasks = useCore((state) => state.tasks)
  const draftSupported = Boolean(draft && rpc?.features.includes('draft-mention-targets'))
  const eligible = conversation ? canDelegate(conversation, Boolean(conversation.taskId && tasks[conversation.taskId]?.squadId)) : draftSupported
  const delegates = Boolean(rpc?.features.includes('agent-profiles') && eligible)
  const teamsSupported = Boolean(rpc?.features.includes('squad-calls') && eligible)
  const directSupported = delegates && Boolean(rpc?.features.includes('direct-agent-calls'))
  const teamMembersSupported = directSupported && Boolean(rpc?.features.includes('squad-member-delegation'))
  const supported = (fileMentions || references || delegates || teamsSupported) && agent !== null
  const draftProfileId = draft?.profileId
  const draftMode = draft?.permissionMode
  const draftBypass = draft?.allowBypass
  const targetKey = JSON.stringify([conversationId, draftProfileId, draftMode, draftBypass, conversation?.chatOptions?.permissionMode, conversation?.planOnly, conversation?.workspaceReadOnly])
  const range = supported ? mentionQuery(text, Math.min(caret, text.length)) : null
  const query = range?.query ?? null
  const asking = query !== null
  const rootsKey = roots.join('\0')
  const [attempts, setAttempts] = useState({ targets: 0, files: 0, projects: 0 })
  const retry = (source: keyof typeof attempts) => setAttempts((current) => ({ ...current, [source]: current[source] + 1 }))
  const [targetAnswer, setTargetAnswer] = useState<MentionAnswer<MentionTargets> | null>(null)
  const [fileAnswer, setFileAnswer] = useState<MentionAnswer<ProjectFileMatch[]> | null>(null)
  const [projectsAnswer, setProjectsAnswer] = useState<MentionAnswer<string[]> | null>(null)
  const targetsKey = asking && rpc && (conversationId || draftSupported) ? mentionRequestKey([rpc, targetKey, profiles, squadConfigs], attempts.targets) : null
  const filesKey = query !== null && rpc && rootsKey && fileMentions ? mentionRequestKey([rpc, query, rootsKey], attempts.files) : null
  const projectsKey = asking && rpc ? mentionRequestKey([rpc], attempts.projects) : null
  const targetsPhase = mentionPhase(targetAnswer, targetsKey)
  const targetValue = mentionValue(targetAnswer, targetsKey)
  const targets = targetValue?.agents ?? NO_TARGETS
  const teams = targetValue?.squads ?? NO_TEAMS
  const agentsFailed = targetsPhase === 'failed' || Boolean(targetValue?.agentsFailed)
  const squadsFailed = targetsPhase === 'failed' || Boolean(targetValue?.squadsFailed)
  const targetsLoading = targetsPhase === 'loading'
  const filesPhase = mentionPhase(fileAnswer, filesKey)
  const files = mentionValue(fileAnswer, filesKey) ?? NO_FILES
  const projectsPhase = mentionPhase(projectsAnswer, projectsKey)
  const projects = mentionValue(projectsAnswer, projectsKey) ?? NO_PROJECTS
  const callerProfile = conversation?.profile ?? (draftProfileId ? profiles[draftProfileId] : null)
  const readOnly = conversation ? callerReadOnly(conversation) : draftMode === 'plan' || draftMode === 'readOnly' || callerProfile?.capability === 'readOnly'
  const disabledAgents = usePreferences((s) => s.disabledAgents)
  const callable = Object.values(profiles).filter((profile) => delegates && profile.archivedAt === null && !forChannels(profile) && profile.id !== callerProfile?.id
    && !disabledAgents.includes(profile.agent) && (!callerProfile || callerProfile.callableProfiles.includes(profile.id))
    && (!(directSupported || draftSupported) || targets.some((target) => target.profileId === profile.id)))
  // What core says of whom it can delegate to: their quota, and the agents called as they are.
  const display = usePreferences((s) => s.usageDisplay)
  const now = useNow(60_000)
  const quotaOf = (target: DelegationTarget | undefined) => target ? delegationQuotaText(target.quota, display, now) : null
  // Less those the user turned off and any a profile already goes by.
  const direct = targets.filter((entry) => entry.profileId === null && !disabledAgents.includes(entry.agent)
    && (entry.teamMember || !callable.some((profile) => profile.name.toLocaleLowerCase() === entry.name.toLocaleLowerCase())))
  const dark = useSyncExternalStore(onThemeChange, isDarkTheme, () => false)

  useLayoutEffect(() => {
    if (placed.current === null || !input.current) return
    input.current.dispatch({ selection: { anchor: placed.current } })
    setCaret(placed.current)
    placed.current = null
  }, [text])

  useEffect(() => {
    if (!rpc || query === null || !rootsKey || !fileMentions) return
    return requestMention(filesKey, fileAnswer, () => rpc.call('projects.searchFiles', { roots: rootsKey.split('\0'), query }), setFileAnswer, SEARCH_DELAY_MS)
  }, [rpc, query, rootsKey, fileMentions, filesKey, fileAnswer])

  useEffect(() => {
    if (!asking || !rpc) {
      setProjectsAnswer(null)
      return
    }
    // Managed workspaces of project-less chats are not projects to mention.
    return requestMention(projectsKey, projectsAnswer, () => rpc.call('projects.recent', {}).then((found) => found.filter((path) => !internalWorkspace(path))), setProjectsAnswer)
  }, [asking, rpc, projectsKey, projectsAnswer])

  useEffect(() => {
    if (!rpc || targetsKey === null) return
    return requestMention(targetsKey, targetAnswer, (): Promise<MentionTargets> => {
      if (!conversationId) {
        return rpc.call('conversations.mentionTargets', { profileId: draftProfileId, permissionMode: draftMode, allowBypass: draftBypass, ...(teamMembersSupported ? { includeTeamMembers: true } : {}) })
          .then((result) => ({ agents: result.agents, squads: result.squads, agentsFailed: false, squadsFailed: false }))
      }
      const agentTargets = directSupported
        ? rpc.call('agentCalls.targets', { id: conversationId, ...(teamMembersSupported ? { includeTeamMembers: true } : {}) }).then(
            (agents) => ({ agents, failed: false }),
            () => ({ agents: NO_TARGETS, failed: true })
          )
        : Promise.resolve({ agents: NO_TARGETS, failed: false })
      const teamTargets = teamsSupported
        ? rpc.call('squadCalls.targets', { id: conversationId }).then(
            (squads) => ({ squads, failed: false }),
            () => ({ squads: NO_TEAMS, failed: true })
          )
        : Promise.resolve({ squads: NO_TEAMS, failed: false })
      return Promise.all([agentTargets, teamTargets]).then(([agents, squads]) => ({
        agents: agents.agents, squads: squads.squads, agentsFailed: agents.failed, squadsFailed: squads.failed
      }))
    }, setTargetAnswer)
  }, [rpc, targetsKey, targetAnswer, conversationId, directSupported, teamMembersSupported, teamsSupported, draftProfileId, draftMode, draftBypass])

  const entries = useMemo(() => {
    if (query === null) return { profiles: [], files: [], projects: [], conversations: [], squads: [] }
    const fileRows = rootsKey ? files.map((match) => fileEntry(match, cwd, roots.length > 1, dark)) : []
    const projectRows = matchProjects(projects ?? [], query).map((projectPath): MentionEntry => ({
      key: `project:${projectPath}`,
      group: 'projects',
      target: { kind: 'project', path: projectPath, relative: null },
      name: projectName(projectPath),
      detail: projectPath,
      opens: null,
      icon: <FolderIcon />
    }))
    const profileRows = callable.filter((profile) => profile.name.toLocaleLowerCase().includes(query.toLocaleLowerCase())).map((profile): MentionEntry => ({
      key: `profile:${profile.id}`, group: 'profiles', target: { kind: 'agent', id: profile.id, name: profile.name }, name: profile.name, opens: null,
      detail: [profile.description || agentLabel(profile.agent), quotaOf(targets.find((each) => each.profileId === profile.id))].filter(Boolean).join(' · '),
      icon: <AgentAvatar id={profile.id} />
    }))
    // Named in the text only: the agent finds it by name among those antumi_agent_list returns.
    const directRows = direct.filter((entry) => entry.name.toLocaleLowerCase().includes(query.toLocaleLowerCase())).map((entry): MentionEntry => ({
      key: entry.teamMember ? `team-member:${entry.teamMember.squadId}:${entry.teamMember.memberId}` : `agent:${entry.agent}`, group: 'profiles', target: null, name: entry.name, disabled: Boolean((readOnly && !entry.readOnly) || (entry.teamMember && entry.quota.state === 'exhausted')), detail: [entry.teamMember ? entry.description || entry.teamMember.teamName : t('AgentProfiles.engine'), quotaOf(entry)].filter(Boolean).join(' · '), opens: null,
      icon: entry.teamMember ? <ModelBrandIcon agent={entry.agent} model={entry.model} /> : <AgentIcon agent={entry.agent} />
    }))
    const conversationRows = references ? matchConversations(Object.values(conversations), query, conversationId).map((entry): MentionEntry => ({
      key: `conversation:${entry.id}`, group: 'conversations', target: { kind: 'conversation', id: entry.id, title: entry.title },
      name: entry.title || entry.id.slice(0, 8),
      detail: [agentLabel(entry.agent), ...entry.projectPaths.map(projectName), entry.archivedAt != null ? t('ConversationList.archived') : '', entry.id.slice(0, 8)].filter(Boolean).join(' · '),
      opens: null, icon: <ChatIcon />
    })) : []
    const squadRows = teamsSupported ? teams.filter((entry) => entry.squad.name.toLocaleLowerCase().includes(query.toLocaleLowerCase())).map((entry): MentionEntry => {
      const planning = planningTeamAvailable(entry, targets, readOnly, Boolean(callerProfile), teamMembersSupported, disabledAgents)
      return {
        key: `squad:${entry.squad.id}`, group: 'squads', target: { kind: 'squad', id: entry.squad.id, name: entry.squad.name },
        name: entry.squad.name, disabled: readOnly ? !planning : entry.reason !== null,
        detail: planning ? t('ChatMentionMenu.planningTeam') : entry.reason ?? [entry.squad.description, entry.squad.members.map((member) => [member.name, delegationQuotaText(entry.quotas.find((quota) => quota.memberId === member.id)?.quota ?? { state: 'unknown', window: null, stale: false }, display, now)].filter(Boolean).join(' ')).join(' · ')].filter(Boolean).join(' · '),
        opens: null, icon: <TeamAvatar id={entry.squad.id} />
      }
    }) : []
    return { profiles: [...profileRows, ...directRows], files: fileRows, projects: projectRows, conversations: conversationRows, squads: squadRows }
  }, [teams, teamsSupported, teamMembersSupported, readOnly, query, files, projects, cwd, rootsKey, roots.length, profiles, conversation, delegates, directSupported, draftSupported, callerProfile, targets, disabledAgents, display, now, conversations, conversationId, references, dark, getLocale()])
  const tabs: { id: MentionGroup; label: string; loading: boolean; failed: boolean }[] = [
    ...(delegates ? [{ id: 'profiles' as const, label: t('AgentProfiles.title'), loading: targetsLoading && (directSupported || draftSupported), failed: agentsFailed }] : []),
    ...(teamsSupported ? [{ id: 'squads' as const, label: t('TeamCalls.title'), loading: targetsLoading, failed: squadsFailed }] : []),
    { id: 'files', label: t('ChatMentionMenu.files'), loading: filesPhase === 'loading', failed: filesPhase === 'failed' },
    { id: 'projects', label: t('ChatMentionMenu.projects'), loading: projectsPhase === 'loading', failed: projectsPhase === 'failed' },
    ...(references ? [{ id: 'conversations' as const, label: t('ChatMentionMenu.conversations'), loading: false, failed: false }] : [])
  ]
  const preferred: MentionGroup = delegates && (callable.length || direct.length || targetsLoading || (agentsFailed && !query)) ? 'profiles' : rootsKey ? 'files' : 'projects'
  // Until the user picks a category, one with something for what they typed rather than an empty one;
  // when nothing matched, a failed source is what there is to show, with its error and retry.
  const fallback = !query || entries[preferred].length > 0 ? preferred : tabs.find((tab) => entries[tab.id].length > 0)?.id ?? tabs.find((tab) => tab.failed)?.id ?? preferred
  const selectedGroup = tabs.some((tab) => tab.id === group) && group !== null ? group : fallback
  const shown = entries[selectedGroup]
  const selectedTab = tabs.find((tab) => tab.id === selectedGroup)
  const loading = selectedTab?.loading ?? false
  const failed = selectedTab?.failed ?? false
  const retrySelected = () => {
    if (selectedGroup === 'projects') retry('projects')
    else if (selectedGroup === 'files') retry('files')
    else if (selectedGroup === 'profiles' || selectedGroup === 'squads') retry('targets')
  }
  const failure = selectedGroup === 'projects' ? t('SearchPalette.projectError') : selectedGroup === 'files' ? t('SearchPalette.filesFailed') : t('ChatMentionMenu.loadFailed')
  const open = range !== null && text !== closedAt
  const active = Math.min(highlight, Math.max(0, shown.length - 1))
  useEffect(() => setHighlight(0), [query])
  useEffect(() => {
    if (query !== null) return
    setGroup(null)
    setClosedAt(null)
  }, [query])

  const pick = (entry: MentionEntry, tab: boolean): boolean => {
    if (!range || entry.disabled) return false
    if (!entry.target) {
      const next = insertMention(text, range, `@${entry.name}`, true)
      placed.current = next.caret
      setText(next.text, next.caret)
      setClosedAt(next.text)
    } else if (tab && entry.opens !== null) {
      const next = insertMention(text, range, `@${entry.opens}`, false)
      placed.current = next.caret
      setText(next.text, next.caret)
    } else {
      const next = placeMention(value, range, entry.target)
      placed.current = next.caret
      setValue(next.value)
    }
    return true
  }

  const onKeyDown = (event: KeyboardEvent<HTMLElement>): boolean => {
    if (!open || event.nativeEvent.isComposing || event.metaKey || event.ctrlKey || event.altKey) return false
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const step = event.key === 'ArrowDown' ? 1 : -1
      if (shown.length) setHighlight((active + step + shown.length) % shown.length)
    } else if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && !event.shiftKey) {
      // The query is a few letters: the arrows go between categories, Esc gives them back to the text.
      const at = tabs.findIndex((tab) => tab.id === selectedGroup)
      const next = tabs[(at + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length]
      if (next) chooseGroup(next.id)
    } else if (event.key === 'Escape') {
      setClosedAt(text)
    } else if ((event.key === 'Enter' && !event.shiftKey) || (event.key === 'Tab' && !event.shiftKey)) {
      // An empty list, or a disabled row, has nothing to pick: let Enter send or Tab move focus on.
      const choice = mentionChoice(event.key === 'Enter' ? 'Enter' : 'Tab', shown, active)
      if (choice.action !== 'pick') {
        if (choice.action === 'close-and-pass') setClosedAt(text)
        return false
      }
      if (!pick(choice.entry, choice.tab)) {
        // `pick` refuses the rows `mentionChoice` lets through only if the mention range just went away.
        if (choice.tab) setClosedAt(text)
        return false
      }
    } else {
      return false
    }
    event.preventDefault()
    return true
  }

  const optionId = (index: number) => `${listId}-${selectedGroup}-${index}`
  const tabId = (id: MentionGroup) => `${listId}-tab-${id}`
  const chooseGroup = (id: MentionGroup) => { setGroup(id); setHighlight(0) }
  // The ＋ menu's delegate entry opens this same picker on the agents tab: an @ goes in at the
  // caret as typing one would, and a pick then goes in exactly as one made from the keyboard.
  const openAgents = () => {
    const view = input.current
    if (!supported || !view) return
    const at = Math.min(view.state.selection.main.head, text.length)
    if (mentionQuery(text, at) === null) {
      const next = insertMention(text, { start: at, end: at, query: '' }, '@', false)
      placed.current = next.caret
      setText(next.text, next.caret)
    }
    setClosedAt(null)
    chooseGroup('profiles')
    view.focus()
  }
  const tabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      setClosedAt(text)
      input.current?.focus()
      return
    }
    const next = event.key === 'ArrowRight' ? (index + 1) % tabs.length : event.key === 'ArrowLeft' ? (index - 1 + tabs.length) % tabs.length
      : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : null
    if (next === null) return
    event.preventDefault()
    chooseGroup(tabs[next]!.id)
    event.currentTarget.parentElement?.querySelectorAll('button')[next]?.focus()
  }

  const menu = open ? (
    <div className="menu menu-up chat-mention-menu">
      <SlidingSegments className="segmented chat-mention-tabs" selection={selectedGroup} role="tablist" aria-label={t('ChatMentionMenu.categories')}>
        {tabs.map((tab, index) => <button key={tab.id} type="button" role="tab" id={tabId(tab.id)} aria-selected={selectedGroup === tab.id} aria-controls={`${listId}-panel`} tabIndex={selectedGroup === tab.id ? 0 : -1}
          onMouseDown={(event) => event.preventDefault()} onClick={() => { chooseGroup(tab.id); input.current?.focus() }} onKeyDown={(event) => tabKeyDown(event, index)}>
          {tab.label}<span className="chat-mention-count" title={t('ChatMentionMenu.matchingResults')}>{tab.loading ? '…' : entries[tab.id].length}</span>
        </button>)}
      </SlidingSegments>
      <div id={`${listId}-panel`} role="tabpanel" aria-labelledby={tabId(selectedGroup)} className="chat-mention-panel">
        <ul id={listId} role="listbox" aria-labelledby={tabId(selectedGroup)} aria-busy={loading} className="menu-list chat-mention-results">
          {shown.map((entry, index) => <MentionOption key={entry.key} entry={entry} id={optionId(index)} active={index === active} onHover={() => setHighlight(index)} onPick={() => pick(entry, false)} />)}
        </ul>
        {shown.length === 0 && !failed && <p className="chat-mention-empty" role="status">{loading ? t('ChatMentionMenu.searching') : selectedGroup === 'files' && !rootsKey ? t('ChatMentionMenu.noProject') : selectedGroup === 'profiles' && !query ? t('AgentProfiles.noAvailable') : t('ChatMentionMenu.noMatches')}</p>}
        {failed && (
          <p className="chat-mention-empty" role="alert">
            {failure}{' '}
            <button type="button" className="link-button" onMouseDown={(event) => event.preventDefault()} onClick={() => { retrySelected(); input.current?.focus() }}>{t('Common.retry')}</button>
          </p>
        )}
      </div>
      <div className="chat-mention-keys" aria-hidden="true">{tr('ChatMentionMenu.navigateReferenceOpenFolderClose', { value1: <kbd>↑↓</kbd>, value2: <kbd>Enter</kbd>, value3: <kbd>Tab</kbd>, value4: <kbd>Esc</kbd>, value5: <kbd>←→</kbd> })}</div>
    </div>
  ) : null

  const track = () => setCaret(input.current?.state.selection.main.head ?? 0)
  const inputProps: InputProps = {
    input,
    onSelectionChange: track,
    // Only while open: the command menu describes the input otherwise.
    ...(open ? {
      'aria-autocomplete': 'list' as const,
      'aria-expanded': true,
      'aria-controls': listId,
      ...(shown.length ? { 'aria-activedescendant': optionId(active) } : {})
    } : {})
  }
  return { menu, inputProps, onKeyDown, openAgents }
}
