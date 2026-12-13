import { createHash, randomUUID } from 'node:crypto'
import { constants } from 'node:fs'
import { lstat, open, realpath } from 'node:fs/promises'
import path from 'node:path'
import { setImmediate as yieldToLoop } from 'node:timers/promises'
import { promisify } from 'node:util'
import { crc32, deflateRaw } from 'node:zlib'
import { MAX_ATTACHMENT_BYTES, presentedFiles, validChatReferences, type ChatItem, type Conversation, type ConversationMessage, type ConversationStage } from '@antumi/protocol'
import { uploadFileName, type AttachmentStore } from './attachment-store'
import type { Connection } from './rpc-server'
import { conversationPresentRoots, presentFiles } from './mcp-present'
import { Rejection } from './rejection'

export type ExportConversationRecord = { conversation: Conversation; stages: ConversationStage[]; messages: ConversationMessage[]; items: ChatItem[]; deliveries?: string[]; sessionsRoot?: string }
type ArchiveEntry = { name: string; data: Buffer }
const MAX_BYTES = 256 * 1024 * 1024
const MAX_ENTRIES = 65534
const IDLE = 120_000

const compress = promisify(deflateRaw)
// CRC and the final copy still run on core's thread, even with asynchronous deflate.
const CHUNK_BYTES = 8 * 1024 * 1024
async function checksum(data: Buffer): Promise<number> {
  let crc = 0
  for (let start = 0; start < data.length; start += CHUNK_BYTES) {
    if (start) await yieldToLoop()
    crc = crc32(data.subarray(start, start + CHUNK_BYTES), crc)
  }
  return crc
}

async function assemble(parts: readonly Buffer[], size: number): Promise<Buffer> {
  if (size <= CHUNK_BYTES) return Buffer.concat(parts, size)
  const archive = Buffer.alloc(size)
  let offset = 0, nextYield = CHUNK_BYTES
  for (const part of parts) {
    for (let start = 0; start < part.length; start += CHUNK_BYTES) {
      offset += part.copy(archive, offset, start, start + CHUNK_BYTES)
      if (offset >= nextYield) { await yieldToLoop(); nextYield = offset + CHUNK_BYTES }
    }
  }
  return archive
}

// ZIP32, with UTF-8 names and optional deflate. A bounded archive never crosses ZIP32 limits.
export async function zipConversationEntries(entries: readonly ArchiveEntry[]): Promise<Buffer> {
  if (entries.length > MAX_ENTRIES) throw new Rejection('conversation-export-too-large')
  const local: Buffer[] = [], central: Buffer[] = []
  let offset = 0, centralSize = 0
  for (const { name, data } of entries) {
    // Entries are produced separately by core; never interpolate an arbitrary path as a ZIP name.
    if (!name || name.startsWith('/') || /\\|(^|\/)\.\.(\/|$)/.test(name)) throw new Rejection('conversation-export-invalid')
    const filename = Buffer.from(name)
    if (filename.length > 0xffff || offset + centralSize + data.length + filename.length * 2 + 100 > MAX_BYTES) throw new Rejection('conversation-export-too-large')
    const deflated = await compress(data, { level: 3 })
    const compressed = deflated.length < data.length
    const bytes = compressed ? deflated : data
    const crc = await checksum(data)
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
  return assemble([...local, ...central, end], offset + centralSize + end.length)
}

function isWithin(root: string, file: string): boolean {
  const relative = path.relative(root, file)
  return !!relative && !relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative)
}

