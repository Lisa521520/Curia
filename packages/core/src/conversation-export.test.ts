import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fromBuffer } from 'yauzl'
import { afterEach, describe, expect, it } from 'vitest'
import { AttachmentStore } from './attachment-store'
import { pngBytes } from './image-fixtures'
import { buildConversationExport, ConversationExportTransfers, zipConversationEntries, type ExportConversationRecord } from './conversation-export'
import type { ChatItem, ChatReference } from '@antumi/protocol'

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
    const entries = await unzip(zipConversationEntries([{ name: 'folder/结果.txt', data }, { name: 'empty', data: Buffer.alloc(0) }]))
    expect(entries.get('folder/结果.txt')).toEqual(data)
    expect(entries.get('empty')).toEqual(Buffer.alloc(0))
    expect(() => zipConversationEntries([{ name: '../bad', data }])).toThrow()
  })
  it('includes complete supplied records and user images, scopes file reads, and records omissions', async () => {
    root = mkdtempSync(path.join(tmpdir(), 'antumi-export-'))
    const workspace = path.join(root, 'workspace')
    const attachments = path.join(root, 'attachments')
    mkdirSync(workspace); mkdirSync(attachments)
    const input = path.join(workspace, '采购.csv')
    const outside = path.join(root, 'unrelated.txt')
    const link = path.join(workspace, 'link.txt')
    writeFileSync(input, 'item,amount\nbooks,1')
    writeFileSync(outside, 'outside content')
    symlinkSync(outside, link)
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
  it('owns transfers by connection and releases them at finish/disconnect', async () => {
    const owner = () => {
      let close = () => {}
      return { onClose: (listener: () => void) => { close = listener; return () => { close = () => {} } }, close: () => close() }
    }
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
