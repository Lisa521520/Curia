// Modified for Curia; see MODIFICATIONS.md.
import './files-panel.css'
import { localized, t, tr } from '../i18n'
import { lazy, Suspense, useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import type { FileRead, ResolvedFile, RpcParams } from '@antumi/protocol'
import { useCore } from '../core-store'
import { canOpenWith } from '../desktop-bridge'
import { isImagePath, isMarkdownPath, isDocumentPath, isTableTextPath, parentFolder } from '../file-links'
import { fileQuoteText, quoteFileInChat, useFileQuoteTarget } from '../file-quotes'
import { closedFile, dropFileDraft, EMPTY_FILE_TABS, expandedFolders, fileDraft, fileScopeKey, fileScopeParams, openedFile, revealedFile, revealedFolder, toggledFolder, updateFileTabs, useFileTabs, type FileScope, type FileTab } from '../file-tabs'
import { DEFAULT_FILE_TREE_WIDTH, MAX_FILE_TREE_WIDTH, MIN_FILE_TREE_WIDTH, setPreference, usePreferences } from '../preferences'
import { isShortcut, useShortcutLabel } from '../keyboard-shortcuts'
import { fileEditorShortcut } from '../file-editor-keys'
import { promoteOpenedFile, recordOpenedFile } from '../recent-files'
import { humanizeRpcError } from '../labels'
import { FileSource, type FileDisk, type FileSourceHandle } from './FileSource'
import { FileImage } from './FileImage'
import { FileTree } from './FileTree'
import { OpenWithButton } from './OpenWithButton'
import { useFocusCount } from './Inspector'
import { ContextMenu, MenuItem, type MenuPoint } from './ContextMenu'
import { FileMenu, FileMenuItems } from './FileMenu'
import { Segmented } from './SettingsControls'
import { ChatIcon, CheckIcon, CloseIcon, FolderIcon, MoreIcon, RefreshIcon, SearchIcon, SidebarIcon } from './icons'
import { openChatFolder } from '../file-actions'
import { askConfirm } from '../confirm-dialog'
import { MarkdownThemePicker } from './MarkdownThemePicker'

const DocumentPreview = lazy(() => import('./DocumentPreview').then(({ DocumentPreview }) => ({ default: DocumentPreview })))

type FileUnavailableReason = Extract<FileRead, { kind: 'unavailable' }>['reason']

const REASON: Record<FileUnavailableReason, string> = localized(() => ({
  'not-found': t('FileEditor.fileDoesNotExistItMayHaveBeen'),
  'is-directory': t('FileEditor.thisIsADirectoryAndCannotBeOpened'),
  binary: t('FileEditor.thisFileIsNotUtf8TextAnd'),
  'too-large': t('FileEditor.thisFileExceeds2MibAndCannotBe'),
  unreadable: t('FileEditor.cannotReadFileCheckAccessPermissions')
}))

// The latest read attempt; content that already arrived stays shown while a reload runs or fails.
export type FileReadAttempt =
  | { status: 'loading' }
  | { status: 'done' }
  | { status: 'failed'; message: string }

// Why the latest read is not shown: the core is away, the reload failed, the file is gone, or its
// disk text can no longer be read as text (directory, binary, too large, unreadable).
type FileReadNotice =
  | { kind: 'disconnected' }
  | { kind: 'failed'; message: string }
  | { kind: 'deleted' }
  | { kind: 'changed'; reason: Exclude<FileUnavailableReason, 'not-found'> }

// The last text known to be on disk for the open file, kept so a reload that finds the file gone or
// unreadable as text cannot take the editor and its unsaved edits off screen.
export type FileTextSnapshot = { text: string; mtimeMs: number | null }

export type FileReadView =
  | { kind: 'loading' }
  | { kind: 'disconnected' }
  | { kind: 'failed'; message: string }
  | { kind: 'source'; notice: FileReadNotice | null }
  | { kind: 'image'; notice: FileReadNotice | null }
  | { kind: 'unavailable'; reason: FileUnavailableReason; notice: FileReadNotice | null }

export type FileReadOutcome = { kind: 'read'; read: FileRead } | { kind: 'failed'; message: string }

// A rejected files.read carries the reason it failed; only a reply that actually says `unreadable`
// is reported as a permission problem.
export function fileReadFailureMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  return message.trim() ? humanizeRpcError(message) : ''
}

