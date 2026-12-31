// Modified for Curia; see MODIFICATIONS.md.
import './conversation-workspace.css'
import { t, tr } from '../i18n'
import { useEffect, useId, useRef, useState } from 'react'
import { DEFAULT_DISCUSSION_REQUIREMENTS, MAX_DISCUSSION_ROUNDS, MAX_DISCUSSION_FILES, discussionPermissionModes, type ChatCatalog, type Discussion, type DiscussionFormat } from '@antumi/protocol'
import { refreshEnvironment, selectDiscussion, selectSquad, setSettingsOpen, useCore, useDiscussionAttachmentsSupported, useDiscussionFormatsSupported, useDiscussionModelProvidersSupported, useDiscussionRequirementsSupported, type DraftCarry } from '../core-store'
import { EMPTY_DRAFT, composerDraft, saveComposerDraft } from '../composer-drafts'
import { discussionDrafts, newDiscussionDraftKey, useDiscussionDraft } from '../discussion-drafts'
import { ChatAddMenu } from './ChatImages'
import { DiscussionAttachmentStrip, discussionAttachmentPayload, useDiscussionAttachments } from './DiscussionAttachments'
import { confirmDiscussionAccess, createDiscussion, loadDiscussionPosts } from '../discussions'
import { useAgentChoices } from '../installed-agents'
import { usePreferences } from '../preferences'
import { useChatTypeface } from '../chat-typeface'
import { useShortcutLabel } from '../keyboard-shortcuts'
import { ChatPicker } from './ChatPicker'
import { sendsMessage } from './ChatComposer'
import { ChevronDownIcon, SendIcon, SquadIcon } from './icons'
import { ModelBrandIcon } from './ModelBrandIcon'
import { TeamAvatar } from './AgentAvatar'
import { providerFor } from '../model-provider-choice'
import { ProjectPicker } from './ProjectPicker'
import { DiscussionPermissionPicker } from './DiscussionPermissionPicker'
import { DiscussionRequirements } from './DiscussionRequirements'
import { DraftModeSwitch } from './DraftModeSwitch'
import { chosenFormat, defaultRounds, DISCUSSION_FORMATS, recommendFormat, type FormatChoice } from '../discussion-formats'
import { useFormatSuggestion } from '../discussion-format-suggestion'
import { checkRosterRoute, discussionSquad, rosterFromSquad, type RosterMembers, type RouteIssue } from '../discussion-rosters'

const ROUTE_ISSUES = {
  agent: 'DiscussionRosters.invalidAgent', provider: 'DiscussionRosters.invalidProvider',
  model: 'DiscussionRosters.invalidModel', effort: 'DiscussionRosters.invalidEffort', catalog: 'DiscussionRosters.catalogUnavailable'
} as const
function routeWarning(issue: Exclude<RouteIssue, null>, name: string): string {
  return t(ROUTE_ISSUES[issue], { name })
}

// Only discussion settings are carried from a previous discussion. Members always come
// from the centrally managed team.
type Settings = { choice: FormatChoice; rounds: number | null; anonymous: boolean; requirements: string }
let kept: Settings | null = null

function settingsFrom(from: Discussion): Settings {
  return { choice: from.format, rounds: from.maxRounds, anonymous: from.anonymous, requirements: from.requirements ?? DEFAULT_DISCUSSION_REQUIREMENTS }
}

