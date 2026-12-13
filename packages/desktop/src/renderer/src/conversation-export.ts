import { ATTACHMENT_CHUNK_BYTES, type RpcConnection } from '@antumi/protocol'
import { create } from 'zustand'
import { base64ToBytes } from './base64'
import { perform, showError } from './core-store'
import { askConfirm, askConfirmWithSelection } from './confirm-dialog'
import { t } from './i18n'

type ExportScope = 'full' | 'branch' | 'deliverables'
type ExportMonitor = { signal: AbortSignal; progress(received: number, size: number): void }
type ExportProgress = { visible: boolean; received: number; size: number; cancel: (() => void) | null }
export const useExportProgress = create<ExportProgress>()(() => ({ visible: false, received: 0, size: 0, cancel: null }))

// Core allows one transfer per connection, even across different conversations.
let exporting = false

export async function loadConversationExport(rpc: Pick<RpcConnection, 'call'>, id: string, scope: ExportScope = 'full', selection?: string[], monitor?: ExportMonitor): Promise<Blob> {
  monitor?.signal.throwIfAborted()
  const { transferId, size } = await rpc.call('conversations.exportBegin', { id, scope, selection })
  try {
    // An in-flight begin cannot be interrupted. Its transfer still needs finishing on cancellation.
    monitor?.signal.throwIfAborted()
    monitor?.progress(0, size)
    const parts: Uint8Array<ArrayBuffer>[] = []
    for (let offset = 0; offset < size; offset += ATTACHMENT_CHUNK_BYTES) {
      monitor?.signal.throwIfAborted()
      const length = Math.min(ATTACHMENT_CHUNK_BYTES, size - offset)
      const { data } = await rpc.call('conversations.exportRead', { transferId, offset, length })
      monitor?.signal.throwIfAborted()
      const bytes = base64ToBytes(data)
      if (bytes.length !== length) throw new Error('conversation-export-incomplete')
      parts.push(bytes)
      monitor?.progress(offset + length, size)
    }
    return new Blob(parts, { type: 'application/zip' })
  } finally {
    await rpc.call('conversations.exportFinish', { transferId }).catch(() => {})
  }
}

async function downloadExport(rpc: RpcConnection, id: string, scope: ExportScope, selection?: string[]) {
  const controller = new AbortController()
  const cancel = () => {
    controller.abort()
    useExportProgress.setState({ cancel: null })
  }
  const timer = setTimeout(() => useExportProgress.setState({ visible: true, cancel }), 350)
  try {
    const blob = await loadConversationExport(rpc, id, scope, selection, {
      signal: controller.signal,
      progress: (received, size) => useExportProgress.setState({ received, size })
    })
    // Cancellation can also arrive while exportFinish is pending.
    return controller.signal.aborted ? null : blob
  } catch (error) {
    if (controller.signal.aborted) return null
    throw error
  } finally {
    clearTimeout(timer)
    useExportProgress.setState(useExportProgress.getInitialState())
  }
}

export async function exportConversation(id: string, scope: ExportScope = 'full'): Promise<void> {
  if (exporting) return
  exporting = true
  try {
    await perform(async (rpc) => {
      let selection: string[] | undefined
      const confirm = t('ConversationActions.export')
      const onlyFiles = scope === 'deliverables'
      if (rpc.features.includes('conversation-export-selection')) {
        const files = await rpc.call('conversations.exportList', { id, scope })
        if (onlyFiles && !files.length) { showError(t('ConversationActions.exportNoFiles')); return }
        const hint = onlyFiles ? t('ConversationActions.exportFilesHint')
          : (scope === 'full' ? t('ConversationActions.exportFullHint') : t('ConversationActions.exportBranchHint'))
        const names = { delivery: t('ConversationActions.delivery'), attachment: t('ConversationActions.attachment'), image: t('ConversationActions.image') }
        const choices = files.map(({ key, kind, label }) => ({ key, label: names[kind] + ' · ' + label, checked: kind !== 'delivery' }))
        const picked = await askConfirmWithSelection({ message: hint, confirm, choices, requireChoice: onlyFiles })
        if (!picked) return
        selection = picked
      } else if (!await askConfirm({ message: onlyFiles ? t('ConversationActions.exportLegacyHint') : t('ConversationActions.exportSensitiveHint'), confirm })) return
      const blob = await downloadExport(rpc, id, scope, selection)
      if (!blob) return
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'Curia-' + id + (scope === 'full' ? '' : '-' + scope) + '.zip'
      document.body.appendChild(link)
      link.click()
      link.remove()
      // Electron/Chromium resolves the download asynchronously after the click.
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    })
  } finally { exporting = false }
}
