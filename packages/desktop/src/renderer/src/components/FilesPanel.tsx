// Modified for Curia; see MODIFICATIONS.md.
import { t } from '../i18n'
import { Activity, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { openSearch, setFilesMaximized, showFilesPanel, toggleFilesPanel, useCore, useFilesContextScope, useFilesScope } from '../core-store'
import { fileScopeKey, type FileScope } from '../file-tabs'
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
  // A folder pinned from the current chat (a deliverable's previews folder, an external folder)
  // still refreshes as that chat's agent writes, not only when the window regains focus.
  const updatedAt = useCore((s) => {
    const id = scope?.conversationId ?? contextScope?.conversationId
    return id ? s.conversations[id]?.updatedAt ?? 0 : 0
  })
  const branch = useScopeBranch(scope, updatedAt)
  const [projects, setProjects] = useState<string[]>([])
  const rpc = useCore((s) => s.rpc)
  useEffect(() => {
    if (!projectFiles || !rpc) { setProjects([]); return }
    let live = true
    void rpc.call('projects.recent', {}).then((found) => { if (live) setProjects(found ?? []) }, () => { if (live) setProjects([]) })
    return () => { live = false }
  }, [projectFiles, rpc])

  const following = !scope || !contextScope || fileScopeKey(scope) === fileScopeKey(contextScope)
  const options = useMemo<PickerOption[]>(() => [
    ...(contextScope?.roots.length ? [{ value: FOLLOW, label: projectNames(contextScope.roots), description: t('FilesPanel.followsWhatYouLookAt'), icon: <FolderIcon /> }] : []),
    // Managed workspaces of project-less chats are not projects to pick; the follow option and
    // opening that conversation reach them. Offering them made the picker a wall of "workspace".
    ...projects.filter((path) => !internalWorkspace(path) && !contextScope?.roots.includes(path)).map((path) => ({ value: path, label: projectName(path), description: path, icon: <FolderIcon /> }))
  ], [contextScope, projects])
  const value = following && contextScope?.roots.length ? FOLLOW : scope?.roots.length === 1 && !scope.conversationId ? scope.roots[0] ?? null : null
  // A scope without a conversation reads through its folders, which an older core cannot.
  const readable = editorScope && (editorScope.conversationId || projectFiles)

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
      <div className="files-panel-body">
        {readable
          ? <Activity mode={hiddenBySettings ? 'hidden' : 'visible'}><FileEditor key={fileScopeKey(editorScope)} scope={editorScope} updatedAt={updatedAt} editor={editor} /></Activity>
          : <p className="inspector-empty muted">{scope ? t('FilesPanel.updateCoreToBrowseProjects') : options.length ? t('FilesPanel.pickAProjectAbove') : t('FilesPanel.openAConversationWithAProject')}</p>}
      </div>
    </aside>
  )
}
