// Modified for Curia; see MODIFICATIONS.md.
import { t } from './i18n'
import { RpcError, type ResolvedFile } from '@antumi/protocol'
import { perform, showFilesPanel, showError, useCore } from './core-store'
import { canRevealFile, focusPanelWindow, openFile, revealFile, sendPanelCommand } from './desktop-bridge'
import { fileCandidates, folderContains, isAbsolutePath, parentFolder, type FileReference } from './file-links'
import { forgetRecentFile, recentFileConnection, recordOpenedFile, type RecentFile } from './recent-files'
import { fileScopeKey, fileScopeParams, openedFile, revealedFolder, updateFileTabs, type FileScope } from './file-tabs'

// A chat's files: its conversation's folders, and the inspector beside it.
export type ChatFileScope = FileScope & { conversationId: string; inspector: 'task' | 'conversation' }
export const FILE_MANAGER = () => window.antumi?.platform === 'darwin' ? t('fileActions.finder') : window.antumi?.platform === 'win32' ? t('fileActions.fileExplorer') : t('fileActions.fileManager')

export function filePreviewSupported(): boolean {
  return useCore.getState().rpc?.features.includes('file-preview') ?? false
}

export function useFilePreviewSupported(): boolean {
  return useCore((state) => state.rpc?.features.includes('file-preview') ?? false)
}

function wireScope(scope: FileScope): { conversationId: string | null; roots: string[] } {
  return { conversationId: scope.conversationId, roots: [...scope.roots] }
}

function filesAreOut(): boolean {
  return useCore.getState().panelWindows.includes('files')
}

export function showResolvedFile(scope: FileScope, file: ResolvedFile, line: number | null, heading?: string): void {
  recordOpenedFile(scope, file)
  if (filesAreOut()) {
    sendPanelCommand('files', { type: 'open-file', scope: wireScope(scope), file, line, heading })
    focusPanelWindow('files')
    return
  }
  updateFileTabs(fileScopeKey(scope), (state) => openedFile(state, file, line, heading))
  showFilesPanel(scope)
}

export async function openRecentFile(entry: RecentFile): Promise<boolean> {
  const rpc = recentFileConnection(entry)
  if (!rpc) {
    showError(t(useCore.getState().rpc ? 'FileEditor.fileDoesNotExistItMayHaveBeen' : 'coreStore.notConnectedToAntumiCore'))
    return false
  }
  try {
    const file = await rpc.call('files.resolve', { ...fileScopeParams(entry.scope), path: entry.path })
    if (useCore.getState().rpc !== rpc) return false
    if (!file || file.kind !== 'file') {
      forgetRecentFile(entry)
      showError(t('ChatMarkdown.fileNotFound', { value1: entry.path }))
      return false
    }
    showResolvedFile(entry.scope, file, null)
    return true
  } catch (error) {
    if (useCore.getState().rpc !== rpc) return false
    if (error instanceof RpcError && error.reason === 'conversation-not-found') forgetRecentFile(entry)
    showError(error instanceof Error ? error.message : t('FileEditor.cannotReadFileCheckAccessPermissions'))
    return false
  }
}

export function revealFilesFolder(scope: FileScope, folder: string): void {
  if (filesAreOut()) {
    sendPanelCommand('files', { type: 'reveal-folder', scope: wireScope(scope), folder })
    focusPanelWindow('files')
    return
  }
  updateFileTabs(fileScopeKey(scope), (state) => revealedFolder({ ...state, tree: true }, scope.roots, folder))
  showFilesPanel(scope)
}

export async function findChatFile(scope: FileScope, reference: FileReference): Promise<ResolvedFile | null> {
  return perform(async (rpc) => rpc.call('files.resolve', { ...fileScopeParams(scope), path: reference.path }))
}

export type LinkedChatFile = { file: ResolvedFile; scope: FileScope }

