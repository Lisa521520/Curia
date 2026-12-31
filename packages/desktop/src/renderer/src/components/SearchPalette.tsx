// Modified for Curia; see MODIFICATIONS.md.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { ProjectFileMatch } from '@antumi/protocol'
import { closeSearch, openConversationDraft, openDiscussionDraft, selectConversation, selectDiscussion, selectTask, setNewTaskOpen, useCore, useDiscussionsSupported, useFilesScope, useTaskRowsSupported, type ConnectionState } from '../core-store'
import { maskedCredentialText, maskedCredentialTitle } from '../credential-display'
import { useMessageSearch, useSearchResult } from '../search-requests'
import { openRecentFile, revealFilesFolder, showResolvedFile } from '../file-actions'
import { useRecentFiles } from '../recent-files'
import { chooseSearchFolder } from '../search-folder'
import { internalWorkspace } from '../project-choices'
import { canPickFolder, forwardPanelShortcut } from '../desktop-bridge'
import { isShortcut, useShortcutLabel } from '../keyboard-shortcuts'
import { createElement as lucideElement, File, Folder, FolderOpen, MessageCircle, SquarePen, MessagesSquare, type IconNode } from 'lucide'
import { Spinner } from './Spinner'
import { SlidingSegments } from './SlidingSegments'
import { useOccludesBrowser } from '../browser-occlusion'
import { timeAgo } from '../conversation-state'
import { t } from '../i18n'
import { agentLabel, STATUS_LABEL } from '../labels'
import { confirmExternalSession, useExternalSearch } from '../external-sessions'
import {
  actionEntries, agentEntries, conversationEntries, discussionEntries, historyEntries, matchScore, moveSearchSelection, paletteQuery, recentEntries,
  mergeFileResults, searchEntryKey, searchHome, searchSections, SEARCH_CATEGORIES, selectedSearchIndex, shortFolder, taskEntries, textMatches,
  type SearchCategory, type SearchEntry, type SearchKind, type SearchSection
} from '../search-palette'
import { openAgentProfile } from './AgentProfiles'
import { AgentAvatar } from './AgentAvatar'
import { BoardIcon, GroupChatIcon } from './icons'
import { projectCaption, projectName } from '../project-names'
import './search-palette.css'

function SearchGlyph({ icon }: { icon: IconNode }) {
  const host = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    host.current?.replaceChildren(lucideElement(icon, { 'stroke-width': 1.65 }))
  }, [icon])
  return <span className="search-glyph" aria-hidden="true" ref={host} />
}

const FILE_DELAY_MS = 120
const NO_FILES: readonly ProjectFileMatch[] = []
const NO_SNIPPETS: ReadonlyMap<string, string> = new Map()

function connectionWaiting(connection: ConnectionState | undefined): 'connecting' | 'waiting-for-core' | null {
  return connection === 'connecting' || connection === 'waiting-for-core' ? connection : null
}

// The history view is drawn from the connection's lists; while the connection is still being made,
// an empty history is not confirmed yet, so say where it stands instead of calling it empty.
export function historyEmptyState(connection: ConnectionState | undefined, historyOnly: boolean, needle: string): 'connecting' | 'waiting-for-core' | null {
  if (!historyOnly || needle) return null
  return connectionWaiting(connection)
}

// Tasks, agents, projects and the chat list are filled from core once the connection is up. Until
// then a tab with nothing cached is not known to be empty, so say where the connection stands
// instead of calling it empty. A query on chats or tasks also searches messages, which already
// reports its own missing connection; local actions and recent files never wait for core.
export function coreListWaitingState(connection: ConnectionState | undefined, category: SearchCategory, needle: string, cached: boolean): 'connecting' | 'waiting-for-core' | null {
  if (cached || ((category === 'conversations' || category === 'tasks') && needle)) return null
  return category === 'conversations' || category === 'tasks' || category === 'agents' || category === 'projects'
    ? connectionWaiting(connection) : null
}

const CATEGORY_LABEL = {
  all: 'SearchPalette.all', conversations: 'SearchPalette.chats', tasks: 'SearchPalette.tasks', agents: 'SearchPalette.agents',
  files: 'SearchPalette.files', actions: 'SearchPalette.actions', projects: 'SearchPalette.projects', text: 'SearchPalette.text'
} as const satisfies Record<SearchCategory, string>