// Only the exact managed attachment, selected project roots or a verified delivery can be read.
async function exportFile(record: ExportConversationRecord, candidate: Candidate, store: AttachmentStore): Promise<Buffer> {
  const { source: reference, pasted, uploaded, kind } = candidate
  if (!path.isAbsolute(reference)) throw new Error('out-of-scope')
  const conversation = record.conversation
  const roots = [...conversation.projectPaths, conversation.workspacePath]
  let expectedHash: string | undefined
  let file: string
  if (kind === 'delivery') {
    const sessions = record.sessionsRoot
    const allowed = sessions
      ? conversationPresentRoots(conversation, sessions, path.join(sessions, conversation.id + '.previews'))
      : conversation.managedWorkspace ? [] : roots.map((path) => ({ path }))
    const [result] = await presentFiles([{ path: reference }], conversation.workspacePath, allowed)
      .catch(() => { throw new Error('delivery-unavailable-or-out-of-scope') })
    if (!result || path.relative(result.path, reference) !== '') throw new Error('changed')
    file = result.path
  } else if (pasted || uploaded) {
    const dir = store.pastedTextDir(conversation.id)
    const name = path.basename(reference)
    const expectedDir = uploaded ? path.join(dir, 'uploads') : dir
    if (path.dirname(reference) !== expectedDir || (pasted && uploaded)) throw new Error('out-of-scope')
    if (uploaded) {
      const match = /^([0-9a-f]{16})-(.+)$/.exec(name)
      if (!match || match[2] !== uploadFileName(uploaded.name)) throw new Error('out-of-scope')
      expectedHash = match[1]
    } else {
      expectedHash = /^pasted-([0-9a-f]{64})\.txt$/.exec(name)?.[1]
    }
    if (!expectedHash) throw new Error('out-of-scope')
    file = await realpath(reference)
    if (file !== path.normalize(reference)) throw new Error('out-of-scope')
  } else {
    file = await realpath(reference)
    const allowed = await Promise.all(roots.map(async (root) => {
      try {
        return isWithin(path.normalize(root), path.normalize(reference)) && isWithin(await realpath(root), file)
      } catch { return false }
    }))
    if (!allowed.some(Boolean)) throw new Error('out-of-scope')
  }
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

    if (uploaded && uploaded.size !== bytes.length) throw new Error('changed')
    if (expectedHash && !createHash('sha256').update(bytes).digest('hex').startsWith(expectedHash)) throw new Error('changed')
    return Buffer.from(bytes)
  } finally { await handle.close() }
}

// Match the reply cards. A failed or interrupted turn never grants an export candidate.
export function completedDeliveries(items: readonly ChatItem[]): string[] {
  const result = new Set<string>()
  const pending = new Map<string, string[]>()
  for (const item of items) {
    if (item.kind === 'user') pending.delete(item.stageId)
    if (item.kind === 'tool') {
      const files = presentedFiles(item)
      if (files.length) {
        const paths = pending.get(item.stageId) ?? []
        for (const file of files) paths.push(file.path)
        pending.set(item.stageId, paths)
      }
    }
    if (item.kind === 'turn') {
      if (item.state === 'completed') for (const file of pending.get(item.stageId) ?? []) result.add(file)
      pending.delete(item.stageId)
    }
  }
  return [...result]
}

type Candidate = { kind: 'image' | 'attachment' | 'delivery'; source: string; pasted: boolean; uploaded?: { name: string; size: number }; key: string }
// List names from the transcript without reading files. The client only returns opaque keys.
function candidates(record: ExportConversationRecord, images: Set<string>): Candidate[] {
  const entries = new Map<string, Candidate>()
  const add = (kind: Candidate['kind'], source: string, pasted = false, uploaded?: Candidate['uploaded']) => {
    const key = createHash('sha256').update(JSON.stringify([record.conversation.id, kind, source, pasted, uploaded])).digest('hex')
    entries.set(source, { kind, source, pasted, uploaded, key })
  }
  for (const item of record.items) {
    if (item.kind === 'user') for (const { target } of validChatReferences(item.text, item.references)) {
      if (target.kind === 'file') add('attachment', target.path, Boolean(target.pasted), target.uploaded)
    }
    if (item.kind !== 'user' && item.kind !== 'tool') continue
    for (const image of item.images ?? []) if (!images.has(image.id)) {
      add('image', image.id)
      images.add(image.id)
    }
  }
  for (const file of record.deliveries ?? completedDeliveries(record.items)) {
    if (!entries.has(file)) add('delivery', file)
  }
  return [...entries.values()]
}

export function conversationExportList(records: readonly ExportConversationRecord[]) {
  const images = new Set<string>()
  return records.flatMap((record) => candidates(record, images).map(({ key, kind, source }) => ({ key, kind, label: source })))
}