// Starts one read. Cancelling makes its answer inert: a retry or reconnect starts the next attempt
// and cancels the previous one, so a late reply cannot overwrite what the newer attempt showed.
export function requestFileRead(
  rpc: { call(method: 'files.read', params: RpcParams<'files.read'>): Promise<FileRead> },
  scope: FileScope,
  path: string,
  settle: (outcome: FileReadOutcome) => void
): () => void {
  let live = true
  void rpc.call('files.read', { ...fileScopeParams(scope), path }).then(
    (read) => { if (live) settle({ kind: 'read', read }) },
    (error: unknown) => { if (live) settle({ kind: 'failed', message: fileReadFailureMessage(error) }) }
  )
  return () => { live = false }
}

// What the editor area shows: the latest attempt decides loading/failure, but loaded content is
// never cleared by a disconnect, a failed reload or the file becoming unavailable on disk — it
// stays with a notice and a retry instead. Only a first read that never found text shows the
// unavailable state.
export function fileReadView({ connected, attempt, result, preview, path, retained = null }: {
  connected: boolean; attempt: FileReadAttempt; result: FileRead | null; preview: boolean; path: string; retained?: FileTextSnapshot | null
}): FileReadView {
  const notice: FileReadNotice | null = !connected
    ? { kind: 'disconnected' }
    : attempt.status === 'failed' ? { kind: 'failed', message: attempt.message } : null
  if (result?.kind === 'text') return { kind: 'source', notice }
  if (result?.kind === 'unavailable') {
    // The file stopped being readable as text while its editor held text: keep the editor so the
    // text stays readable, copyable and saveable, and say what the file is now — deleted, or a
    // reason its disk text is not shown. A disconnect or failed reload wins over either.
    if (retained) {
      return {
        kind: 'source',
        notice: notice ?? (result.reason === 'not-found' ? { kind: 'deleted' } : { kind: 'changed', reason: result.reason })
      }
    }
    return preview && /\.svg$/i.test(path)
      ? { kind: 'image', notice }
      : { kind: 'unavailable', reason: result.reason, notice }
  }
  if (!connected) return { kind: 'disconnected' }
  if (attempt.status === 'failed') return { kind: 'failed', message: attempt.message }
  return { kind: 'loading' }
}

// A rejected read's own reason, under a readable "cannot read" line; it never turns into the
// permission wording reserved for core's `unreadable` reply.
export function fileReadFailureText(message: string): string {
  return `${t('FileTree.cannotRead')}${message ? ` (${message})` : ''}`
}

// The line above the editor for the current notice: the reason its disk text is not shown, or the
// deletion, disconnect or failed reload that the latest read reported.
export function fileReadNoticeText(notice: FileReadNotice): string {
  if (notice.kind === 'disconnected') return t('PortsPanel.notConnected')
  if (notice.kind === 'failed') return fileReadFailureText(notice.message)
  if (notice.kind === 'deleted') return t('FileEditor.fileDoesNotExistItMayHaveBeen')
  return `${t('FileEditor.fileChangedOnDiskKeepingYourText')} ${REASON[notice.reason]}`
}

// The files panel re-reads on focus, on conversation updates and on a manual refresh; the same
// version string keys preview media and Markdown images so a changed file is fetched again.
export function fileRefreshVersion(focus: number, updatedAt: number, refreshCount: number): string {
  return `${focus}:${updatedAt}:${refreshCount}`
}

// A draft kept outside this mount (a tab switch or a closed files window) proves the file once had
// text: keep the editor open around the base those edits were made against so they stay saveable.
export function fileTextFromDraft(draft: { base: string; mtimeMs: number | null } | undefined): FileTextSnapshot | null {
  return draft ? { text: draft.base, mtimeMs: draft.mtimeMs } : null
}

