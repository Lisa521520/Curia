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

// The last project each path read as, shown while it is read again: reopening the panel or switching
// back to a project should not blank it.
const opened = new Map<string, GitProject>()

export function GitPanel({ windowed = false }: { windowed?: boolean }) {
  const rpc = useCore((s) => s.rpc)
  const location = useCore((s) => s.gitLocation)
  const maximized = useCore((s) => s.gitMaximized)
  const revision = useCore((s) => s.gitRevision)
  const tasks = useCore((s) => s.tasks)
  const conversations = useCore((s) => s.conversations)
  const lastProject = usePreferences((s) => s.gitLastProject)
  const focus = useFocusCount()
  const [recent, setRecent] = useState<string[]>([])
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
    let live = true
    // A project-less chat's managed workspace is never a Git project to offer in the picker.
    void rpc?.call('projects.recent', {}).then((paths) => { if (live) setRecent(paths.filter((path) => !internalWorkspace(path))) }, () => {})
    return () => { live = false }
  }, [rpc, selected])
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
    {error && <p className="git-message" role="alert">{error.message}{error.reportable && <SupportActions error={error.message} />} <button className="button" onClick={() => setRetry((value) => value + 1)}>{t('ChatContextMenu.retry')}</button></p>}
    {!rpc?.features.includes('git-projects') ? <p className="inspector-empty muted">{t('GitPage.unsupported')}</p>
      : !selected ? <div className="git-page-empty"><GitIcon /><strong>{t('GitPage.emptyTitle')}</strong><p>{t('GitPage.emptyDescription')}</p></div>
        : !project && !error ? <p className="git-message muted">{t('GitInspector.loadingProject')}</p>
          : active && !error && <div className="git-manager"><GitRepository key={active} target={{ kind: 'project', project: active }} refresh={retry} /></div>}
  </aside>
}
