import { randomBytes } from 'node:crypto'
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { crc32 } from 'node:zlib'
import { fromBuffer } from 'yauzl'
import { afterEach, describe, expect, it } from 'vitest'
import { AttachmentStore } from './attachment-store'
import { pngBytes } from './image-fixtures'
import { buildConversationExport, conversationExportList, ConversationExportTransfers, zipConversationEntries, type ExportConversationRecord } from './conversation-export'
import { ChatItem, type ChatReference } from '@antumi/protocol'

const rootId = '11111111-1111-4111-8111-111111111111'
const childId = '22222222-2222-4222-8222-222222222222'
const stageId = '33333333-3333-4333-8333-333333333333'
let root = ''
afterEach(() => { if (root) rmSync(root, { recursive: true, force: true }); root = '' })

function record(id: string, workspace: string, items: ChatItem[] = []): ExportConversationRecord {
  return { conversation: { id, title: '会话', titleLocked: false, agent: 'codex', workspacePath: workspace, projectPaths: [workspace], managedWorkspace: false, sessionId: null, createdAt: 1, updatedAt: 2 }, stages: [], messages: [], items }
}
function unzip(bytes: Buffer): Promise<Map<string, Buffer>> {
  return new Promise((resolve, reject) => {
    fromBuffer(bytes, { lazyEntries: true }, (error, archive) => {
      if (error || !archive) return reject(error)
      const result = new Map<string, Buffer>()
      archive.on('error', reject)
      archive.on('end', () => resolve(result))
      archive.on('entry', (entry) => {
        archive.openReadStream(entry, (error, stream) => {
          if (error || !stream) return reject(error)
          const chunks: Buffer[] = []
          stream.on('data', (chunk: Buffer) => chunks.push(chunk))
          stream.on('error', reject)
          stream.on('end', () => { result.set(entry.fileName, Buffer.concat(chunks)); archive.readEntry() })
        })
      })
      archive.readEntry()
    })
  })
}

