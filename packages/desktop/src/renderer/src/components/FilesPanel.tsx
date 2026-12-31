// Modified for Curia; see MODIFICATIONS.md.
import { t } from '../i18n'
import { Activity, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { RpcConnection } from '@antumi/protocol'
import { openSearch, setFilesMaximized, showFilesPanel, toggleFilesPanel, useCore, useFilesContextScope, useFilesScope } from '../core-store'
import { fileScopeKey, useFileTabs, type FileScope } from '../file-tabs'
import { humanizeRpcError } from '../labels'
import { usePanelShortcut } from '../panel-shortcuts'
import { useProjectHeads } from './BranchStatus'
import { ChatPicker, type PickerOption } from './ChatPicker'
import { FileEditor } from './FileEditor'
import { projectName, projectNames } from './ProjectPicker'
import { internalWorkspace } from '../project-choices'
import { hideThisPanel } from '../panel-window-page'
import { focusPanelToggle } from '../panel-focus'
import { CloseIcon, FolderIcon, MaximizeIcon, RestoreIcon, SearchIcon } from './icons'
import { PanelWindowButton } from './PanelWindowButton'
import './files-panel.css'

const FOLLOW = 'follow'
const NO_PROJECTS: string[] = []

export type RecentProjectsReply = { rpc: RpcConnection; projects: string[]; error: string | null }
export type RecentProjects =
  | { status: 'loading' }
  | { status: 'ready'; projects: string[] }
  | { status: 'failed'; message: string }

// Only a reply from the connection asking now counts: a reply from before a reconnect is not this
// list, and neither is a missing one.
export function recentProjectsState(reply: RecentProjectsReply | null, rpc: RpcConnection | null): RecentProjects {
  if (!rpc || !reply || reply.rpc !== rpc) return { status: 'loading' }
  return reply.error === null ? { status: 'ready', projects: reply.projects } : { status: 'failed', message: reply.error }
}

// What the panel body shows. The empty invitation is only for a settled read that found nothing;
// a pending read, a failed read and a missing connection each keep their own state.
export type FilesPanelBody =
  | { kind: 'editor' }
  | { kind: 'loading' }
  | { kind: 'connecting' }
  | { kind: 'failed'; message: string }
  | { kind: 'unsupported' }
  | { kind: 'pick-project' }
  | { kind: 'empty' }

export function filesPanelBody(state: {
  readable: boolean
  hasScope: boolean
  connected: boolean
  projectFiles: boolean
  recent: RecentProjects
  options: number
  // The open tabs the editor can still show while core is away (loaded text and unsaved edits).
  openFiles: number
}): FilesPanelBody {
  // A disconnected panel keeps the editor only for files it is already showing; with nothing to
  // keep it says it is reconnecting instead of rendering an empty editor.
  if (state.connected ? state.readable : state.openFiles > 0) return { kind: 'editor' }
  if (!state.connected) return { kind: 'connecting' }
  if (state.hasScope) return { kind: 'unsupported' }
  if (!state.projectFiles) return { kind: 'empty' }
  if (state.recent.status === 'loading') return { kind: 'loading' }
  if (state.recent.status === 'failed') return { kind: 'failed', message: state.recent.message }
  return state.options > 0 ? { kind: 'pick-project' } : { kind: 'empty' }
}

// The body line for every state without an editor: waiting, failed, unsupported, a loaded picker
// hint or the settled empty invitation.
export function FilesPanelNotice({ body, onRetry }: { body: FilesPanelBody; onRetry: () => void }) {
  if (body.kind === 'editor') return null
  if (body.kind === 'loading') return <p className="inspector-empty muted" role="status">{t('GitInspector.loadingProject')}</p>
  if (body.kind === 'connecting') return <p className="inspector-empty muted" role="status">{t('PortsPanel.notConnected')}</p>
  if (body.kind === 'failed') return <p className="inspector-empty muted" role="alert">{t('SearchPalette.projectError')}{body.message ? ` (${humanizeRpcError(body.message)})` : ''} <button type="button" className="link-button" onClick={onRetry}>{t('Common.retry')}</button></p>
  if (body.kind === 'unsupported') return <p className="inspector-empty muted">{t('FilesPanel.updateCoreToBrowseProjects')}</p>
  if (body.kind === 'pick-project') return <p className="inspector-empty muted">{t('FilesPanel.pickAProjectAbove')}</p>
  return <p className="inspector-empty muted">{t('FilesPanel.openAConversationWithAProject')}</p>
}

// The branch the shown conversation's first folder is on, so the header says which checkout this is.
function useScopeBranch(scope: FileScope | null, updatedAt: number): string | null {
  const heads = useProjectHeads({ kind: 'conversation', id: scope?.conversationId ?? '' }, updatedAt, 0)
  const head = scope?.conversationId ? heads.find((each) => each.path === scope.roots[0]) : undefined
  return head?.branch?.replace(/^refs\/(?:heads|remotes)\//, '') ?? null
}

// The files of what the user looks at, or of a project they pick here: the dock's 文件.
export function FilesPanel({ windowed = false }: { windowed?: boolean }) {
  const shortcut = usePanelShortcut('toggle-files')
  const maximized = useCore((s) => s.filesMaximized)
  const contextScope = useFilesContextScope()
  const scope = useFilesScope()
  const hiddenBySettings = useCore((s) => !windowed && s.settingsOpen)
  const lastVisibleScope = useRef(scope)
  useLayoutEffect(() => { if (!hiddenBySettings) lastVisibleScope.current = scope }, [hiddenBySettings, scope])
  const editorScope = hiddenBySettings ? lastVisibleScope.current : scope
  const editor = useCore((s) => s.rpc?.features.includes('file-editor') ?? false)
  const projectFiles = useCore((s) => s.rpc?.features.includes('project-files') ?? false)
  const connected = useCore((s) => s.connection === 'connected')
  // A folder pinned from the current chat (a deliverable's previews folder, an external folder)
  // still refreshes as that chat's agent writes, not only when the window regains focus.
  const updatedAt = useCore((s) => {
    const id = scope?.conversationId ?? contextScope?.conversationId
    return id ? s.conversations[id]?.updatedAt ?? 0 : 0
  })
  const branch = useScopeBranch(scope, updatedAt)
  const rpc = useCore((s) => s.rpc)
  const [projectsReply, setProjectsReply] = useState<RecentProjectsReply | null>(null)
  const [projectsAttempt, setProjectsAttempt] = useState(0)
  useEffect(() => {
    if (!projectFiles || !rpc) return
    let live = true
    void rpc.call('projects.recent', {}).then(
      (found) => { if (live) setProjectsReply({ rpc, projects: found ?? [], error: null }) },
      (failure: unknown) => { if (live) setProjectsReply({ rpc, projects: [], error: failure instanceof Error ? failure.message : String(failure) }) }
    )
    return () => { live = false }
  }, [projectFiles, rpc, projectsAttempt])
  const recent = recentProjectsState(projectsReply, rpc)
  const projects = recent.status === 'ready' ? recent.projects : NO_PROJECTS
  const retryProjects = () => { setProjectsReply(null); setProjectsAttempt((value) => value + 1) }

  const following = !scope || !contextScope || fileScopeKey(scope) === fileScopeKey(contextScope)
  const options = useMemo<PickerOption[]>(() => [
    ...(contextScope?.roots.length ? [{ value: FOLLOW, label: projectNames(contextScope.roots), description: t('FilesPanel.followsWhatYouLookAt'), icon: <FolderIcon /> }] : []),
    // Managed workspaces of project-less chats are not projects to pick; the follow option and
    // opening that conversation reach them. Offering them made the picker a wall of "workspace".
    ...projects.filter((path) => !internalWorkspace(path) && !contextScope?.roots.includes(path)).map((path) => ({ value: path, label: projectName(path), description: path, icon: <FolderIcon /> }))
  ], [contextScope, projects])
  const value = following && contextScope?.roots.length ? FOLLOW : scope?.roots.length === 1 && !scope.conversationId ? scope.roots[0] ?? null : null
  // A scope without a conversation reads through its folders, which an older core cannot.
  const readable = Boolean(editorScope && (editorScope.conversationId || projectFiles))
  const tabsKey = editorScope ? fileScopeKey(editorScope) : ''
  const openFiles = useFileTabs((state) => (tabsKey ? state[tabsKey]?.tabs.length ?? 0 : 0))
  const body = filesPanelBody({ readable, hasScope: Boolean(scope), connected, projectFiles, recent, options: options.length, openFiles })

  return (
    <aside className="side-panel files-panel" aria-label={t('FilesPanel.files')} data-maximized={maximized || undefined}>
      <header className="terminal-panel-header files-panel-header">
        <div className="files-panel-where">
          {options.length > 0
            ? <ChatPicker label={t('FilesPanel.whichFolders')} placement="below" value={value} placeholder={scope ? projectNames(scope.roots) : t('FilesPanel.pickAProject')} options={options}
                onChange={(picked) => showFilesPanel(picked === FOLLOW ? null : { conversationId: null, roots: [picked] })} />
            : <span className="files-panel-name">{scope?.roots.length ? projectNames(scope.roots) : t('FilesPanel.files')}</span>}
          {branch && following && <span className="files-panel-branch mono" title={branch}>{branch}</span>}
        </div>
        {scope && readable && scope.roots.length > 0 && <button type="button" className="tool-button" aria-label={t('FilesPanel.goToFile')} data-tooltip={t('FilesPanel.goToFile')} onClick={() => openSearch('files')}><SearchIcon /></button>}
        <PanelWindowButton kind="files" windowed={windowed} />
        {!windowed && <button type="button" className="tool-button" aria-label={maximized ? t('BrowserSidePanel.restore') : t('BrowserSidePanel.maximize')} data-tooltip={maximized ? t('BrowserSidePanel.restore') : t('BrowserSidePanel.maximize')} onClick={() => setFilesMaximized(!maximized)}>{maximized ? <RestoreIcon /> : <MaximizeIcon />}</button>}
        <button type="button" className="tool-button" aria-label={t('FilesPanel.hideFiles')} data-tooltip={[t('FilesPanel.hideFiles'), shortcut].filter(Boolean).join(' ')} onClick={windowed ? hideThisPanel : () => { toggleFilesPanel(); focusPanelToggle('files') }}><CloseIcon /></button>
      </header>
      <div className="files-panel-body" aria-busy={body.kind === 'loading' || body.kind === 'connecting' || undefined}>
        {body.kind === 'editor' && editorScope
          ? <Activity mode={hiddenBySettings ? 'hidden' : 'visible'}><FileEditor key={fileScopeKey(editorScope)} scope={editorScope} updatedAt={updatedAt} editor={editor} /></Activity>
          : <FilesPanelNotice body={body} onRetry={retryProjects} />}
      </div>
    </aside>
  )
}
