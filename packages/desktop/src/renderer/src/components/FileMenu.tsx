import { t } from '../i18n'
import { useCallback, useState, type ReactNode } from 'react'
import type { ResolvedFile } from '@antumi/protocol'
import { canOpenFile, canRevealFile, filesHere } from '../desktop-bridge'
import { copyFileText, FILE_MANAGER, openChatFolder, openResolvedFile, revealResolvedFile, showResolvedFile } from '../file-actions'
import { parentFolder } from '../file-links'
import type { FileScope } from '../file-tabs'
import { fileQuoteText, quoteFileInChat, useFileQuoteTarget } from '../file-quotes'
import { ContextMenu, MenuItem, menuPoint, type MenuPoint } from './ContextMenu'
import { ChatIcon, CopyIcon, ExternalIcon, FolderIcon, InspectorIcon } from './icons'

// `inPanel`: the menu is in the side panel's files already, where a click opens the file and
// offering to open it there again does nothing.
export function FileMenuItems({ scope, file, line = null, inPanel = false, onClose }: {
  scope: FileScope; file: ResolvedFile; line?: number | null; inPanel?: boolean; onClose(): void
}) {
  const conversationId = useFileQuoteTarget(scope)
  const containing = file.kind === 'file' && file.root === null ? parentFolder(file.path) : null
  const act = (action: () => void | Promise<void>) => { onClose(); void action() }
  return <>
    {inPanel && conversationId && <MenuItem label={t('FileQuotes.addFileToConversation')} icon={<ChatIcon />} onSelect={() => { onClose(); void quoteFileInChat(conversationId, fileQuoteText(file.path)) }} />}
    {!inPanel && <MenuItem label={file.kind === 'directory' ? t('FileMenu.openFolder') : t('FileMenu.openInSidebar')} icon={<InspectorIcon />} onSelect={() => act(() => file.kind === 'directory' ? openChatFolder(scope, file.path) : showResolvedFile(scope, file, line))} />}
    {containing && <MenuItem label={t('FileMenu.openContainingFolder')} icon={<FolderIcon />} onSelect={() => act(() => openChatFolder(scope, containing))} />}
    <MenuItem label={t('FileMenu.copyAbsolutePath')} icon={<CopyIcon />} onSelect={() => act(() => copyFileText(file.path))} />
    {file.relative !== null && <MenuItem label={t('FileMenu.copyProjectRelativePath')} icon={<CopyIcon />} onSelect={() => act(() => copyFileText(file.relative ?? file.path))} />}
    {canRevealFile() && <MenuItem label={t('FileMenu.showIn', { FILE_MANAGER: FILE_MANAGER() })} icon={<FolderIcon />} onSelect={() => act(() => revealResolvedFile(file))} />}
    {canOpenFile() && <MenuItem label={t(filesHere() ? 'FileMenu.openWithSystemDefaultApp' : 'FileMenu.saveCopyAndOpen')} icon={<ExternalIcon />} onSelect={() => act(() => openResolvedFile(file, scope))} />}
  </>
}

export function FileMenu({ scope, file, inPanel = false, children }: { scope: FileScope; file: ResolvedFile; inPanel?: boolean; children: ReactNode }) {
  const [at, setAt] = useState<MenuPoint | null>(null)
  const close = useCallback(() => setAt(null), [])
  return <span className="file-menu-target" onKeyDown={(event) => {
    if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return
    event.preventDefault()
    event.stopPropagation()
    const box = event.currentTarget.getBoundingClientRect()
    setAt({ x: box.left + 12, y: box.bottom })
  }} onContextMenu={(event) => {
    event.preventDefault()
    event.stopPropagation()
    setAt(menuPoint(event))
  }}>
    {children}
    {at && <ContextMenu at={at} label={t('FileEditor.fileActions')} onClose={close}><FileMenuItems scope={scope} file={file} inPanel={inPanel} onClose={close} /></ContextMenu>}
  </span>
}