export type PaletteActionId = 'new chat' | 'open folder' | 'new group chat' | 'new task'
export type PaletteAction = { id: PaletteActionId; title: string; keywords?: readonly string[]; icon: ReactNode }

// Only navigate or open an editor. Query text is never an instruction to run.
export function paletteActions(groups: boolean, folder: boolean): PaletteAction[] {
  return [
    { id: 'new chat', title: t('SearchPalette.newChat'), keywords: [t('SearchPalette.startChat'), '新建聊天', '新会话'], icon: <SearchGlyph icon={SquarePen} /> },
    ...(folder ? [{ id: 'open folder' as const, title: t('SearchPalette.openFolder'), keywords: ['打开目录', 'open directory'], icon: <SearchGlyph icon={FolderOpen} /> }] : []),
    ...(groups ? [{ id: 'new group chat' as const, title: t('SearchPalette.startDiscussion'), keywords: ['群聊', '发起群聊', '团队讨论', '讨论', 'discussion', 'group chat'], icon: <GroupChatIcon /> }] : []),
    { id: 'new task', title: t('SearchPalette.startTask'), icon: <BoardIcon /> }
  ]
}

// A file panel window has no draft page or task dialog: those actions belong to the main window and
// are handed over as the shortcut they stand for. Opening a folder stays with the window that asked.
export function runPaletteAction(action: Pick<PaletteAction, 'id'> | undefined, { fileWindow }: { fileWindow: boolean }): void {
  if (!action) return
  if (action.id === 'open folder') { chooseSearchFolder(); return }
  if (fileWindow) {
    if (action.id === 'new chat') { forwardPanelShortcut({ action: 'new-chat', addressFocused: false }); return }
    if (action.id === 'new task') { forwardPanelShortcut({ action: 'new-task', addressFocused: false }); return }
    if (action.id === 'new group chat') { forwardPanelShortcut({ action: 'new-group-chat', addressFocused: false }); return }
  }
  if (action.id === 'new chat') openConversationDraft()
  else if (action.id === 'new task') setNewTaskOpen(true)
  else if (action.id === 'new group chat') openDiscussionDraft()
}

// Where a file sits under its project; empty at the top level, where the name says it all.
function folderOf(relative: string): string {
  return relative.replace(/[\\/]?[^\\/]*$/, '')
}