function FileContent({ scope, tab, wrap, writable, source, refresh, preview, onRetry }: {
  scope: FileScope; tab: FileTab; wrap: boolean; writable: boolean; source: RefObject<FileSourceHandle | null>; refresh: string; preview: boolean; onRetry(): void
}) {
  const rpc = useCore((state) => state.rpc)
  const [result, setResult] = useState<FileRead | null>(null)
  const [retained, setRetained] = useState<FileTextSnapshot | null>(null)
  const [attempt, setAttempt] = useState<FileReadAttempt>({ status: 'loading' })
  const path = tab.file.path
  useEffect(() => {
    setAttempt((current) => current.status === 'loading' ? current : { status: 'loading' })
    if (!rpc) return
    return requestFileRead(rpc, scope, path, (outcome) => {
      if (outcome.kind === 'read') {
        setResult(outcome.read)
        if (outcome.read.kind === 'text') setRetained({ text: outcome.read.text, mtimeMs: outcome.read.mtimeMs ?? null })
        else if (outcome.read.kind === 'unavailable') {
          // A draft proves the file once held text: keep its base for any reason the file is no
          // longer readable so a reopened tab cannot hide edits that are still in memory.
          const draft = fileDraft(fileScopeKey(scope), path)
          setRetained((current) => current ?? fileTextFromDraft(draft))
        }
        setAttempt({ status: 'done' })
      }
      else setAttempt({ status: 'failed', message: outcome.message })
    })
  }, [rpc, fileScopeKey(scope), path, refresh])
  // A completed save is the newest disk text: keep it, so a later missing-file read holds what was
  // saved rather than the older text the editor was opened with, and settles the deleted notice.
  const rememberSaved = useCallback((text: string, mtimeMs: number | null) => {
    setResult(mtimeMs === null ? { kind: 'text', text } : { kind: 'text', text, mtimeMs })
    setRetained({ text, mtimeMs })
  }, [])
  const view = fileReadView({ connected: rpc !== null, attempt, result, preview, path, retained })
  const disk = useMemo<FileDisk | null>(() => result?.kind === 'text'
    ? { text: result.text, mtimeMs: result.mtimeMs ?? null }
    : retained, [result, retained])
  const retry = <button type="button" className="link-button" onClick={onRetry}>{t('Common.retry')}</button>
  const notice = view.kind === 'source' || view.kind === 'image' || view.kind === 'unavailable' ? view.notice : null
  return <div className="file-editor-content" data-file-path={path} aria-busy={view.kind === 'loading'}>
    {notice && <div className="file-notice" role={notice.kind === 'disconnected' ? 'status' : 'alert'}>
      <span>{fileReadNoticeText(notice)}</span>
      {retry}
    </div>}
    {view.kind === 'source' && disk
      ? <FileSource ref={source} scope={scope} tab={tab} disk={disk} wrap={wrap} writable={writable} preview={preview} refresh={refresh} onSaved={rememberSaved} />
      : view.kind === 'image'
        ? <FileImage path={path} version={refresh} />
        : view.kind === 'unavailable'
          ? <p className="inspector-empty muted" role="status">{REASON[view.reason]}</p>
          : view.kind === 'failed'
            ? <p className="inspector-empty muted" role="alert">{fileReadFailureText(view.message)} {retry}</p>
            : view.kind === 'disconnected'
              ? <p className="inspector-empty muted" role="status">{t('PortsPanel.notConnected')} {retry}</p>
              : <p className="inspector-empty muted" role="status">{t('FileEditor.readingFile')}</p>}
  </div>
}

