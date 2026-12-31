import { useSyncExternalStore } from 'react'
import { isDarkTheme, onThemeChange } from '../appearance'
import { useDisclosure } from '../chat-disclosure'
import { LayoutReveal } from './LayoutReveal'
import type { TurnDeliverable } from '../chat-state'
import { canOpenFile, canRevealFile, filesHere } from '../desktop-bridge'
import { openResolvedFile, resolveChatFile, revealResolvedFile, showChatFile, useFilePreviewSupported } from '../file-actions'
import { t } from '../i18n'
import { useChatFiles } from './ChatContextMenu'
import { FileTypeIcon } from './FileTypeIcon'
import { ChevronDownIcon, ExternalIcon, FolderIcon } from './icons'
import './turn-deliverables.css'

// Explicitly handed-over files, not a list of every file touched by the turn.
export function TurnDeliverables({ files, turnKey }: { files: readonly TurnDeliverable[]; turnKey: string }) {
  const [showAll, setShowAll] = useDisclosure(`deliverables:${turnKey}`)
  const scope = useChatFiles()
  const preview = useFilePreviewSupported()
  const dark = useSyncExternalStore(onThemeChange, isDarkTheme, () => false)
  const native = canRevealFile()
  // A server-backed file cannot be opened by path here, but main can save a local copy and open that.
  const openExternal = preview && canOpenFile()
  const openLabel = t(filesHere() ? 'FileMenu.openWithSystemDefaultApp' : 'FileMenu.saveCopyAndOpen')
  const hidden = Math.max(files.length - 4, 0)
  const canOpen = Boolean(scope && (preview || native))
  const action = async (path: string, open: boolean) => {
    if (!scope) return
    const file = await resolveChatFile(scope, { path, line: null })
    if (file) await (open ? openResolvedFile(file) : revealResolvedFile(file))
  }
  const tile = (file: TurnDeliverable) => {
    const name = file.path.split(/[\\/]/).at(-1) ?? file.path
    const dot = name.lastIndexOf('.')
    const detail = file.description || (dot > 0 && dot < name.length - 1 ? name.slice(dot + 1).toUpperCase() : '')
    return (
      <div key={file.path} className="chat-deliverable">
        <button type="button" className="chat-deliverable-file" data-file-path={file.path}
          title={file.path} disabled={!canOpen}
          onClick={() => { if (scope) void showChatFile(scope, { path: file.path, line: null }) }}>
          <span className="chat-deliverable-icon"><FileTypeIcon path={file.path} dark={dark} /></span>
          <span className="chat-deliverable-label">
            <strong>{name}</strong>
            {detail && <span title={detail}>{detail}</span>}
          </span>
        </button>
        {scope && openExternal && (
          <button type="button" className="icon-button chat-deliverable-action" aria-label={openLabel}
            title={openLabel} onClick={() => void action(file.path, true)}><ExternalIcon /></button>
        )}
        {scope && native && preview && (
          <button type="button" className="icon-button chat-deliverable-action" aria-label={t('BrowserDownloads.reveal')}
            title={t('BrowserDownloads.reveal')} onClick={() => void action(file.path, false)}><FolderIcon /></button>
        )}
      </div>
    )
  }

  return (
    <section className="chat-deliverables" aria-label={t('ConversationChat.deliverables')}>
      <div className="chat-deliverables-title">{t('ConversationChat.deliverables')}</div>
      <div className="chat-deliverables-grid">
        {files.slice(0, 4).map(tile)}
      </div>
      <LayoutReveal open={showAll}>
        <div className="chat-deliverables-grid chat-deliverables-extra">{files.slice(4).map(tile)}</div>
      </LayoutReveal>
      {hidden > 0 && (
        <button type="button" className="chat-changes-more" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
          {showAll ? t('ConversationChat.collapseFileList') : t('ConversationChat.showMoreFiles', { hidden })}
          <span aria-hidden="true"><ChevronDownIcon /></span>
        </button>
      )}
    </section>
  )
}
