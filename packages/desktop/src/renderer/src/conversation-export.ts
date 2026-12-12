import { ATTACHMENT_CHUNK_BYTES, type RpcConnection } from '@antumi/protocol'
import { base64ToBytes } from './base64'
import { perform, showError } from './core-store'
import { askConfirm, askConfirmWithSelection } from './confirm-dialog'
import { t } from './i18n'

const exporting = new Set<string>()

export async function loadConversationExport(rpc: Pick<RpcConnection, 'call'>, id: string, scope: 'full' | 'branch' | 'deliverables' = 'full', selection?: string[]): Promise<Blob> {
  const { transferId, size } = await rpc.call('conversations.exportBegin', { id, scope, selection })
  try {
    const parts: Uint8Array<ArrayBuffer>[] = []
    for (let offset = 0; offset < size; offset += ATTACHMENT_CHUNK_BYTES) {
      const length = Math.min(ATTACHMENT_CHUNK_BYTES, size - offset)
      const bytes = base64ToBytes((await rpc.call('conversations.exportRead', { transferId, offset, length })).data)
      if (bytes.length !== length) throw new Error('conversation-export-incomplete')
      parts.push(bytes)
    }
    return new Blob(parts, { type: 'application/zip' })
  } finally {
    await rpc.call('conversations.exportFinish', { transferId }).catch(() => {})
  }
}

export async function exportConversation(id: string, scope: 'full' | 'branch' | 'deliverables' = 'full'): Promise<void> {
  if (exporting.has(id)) return
  exporting.add(id)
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
      const blob = await loadConversationExport(rpc, id, scope, selection)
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
  } finally { exporting.delete(id) }
}