// Where the file sits: its project, then its folders, the middle ones folded away when there are many.
function Breadcrumb({ file, onFolder }: { file: ResolvedFile; onFolder(folder: string): void }) {
  if (file.root === null || file.relative === null) return <div className="file-editor-crumbs mono" title={file.path}><span className="file-editor-crumb-current">{file.path}</span></div>
  const root = file.root
  const separator = file.path.charAt(root.length) || '/'
  const parts = file.relative.split(/[\\/]/)
  const folders = parts.slice(0, -1).map((name, index) => ({ name, path: [root, ...parts.slice(0, index + 1)].join(separator) }))
  const crumbs = [{ name: root.split(/[\\/]/).filter(Boolean).at(-1) ?? root, path: root }, ...folders]
  const shown = crumbs.length > 4 ? [crumbs[0], null, ...crumbs.slice(-2)] : crumbs
  return <nav className="file-editor-crumbs" aria-label={t('FileEditor.fileLocation')} title={file.path}>
    {shown.map((crumb, index) => <span key={crumb?.path ?? `gap-${index}`} className="file-editor-crumb">
      {crumb ? <button type="button" className="file-editor-crumb-button" onClick={() => onFolder(crumb.path)}>{crumb.name}</button> : <span className="muted">…</span>}
      <span className="muted" aria-hidden>/</span>
    </span>)}
    <span className="file-editor-crumb-current">{parts.at(-1)}</span>
  </nav>
}

function TreeResizer({ width, onWidth }: { width: number; onWidth(width: number): void }) {
  const [dragging, setDragging] = useState<number | null>(null)
  const [limit, setLimit] = useState(MAX_FILE_TREE_WIDTH)
  const self = useRef<HTMLDivElement>(null)
  // The stylesheet caps the tree at 40% of the editor, so the resizer must stop there too: a
  // larger preference would leave the handle motionless while aria-valuenow and the stored width
  // kept growing, and after narrowing the panel the first drag would have to undo the excess.
  useEffect(() => {
    const parent = self.current?.parentElement
    if (!parent) return
    const measure = () => setLimit(Math.min(MAX_FILE_TREE_WIDTH, Math.max(MIN_FILE_TREE_WIDTH, Math.floor(parent.getBoundingClientRect().width * 0.4))))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(parent)
    return () => observer.disconnect()
  }, [])
  const current = Math.min(width, limit)
  const clamp = (value: number) => Math.round(Math.min(limit, Math.max(MIN_FILE_TREE_WIDTH, value)))
  return <div
    ref={self}
    className="file-editor-resizer"
    role="separator"
    aria-orientation="vertical"
    aria-label={t('FileEditor.resizeFileTree')}
    aria-valuenow={current}
    aria-valuemin={MIN_FILE_TREE_WIDTH}
    aria-valuemax={limit}
    tabIndex={0}
    data-dragging={dragging !== null || undefined}
    onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); setDragging(event.clientX - current) }}
    onPointerMove={(event) => { if (dragging !== null) onWidth(clamp(event.clientX - dragging)) }}
    onPointerUp={() => setDragging(null)}
    onPointerCancel={() => setDragging(null)}
    onDoubleClick={() => onWidth(clamp(DEFAULT_FILE_TREE_WIDTH))}
    onKeyDown={(event) => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); onWidth(clamp(current + (event.key === 'ArrowLeft' ? -16 : 16))) }
      else if (event.key === 'Home' || event.key === 'End') { event.preventDefault(); onWidth(event.key === 'Home' ? MIN_FILE_TREE_WIDTH : limit) }
    }}
  />
}

