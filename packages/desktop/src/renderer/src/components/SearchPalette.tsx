// Modified for Curia; see MODIFICATIONS.md.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import type { ProjectFileMatch } from '@antumi/protocol'
import { closeSearch, openConversationDraft, openDiscussionDraft, selectConversation, selectDiscussion, selectTask, setNewTaskOpen, useCore, useDiscussionsSupported, useFilesScope } from '../core-store'
import { openActionDialog } from '../action-dialog'
import { revealFilesFolder, showResolvedFile } from '../file-actions'
import { useOccludesBrowser } from '../browser-occlusion'
import { isDarkTheme, onThemeChange } from '../appearance'
import { t } from '../i18n'
import {
  agentEntries, conversationEntries, discussionEntries, matchScore, moveSearchSelection, paletteQuery, recentEntries,
  scheduleSearch, searchEntryKey, searchResult, searchSections, SEARCH_CATEGORIES, selectedSearchIndex, taskEntries,
  type SearchCategory, type SearchEntry, type SearchKind, type SearchReply, type SearchSection
} from '../search-palette'
import { openAgentProfile } from './AgentProfiles'
import { FileTypeIcon } from './FileTypeIcon'
import { AgentAvatar } from './AgentAvatar'
import { AgentIcon, BoardIcon, BoltIcon, BookIcon, BookmarkIcon, ChartIcon, ChatIcon, GroupChatIcon, InboxIcon, SearchIcon } from './icons'
import { SlidingSegments } from './SlidingSegments'
import { projectName } from './ProjectPicker'
import './search-palette.css'

const FILE_DELAY_MS = 120
const MESSAGE_DELAY_MS = 200
const NO_FILES: readonly ProjectFileMatch[] = []
const NO_SNIPPETS: ReadonlyMap<string, string> = new Map()

const CATEGORY_LABEL = {
  all: 'SearchPalette.all', conversations: 'SearchPalette.conversations', tasks: 'SearchPalette.tasks', agents: 'SearchPalette.agents', files: 'SearchPalette.files', actions: 'SearchPalette.actions'
} as const satisfies Record<SearchCategory, string>

// Only navigate or open an editor. Query text is never an instruction to run.
function paletteActions(groups: boolean, parallel: boolean) {
  return [
    { id: 'focus', title: t('WorkQueue.title'), icon: <InboxIcon />, run: () => openActionDialog({ kind: 'focus' }) },
    ...(parallel ? [{ id: 'parallel ask compare models', title: t('Parallel.title'), icon: <BoltIcon />, run: () => openActionDialog({ kind: 'parallel' }) }] : []),
    { id: 'clips', title: t('Clips.title'), icon: <BookmarkIcon />, run: () => openActionDialog({ kind: 'clips' }) },
    { id: 'commands', title: t('CommandLibrary.title'), icon: <BookIcon />, run: () => openActionDialog({ kind: 'commands' }) },
    { id: 'usage', title: t('UsageInsights.title'), icon: <ChartIcon />, run: () => openActionDialog({ kind: 'usage' }) },
    ...(['attention', 'running', 'draft', 'unread', 'pending'] as const).map(filter => ({
      id: filter, title: t(`WorkQueue.${filter}`), detail: t('WorkQueue.title'), icon: <InboxIcon />,
      run: () => openActionDialog({ kind: 'focus', filter })
    })),
    { id: 'new chat', title: t('SearchPalette.startChat'), icon: <ChatIcon />, run: () => openConversationDraft() },
    ...(groups ? [{ id: 'new group chat', title: t('SearchPalette.startDiscussion'), icon: <GroupChatIcon />, run: () => openDiscussionDraft() }] : []),
    { id: 'new task', title: t('SearchPalette.startTask'), icon: <BoardIcon />, run: () => setNewTaskOpen(true) }
  ]
}

// Where a file sits under its project; empty at the top level, where the name says it all.
function folderOf(relative: string): string {
  return relative.replace(/[\\/]?[^\\/]*$/, '')
}

function useSearchResult<T>(request: (() => Promise<T>) | null, delay: number) {
  const [reply, setReply] = useState<SearchReply<T> | null>(null)
  const result = searchResult(request, reply)
  useEffect(() => {
    if (request && result.pending) return scheduleSearch(request, delay, setReply)
  }, [request, delay, result.pending])
  return { ...result, retry: () => setReply(null) }
}