export function SearchPalette({ initial, allowSessionImport = false, fileWindow = false }: {
  initial: SearchCategory; allowSessionImport?: boolean; fileWindow?: boolean
}) {
  const categories: readonly SearchCategory[] = fileWindow ? ['files', 'projects'] : SEARCH_CATEGORIES
  useOccludesBrowser()
  const historyOnly = initial === 'conversations'
  const label = t(historyOnly ? 'Start.historyButton' : 'SearchPalette.curia')
  const dialog = useRef<HTMLDialogElement>(null)
  const [query, setQuery] = useState('')
  const [tab, setCategory] = useState<SearchCategory>(initial)
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [includeArchived, setIncludeArchived] = useState(true)
  const list = useRef<HTMLDivElement>(null)
  const rpc = useCore((s) => s.rpc)
  const connection = useCore((s) => s.connection)
  const conversations = useCore((s) => s.conversations)
  const discussions = useCore((s) => s.discussions)
  const tasks = useCore((s) => s.tasks)
  const profiles = useCore((s) => s.agentProfiles)
  const scope = useFilesScope()
  const recentFiles = useRecentFiles()
  const canOpen = Boolean(rpc?.features.includes('project-files') && typeof window !== 'undefined' && canPickFolder())
  const newChatKey = useShortcutLabel('new-chat')
  const folderKey = useShortcutLabel('open-folder')
  const taskKey = useShortcutLabel('new-task')
  const rootsKey = scope?.roots.join('\0') ?? ''
  const { category, needle, prefixed } = paletteQuery(tab, query)
  const groups = useDiscussionsSupported()
  const actions = useMemo(() => paletteActions(groups, canOpen), [groups, canOpen])
  const recent = !needle && category === 'all'
  const textOnly = category === 'text'
  const wantsProjects = !historyOnly && (category === 'projects' || category === 'all')
  const fetchProjects = useMemo(() => wantsProjects && rpc?.features.includes('project-files')
    ? () => rpc.call('projects.recent', {}) : null, [rpc, wantsProjects])
  const recentProjects = useSearchResult(fetchProjects, 0)
  const cachedList = category === 'projects' ? Boolean(recentProjects.value?.length)
    : category === 'agents' ? Object.keys(profiles).length > 0
    : category === 'tasks' ? Object.keys(tasks).length > 0
    : category === 'conversations' ? Object.keys(conversations).length > 0 || Object.keys(discussions).length > 0
    : false
  const waiting = historyEmptyState(connection, historyOnly, needle) ?? (historyOnly ? null : coreListWaitingState(connection, category, needle, cachedList))
  const wants = (kind: SearchKind) => category === 'all' || category === kind
  const taskRowsSupported = useTaskRowsSupported()
  const taskMessages = taskRowsSupported && (wants('tasks') || textOnly)
  const wantsMessages = (wants('conversations') || taskMessages || textOnly) && needle !== ''
  const wantsFiles = wants('files') && rootsKey !== '' && (needle !== '' || category === 'files')
  const searchFiles = useMemo(() => rpc && wantsFiles
    ? () => rpc.call('projects.searchFiles', { roots: rootsKey.split('\0'), query: needle })
    : null, [rpc, wantsFiles, rootsKey, needle])
  const messages = useMessageSearch(wantsMessages ? needle : '', taskMessages)
  const external = useExternalSearch(allowSessionImport && wants('conversations') ? needle : '')
  const fileMatches = useSearchResult(searchFiles, FILE_DELAY_MS)
  const snippets = messages.value ?? NO_SNIPPETS
  const files = fileMatches.value ?? NO_FILES
  const pending = messages.pending || fileMatches.pending || external.pending || recentProjects.pending
  const disconnected = messages.disconnected || (!rpc && wantsFiles)
  const failures = ([
    { label: 'SearchPalette.messagesFailed', ...messages },
    { label: 'SearchPalette.externalFailed', ...external },
    { label: 'SearchPalette.filesFailed', ...fileMatches },
    { label: 'SearchPalette.projectError', ...recentProjects }
  ] as const).filter((source) => source.failed)

  useEffect(() => {
    const node = dialog.current
    if (!node) return
    node.showModal()
    node.querySelector('input')?.focus()
    return () => node.close()
  }, [])

  const results: SearchSection[] = useMemo(() => {
    const commands = actionEntries(actions, needle)
    if (category === 'actions') return searchSections(commands, 'actions')
    const conversationProject = (conversation: { projectPaths: readonly string[] }) => {
      const [primary] = conversation.projectPaths
      return primary ? projectName(primary) : null
    }
    const taskProject = (task: { repos: readonly { path: string }[] }) => (task.repos[0] ? projectName(task.repos[0].path) : null)
    const allChats = Object.values(conversations)
    const allGroups = Object.values(discussions)
    const allTasks = Object.values(tasks)
    if (historyOnly || (category === 'conversations' && !needle)) {
      const entries = historyEntries(allChats, allGroups, conversationProject, needle, snippets, includeArchived, external.entries, snippets)
      return entries.length ? [{ kind: 'conversations', entries }] : []
    }
    const folders: SearchEntry[] = (recentProjects.value ?? []).flatMap((path, index) => {
      const title = projectCaption(path)
      if (!title || internalWorkspace(path)) return []
      const score = needle ? Math.max(matchScore(title, needle), matchScore(path, needle) - 0.5) : 1
      if (score <= 0) return []
      return [{ kind: 'projects' as const, id: path, title, detail: shortFolder(folderOf(path)) || null, at: -index, score }]
    })
    const opened: SearchEntry[] = recentFiles.flatMap(file => {
      const title = file.path.split(/[\\/]/).at(-1) || file.path
      const score = needle ? Math.max(matchScore(title, needle), matchScore(file.path, needle) - 0.5) : 1
      if (score <= 0) return []
      return [{ kind: 'files' as const, id: file.path, title, detail: file.root && !internalWorkspace(file.root)
          ? shortFolder([projectCaption(file.root), folderOf(file.relative ?? '')].filter(Boolean).join('/')) || null : folderOf(file.relative ?? '') || null,
        at: file.openedAt, score, recentFile: file }]
    })
    if (recent) {
      const chats = recentEntries(allChats, [], { conversation: conversationProject, task: taskProject }, allGroups, 'conversations')
      return searchHome(commands, chats, opened, folders)
    }
    if (category === 'projects') return searchSections(folders, category)
    if (!needle && category === 'tasks') return searchSections(taskEntries(allTasks, '', taskProject)
      .filter(entry => includeArchived || !entry.archived), category)
    const fileEntries: SearchEntry[] = files.map((match, index) => ({
      kind: 'files', id: match.path, title: (match.path.split(/[\\/]/).at(-1) ?? match.path) + (match.kind === 'directory' ? '/' : ''),
      detail: folderOf(match.relative) || null, at: -index, score: needle ? Math.max(1, matchScore(match.path.split(/[\\/]/).at(-1) ?? '', needle)) : 1
    }))
    const matchingFiles = mergeFileResults(opened, fileEntries)
    if (category === 'files') return searchSections(matchingFiles, category)
    if (category === 'agents') return searchSections(agentEntries(Object.values(profiles), needle), category)
    if (!needle) return []
    const messageRows = [
      ...conversationEntries(allChats, needle, snippets, conversationProject),
      ...discussionEntries(allGroups, needle, conversationProject, snippets),
      ...taskEntries(allTasks, needle, taskProject, snippets)
    ]
    const entries = textOnly
      ? textMatches(messageRows, snippets, snippets, new Map(allTasks.flatMap(task => {
          const snippet = task.conversationId ? snippets.get(task.conversationId) : undefined
          return snippet ? [[task.id, snippet] as const] : []
        })))
      : [...messageRows, ...external.entries, ...commands, ...folders, ...agentEntries(Object.values(profiles), needle), ...matchingFiles]
    return searchSections(includeArchived ? entries : entries.filter(entry => !entry.archived), category)
  }, [actions, recent, textOnly, recentProjects.value, recentFiles, historyOnly, needle, category, conversations, discussions, tasks, profiles,
    snippets, files, includeArchived, external.entries])

  const sections = results
  const rows = sections.flatMap((section) => section.entries)
  const selected = selectedSearchIndex(rows, selectedKey)
  const active = rows[selected]
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [selected, rows.length, active?.id, active?.kind, active?.discussion, category, failures.length])

  const choose = (entry: SearchEntry | undefined) => {
    if (!entry || external.importing) return
    if (entry.external) {
      void confirmExternalSession(entry.external, () => {
        if (dialog.current?.open) closeSearch()
      })
      return
    }
    closeSearch()
    if (entry.kind === 'actions') runPaletteAction(actions.find(action => action.id === entry.id), { fileWindow })
    else if (entry.kind === 'projects') revealFilesFolder({ conversationId: null, roots: [entry.id] }, entry.id)
    else if (entry.recentFile) void openRecentFile(entry.recentFile)
    else if (entry.discussion) selectDiscussion(entry.id)
    else if (entry.kind === 'conversations') selectConversation(entry.id)
    else if (entry.kind === 'tasks') selectTask(entry.id, entry.taskChat ? 'chat' : undefined)
    else if (entry.kind === 'agents') openAgentProfile(entry.id)
    else if (scope) {
      const match = files.find((each) => each.path === entry.id)
      if (!match) return
      if (match.kind === 'file') showResolvedFile(scope, { path: match.path, root: match.root, relative: match.relative, kind: 'file' }, null)
      else revealFilesFolder(scope, match.path)
    }
  }

  const icon = (entry: SearchEntry): ReactNode => {
    if (entry.kind === 'actions') return actions.find(action => action.id === entry.id)?.icon
    if (entry.discussion) return <SearchGlyph icon={MessagesSquare} />
    if (entry.kind === 'conversations') return <SearchGlyph icon={MessageCircle} />
    if (entry.kind === 'tasks') return <BoardIcon />
    if (entry.kind === 'agents') return <AgentAvatar id={entry.id} />
    return <SearchGlyph icon={entry.kind === 'projects' || entry.title.endsWith('/') ? Folder : File} />
  }

  const chooseCategory = (next: SearchCategory) => {
    if (prefixed && next !== 'actions') setQuery(needle)
    if (next !== category) setSelectedKey(null)
    setCategory(next)
  }
  const moveCategory = (step: number) => {
    const at = categories.indexOf(category)
    chooseCategory(categories[(at + step + categories.length) % categories.length]!)
  }

  const heading = (kind: SearchKind) => {
    if (recent && kind === 'actions') return t('SearchPalette.quick')
    if (recent && kind === 'projects') return t('SearchPalette.recentProjects')
    if (recent && kind === 'files') return t('SearchPalette.recentFiles')
    return t(CATEGORY_LABEL[kind])
  }
  const hotkey = (entry: SearchEntry) => {
    if (entry.kind !== 'actions') return null
    return entry.id === 'new chat' ? newChatKey : entry.id === 'open folder' ? folderKey : entry.id === 'new task' ? taskKey : null
  }
  const now = Date.now()
  const empty = !rows.length && !failures.length && !disconnected && !waiting && (!textOnly || !!needle)
  const archiveApplicable = historyOnly || category === 'conversations' || category === 'tasks' || (needle && (textOnly || category === 'all'))
  const archiveLabel = category === 'tasks' ? 'SearchPalette.includeClosedTasks' : category === 'conversations' ? 'SearchPalette.includeArchived' : 'SearchPalette.includeArchivedItems'
  let index = -1
  return <dialog ref={dialog} className="modal search-palette" aria-label={label} onCancel={(event) => { event.preventDefault(); closeSearch() }}
    onClick={(event) => {
      if (event.target !== event.currentTarget || external.importing) return
      const bounds = event.currentTarget.getBoundingClientRect()
      if (event.clientX < bounds.left || event.clientY < bounds.top || event.clientX > bounds.right || event.clientY > bounds.bottom) closeSearch()
    }}>
    <label className="search-palette-field">
      <input
        autoFocus
        readOnly={external.importing}
        value={query}
        spellCheck={false}
        autoComplete="off"
        placeholder={t(historyOnly ? 'ConversationList.searchConversations' : category === 'actions' ? 'SearchPalette.searchActions'
          : textOnly ? 'SearchPalette.findText' : category === 'files' && !rootsKey && !recentFiles.length ? 'FilesPanel.openAConversationWithAProject' : 'SearchPalette.curia')}
        aria-label={label}
        aria-controls="search-palette-list"
        aria-activedescendant={active ? `search-palette-${selected}` : undefined}
        aria-keyshortcuts={failures.length ? 'Alt+Enter' : undefined}
        onChange={(event) => { setQuery(event.target.value); setSelectedKey(null) }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229 || external.importing) return
          if (!historyOnly && (isShortcut('new-chat', event) || (canOpen && isShortcut('open-folder', event)) || isShortcut('new-task', event))) {
            const command = isShortcut('new-chat', event) ? 'new chat' : isShortcut('open-folder', event) ? 'open folder' : 'new task'
            event.preventDefault()
            if (event.repeat) return
            closeSearch()
            runPaletteAction(actions.find(action => action.id === command), { fileWindow })
          } else if (!historyOnly && !query && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
            // The empty field has no caret to move: arrows browse categories while Tab still reaches
            // the checkbox, retry buttons and bottom tabs.
            event.preventDefault()
            moveCategory(event.key === 'ArrowLeft' ? -1 : 1)
          } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            setSelectedKey((key) => moveSearchSelection(rows, key, event.key === 'ArrowDown' ? 1 : -1))
          } else if (event.key === 'Enter' && !event.repeat) {
            event.preventDefault()
            if (failures.length && (event.altKey || !rows.length)) failures.forEach((source) => source.retry())
            else choose(active)
          }
        }}
      />
      {pending && <Spinner label={t('SearchPalette.searching')} />}
    </label>
    <label className="search-palette-archive" data-disabled={!archiveApplicable || undefined}>
      <input type="checkbox" disabled={external.importing || !archiveApplicable} checked={includeArchived} onChange={(event) => {
        setSelectedKey(null)
        setIncludeArchived(event.target.checked)
        dialog.current?.querySelector('input')?.focus()
      }} />{t(archiveLabel)}
    </label>
    {external.importing && <p role="status" className="search-palette-notice">{t('ResumableSessions.resuming')}</p>}
    {external.importFailed && <p role="alert" className="search-palette-notice">{t('SearchPalette.importFailed')}</p>}
    {waiting && <p className="search-palette-notice" role="status">{t(waiting === 'waiting-for-core' ? 'SettingsPage.waitingForCoreToStart' : 'SettingsPage.connecting')}</p>}
    {disconnected && <p className="search-palette-notice" role="status">{t('coreStore.notConnectedToAntumiCore')}</p>}
    {failures.map(({ label, retry }) => <p className="search-palette-notice" role="status" key={label}>
      <span id={label}>{t(label)}</span>
      <button className="link-button" type="button" aria-describedby={label} title={t('SearchPalette.retryFailed')}
        onClick={() => { retry(); dialog.current?.querySelector('input')?.focus() }}>{t('Common.retry')}</button>
    </p>)}
    <div ref={list} id="search-palette-list" className="search-palette-list" role="listbox" aria-label={label} aria-busy={pending}>
      {sections.map((section) => <section key={section.kind} className="search-palette-section">
        {(recent || sections.length > 1) && <h3 className="search-palette-heading">{heading(section.kind)}</h3>}
        {section.entries.map((entry) => {
          index += 1
          const at = index
          const key = searchEntryKey(entry)
          const title = entry.kind === 'files' ? entry.title : maskedCredentialTitle(entry.title)
          const primary = entry.kind === 'conversations' && !entry.external
            ? (entry.discussion ? discussions[entry.id] : conversations[entry.id])?.projectPaths[0] : undefined
          const caption = primary && entry.detail === projectName(primary) ? projectCaption(primary) : entry.detail
          const detail = recent && entry.kind === 'conversations' ? null : caption && maskedCredentialText(caption)
          const shortcut = hotkey(entry)
          const task = entry.kind === 'tasks' ? tasks[entry.id] : undefined
          return <div key={key} id={`search-palette-${at}`} role="option" aria-selected={at === selected} aria-haspopup={entry.external ? 'dialog' : undefined}
            className="search-palette-row" onMouseMove={(event) => { if (event.movementX || event.movementY) setSelectedKey(key) }} onClick={() => choose(entry)}>
            <span className="search-palette-icon" role={entry.external ? 'img' : undefined} aria-label={entry.external ? agentLabel(entry.external.agent) : undefined}>{icon(entry)}</span>
            <span className="search-palette-title" title={entry.external ? external.choiceTitle(entry.external) : title}>{title}</span>
            {shortcut && <kbd className="search-palette-shortcut">{shortcut}</kbd>}
            {entry.archived && <span className="search-palette-badge">{task ? STATUS_LABEL[task.status] : t('ConversationList.archived')}</span>}
            {detail && detail !== title && <span className="search-palette-detail muted" title={entry.kind === 'files' || entry.kind === 'projects' ? entry.id : detail}>{detail}</span>}
            {(historyOnly || entry.duplicateTitle) && <span className="search-palette-time muted" title={new Date(entry.at).toLocaleString()}>{entry.external && entry.duplicateTitle ? new Date(entry.at).toLocaleString() : timeAgo(entry.at, now)}</span>}
          </div>
        })}
      </section>)}
    </div>
    {empty && !pending && external.partial &&
      <p className="search-palette-notice" role="status">{t('SearchPalette.partial', { agents: external.partial })} <button className="link-button" type="button" onClick={() => void external.retry()}>{t('Common.retry')}</button></p>}
    {empty && !external.partial && !pending &&
      <p className="search-palette-empty muted" role="status">{t(historyOnly && !needle ? 'ConversationList.noConversationsYetClickAtTheTopRight' : 'SearchPalette.noMatches')}</p>}
    {!historyOnly && <SlidingSegments className="segmented search-palette-tabs" selection={category} role="tablist" aria-label={label}>
      {categories.map(each => <button key={each} type="button" role="tab" disabled={external.importing}
        aria-selected={each === category} tabIndex={!external.importing && each === category ? 0 : -1} className="search-palette-tab" onMouseDown={event => event.preventDefault()}
        onClick={() => { chooseCategory(each); dialog.current?.querySelector('input')?.focus() }}>{t(CATEGORY_LABEL[each])}</button>)}
    </SlidingSegments>}
  </dialog>
}