// Where a file named in a chat message can be opened, and which folders the panel should show with
// it: the conversation's own folders first, then folders the message named outside the project.
// A file found there opens with that folder as its scope, so it previews and its siblings browse.
export async function resolveLinkedFile(scope: FileScope, reference: FileReference, searchRoots: readonly string[] = []): Promise<LinkedChatFile | null> {
  const found = await findChatFile(scope, reference)
  if (found) {
    // A file opened by absolute path that sits outside the project's folders (a deliverable in the
    // session's previews, say) opens with its own folder as the scope: its tree, siblings and
    // editing work like any other file's instead of a read-only orphan in the project's tree.
    const parent = found.kind === 'file' && found.root === null ? parentFolder(found.path) : null
    if (parent) return { file: { ...found, root: parent, relative: found.path.split(/[\\/]/).at(-1) ?? found.path }, scope: { conversationId: null, roots: [parent] } }
    return { file: found, scope }
  }
  if (isAbsolutePath(reference.path)) return null
  for (const root of searchRoots) {
    const external = await perform(async (rpc) => rpc.call('files.resolve', { roots: [root], path: reference.path }))
    if (external) return { file: external, scope: { conversationId: null, roots: [external.root ?? root] } }
  }
  return null
}

export async function resolveChatFile(scope: FileScope, reference: FileReference): Promise<ResolvedFile | null> {
  const found = await findChatFile(scope, reference)
  if (!found) showError(t('ChatMarkdown.fileNotFound', { value1: reference.path }))
  return found
}

// A folder a reply names opens as a folder: inside the conversation's folders it is shown in its
// tree; anywhere else the panel is pointed at that folder itself so its files can be browsed.
export function openChatFolder(scope: FileScope, folder: string): void {
  if (!scope.roots.some((root) => folderContains(root, folder))) {
    if (useCore.getState().rpc?.features.includes('project-files')) showFilesPanel({ conversationId: null, roots: [folder] })
    else if (canRevealFile()) void revealFile([folder])
    return
  }
  if (filesAreOut()) { revealFilesFolder(scope, folder); return }
  updateFileTabs(fileScopeKey(scope), (state) => ({ ...revealedFolder({ ...state, tree: true }, scope.roots, folder), active: null }))
  showFilesPanel(scope)
}

function openFoundFile(scope: FileScope, found: ResolvedFile, reference: FileReference): void {
  if (found.kind === 'directory') { openChatFolder(scope, found.path); return }
  showResolvedFile(scope, found, reference.line, reference.heading)
}

export async function showChatFile(scope: FileScope, reference: FileReference, searchRoots: readonly string[] = []): Promise<void> {
  if (filePreviewSupported()) {
    const linked = await resolveLinkedFile(scope, reference, searchRoots)
    if (linked) {
      if (linked.scope !== scope && !useCore.getState().rpc?.features.includes('project-files')) {
        if (await revealFile([linked.file.path])) return
      } else {
        openFoundFile(linked.scope, linked.file, reference)
        return
      }
    }
    showError(t('ChatMarkdown.fileNotFound', { value1: reference.path }))
  } else if (canRevealFile()) {
    const roots = [...scope.roots, ...searchRoots]
    if (await revealFile(fileCandidates(reference.path, roots))) return
    const found = useCore.getState().rpc?.features.includes('find-file')
      ? await perform((rpc) => rpc.call('projects.findFile', { roots, path: reference.path })) : null
    if (found?.length && await revealFile(found)) return
    showError(t('ChatMarkdown.fileNotFound', { value1: reference.path }))
  }
}

export async function revealResolvedFile(file: ResolvedFile): Promise<void> {
  if (!await revealFile([file.path])) showError(t('fileActions.cannotShowIn', { FILE_MANAGER: FILE_MANAGER(), value2: file.path }))
}

export async function openResolvedFile(file: ResolvedFile, scope?: FileScope): Promise<void> {
  const rpc = useCore.getState().rpc
  const error = await openFile(file.path)
  if (error) showError(error)
  else if (rpc && rpc === useCore.getState().rpc) {
    const source = scope ?? (file.root ? { conversationId: null, roots: [file.root] } : null)
    if (source) recordOpenedFile(source, file)
  }
}

export async function copyFileText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    showError(t('fileActions.copyFailedTryAgain'))
  }
}