export async function buildConversationExport(rootId: string, records: readonly ExportConversationRecord[], store: AttachmentStore,
  scope: ExportScope = 'full', selection?: readonly string[]): Promise<Buffer> {
  if (!records.some((record) => record.conversation.id === rootId)) throw new Rejection('conversation-not-found')
  const entries: ArchiveEntry[] = []
  const missing: { conversationId: string; source: string; reason: string }[] = []
  const includedFiles: { conversationId: string; source: string; entry: string }[] = []
  const includedImages = new Set<string>()
  const chosen = selection && new Set(selection)
  let excluded = 0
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
    if (scope !== 'deliverables') {
      json(prefix + '/conversation.json', record.conversation)
      json(prefix + '/stages.json', record.stages)
      json(prefix + '/messages.json', record.messages)
      add(prefix + '/chat.jsonl', Buffer.from(record.items.map((item) => JSON.stringify(item)).join('\n') + '\n'))
    }
    let index = 0
    for (const candidate of candidates(record, includedImages)) {
      const { key, kind, source } = candidate
      const label = scope === 'deliverables' ? path.basename(source) : source
      if (chosen && !chosen.delete(key)) { excluded++; continue }
      if (!chosen && kind === 'delivery') {
        missing.push({ conversationId: id, source: label, reason: 'selection-required' })
        continue
      }
      let bytes: Buffer
      if (kind === 'image') {
        try {
          const info = await store.info(source)
          if (!info || info.size > MAX_ATTACHMENT_BYTES) throw new Error('missing')
          bytes = Buffer.from(await store.read(source, 0, info.size))
          if (bytes.length !== info.size || createHash('sha256').update(bytes).digest('hex') !== source.split('.')[0]) throw new Error('changed')
        } catch {
          missing.push({ conversationId: id, source: label, reason: 'image-unavailable' })
          continue
        }
        add('attachments/images/' + source, bytes)
        continue
      }
      try { bytes = await exportFile(record, candidate, store) }
      catch (error) {
        const reason = error instanceof Error && ['out-of-scope', 'not-a-file', 'file-too-large', 'changed', 'delivery-unavailable-or-out-of-scope'].includes(error.message) ? error.message : 'file-unavailable'
        missing.push({ conversationId: id, source: label, reason })
        continue
      }
      // Keep a useful basename, but no drive letters, path separators or special ZIP paths.
      const basename = path.basename(source).replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/^\.+$/, '_').slice(0, 180) || 'file'
      const entry = prefix + '/attachments/' + (++index) + '-' + basename
      add(entry, bytes)
      includedFiles.push({ conversationId: id, source: label, entry })
    }
  }
  if (chosen?.size) throw new Rejection('conversation-export-invalid')
  json('manifest.json', { scope, excluded, format: 'antumi-conversation-export-v1', rootId, exportedAt: new Date().toISOString(), conversations: records.map((record) => record.conversation.id), includedFiles, missing })
  return zipConversationEntries(entries)
}

// Desktop's authenticated connection reads an archive in bounded frames. One export per client;
// nothing is written on core's host or left behind after disconnect, finish, or idle expiry.
export type ExportScope = 'full' | 'branch' | 'deliverables'
type Owner = Pick<Connection, 'onClose'>
type Transfer = { id: string; bytes?: Buffer; timer?: ReturnType<typeof setTimeout>; dispose: () => void }
export class ConversationExportTransfers {
  private readonly transfers = new Map<Owner, Transfer>()
  constructor(private readonly create: (root: string, scope: ExportScope, selection?: readonly string[]) => Promise<Buffer>) {}
  async begin(owner: Owner, root: string, scope: ExportScope = 'full', selection?: readonly string[]): Promise<{ transferId: string; size: number }> {
    if (this.transfers.has(owner)) throw new Rejection('conversation-export-busy')
    const transfer: Transfer = { id: randomUUID(), dispose: () => {} }
    this.transfers.set(owner, transfer)
    transfer.dispose = owner.onClose(() => this.drop(owner))
    try {
      const bytes = await this.create(root, scope, selection)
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
