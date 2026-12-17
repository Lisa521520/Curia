// Modified for Curia; see MODIFICATIONS.md.
import { t } from './i18n'
import { RpcError, type ResolvedFile } from '@antumi/protocol'
import { perform, showFilesPanel, showError, useCore } from './core-store'
import { canRevealFile, focusPanelWindow, openFile, revealFile, sendPanelCommand } from './desktop-bridge'
import { fileCandidates, type FileReference } from './file-links'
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

export async function resolveChatFile(scope: FileScope, reference: FileReference): Promise<ResolvedFile | null> {
  return perform(async (rpc) => {
    const found = await rpc.call('files.resolve', { ...fileScopeParams(scope), path: reference.path })
    if (!found) showError(t('ChatMarkdown.fileNotFound', { value1: reference.path }))
    return found
  })
}

export async function showChatFile(scope: FileScope, reference: FileReference): Promise<void> {
  if (filePreviewSupported()) {
    const found = await resolveChatFile(scope, reference)
    if (found) showResolvedFile(scope, found, reference.line, reference.heading)
  } else if (canRevealFile()) {
    if (await revealFile(fileCandidates(reference.path, scope.roots))) return
    const found = useCore.getState().rpc?.features.includes('find-file')
      ? await perform((rpc) => rpc.call('projects.findFile', { roots: [...scope.roots], path: reference.path })) : null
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