// The files panel's body: the folders' files on the left, the open ones on the right. Without
// core's file-editor it is the earlier preview: read-only, with no tree.
export function FileEditor({ scope, updatedAt, editor }: { scope: FileScope; updatedAt: number; editor: boolean }) {
  const conversationId = useFileQuoteTarget(scope)
  const saveKey = useShortcutLabel('save-file')
  const findKey = useShortcutLabel('find-content')
  const key = fileScopeKey(scope)
  const { roots } = scope
  const state = useFileTabs((state) => state[key] ?? EMPTY_FILE_TABS)
  const treeWidth = usePreferences((preferences) => preferences.fileTreeWidth)
  const focus = useFocusCount()
  const source = useRef<FileSourceHandle>(null)
  const modeLabel = useId()
  const more = useRef<HTMLButtonElement>(null)
  const [menu, setMenu] = useState<MenuPoint | null>(null)
  const [refreshCount, setRefreshCount] = useState(0)
  const refresh = fileRefreshVersion(focus, updatedAt, refreshCount)
  const active = state.tabs.find((tab) => tab.file.path === state.active)
  const markdown = active && isMarkdownPath(active.file.path)
  const svg = active && /\.svg$/i.test(active.file.path)
  const image = active && isImagePath(active.file.path)
  const document = active && isDocumentPath(active.file.path)
  const tableText = active && isTableTextPath(active.file.path)
  const text = active && (!image || svg) && (!document || tableText)
  const preview = Boolean((markdown || svg || tableText) && active.preview)
  const browsable = editor && roots.length > 0
  const tree = browsable && state.tree
  const expanded = expandedFolders(state, roots)
  // A file opened from outside the project's folders (a deliverable in the session's previews,
  // say) has no branch in the tree; its own folder can still be opened and browsed.
  const containing = active && active.file.kind === 'file' && active.file.root === null ? parentFolder(active.file.path) : null

  useEffect(() => {
    if (editor && active) updateFileTabs(key, (state) => revealedFile(state, roots, active.file.path))
  }, [editor, key, active?.file.path, active?.reveal, roots.join('\0')])

  const tabStrip = useRef<HTMLDivElement>(null)
  // Keep the active tab in sight when the open files overflow the bar, including after the
  // strip itself is resized (narrowing the panel can otherwise leave that tab off-screen).
  useEffect(() => {
    const element = tabStrip.current
    if (!element) return
    const show = () => element.querySelector<HTMLElement>('[data-active]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    show()
    const observer = new ResizeObserver(show)
    observer.observe(element)
    return () => observer.disconnect()
  }, [state.active, state.tabs.length])

  const close = async (tab: FileTab) => {
    if (tab.dirty && !await askConfirm({ message: t('FileEditor.hasUnsavedChangesCloseAndDiscardThem', { value1: tab.file.path.split(/[\\/]/).at(-1) }), confirm: t('ConfirmDialog.discardAndClose'), danger: true })) return
    updateFileTabs(key, (state) => closedFile(state, tab.file.path))
    dropFileDraft(key, tab.file.path)
    // Closing from the tab's × removes the focused button; keep the keyboard in the files area
    // instead of dropping to the page body — the next active tab, or the tree filter when none remain.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (window.document.activeElement !== window.document.body) return
      const next = tabStrip.current?.querySelector<HTMLElement>('.file-editor-tab [role="tab"][aria-selected="true"], .file-editor-tab [role="tab"]')
      const fallback = next ?? window.document.querySelector<HTMLElement>('.file-tree-filter input, .file-tree-row')
      fallback?.focus()
    }))
  }
  const open = (file: ResolvedFile) => {
    recordOpenedFile(scope, file)
    updateFileTabs(key, (state) => openedFile(state, file, null))
  }
  const selectTab = (tab: FileTab) => {
    promoteOpenedFile(scope, tab.file)
    updateFileTabs(key, (state) => tab.file.path === state.active
      // Clicking the active tab again brings its row and file back into view after scrolling away.
      ? { ...state, tree: true, tabs: state.tabs.map((each) => each.file.path === tab.file.path ? { ...each, reveal: each.reveal + 1 } : each) }
      : { ...state, active: tab.file.path })
  }
  const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key) || state.tabs.length === 0) return
    const index = state.tabs.findIndex((each) => each.file.path === state.active)
    if (index < 0) return
    event.preventDefault()
    const next = event.key === 'Home' ? state.tabs[0] : event.key === 'End' ? state.tabs.at(-1) : state.tabs[(index + (event.key === 'ArrowRight' ? 1 : -1) + state.tabs.length) % state.tabs.length]
    if (!next) return
    selectTab(next)
    requestAnimationFrame(() => { tabStrip.current?.querySelector<HTMLElement>(`[data-file-tab="${CSS.escape(next.file.path)}"]`)?.focus() })
  }
  const tabId = (index: number) => `${modeLabel}-tab-${index}`
  const showFolder = (folder: string) => updateFileTabs(key, (state) => revealedFolder({ ...state, tree: true }, roots, folder))
  // With a tree to browse, the bar stays even with the tree folded away, so it can be opened again.
  if (!active && !browsable) return <p className="inspector-empty muted">{t('FileEditor.clickAFileInTheChatToPreview')}</p>

  const writable = editor && active?.file.root != null && Boolean(text)
  const name = (tab: FileTab) => tab.file.path.split(/[\\/]/).at(-1) ?? tab.file.path
  const setPreview = (preview: boolean) => updateFileTabs(key, (state) => ({ ...state, tabs: state.tabs.map((tab) => tab.file.path === active?.file.path ? { ...tab, preview } : tab) }))
  return <div className="file-editor" onKeyDown={(event) => {
    const native = event.nativeEvent
    const action = fileEditorShortcut({
      defaultPrevented: event.defaultPrevented,
      saveKey: isShortcut('save-file', native),
      findKey: isShortcut('find-content', native),
      preview
    })
    if (!action) return
    event.preventDefault()
    if (action === 'save') { if (!event.repeat) source.current?.save() }
    else { setPreview(false); requestAnimationFrame(() => source.current?.search()) }
  }}>
    <div className="file-editor-bar">
      {browsable && <button type="button" className="tool-button" aria-label={state.tree ? t('FileEditor.collapseFileTree') : t('FileEditor.openFileTree')} aria-pressed={state.tree} title={state.tree ? t('FileEditor.collapseFileTree') : t('FileEditor.openFileTree')} onClick={() => updateFileTabs(key, (state) => ({ ...state, tree: !state.tree }))}><SidebarIcon /></button>}
      <div className="file-editor-tabs" role="tablist" aria-label={t('FileEditor.openFiles')} ref={tabStrip} onKeyDown={onTabKey}>
        {state.tabs.map((tab, index) => <div className="file-editor-tab" key={tab.file.path} data-active={tab.file.path === state.active || undefined} data-dirty={tab.dirty || undefined}
          onMouseDown={(event) => { if (event.button === 1) event.preventDefault() }}
          onAuxClick={(event) => { if (event.button === 1) { event.preventDefault(); void close(tab) } }}>
          <FileMenu scope={scope} file={tab.file} inPanel>
            <button type="button" role="tab" id={tabId(index)} aria-controls={`${modeLabel}-pane`} tabIndex={tab.file.path === state.active ? 0 : -1} data-file-tab={tab.file.path} aria-selected={tab.file.path === state.active} title={tab.dirty ? t('FileEditor.unsaved', { value1: tab.file.path }) : tab.file.path} onClick={() => selectTab(tab)}>
              <span className="file-editor-tab-name">{name(tab)}</span>
              {state.tabs.some((other) => other.file.path !== tab.file.path && name(other) === name(tab)) && <span className="file-editor-tab-path muted"> · {tab.file.relative ?? tab.file.path}</span>}
            </button>
          </FileMenu>
          <button type="button" className="file-editor-tab-close" aria-label={t('FileEditor.closeFile', { value1: tab.file.path, value2: tab.dirty ? t('FileEditor.unsaved_948') : '' })} onClick={() => close(tab)}>
            <span className="file-editor-tab-dot" aria-hidden /><CloseIcon />
          </button>
        </div>)}
      </div>
      {active && canOpenWith() && <OpenWithButton file={active.file} />}
      {active && conversationId && <button type="button" className="tool-button" aria-label={t('FileQuotes.addFileToConversation')} title={t('FileQuotes.addFileToConversation')} onClick={() => void quoteFileInChat(conversationId, fileQuoteText(active.file.path))}><ChatIcon /></button>}
      {text && <button type="button" className="tool-button" aria-label={t('FileEditor.searchFileContents')} title={[t('FileEditor.searchFileContents'), findKey].filter(Boolean).join(' · ')} onClick={() => { setPreview(false); requestAnimationFrame(() => source.current?.search()) }}><SearchIcon /></button>}
      <button type="button" className="tool-button" ref={more} aria-label={t('FileEditor.moreActions')} aria-haspopup="menu" aria-expanded={menu !== null} onClick={(event) => {
        const bounds = event.currentTarget.getBoundingClientRect()
        setMenu((menu) => menu ? null : { x: bounds.right, y: bounds.bottom + 4 })
      }}><MoreIcon /></button>
      {menu && <ContextMenu at={menu} align="end" trigger={more.current} label={t('FileEditor.fileActions')} onClose={() => setMenu(null)}>
        {writable && active?.dirty && <MenuItem label={t('FileEditor.save')} icon={<CheckIcon />} hint={saveKey} onSelect={() => { setMenu(null); source.current?.save() }} />}
        {text && <MenuItem label={state.wrap ? t('FileEditor.disableWordWrap') : t('FileEditor.wordWrap')} icon={<span aria-hidden>↩</span>} onSelect={() => { setMenu(null); updateFileTabs(key, (state) => ({ ...state, wrap: !state.wrap })) }} />}
        <MenuItem label={t('BrowserPanel.reload')} icon={<RefreshIcon />} onSelect={() => { setMenu(null); setRefreshCount((count) => count + 1) }} />
        {active && <><div className="menu-separator" role="separator" /><FileMenuItems scope={scope} file={active.file} inPanel onClose={() => setMenu(null)} /></>}
      </ContextMenu>}
    </div>
    <div className="file-editor-main">
      {tree && <>
        <div className="file-editor-tree" style={{ width: treeWidth }}>
          <FileTree scope={scope} roots={roots} expanded={expanded} active={active?.file.path ?? null} reveal={active?.reveal ?? 0} refresh={refresh}
            onToggle={(folder) => updateFileTabs(key, (state) => toggledFolder(state, roots, folder))}
            onRevealFolder={(folder) => updateFileTabs(key, (state) => revealedFolder({ ...state, tree: true }, roots, folder))}
            onRefresh={() => setRefreshCount((count) => count + 1)} onOpen={open} />
        </div>
        <TreeResizer width={treeWidth} onWidth={(width) => setPreference('fileTreeWidth', width)} />
      </>}
      <div className="file-editor-pane" role="tabpanel" id={`${modeLabel}-pane`} aria-labelledby={active ? tabId(state.tabs.findIndex((each) => each.file.path === active.file.path)) : undefined}>
        {active ? <>
          <div className="file-editor-location">
            <Breadcrumb file={active.file} onFolder={showFolder} />
            {containing && <button type="button" className="tool-button" aria-label={t('FileMenu.openContainingFolder')} data-tooltip={t('FileMenu.openContainingFolder')} onClick={() => openChatFolder(scope, containing)}><FolderIcon /></button>}
            {markdown && preview && <MarkdownThemePicker compact />}
            {(markdown || svg || tableText) && <div className="file-editor-mode">
              <span id={modeLabel} className="visually-hidden">{tr('FileEditor.viewMode', { value1: svg ? 'SVG' : tableText ? active.file.path.split('.').at(-1)?.toUpperCase() : 'Markdown' })}</span>
              <Segmented sliding labelId={modeLabel} value={preview ? 'preview' : 'edit'} options={[{ value: 'edit', label: writable ? t('chatTools.edit') : t('FileEditor.source') }, { value: 'preview', label: t('chatTools.preview') }]} onChange={(mode) => setPreview(mode === 'preview')} />
            </div>}
          </div>
          {image && !svg ? <FileImage key={active.file.path} path={active.file.path} version={refresh} />
            : document && (!tableText || (preview && !active.dirty))
              ? <Suspense fallback={<p className="inspector-empty muted" role="status">{t('DocumentPreview.loading')}</p>}><DocumentPreview key={active.file.path} path={active.file.path} refresh={refresh} /></Suspense>
              : <FileContent key={active.file.path} scope={scope} tab={active} wrap={state.wrap} writable={writable} source={source} refresh={refresh} preview={preview} onRetry={() => setRefreshCount((count) => count + 1)} />}
        </> : <p className="inspector-empty muted">{tree ? t('FileEditor.selectAFileOnTheLeft') : t('FileEditor.openTheFileTreeToSelectAFile')}</p>}
      </div>
    </div>
  </div>
}
