import { useExportProgress } from '../conversation-export'
import { t } from '../i18n'
import './conversation-export-progress.css'

export function ConversationExportProgress() {
  const progress = useExportProgress((state) => state.visible ? state : null)
  if (!progress) return null
  const { cancel, received, size } = progress
  const label = cancel
    ? (size ? t('ConversationActions.exportDownloading') : t('ConversationActions.exportPreparing'))
    : (size ? t('ConversationActions.exportCanceling') : t('ConversationActions.exportWaiting'))
  return (
    <div className="conversation-export-progress">
      {(!cancel || !size) && <span className="chat-spinner" aria-hidden="true" />}
      <span role="status">{label}</span>
      {cancel && size > 0 && <>
        <progress aria-label={label} value={received} max={size} />
        <span aria-hidden="true">{Math.floor(100 * received / size)}%</span>
      </>}
      {cancel && <button type="button" className="button ghost" onClick={cancel}>{t('ConversationActions.exportCancel')}</button>}
    </div>
  )
}
