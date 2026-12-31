// Modified for Curia; see MODIFICATIONS.md.
import { SupportActions } from './ContactAuthor'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { RpcError, type GitProject } from '@antumi/protocol'
import { t } from '../i18n'
import { selectConversation, selectTask, setGitLocation, setGitMaximized, toggleGitPanel, useCore } from '../core-store'
import { canPickFolder, type ProjectFolderSource } from '../desktop-bridge'
import { setPreference, usePreferences } from '../preferences'
import { ChatPicker } from './ChatPicker'
import { GitRepository } from './GitRepository'
import { useFocusCount } from './Inspector'
import { focusPanelToggle } from '../panel-focus'
import { GitIcon, CloseIcon, FolderIcon, MaximizeIcon, RefreshIcon, RestoreIcon } from './icons'
import { PanelWindowButton } from './PanelWindowButton'
import { dockThisPanel, hideThisPanel } from '../panel-window-page'
import { ProjectIcon } from './ProjectIcon'
import { pickProjectFolder, projectName, useProjectFolderOptions } from './ProjectPicker'
import { internalWorkspace } from '../project-choices'
import { Popover } from './Popover'

// A non-Git folder is a normal selection mistake, not a product issue.
export function gitPanelFailure(failure: unknown): { message: string; reportable: boolean } {
  const reason = failure instanceof RpcError ? failure.reason : null
  return { message: failure instanceof Error ? failure.message : String(failure), reportable: reason !== 'repo-not-git' && reason !== 'git-wsl-folder' }
}

// What the panel shows below the project bar: missing support, a project still being found or
// read, the empty invitation once a successful read found no project, a failure, the repository,
// or a project whose workspace is gone. A recent list that has not answered, or failed, is not an
// account of no projects.
export type GitPanelBody =
  | { kind: 'connecting' }
  | { kind: 'unsupported' }
  | { kind: 'loading' }
  | { kind: 'empty' }
  | { kind: 'failed'; failure: { message: string; reportable: boolean } }
  | { kind: 'repository'; project: string }
  | { kind: 'workspace-gone' }

export function gitPanelBody(state: {
  connected: boolean
  supported: boolean
  selected: string
  project: GitProject | null
  active: string | undefined
  error: { message: string; reportable: boolean } | null
  recent: { loaded: boolean; error: { message: string; reportable: boolean } | null }
}): GitPanelBody {
  // Losing the connection clears rpc, so its features are unknown, not missing: a reconnecting core
  // is not an old one that cannot show Git.
  if (!state.connected) return { kind: 'connecting' }
  if (!state.supported) return { kind: 'unsupported' }
  if (!state.selected) {
    if (state.recent.error) return { kind: 'failed', failure: state.recent.error }
    return state.recent.loaded ? { kind: 'empty' } : { kind: 'loading' }
  }
  if (state.error) return { kind: 'failed', failure: state.error }
  if (!state.project) return { kind: 'loading' }
  return state.active ? { kind: 'repository', project: state.active } : { kind: 'workspace-gone' }
}

// The last project each path read as, shown while it is read again: reopening the panel or switching
// back to a project should not blank it.
const opened = new Map<string, GitProject>()