describe('conversation ZIP export', () => {
  it('produces a readable ZIP without treating caller paths as archive paths', async () => {
    const data = Buffer.from('汉字'.repeat(128))
    const bytes = await zipConversationEntries([{ name: 'folder/结果.txt', data }, { name: 'empty', data: Buffer.alloc(0) }])
    const entries = await unzip(bytes)
    expect(bytes.readUInt16LE(8)).toBe(8)
    expect(entries.get('folder/结果.txt')).toEqual(data)
    expect(entries.get('empty')).toEqual(Buffer.alloc(0))
    await expect(zipConversationEntries([{ name: '../bad', data }])).rejects.toThrow('conversation-export-invalid')
    await expect(zipConversationEntries([{ name: '汉'.repeat(22000), data }])).rejects.toThrow('conversation-export-too-large')
  })
  it('yields during a large export and preserves stored bytes and both ZIP checksums', async () => {
    const data = randomBytes(8 * 1024 * 1024 + 37)
    const pending = zipConversationEntries([{ name: 'large.bin', data }])
    let ticked = false
    setImmediate(() => { ticked = true })
    const bytes = await pending
    expect(ticked).toBe(true)
    expect(bytes.readUInt16LE(8)).toBe(0)
    const central = bytes.readUInt32LE(bytes.length - 6)
    const crc = crc32(data)
    expect(bytes.readUInt32LE(14)).toBe(crc)
    expect(bytes.readUInt32LE(central + 16)).toBe(crc)
    expect((await unzip(bytes)).get('large.bin')?.equals(data)).toBe(true)
  })
  it('includes complete supplied records and user images, scopes file reads, and records omissions', async () => {
    root = mkdtempSync(path.join(tmpdir(), 'antumi-export-'))
    const workspace = path.join(root, 'workspace')
    const attachments = path.join(root, 'attachments')
    mkdirSync(workspace); mkdirSync(attachments)
    const input = path.join(workspace, '采购.csv')
    const outsideDir = path.join(root, 'outside')
    const outside = path.join(outsideDir, 'unrelated.txt')
    const linkedDir = path.join(workspace, 'link')
    const link = path.join(linkedDir, 'unrelated.txt')
    mkdirSync(outsideDir)
    writeFileSync(input, 'item,amount\nbooks,1')
    writeFileSync(outside, 'outside content')
    symlinkSync(outsideDir, linkedDir, process.platform === 'win32' ? 'junction' : 'dir')
    const store = new AttachmentStore(attachments)
    const pasted = await store.putText(rootId, Buffer.from('long paste'))
    const otherPaste = await store.putText(childId, Buffer.from('child paste'))
    const png = await store.put(pngBytes(4, 3))
    const files = [input, pasted, outside, link, otherPaste]
    const text = files.map((_, index) => `ref${index}`).join(' ')
    const references: ChatReference[] = files.map((file, index) => ({
      start: index * 5, end: index * 5 + 4,
      target: { kind: 'file', path: file, relative: null, ...(index === 1 || index === 4 ? { pasted: { lines: 1 } } : {}) }
    }))
    const item: ChatItem = { kind: 'user', stageId, id: 'u:1', at: 1, revision: 0, text, images: [{ id: png.id, width: png.width, height: png.height }], references }
    const child: ChatItem = { kind: 'assistant', id: 'a:1', stageId, at: 3, revision: 0, text: 'child result', streaming: false }
    const bytes = await buildConversationExport(rootId, [record(rootId, workspace, [item]), record(childId, workspace, [child])], store)
    const entries = await unzip(bytes)
    expect(entries.get(`conversations/${rootId}/chat.jsonl`)?.toString()).toContain(text)
    expect(entries.get(`conversations/${childId}/chat.jsonl`)?.toString()).toContain('child result')
    expect(entries.get(`conversations/${rootId}/attachments/1-采购.csv`)?.toString()).toContain('books,1')
    expect(entries.get(`conversations/${rootId}/attachments/2-${path.basename(pasted)}`)?.toString()).toBe('long paste')
    expect(entries.get(`attachments/images/${png.id}`)).toEqual(Buffer.from(await store.read(png.id, 0, png.size)))
    const manifest = JSON.parse(entries.get('manifest.json')!.toString())
    expect(manifest.conversations).toEqual([rootId, childId])
    expect(manifest.missing.map((entry: { source: string }) => entry.source)).toEqual([outside, link, otherPaste])
    expect([...entries.values()].some((entry) => entry.toString().includes('outside content'))).toBe(false)
  })
  it('exports only selected completed deliveries, rechecks scope and keeps transcripts out of files-only archives', async () => {
    root = mkdtempSync(path.join(tmpdir(), 'curia-export-'))
    const workspace = path.join(root, 'project')
    const sessions = path.join(root, 'sessions')
    const previews = path.join(sessions, rootId + '.previews')
    mkdirSync(workspace); mkdirSync(previews, { recursive: true })
    const store = new AttachmentStore(path.join(root, 'attachments'))
    const paths = [path.join(workspace, '结果.csv'), path.join(previews, '报告.txt'), path.join(root, 'outside.txt'), path.join(workspace, 'lost.txt')]
    paths.slice(0, 3).forEach((file, i) => writeFileSync(file, 'result-' + i))
    const tool = ChatItem.parse({ stageId, revision: 1, at: 1, kind: 'tool', id: 't:present', name: 'antumi.present', title: '交付文件', status: 'done',
      input: JSON.stringify({ files: paths.map((path) => ({ path })) }), output: paths.map((path) => 'Presented ' + path).join('\n') })
    const turn = ChatItem.parse({ stageId, revision: 1, at: 2, kind: 'turn', id: 'turn:1', state: 'completed', error: null, durationMs: 200 })
    const user = ChatItem.parse({ stageId, revision: 1, at: 0, kind: 'user', id: 'u:1', text: 'private prompt', images: [] })
    const chat = { ...record(rootId, workspace, [user, tool, turn]), sessionsRoot: sessions }
    expect(conversationExportList([{ ...chat, items: [tool] }])).toEqual([])
    const choices = conversationExportList([chat])
    expect(choices.map((choice) => choice.label)).toEqual(paths)
    const legacy = await unzip(await buildConversationExport(rootId, [chat], store))
    expect(JSON.parse(legacy.get('manifest.json')!.toString()).missing[0].reason).toBe('selection-required')
    const selection = choices.map((choice) => choice.key)
    for (const scope of ['branch', 'full', 'deliverables'] as const) {
      const entries = await unzip(await buildConversationExport(rootId, [chat], store, scope, selection))
      const manifest = JSON.parse(entries.get('manifest.json')!.toString())
      expect(manifest.includedFiles.map(({ entry }: { entry: string }) => entries.get(entry)?.toString())).toEqual(['result-0', 'result-1'])
      expect(manifest.missing).toHaveLength(2)
      expect(manifest.missing.every(({ reason }: { reason: string }) => !!reason)).toBe(true)
      if (scope === 'deliverables') {
        expect(entries.size).toBe(3)
        expect(entries.get('manifest.json')!.toString()).not.toContain('project')
        expect(entries.get('manifest.json')!.toString()).not.toContain('previews')
      } else expect(entries.get('conversations/' + rootId + '/chat.jsonl')?.toString()).toContain('private prompt')
    }
    const partial = await unzip(await buildConversationExport(rootId, [chat], store, 'deliverables', selection.slice(1, 2)))
    expect([...partial.keys()]).toEqual(['conversations/' + rootId + '/attachments/1-报告.txt', 'manifest.json'])
    expect(partial.get('manifest.json')!.toString()).not.toContain('结果.csv')
    await expect(buildConversationExport(rootId, [chat], store, 'deliverables', ['0'.repeat(64)])).rejects.toThrow()
  })
  it('checks the name, owner, byte count and content hash of phone uploads in each scope', async () => {
    root = mkdtempSync(path.join(tmpdir(), 'curia-uploads-'))
    const workspace = path.join(root, 'project'), directory = path.join(root, 'attachments')
    mkdirSync(workspace); mkdirSync(directory)
    const store = new AttachmentStore(directory)
    const name = '原始.csv', bytes = Buffer.from('sku,qty\na,2')
    const own = await store.putFile(rootId, name, bytes)
    const other = await store.putFile(childId, name, bytes)
    const conversation = (file: typeof own, uploaded = { name, size: bytes.length }) => record(rootId, workspace, [{
      kind: 'user', stageId, id: 'u:1', at: 1, revision: 0, text: name, images: [],
      references: [{ start: 0, end: name.length, target: { kind: 'file', path: file.path, relative: null, uploaded } }]
    }])
    const selected = async (chat: ExportConversationRecord, scope: 'branch' | 'deliverables' | 'full' = 'deliverables') => {
      const files = conversationExportList([chat])
      return unzip(await buildConversationExport(rootId, [chat], store, scope, files.map((file) => file.key)))
    }
    for (const scope of ['full', 'branch', 'deliverables'] as const) {
      const zip = await selected(conversation(own), scope)
      expect([...zip.values()].some((value) => value.equals(bytes))).toBe(true)
    }
    for (const chat of [conversation(other), conversation(own, { name: 'other', size: bytes.length }), conversation(own, { name, size: 1 })]) {
      expect([...(await selected(chat)).keys()]).toEqual(['manifest.json'])
    }
    writeFileSync(own.path, Buffer.alloc(bytes.length))
    expect((await selected(conversation(own))).get('manifest.json')?.toString()).toContain('changed')
  })

  function owner() {
    let close = () => {}
    return { onClose: (listener: () => void) => { close = listener; return () => { close = () => {} } }, close: () => close() }
  }
  it('drops failed exports and never publishes a ZIP completed after disconnect', async () => {
    const client = owner()
    const transfers = new ConversationExportTransfers((name) => zipConversationEntries([{ name, data: Buffer.from(name) }]))
    await expect(transfers.begin(client, '../bad')).rejects.toThrow('conversation-export-invalid')
    const pending = transfers.begin(client, rootId)
    client.close()
    const next = transfers.begin(client, childId)
    await expect(pending).rejects.toThrow('conversation-export-expired')
    const { transferId, size } = await next
    const entries = await unzip(transfers.read(client, transferId, 0, size))
    expect([...entries.keys()]).toEqual([childId])
    transfers.finish(client, transferId)
  })
  it('owns transfers by connection and releases them at finish/disconnect', async () => {
    const a = owner(), b = owner()
    const transfers = new ConversationExportTransfers(async () => Buffer.from('abcdef'))
    const { transferId } = await transfers.begin(a, rootId)
    expect(transfers.read(a, transferId, 1, 2).toString()).toBe('bc')
    expect(() => transfers.read(b, transferId, 1, 2)).toThrow()
    await expect(transfers.begin(a, rootId)).rejects.toThrow()
    transfers.finish(b, transferId)
    expect(transfers.read(a, transferId, 0, 1).toString()).toBe('a')
    transfers.finish(a, transferId)
    expect(() => transfers.read(a, transferId, 0, 1)).toThrow()
    const next = await transfers.begin(a, rootId)
    a.close()
    expect(() => transfers.read(a, next.transferId, 0, 1)).toThrow()
  })
})