// The group draft chooses a centrally managed team and keeps its own discussion settings.
export function DiscussionDraft({ from }: { from: Discussion | null }) {
  const { agents: installed, scanning, failed, scansAgents } = useAgentChoices()
  const sendKey = useShortcutLabel('send-message')
  const width = usePreferences((p) => p.chatWidth)
  const typeface = useChatTypeface()
  const requirementsSupported = useDiscussionRequirementsSupported()
  const providersSupported = useDiscussionModelProvidersSupported()
  const attachmentsSupported = useDiscussionAttachmentsSupported()
  // Preserve the topic, projects and selected team when switching modes.
  const [carry] = useState(() => useCore.getState().conversationDraftCarry)
  const squads = useCore((state) => state.squads)
  const profiles = useCore((state) => state.agentProfiles)
  const providers = useCore((state) => state.modelProviders)
  const teams = Object.values(squads).filter((team) => team.archivedAt === null)
    .map((team) => ({ team, roster: rosterFromSquad(team, profiles) }))
  const requested = useCore((s) => s.conversationDraftProjects)
  const [draftKey] = useState(() => carry?.sourceDiscussionDraftKey ?? newDiscussionDraftKey(from?.id))
  // Only while this group draft is the page on screen may a browser capture append to its topic.
  useEffect(() => {
    useCore.setState({ conversationDraftDiscussionKey: draftKey })
    return () => {
      if (useCore.getState().conversationDraftDiscussionKey === draftKey) useCore.setState({ conversationDraftDiscussionKey: null })
    }
  }, [draftKey])
  const [initialSettings] = useState<Settings>(() => {
    const base = discussionDrafts.get(draftKey).data.settings ?? (from ? settingsFrom(from) : kept ?? { choice: 'auto', rounds: null, anonymous: false, requirements: DEFAULT_DISCUSSION_REQUIREMENTS })
    return carry?.format ? { ...base, choice: carry.format, rounds: null } : base
  })
  // A new carry is consumed once; a pane remount restores the more recent draft.
  useState(() => discussionDrafts.seed(draftKey, {
    text: carry?.text ?? '', images: carry?.images ?? [], files: carry?.files ?? [], asTopic: false,
    projects: [...(from?.projectPaths ?? carry?.projects ?? requested?.paths ?? [])],
    teamId: carry?.squadId ?? (from ? discussionSquad(from, squads, profiles)?.id : undefined) ?? '',
    settings: initialSettings
  }, carry))
  const [singleSource] = useState(() => carry?.sourceDraftId === undefined ? undefined
    : { id: carry.sourceDraftId, value: JSON.stringify(composerDraft(carry.sourceDraftId)) })
  const { data: draft, busy } = useDiscussionDraft(draftKey)
  const selection = teams.find(({ team }) => team.id === draft.teamId) ?? teams.find(({ roster }) => roster)
  const sourceTeamId = selection?.team.id
  const roster = selection?.roster ?? null
  const members = roster?.members ?? []
  const permissionSupported = useCore((s) => s.rpc?.features.includes('discussion-permission') ?? false)
  const permissionAgents = members.map((member) => member.agent)
  const permissionModes = discussionPermissionModes(permissionAgents)
  const preferredPermission = draft.permissionMode ?? 'ask'
  const permissionMode = permissionModes.includes(preferredPermission) ? preferredPermission : 'ask'
  const topic = draft.text
  const projectPaths = draft.projects ?? []
  const { choice, rounds: roundsPicked, anonymous, requirements } = draft.settings ?? initialSettings
  const setTopic = (text: string) => discussionDrafts.update(draftKey, (data) => ({ ...data, text }))
  const setProjectPaths = (projects: string[]) => discussionDrafts.update(draftKey, (data) => ({ ...data, projects }))
  const setSelectedTeamId = (teamId: string) => discussionDrafts.update(draftKey, (data) => ({ ...data, teamId }))
  const settings = (patch: Partial<Settings>) => discussionDrafts.update(draftKey, (data) => ({ ...data, settings: { ...initialSettings, ...data.settings, ...patch } }))
  const setChoice = (choice: FormatChoice) => settings({ choice })
  const setRoundsPicked = (rounds: number | null) => settings({ rounds })
  const setAnonymous = (anonymous: boolean) => settings({ anonymous })
  const setRequirements = (requirements: string) => settings({ requirements })
  const setBusy = (busy: boolean) => discussionDrafts.runtime(draftKey, () => ({ busy }))
  const [optionsOpen, setOptionsOpen] = useState(false)
  const settingsId = useId()
  const [routeError, setRouteError] = useState('')
  useEffect(() => { if (!from) kept = { choice, rounds: roundsPicked, anonymous, requirements } }, [from, choice, roundsPicked, anonymous, requirements])
  const formatsSupported = useDiscussionFormatsSupported()
  const available: readonly DiscussionFormat[] = formatsSupported ? ['roundtable', 'review', 'research'] : ['roundtable']
  // Auto follows what is written: the rule's guess at once, then a member agent's small model's
  // judgement once typing pauses. The format a start runs is what the page shows throughout.
  const quickModels = usePreferences((p) => p.quickModels)
  const suggestion = useFormatSuggestion(topic, members.map((member) => ({ agent: member.agent, ...(quickModels[member.agent] ? { model: quickModels[member.agent] } : {}) })), formatsSupported && choice === 'auto')
  const judged = suggestion.format && available.includes(suggestion.format) ? suggestion.format : null
  const recommended = judged ?? recommendFormat(topic, available).format
  const format = chosenFormat(choice, recommended, available)
  const reviewing = format === 'review'
  // Research runs in three steps, with no rounds to pick.
  const researching = format === 'research'
  // Rounds and revisions are different counts: a pick for one does not carry to the other.
  const shownFormat = useRef(format)
  useEffect(() => {
    if (shownFormat.current !== format) setRoundsPicked(null)
    shownFormat.current = format
  }, [format])
  const rounds = roundsPicked ?? defaultRounds(format)
  const attachments = useDiscussionAttachments({ draftKey, enabled: attachmentsSupported, locked: busy })
  const hasAttachments = attachments.images.length > 0 || attachments.files.length > 0
  const uploading = attachments.uploading + attachments.putting
  const overFileLimit = attachments.files.length > MAX_DISCUSSION_FILES
  const canStart = !busy && !uploading && !attachments.invalid && !overFileLimit && (topic.trim() !== '' || (attachmentsSupported && hasAttachments)) && (attachmentsSupported || !hasAttachments) && Boolean(roster) && !scanning && !failed && (!scansAgents || installed.length > 0)
  const check = async (): Promise<RosterMembers> => {
    const { rpc, modelProviders, squads, agentProfiles } = useCore.getState()
    // Re-read the team at dispatch time so a stale local draft cannot bypass central changes.
    const live = sourceTeamId ? squads[sourceTeamId] : undefined
    const roster = live ? rosterFromSquad(live, agentProfiles) : null
    if (!roster) throw new Error(t('Squads.checkSquadConfiguration'))
    if (!rpc) throw new Error(t('DiscussionRosters.catalogUnavailable', { name: roster.members[0]?.name ?? '' }))
    // Team size is unrestricted. Query each distinct agent/provider catalog once, rather than
    // launching an unbounded number of catalog requests for the same model route.
    const catalogs = new Map<string, ChatCatalog | null>()
    const checked: RosterMembers['members'] = []
    for (const member of roster.members) {
      const route = checkRosterRoute(member, installed, modelProviders, providersSupported, undefined)
      if (route === 'agent' || route === 'provider') throw new Error(routeWarning(route, member.name))
      if (!member.model && !member.effort) { checked.push(member); continue }
      const key = JSON.stringify([member.agent, member.modelProvider ?? null])
      if (!catalogs.has(key)) catalogs.set(key, await rpc.call('conversations.chatCatalog', { agent: member.agent, ...(member.modelProvider ? { modelProvider: member.modelProvider } : {}) }).catch(() => null))
      const catalog = catalogs.get(key)
      const issue = checkRosterRoute(member, installed, modelProviders, providersSupported, catalog)
      if (issue) throw new Error(routeWarning(issue, member.name))
      const chosen = catalog?.models.find((item) => member.model ? item.id === member.model : item.isDefault)
      checked.push(chosen ? { ...member, model: chosen.id } : member)
    }
    return { members: checked, chair: roster.chair }
  }
  const first = members[0]
  const toSingle = (): DraftCarry => ({
    text: topic, projects: projectPaths, agent: first?.agent ?? null,
    ...(first?.modelProvider ? { modelProvider: first.modelProvider } : {}),
    model: first?.model ?? null,
    squadId: sourceTeamId, images: attachments.images, files: attachments.files, sourceDraftId: carry?.sourceDraftId, sourceDiscussionDraftKey: draftKey
  })
  const start = async () => {
    if (!canStart || discussionDrafts.get(draftKey).busy) return
    setBusy(true)
    setRouteError('')
    let roster: RosterMembers
    try {
      const rpc = useCore.getState().rpc
      roster = await check()
      if (permissionSupported && (!rpc?.features.includes('discussion-permission') || useCore.getState().rpc !== rpc ||
          !discussionPermissionModes(roster.members.map((member) => member.agent)).includes(permissionMode))) {
        throw new Error(t('DiscussionRosters.saveFailed'))
      }
      if (permissionSupported && permissionMode === 'bypass' &&
          (!await confirmDiscussionAccess() || useCore.getState().rpc !== rpc)) {
        setBusy(false)
        return
      }
    }
    catch (error) { setBusy(false); setRouteError(error instanceof Error ? error.message : t('DiscussionRosters.saveFailed')); return }
    const created = await createDiscussion({
      topic: topic.trim(),
      ...discussionAttachmentPayload(attachments.images, attachments.files, attachmentsSupported),
      ...(requirementsSupported ? { requirements: requirements.trim() } : {}),
      projectPaths: [...projectPaths],
      ...(sourceTeamId ? { sourceSquadId: sourceTeamId } : {}),
      members: roster.members,
      chair: roster.chair,
      maxRounds: rounds,
      anonymous,
      ...(permissionSupported ? { permissionMode, ...(permissionMode === 'bypass' ? { allowBypass: true } : {}) } : {}),
      ...(format !== 'roundtable' ? { format } : {})
    })
    setBusy(false)
    if (!created) return
    kept = null
    discussionDrafts.clear(draftKey)
    if (singleSource && JSON.stringify(composerDraft(singleSource.id)) === singleSource.value) saveComposerDraft(singleSource.id, EMPTY_DRAFT)
    void loadDiscussionPosts(created.id)
    selectDiscussion(created.id)
  }
  const actionLabel = busy ? t('DiscussionDraft.starting') : reviewing ? t('DiscussionDraft.startReview') : researching ? t('DiscussionDraft.startResearch') : t('DiscussionDraft.startDiscussion')
  const startLabel = [actionLabel, sendKey].filter(Boolean).join(' · ')
  return (
    <section className="detail terminal-view conversation-view conversation-draft-page" aria-label={t('DiscussionDraft.newGroupChat')}>
      <header className="detail-header conversation-header chat-draft-heading">
        <h2 className="chat-draft-title">{t('ConversationDraft.newConversation')}</h2>
        <DraftModeSwitch mode="group" carry={toSingle} disabled={busy || uploading > 0} />
      </header>
      <div className="terminal-body">
        <div className="chat-view" data-width={width} {...typeface}>
          <div className="chat-list chat-draft">
            <div className="chat-draft-start discussion-draft-start">
              <div className="chat-draft-selection">
                <h3 className="chat-draft-section-title">{t('Squads.developmentSquads')}</h3>
              {teams.length ? <div className="chat-draft-agents draft-choice-cards" role="radiogroup" aria-label={t('SquadLaunchDialog.chooseSquad')}>
                {teams.map(({ team, roster }) => <button key={team.id} type="button" className="chat-draft-agent draft-team-card" role="radio"
                  aria-checked={sourceTeamId === team.id} disabled={busy || !roster}
                  title={roster ? team.name : t('DiscussionRosters.squadUnavailable')}
                  onClick={() => { setSelectedTeamId(team.id); setRouteError('') }}>
                  <span className="draft-team-avatar" aria-hidden="true"><TeamAvatar id={team.id} /></span>
                  <span className="draft-choice-name">{team.name}</span>
                  <span className="draft-team-marks" data-count={team.members.length} aria-hidden="true">
                    {(roster?.members ?? team.members).slice(0, team.members.length > 9 ? 8 : 9).map((member) => <ModelBrandIcon key={`${member.agent}:${member.name}`} agent={member.agent}
                      model={member.model ?? providerFor(providers, member.modelProvider, member.agent)?.defaultModel} />)}
                    {team.members.length > 9 && <span className="draft-team-more">+{team.members.length - 8}</span>}
                  </span>
                </button>)}
              </div> : <button type="button" className="chat-draft-agent draft-choice-new" disabled={busy || uploading > 0}
                onClick={() => { useCore.setState({ conversationDraftCarry: toSingle() }); selectSquad(null, true) }}>
                <SquadIcon /><span>{t('SquadLaunchDialog.createADevelopmentSquadFirst')}</span>
              </button>}
              {scanning ? <p className="chat-draft-agents-scanning muted" role="status">{t('ConversationDraft.scanningAgents')}</p>
              : failed ? <div className="chat-draft-agents-empty" role="alert">
                <span>{t('ConversationDraft.agentsScanFailed')}</span>
                <button type="button" className="link-button" onClick={() => void refreshEnvironment()}>{t('Common.retry')}</button>
              </div>
              : scansAgents && installed.length === 0 ? <div className="chat-draft-agents-empty" role="status">
                <span>{t('ConversationDraft.noAgentsFound')}</span>
                <button type="button" className="link-button" onClick={() => setSettingsOpen(true, 'agents')}>{t('ConversationDraft.checkAgentsInSettings')}</button>
              </div> : null}
              </div>
              {(routeError || (teams.length > 0 && !roster)) && <p className="discussion-draft-error" role="alert">{routeError || t('Squads.checkSquadConfiguration')}</p>}
              {optionsOpen && <section id={settingsId} className="discussion-draft-settings" aria-label={t('DiscussionDraft.settingsSummary', { rounds, anonymous: '', requirements: '' })}>
                <div className="discussion-draft-settings-body">
                  {formatsSupported && <div className="discussion-draft-format">
                    <span className="discussion-draft-format-label">{t('discussionFormats.label')}</span>
                    <ChatPicker hideHeading label={t('discussionFormats.label')} value={choice} placeholder={t('discussionFormats.label')} disabled={busy}
                      options={[{ value: 'auto', label: t('discussionFormats.auto') }, ...available.map((each) => ({ value: each, label: DISCUSSION_FORMATS[each].label }))]}
                      size="large" onChange={(value) => { const next = value === 'auto' ? 'auto' : available.find((each) => each === value); if (next) setChoice(next) }} />
                  </div>}
                  {requirementsSupported && <DiscussionRequirements value={requirements} onChange={setRequirements} disabled={busy} roundtable={format === 'roundtable'} />}
                  <div className="discussion-draft-options">
                    {!researching && <div className="discussion-draft-format"><span className="discussion-draft-format-label">{t('DiscussionDraft.maximumRounds')}</span><ChatPicker size="large" label={t('DiscussionDraft.maximumRounds')} value={String(rounds)} placeholder={t('DiscussionDraft.rounds', { rounds })} disabled={busy}
                      options={Array.from({ length: MAX_DISCUSSION_ROUNDS }, (_, index) => ({ value: String(index + 1), label: reviewing ? t('DiscussionDraft.revisions', { value1: index + 1 }) : t('DiscussionDraft.rounds_823', { value1: index + 1 }) }))}
                      onChange={(value) => setRoundsPicked(Number(value))} /></div>}
                    <label>{tr('DiscussionDraft.anonymousPeerReview', { value1: <input type="checkbox" checked={anonymous} disabled={busy} onChange={(event) => setAnonymous(event.target.checked)} /> })}</label>
                  </div>
                </div>
              </section>}
              {hasAttachments && !attachmentsSupported && <p className="discussion-draft-error" role="alert">{t('DiscussionAttachments.unsupported')}</p>}
              {overFileLimit && <p className="discussion-draft-error" role="alert">{t('DiscussionAttachments.tooManyFiles', { count: MAX_DISCUSSION_FILES })}</p>}
            </div>
          </div>
          <div className="chat-dock">
            <div className="chat-dock-header chat-draft-projects">
              <ProjectPicker summary projects={projectPaths.map((path) => ({ path, worktreePath: null }))} onChange={setProjectPaths} locked={busy} />
            </div>
            <div className="chat-input-card" data-working={busy || undefined} onDragOver={attachments.onDragOver} onDropCapture={attachments.onDropCapture} onPasteCapture={attachments.onPasteCapture}>
              <DiscussionAttachmentStrip images={attachments.images} files={attachments.files} uploading={attachments.uploading} putting={attachments.putting}
                removeImage={busy ? undefined : attachments.removeImage} removeFile={busy ? undefined : attachments.removeFile} />
              <textarea
                className="chat-input"
                rows={3}
                autoFocus
                value={topic}
                disabled={busy}
                maxLength={20000}
                aria-label={t('DiscussionDraft.topic')}
                placeholder={reviewing ? t('DiscussionDraft.whatShouldBeDrafted') : researching ? t('DiscussionDraft.whatShouldBeResearched') : t('DiscussionDraft.whatShouldBeDiscussedDescribeTheQuestionAnd')}
                onChange={(event) => setTopic(event.target.value)}
                onKeyDown={(event) => {
                  if (!sendsMessage(event)) return
                  event.preventDefault()
                  void start()
                }}
              />
              <div className="chat-options">
                {attachmentsSupported && <ChatAddMenu disabled={busy} onAdd={attachments.add} onFiles={attachments.fileSupport ? attachments.add : undefined} />}
                {permissionSupported
                  ? <DiscussionPermissionPicker agents={permissionAgents} value={permissionMode} disabled={busy || members.length === 0}
                      onChange={(permissionMode) => discussionDrafts.update(draftKey, (data) => ({ ...data, permissionMode }))} />
                  : <span className="chat-options-note group-draft-permission muted" data-tooltip={t('DiscussionDraft.membersReadOnlyHint')}>{t('DiscussionDraft.membersReadOnly')}</span>}
                <span className="chat-dock-spacer" />
                <button type="button" className="chat-picker" aria-expanded={optionsOpen} aria-controls={settingsId} disabled={busy} onClick={() => setOptionsOpen(!optionsOpen)}>
                  <span className="chat-picker-value">{optionsOpen ? t('DiscussionDraft.settingsLabel') : researching ? t('discussionFormats.research') : reviewing ? t('DiscussionDraft.revisions', { value1: rounds }) : t('DiscussionDraft.rounds_823', { value1: rounds })}</span><ChevronDownIcon />
                </button>
                <button type="button" className="chat-input-button" aria-label={startLabel} data-tooltip={startLabel} data-tooltip-side="top-end" disabled={!canStart} onClick={() => void start()}>
                  <SendIcon />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
