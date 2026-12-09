import { ATTACHMENT_CHUNK_BYTES, type RpcConnection } from '@antumi/protocol'
import { base64ToBytes } from './base64'
import { perform } from './core-store'

const exporting = new Set<string>()

export async function loadConversationExport(rpc: Pick<RpcConnection, 'call'>, id: string, scope: 'full' | 'branch' | 'deliverables' = 'full'): Promise<Blob> {
  const { transferId, size } = await rpc.call('conversations.exportBegin', { id, scope })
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
      const blob = await loadConversationExport(rpc, id, scope)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'Antumi-' + id + (scope === 'full' ? '' : '-' + scope) + '.zip'
      document.body.appendChild(link)
      link.click()
      link.remove()
      // Electron/Chromium resolves the download asynchronously after the click.
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    })
  } finally { exporting.delete(id) }
}
