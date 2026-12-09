import { createHash, randomUUID } from 'node:crypto'
import { constants } from 'node:fs'
import { lstat, open, realpath } from 'node:fs/promises'
import path from 'node:path'
import { deflateRawSync } from 'node:zlib'
import { MAX_ATTACHMENT_BYTES, validChatReferences, type ChatItem, type Conversation, type ConversationMessage, type ConversationStage } from '@antumi/protocol'
import type { AttachmentStore } from './attachment-store'
import type { Connection } from './rpc-server'
import { Rejection } from './rejection'

export type ExportConversationRecord = { conversation: Conversation; stages: ConversationStage[]; messages: ConversationMessage[]; items: ChatItem[] }
type ArchiveEntry = { name: string; data: Buffer }
const MAX_BYTES = 256 * 1024 * 1024
const MAX_ENTRIES = 65534
const IDLE = 120_000

// ZIP32, with UTF-8 names and optional deflate. A bounded archive never crosses ZIP32 limits.
const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, initial) => {
  let value = initial
  for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0)
  return value >>> 0
})
function crc32(data: Buffer): number {
  let crc = 0xffffffff
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 255]! ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

export function zipConversationEntries(entries: readonly ArchiveEntry[]): Buffer {
  const local: Buffer[] = [], central: Buffer[] = []
  let offset = 0, centralSize = 0
  for (const { name, data } of entries) {
    // Entries are produced separately by core; never interpolate an arbitrary path as a ZIP name.
    if (!name || name.startsWith('/') || /\\|(^|\/)\.\.(\/|$)/.test(name)) throw new Rejection('conversation-export-invalid')
    const filename = Buffer.from(name)
    const deflated = deflateRawSync(data, { level: 3 })
    const compressed = deflated.length < data.length
    const bytes = compressed ? deflated : data
    const crc = crc32(data)
    const header = Buffer.alloc(30)
    header.writeUInt32LE(0x04034b50, 0); header.writeUInt16LE(20, 4)
    header.writeUInt16LE(0x800, 6); header.writeUInt16LE(compressed ? 8 : 0, 8)
    header.writeUInt16LE(33, 12) // 1980-01-01
    header.writeUInt32LE(crc, 14); header.writeUInt32LE(bytes.length, 18); header.writeUInt32LE(data.length, 22)
    header.writeUInt16LE(filename.length, 26)
    local.push(header, filename, bytes)
    const entry = Buffer.alloc(46)
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(20, 4); entry.writeUInt16LE(20, 6)
    entry.writeUInt16LE(0x800, 8); entry.writeUInt16LE(compressed ? 8 : 0, 10); entry.writeUInt16LE(33, 14)
    entry.writeUInt32LE(crc, 16); entry.writeUInt32LE(bytes.length, 20); entry.writeUInt32LE(data.length, 24)
    entry.writeUInt16LE(filename.length, 28); entry.writeUInt32LE(offset, 42)
    central.push(entry, filename)
    centralSize += entry.length + filename.length
    offset += header.length + filename.length + bytes.length
  }
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(centralSize, 12); end.writeUInt32LE(offset, 16)
  return Buffer.concat([...local, ...central, end], offset + centralSize + end.length)
}

function isWithin(root: string, file: string): boolean {
  const relative = path.relative(root, file)
  return !!relative && !relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative)
}

// Only explicitly referenced user files under the conversation's actual project/workspace or
// a content-addressed paste created for this conversation. Symlink targets must stay in scope.
async function exportUserFile(record: ExportConversationRecord, reference: string, pasted: boolean, store: AttachmentStore): Promise<Buffer> {
  if (!path.isAbsolute(reference)) throw new Error('out-of-scope')
  const conversation = record.conversation
  const pasteDir = store.pastedTextDir(conversation.id)
  const pasteName = /^pasted-([0-9a-f]{64})\.txt$/.exec(path.basename(reference))
  const isPaste = pasted && pasteName && path.dirname(path.normalize(reference)) === path.normalize(pasteDir)
  const roots = isPaste ? [pasteDir] : [...conversation.projectPaths, conversation.workspacePath]
  const file = await realpath(reference)
  const allowed = await Promise.all(roots.map(async (root) => {
    try {
      const real = await realpath(root)
      // In the managed paste directory even a link on an ancestor is out of scope.
      if (isPaste && real !== path.normalize(root)) return false
      return isWithin(path.normalize(root), path.normalize(reference)) && isWithin(real, file)
    } catch { return false }
  }))
  if (!allowed.some(Boolean)) throw new Error('out-of-scope')
  if (!(await lstat(file)).isFile()) throw new Error('not-a-file')
  const handle = await open(file, constants.O_RDONLY | constants.O_NONBLOCK | (constants.O_NOFOLLOW ?? 0))
  try {
    const info = await handle.stat()
    if (!info.isFile()) throw new Error('not-a-file')
    if (info.size > MAX_ATTACHMENT_BYTES) throw new Error('file-too-large')
    const buffer = Buffer.alloc(MAX_ATTACHMENT_BYTES + 1)
    let length = 0
    while (length < buffer.length) {
      const next = await handle.read(buffer, length, buffer.length - length, length)
      if (next.bytesRead === 0) break
      length += next.bytesRead
    }
    if (length > MAX_ATTACHMENT_BYTES) throw new Error('file-too-large')
    const final = await handle.stat()
    if (length !== info.size || final.size !== info.size || final.mtimeMs !== info.mtimeMs || await realpath(reference) !== file) throw new Error('changed')
    const bytes = buffer.subarray(0, length)

    if (isPaste && createHash('sha256').update(bytes).digest('hex') !== pasteName[1]) throw new Error('changed')
    return Buffer.from(bytes)
  } finally { await handle.close() }
}