export function GitPanel({ windowed = false }: { windowed?: boolean }) {
  const rpc = useCore((s) => s.rpc)
  const connected = useCore((s) => s.connection === 'connected' && s.rpc !== null)
  const location = useCore((s) => s.gitLocation)
  const maximized = useCore((s) => s.gitMaximized)
  const revision = useCore((s) => s.gitRevision)
  const tasks = useCore((s) => s.tasks)
  const conversations = useCore((s) => s.conversations)
  const lastProject = usePreferences((s) => s.gitLastProject)
  const focus = useFocusCount()
  const [recent, setRecent] = useState<string[]>([])
  const [recentLoaded, setRecentLoaded] = useState(false)
  const [recentError, setRecentError] = useState<{ message: string; reportable: boolean } | null>(null)
  const [data, setData] = useState<{ path: string; project: GitProject } | null>(null)
  const [error, setError] = useState<{ message: string; reportable: boolean } | null>(null)
  const [retry, setRetry] = useState(0)
  const [path, setPath] = useState('')
  const [browseOpen, setBrowseOpen] = useState(false)
  const folderOptions = useProjectFolderOptions(t('GitPage.openProject'))
  const chooseSource = folderOptions.length > 1
  const request = useRef(0)
  const selected = location?.project || lastProject || recent[0] || ''
  const workspace = location?.workspace || selected
  const project = data?.path === selected ? data.project : opened.get(selected) ?? null
  useEffect(() => {
    if (!rpc?.features.includes('git-projects')) return
    let live = true
    setRecentLoaded(false)
    setRecentError(null)
    // A project-less chat's managed workspace is never a Git project to offer in the picker.
    void rpc.call('projects.recent', {}).then((paths) => {
      if (!live) return
      setRecent(paths.filter((path) => !internalWorkspace(path)))
      setRecentLoaded(true)
    }, (failure: unknown) => {
      if (!live) return
      // The list read is operational: a retry is useful, a product report is not.
      setRecentError({ ...gitPanelFailure(failure), reportable: false })
    })
    return () => { live = false }
  }, [rpc, selected, retry])
  useEffect(() => {
    const sequence = ++request.current
    setError(null)
    if (!selected || !rpc?.features.includes('git-projects')) return
    void rpc.call('git.openProject', { path: selected }).then((project) => {
      if (sequence !== request.current) return
      opened.set(selected, project)
      setData({ path: selected, project })
      const latest = useCore.getState().gitLocation
      if ((!latest || latest.project === selected && latest.workspace === selected) && project.directory !== selected) setGitLocation(selected, project.directory)
      setPreference('gitLastProject', selected)
    }, (failure: unknown) => {
      if (sequence === request.current) setError(gitPanelFailure(failure))
    })
    return () => { request.current++ }
  }, [rpc, selected, revision, focus, retry])
  const choose = (project: string) => { setGitLocation(project, project) }
  const browse = async (source?: ProjectFolderSource) => {
    setBrowseOpen(false)
    const folder = await pickProjectFolder(selected || undefined, source)
    if (folder) choose(folder)
  }
  const submit = (event: FormEvent) => { event.preventDefault(); if (path.trim()) choose(path.trim()) }
  const entries = [...new Set([selected, ...recent].filter(Boolean))]
  const current = project?.workspaces.find((entry) => entry.path === workspace)
  const active = current && !current.missing ? current.path : undefined
  const owner = current?.taskId ? tasks[current.taskId] : undefined
  const chat = current?.conversationIds.map((id) => conversations[id]).find(Boolean)
  const body = gitPanelBody({ connected, supported: rpc?.features.includes('git-projects') ?? false, selected, project, active, error, recent: { loaded: recentLoaded, error: recentError } })
  const failure = body.kind === 'failed' ? body.failure : null
  return <aside className="side-panel git-panel" aria-label="Git" data-maximized={maximized || undefined}>
    <header className="terminal-panel-header git-panel-header">
      <span className="git-panel-title"><GitIcon /> Git</span>
      <PanelWindowButton kind="git" windowed={windowed} />
      {!windowed && <button type="button" className="tool-button" aria-label={maximized ? t('BrowserSidePanel.restore') : t('BrowserSidePanel.maximize')} data-tooltip={maximized ? t('BrowserSidePanel.restore') : t('BrowserSidePanel.maximize')} onClick={() => setGitMaximized(!maximized)}>{maximized ? <RestoreIcon /> : <MaximizeIcon />}</button>}
      <button type="button" className="tool-button" aria-label={t('GitPage.close')} data-tooltip={t('GitPage.close')} onClick={windowed ? hideThisPanel : () => { toggleGitPanel(); focusPanelToggle('git') }}><CloseIcon /></button>
    </header>
    {/* Project and workspace on one line, read as a path: antumi / dev. */}
    <div className="git-project-bar git-page-projects">
      {entries.length > 0 && <ChatPicker label={t('GitPage.project')} value={selected} placeholder={t('GitPage.project')} placement="below"
        options={entries.map((path) => ({ value: path, label: projectName(path), description: path, icon: <ProjectIcon path={path} /> }))} onChange={choose} />}
      {project && <>
        <span className="git-page-separator" aria-hidden="true">/</span>
        <ChatPicker label={t('GitPage.workspace')} value={active ?? ''} placeholder={t('GitPage.workspace')} placement="below"
          options={project.workspaces.map((entry) => ({ value: entry.path, label: `${entry.branch ?? t('GitInspector.detachedHead')}${entry.taskId ? ` · ${tasks[entry.taskId]?.title ?? t('GitInspector.task')}` : ''}`, description: `${entry.path}${entry.missing ? ` · ${t('GitPage.missing')}` : ''}${entry.planning ? ` · ${t('GitPage.readOnly')}` : ''}${entry.locked ? ` · ${t('GitPage.locked')}` : ''}`, disabled: entry.missing }))}
          onChange={(path) => setGitLocation(selected, path)} />
        {owner && <button className="button ghost" onClick={() => { selectTask(owner.id); if (windowed) dockThisPanel() }}>{t('SourceInboxView.openTask')}</button>}
        {!owner && chat && <button className="button ghost" onClick={() => { selectConversation(chat.id); if (windowed) dockThisPanel() }}>{t('WorktreeManager.openConversation')}</button>}
      </>}
      <span className="git-page-actions">
        {canPickFolder() ? <span className="menu-anchor">
          <button type="button" className="button" aria-haspopup={chooseSource ? 'dialog' : undefined}
            aria-expanded={chooseSource ? browseOpen : undefined}
            onClick={() => chooseSource ? setBrowseOpen((open) => !open) : void browse(folderOptions[0]?.source)}><FolderIcon />{t('GitPage.openProject')}</button>
          {chooseSource && browseOpen && <Popover label={t('GitPage.openProject')} align="end" onClose={() => setBrowseOpen(false)}>
            {folderOptions.map((choice) => <button key={choice.source ?? choice.label} type="button" className="menu-item" onClick={() => void browse(choice.source)}>{choice.label}</button>)}
          </Popover>}
        </span>
          : <form className="git-path-form" onSubmit={submit}><input className="input mono" aria-label={t('ProjectPicker.projectPath')} placeholder={t('ProjectPicker.absoluteProjectPathEGIdeaprojectsApp')} value={path} onChange={(event) => setPath(event.target.value)} /><button className="button" disabled={!path.trim()}>{t('GitPage.openProject')}</button></form>}
        <button className="tool-button" aria-label={t('GitPage.refresh')} data-tooltip={t('GitPage.refresh')} disabled={!selected} aria-busy={!data && Boolean(selected) && !error || undefined} onClick={() => setRetry((value) => value + 1)}><RefreshIcon /></button>
      </span>
    </div>
    {project && !active && <p className="git-message" role="alert">{t('GitPage.workspaceGone')}</p>}
    {failure && <p className="git-message" role="alert">{failure.message}{failure.reportable && <SupportActions error={failure.message} />} <button className="button" onClick={() => setRetry((value) => value + 1)}>{t('ChatContextMenu.retry')}</button></p>}
    {body.kind === 'connecting' ? <p className="git-message muted" role="status">{t('SettingsPage.connecting')}</p>
      : body.kind === 'unsupported' ? <p className="inspector-empty muted">{t('GitPage.unsupported')}</p>
      : body.kind === 'empty' ? <div className="git-page-empty"><GitIcon /><strong>{t('GitPage.emptyTitle')}</strong><p>{t('GitPage.emptyDescription')}</p></div>
        : body.kind === 'loading' ? <p className="git-message muted">{t('GitInspector.loadingProject')}</p>
          : body.kind === 'repository' && <div className="git-manager"><GitRepository key={body.project} target={{ kind: 'project', project: body.project }} refresh={retry} /></div>}
  </aside>
}