export function SearchPalette({ initial }: { initial: SearchCategory }) {
  useOccludesBrowser()
  const dialog = useRef<HTMLDialogElement>(null)
  const [query, setQuery] = useState('')
  const [tab, setCategory] = useState<SearchCategory>(initial)
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [includeArchived, setIncludeArchived] = useState(true)
  const list = useRef<HTMLDivElement>(null)
  const rpc = useCore((s) => s.rpc)
  const conversations = useCore((s) => s.conversations)
  const discussions = useCore((s) => s.discussions)
  const tasks = useCore((s) => s.tasks)
  const profiles = useCore((s) => s.agentProfiles)
  const scope = useFilesScope()
  const dark = useSyncExternalStore(onThemeChange, isDarkTheme, () => false)
  const rootsKey = scope?.roots.join('\0') ?? ''
  const { category, needle, prefixed } = paletteQuery(tab, query)
  const groups = useDiscussionsSupported()
  const parallel = useCore(s => s.rpc?.features.includes('discussion-parallel') ?? false)
  const actions = category === 'actions' ? paletteActions(groups, parallel) : []
  const wants = (kind: SearchKind) => category === 'all' || category === kind
  const wantsMessages = wants('conversations') && needle !== ''
  const wantsFiles = wants('files') && rootsKey !== '' && (needle !== '' || category === 'files')
  const searchMessages = useMemo(() => rpc && wantsMessages ? async () => {
    const hits = await rpc.call('conversations.search', { query: needle.slice(0, 200) })
    return new Map(hits.map((hit) => [hit.conversationId, hit.snippet]))
  } : null, [rpc, wantsMessages, needle])
  const searchFiles = useMemo(() => rpc && wantsFiles
    ? () => rpc.call('projects.searchFiles', { roots: rootsKey.split('\0'), query: needle })
    : null, [rpc, wantsFiles, rootsKey, needle])
  const messages = useSearchResult(searchMessages, MESSAGE_DELAY_MS)
  const fileMatches = useSearchResult(searchFiles, FILE_DELAY_MS)
  const snippets = messages.value ?? NO_SNIPPETS
  const files = fileMatches.value ?? NO_FILES
  const pending = messages.pending || fileMatches.pending
  const disconnected = !rpc && (wantsMessages || wantsFiles)
  const failures = ([
    { label: 'SearchPalette.messagesFailed', ...messages },
    { label: 'SearchPalette.filesFailed', ...fileMatches }
  ] as const).filter((source) => source.failed)

  useEffect(() => { dialog.current?.showModal() }, [])

  const results: SearchSection[] = useMemo(() => {
    if (category === 'actions') return []
    const conversationProject = (conversation: { projectPaths: readonly string[] }) => {
      const [primary] = conversation.projectPaths
      return primary ? projectName(primary) : null
    }
    const taskProject = (task: { repos: readonly { path: string }[] }) => (task.repos[0] ? projectName(task.repos[0].path) : null)
    if (!needle && (category === 'all' || category === 'conversations' || category === 'tasks')) {
      const recent = recentEntries(Object.values(conversations), Object.values(tasks), { conversation: conversationProject, task: taskProject }, Object.values(discussions), category)
      return recent.length > 0 ? [{ kind: category === 'all' ? 'conversations' : category, entries: recent }] : []
    }
    const fileEntries: SearchEntry[] = files.map((match, index) => ({
      kind: 'files', id: match.path, title: `${match.path.split(/[\\/]/).at(-1) ?? match.path}${match.kind === 'directory' ? '/' : ''}`,
      detail: folderOf(match.relative) || null, at: -index, score: needle ? Math.max(1, matchScore(match.path.split(/[\\/]/).at(-1) ?? '', needle)) : 1
    }))
    const entries = needle
      ? [...conversationEntries(Object.values(conversations), needle, snippets, conversationProject), ...discussionEntries(Object.values(discussions), needle, conversationProject), ...taskEntries(Object.values(tasks), needle, taskProject), ...agentEntries(Object.values(profiles), needle), ...fileEntries]
      : category === 'files' ? fileEntries : agentEntries(Object.values(profiles), '')
    return searchSections(includeArchived ? entries : entries.filter((entry) => !entry.archived), category)
  }, [needle, category, conversations, discussions, tasks, profiles, snippets, files, includeArchived])

  const sections = category !== 'actions' ? results : searchSections(actions.flatMap(action => {
    const detail = 'detail' in action ? action.detail : null
    const score = needle ? matchScore(action.title + ' ' + action.id, needle) : 1
    return score ? [{ kind: 'actions' as const, id: action.id, title: action.title, detail, at: 0, score }] : []
  }), 'actions')
  const rows = sections.flatMap((section) => section.entries)
  const recent = !needle && category === 'all'
  const selected = selectedSearchIndex(rows, selectedKey)
  const active = rows[selected]
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [selected, rows.length, active?.id, active?.kind, active?.discussion, category, failures.length])

  const choose = (entry: SearchEntry | undefined) => {
    if (!entry) return
    closeSearch()
    if (entry.kind === 'actions') actions.find(action => action.id === entry.id)?.run()
    else if (entry.discussion) selectDiscussion(entry.id)
    else if (entry.kind === 'conversations') selectConversation(entry.id)
    else if (entry.kind === 'tasks') selectTask(entry.id)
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
    if (entry.discussion) return <GroupChatIcon />
    if (entry.kind === 'conversations') return <AgentIcon agent={conversations[entry.id]?.agent ?? null} />
    if (entry.kind === 'tasks') return <BoardIcon />
    if (entry.kind === 'agents') return <AgentAvatar id={entry.id} />
    return <FileTypeIcon path={entry.id} directory={entry.title.endsWith('/')} dark={dark} />
  }

  const chooseCategory = (next: SearchCategory) => {
    if (prefixed && next !== 'actions') setQuery(needle)
    if (next !== category) setSelectedKey(null)
    setCategory(next)
  }
  const moveCategory = (step: number) => {
    const at = SEARCH_CATEGORIES.indexOf(category)
    chooseCategory(SEARCH_CATEGORIES[(at + step + SEARCH_CATEGORIES.length) % SEARCH_CATEGORIES.length]!)
  }

  let index = -1
  return <dialog ref={dialog} className="modal search-palette" aria-label={t('SearchPalette.label')} onCancel={(event) => { event.preventDefault(); closeSearch() }}
    onClick={(event) => { if (event.target === event.currentTarget) closeSearch() }}>
    <label className="search-palette-field">
      {category === 'actions' ? <BoltIcon /> : <SearchIcon />}
      <input
        autoFocus
        value={query}
        spellCheck={false}
        autoComplete="off"
        placeholder={t(category === 'actions' ? 'SearchPalette.searchActions' : category === 'files' && !rootsKey ? 'FilesPanel.openAConversationWithAProject' : 'SearchPalette.placeholder')}
        aria-label={t('SearchPalette.label')}
        aria-controls="search-palette-list"
        aria-activedescendant={active ? `search-palette-${selected}` : undefined}
        aria-keyshortcuts={failures.length ? 'Alt+Enter' : undefined}
        onChange={(event) => { setQuery(event.target.value); setSelectedKey(null) }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return
          if (event.key === 'Tab') {
            event.preventDefault()
            moveCategory(event.shiftKey ? -1 : 1)
          } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            setSelectedKey((key) => moveSearchSelection(rows, key, event.key === 'ArrowDown' ? 1 : -1))
          } else if (event.key === 'Enter') {
            event.preventDefault()
            if (failures.length && (event.altKey || !rows.length)) failures.forEach((source) => source.retry())
            else choose(active)
          }
        }}
      />
    </label>
    <SlidingSegments className="search-palette-tabs" selection={category} role="tablist" aria-label={t('SearchPalette.label')}>
      {SEARCH_CATEGORIES.map((each) => <button key={each} type="button" role="tab" aria-selected={each === category} className="search-palette-tab"
        onMouseDown={(event) => event.preventDefault()} onClick={() => chooseCategory(each)}>{t(CATEGORY_LABEL[each])}</button>)}
    </SlidingSegments>
    {needle && wants('conversations') && <label className="search-palette-archive">
      <input type="checkbox" checked={includeArchived} onChange={(event) => {
        setIncludeArchived(event.target.checked)
        dialog.current?.querySelector('input')?.focus()
      }} />{t('SearchPalette.includeArchived')}
    </label>}
    {disconnected && <p className="search-palette-notice" role="status">{t('coreStore.notConnectedToAntumiCore')}</p>}
    {failures.map(({ label, retry }) => <p className="search-palette-notice" role="status" key={label}>
      <span id={label}>{t(label)}</span>
      <button className="link-button" type="button" aria-describedby={label} title={t('SearchPalette.retryFailed')}
        onClick={() => { retry(); dialog.current?.querySelector('input')?.focus() }}>{t('Common.retry')}</button>
    </p>)}
    <div ref={list} id="search-palette-list" className="search-palette-list" role="listbox" aria-label={t('SearchPalette.label')} aria-busy={pending}>
      {sections.map((section) => <section key={section.kind} className="search-palette-section">
        {(recent || category === 'all') && <h3 className="search-palette-heading">{recent ? t('SearchPalette.recent') : t(CATEGORY_LABEL[section.kind])}</h3>}
        {section.entries.map((entry) => {
          index += 1
          const at = index
          const key = searchEntryKey(entry)
          return <div key={key} id={`search-palette-${at}`} role="option" aria-selected={at === selected}
            className="search-palette-row" onMouseMove={(event) => { if (event.movementX || event.movementY) setSelectedKey(key) }} onClick={() => choose(entry)}>
            <span className="search-palette-icon">{icon(entry)}</span>
            <span className="search-palette-title">{entry.title}</span>
            {entry.archived && <span className="search-palette-badge">{t('ConversationList.archived')}</span>}
            {entry.detail && <span className="search-palette-detail muted" title={entry.detail}>{entry.detail}</span>}
          </div>
        })}
      </section>)}
    </div>
    {!rows.length && !failures.length && !disconnected && (needle || category !== 'all') &&
      <p className="search-palette-empty muted" role="status">{t(pending ? 'SearchPalette.searching' : 'SearchPalette.noMatches')}</p>}
  </dialog>
}