export async function buildConversationExport(rootId: string, records: readonly ExportConversationRecord[], store: AttachmentStore): Promise<Buffer> {
  if (!records.some((record) => record.conversation.id === rootId)) throw new Rejection('conversation-not-found')
  const entries: ArchiveEntry[] = []
  const missing: { conversationId: string; source: string; reason: string }[] = []
  const includedFiles: { conversationId: string; source: string; entry: string }[] = []
  const includedImages = new Set<string>()
  let total = 0
  const add = (name: string, data: Buffer) => {
    total += data.length + Buffer.byteLength(name) * 2 + 100
    if (total > MAX_BYTES || entries.length >= MAX_ENTRIES) throw new Rejection('conversation-export-too-large')
    entries.push({ name, data })
  }
  const json = (name: string, value: unknown) => add(name, Buffer.from(JSON.stringify(value, null, 2) + '\n'))
  for (const record of records) {
    const id = record.conversation.id
    const prefix = 'conversations/' + id
    json(prefix + '/conversation.json', record.conversation)
    json(prefix + '/stages.json', record.stages)
    json(prefix + '/messages.json', record.messages)
    // Chat items retain tool output, reasoning/activity (where recorded), and binary image IDs.
    add(prefix + '/chat.jsonl', Buffer.from(record.items.map((item) => JSON.stringify(item)).join('\n') + '\n'))
    const references = new Map<string, boolean>()
    for (const item of record.items) {
      if (item.kind === 'user') for (const { target } of validChatReferences(item.text, item.references)) {
        if (target.kind === 'file') references.set(target.path, Boolean(target.pasted))
      }
      if (item.kind !== 'user' && item.kind !== 'tool') continue
      for (const image of item.images ?? []) {
        if (includedImages.has(image.id)) continue
        let bytes: Buffer
        try {
          const info = await store.info(image.id)
          if (!info || info.size > MAX_ATTACHMENT_BYTES) throw new Error('missing')
          bytes = Buffer.from(await store.read(image.id, 0, info.size))
          if (bytes.length !== info.size || createHash('sha256').update(bytes).digest('hex') !== image.id.split('.')[0]) throw new Error('changed')
        } catch {
          missing.push({ conversationId: id, source: image.id, reason: 'image-unavailable' })
          continue
        }
        includedImages.add(image.id)
        add('attachments/images/' + image.id, bytes)
      }
    }
    let index = 0
    for (const [source, pasted] of references) {
      let bytes: Buffer
      try { bytes = await exportUserFile(record, source, pasted, store) }
      catch (error) {
        const reason = error instanceof Error && ['out-of-scope', 'not-a-file', 'file-too-large', 'changed'].includes(error.message) ? error.message : 'file-unavailable'
        missing.push({ conversationId: id, source, reason })
        continue
      }
      // Keep a useful basename, but no drive letters, path separators or special ZIP paths.
      const basename = path.basename(source).replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/^\.+$/, '_').slice(0, 180) || 'file'
      const entry = prefix + '/attachments/' + (++index) + '-' + basename
      add(entry, bytes)
      includedFiles.push({ conversationId: id, source, entry })
    }
  }
  json('manifest.json', { format: 'antumi-conversation-export-v1', rootId, exportedAt: new Date().toISOString(), conversations: records.map((record) => record.conversation.id), includedFiles, missing })
  return zipConversationEntries(entries)
}

// Desktop's authenticated connection reads an archive in bounded frames. One export per client;
// nothing is written on core's host or left behind after disconnect, finish, or idle expiry.
export type ExportScope = 'full' | 'branch' | 'deliverables'
type Owner = Pick<Connection, 'onClose'>
type Transfer = { id: string; bytes?: Buffer; timer?: ReturnType<typeof setTimeout>; dispose: () => void }
export class ConversationExportTransfers {
  private readonly transfers = new Map<Owner, Transfer>()
  constructor(private readonly create: (root: string, scope: ExportScope) => Promise<Buffer>) {}
  async begin(owner: Owner, root: string, scope: ExportScope = 'full'): Promise<{ transferId: string; size: number }> {
    if (this.transfers.has(owner)) throw new Rejection('conversation-export-busy')
    const transfer: Transfer = { id: randomUUID(), dispose: () => {} }
    this.transfers.set(owner, transfer)
    transfer.dispose = owner.onClose(() => this.drop(owner))
    try {
      const bytes = await this.create(root, scope)
      if (this.transfers.get(owner) !== transfer) throw new Rejection('conversation-export-expired')
      transfer.bytes = bytes
      this.refresh(owner, transfer)
      return { transferId: transfer.id, size: bytes.length }
    } catch (error) {
      if (this.transfers.get(owner) === transfer) this.drop(owner)
      throw error
    }
  }
  read(owner: Owner, id: string, offset: number, length: number): Buffer {
    const transfer = this.transfers.get(owner)
    if (!transfer || transfer.id !== id || !transfer.bytes) throw new Rejection('conversation-export-expired')
    if (offset >= transfer.bytes.length) throw new Rejection('conversation-export-invalid')
    this.refresh(owner, transfer)
    return transfer.bytes.subarray(offset, offset + length)
  }
  finish(owner: Owner, id: string): void {
    if (this.transfers.get(owner)?.id === id) this.drop(owner)
  }
  private refresh(owner: Owner, transfer: Transfer): void {
    clearTimeout(transfer.timer)
    transfer.timer = setTimeout(() => this.drop(owner), IDLE)
    transfer.timer.unref()
  }
  private drop(owner: Owner): void {
    const transfer = this.transfers.get(owner)
    if (!transfer) return
    this.transfers.delete(owner)
    clearTimeout(transfer.timer)
    transfer.dispose()
  }
}
