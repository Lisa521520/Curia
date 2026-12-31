import { afterEach, expect, it, vi } from 'vitest'
import { createRpcClient, MAX_CHAT_IMAGES, type ChatReference, type RpcConnection } from '@antumi/protocol'
import { composerDraft, EMPTY_DRAFT, queueEditsOf, saveComposerDraft } from './composer-drafts'
import { composeMessage } from './chat-quotes'
import { editInComposer, takeComposerInsertions } from './composer-insertions'
import { useCore } from './core-store'
import { beginQueuedEdit, recoverQueuedEdit } from './queued-message-edits'
import { editMessage, endMessageEdit } from './message-edits'

const id = 'chat-with-draft'
const image = (n: number) => ({ id: n.toString(16).padStart(64, '0') + '.png', width: 2, height: 2 })

// Restoring the same message by clicking its button again must not add a second copy: the button
// stays after the first press, so two independent clicks are indistinguishable from a double click.
function storage(): void {
  const saved = new Map<string, string>()
  vi.stubGlobal('localStorage', { setItem: (key: string, value: string) => saved.set(key, value) })
}

const fileReference = (start: number): ChatReference => ({ start, end: start + 4, target: { kind: 'file', path: '/work/a.ts', relative: 'a.ts' } })

afterEach(() => {
  takeComposerInsertions(id)
  useCore.setState({ rpc: null, error: null })
  vi.unstubAllGlobals()
})

it('restores a history message once when its edit button is pressed twice', () => {
  storage()
  const chat = 'restore-history-once'
  const body = 'a.ts 原文'
  const quote = { source: 'item:s/r1', text: '原话', note: '为什么？' }
  const text = composeMessage([quote], body)
  const references = [fileReference(text.lastIndexOf(body))]
  saveComposerDraft(chat, { text: '手写草稿', images: [], mentions: [] })
  const message = { id: 'u:restore-1', text, images: [image(3)], references }

  expect(editInComposer(chat, message)).toBe(true)
  expect(takeComposerInsertions(chat)).toHaveLength(1)
  const first = composerDraft(chat)
  const quoteIds = first.quotes?.map((each) => each.id) ?? []
  expect(first.text).toBe(`手写草稿\n\n${body}`)
  expect(first.mentions).toEqual([{ start: '手写草稿'.length + 2, end: '手写草稿'.length + 6, target: references[0]?.target }])
  expect(first.images).toEqual([image(3)])
  expect(first.quotes).toMatchObject([quote])
  expect(quoteIds).toEqual([expect.any(String)])

  expect(editInComposer(chat, message)).toBe(true)
  expect(takeComposerInsertions(chat)).toEqual([])
  expect(composerDraft(chat)).toEqual(first)
  expect(composerDraft(chat).quotes?.map((each) => each.id)).toEqual(quoteIds)
  saveComposerDraft(chat, EMPTY_DRAFT)
})

it('restores messages from different sources separately, including a ref-named delivery', () => {
  storage()
  const chat = 'restore-two-sources'
  saveComposerDraft(chat, { text: '手写', images: [], mentions: [] })
  const one = { id: 'u:one', text: '同一句', images: [] }
  const two = { id: 'u:two', text: '同一句', images: [] }
  expect(editInComposer(chat, one)).toBe(true)
  expect(editInComposer(chat, two)).toBe(true)
  expect(editInComposer(chat, one)).toBe(true)
  expect(takeComposerInsertions(chat)).toHaveLength(2)
  expect(composerDraft(chat).text).toBe('手写\n\n同一句\n\n同一句')

  const ref = '55555555-5555-4555-8555-555555555555'
  const delivery = { ref, text: '失败输入', images: [] }
  expect(editInComposer(chat, delivery)).toBe(true)
  expect(editInComposer(chat, delivery)).toBe(true)
  expect(editInComposer(chat, delivery)).toBe(true)
  expect(takeComposerInsertions(chat)).toHaveLength(1)
  expect(composerDraft(chat).text).toBe('手写\n\n同一句\n\n同一句\n\n失败输入')
  saveComposerDraft(chat, EMPTY_DRAFT)
})

it('allows restoring the same message again after the draft is cleared or its text removed', () => {
  storage()
  const chat = 'restore-again'
  const body = 'a.ts 原文'
  const quote = { source: null, text: '原话', note: '' }
  const text = composeMessage([quote], body)
  const references = [fileReference(text.lastIndexOf(body))]
  const message = { id: 'u:again', text, images: [image(9)], references }

  expect(editInComposer(chat, message)).toBe(true)
  expect(takeComposerInsertions(chat)).toHaveLength(1)
  const once = composerDraft(chat)
  expect(once.text).toBe(body)
  expect(editInComposer(chat, message)).toBe(true)
  expect(composerDraft(chat)).toEqual(once)

  // Sending clears the draft; the message can then be restored again from its button.
  saveComposerDraft(chat, EMPTY_DRAFT)
  expect(editInComposer(chat, message)).toBe(true)
  expect(takeComposerInsertions(chat)).toHaveLength(1)
  const again = composerDraft(chat)
  expect(again.text).toBe(body)
  expect(again.mentions).toEqual([{ start: 0, end: 4, target: references[0]?.target }])
  expect(again.images).toEqual([image(9)])
  expect(again.quotes).toMatchObject([quote])

  // Removing the restored text lets it return; the quote and image left in the draft stay single.
  saveComposerDraft(chat, { ...again, text: '另写的', mentions: [] })
  expect(editInComposer(chat, message)).toBe(true)
  expect(takeComposerInsertions(chat)).toHaveLength(1)
  const partial = composerDraft(chat)
  expect(partial.text).toBe(`另写的\n\n${body}`)
  expect(partial.mentions).toEqual([{ start: '另写的'.length + 2, end: '另写的'.length + 6, target: references[0]?.target }])
  expect(partial.images).toEqual([image(9)])
  expect(partial.quotes).toHaveLength(1)
  expect(partial.quotes?.[0]?.id).toBe(again.quotes?.[0]?.id)
  saveComposerDraft(chat, EMPTY_DRAFT)
})

it('restores a newer revision of a message whose text changed under the same id', () => {
  storage()
  const chat = 'restore-revision'
  const first = { id: 'u:edited', text: '旧文本', images: [] }
  const next = { id: 'u:edited', text: '新文本', images: [] }
  expect(editInComposer(chat, first)).toBe(true)
  expect(editInComposer(chat, first)).toBe(true)
  expect(composerDraft(chat).text).toBe('旧文本')
  expect(editInComposer(chat, next)).toBe(true)
  expect(composerDraft(chat).text).toBe('旧文本\n\n新文本')
  expect(editInComposer(chat, next)).toBe(true)
  expect(composerDraft(chat).text).toBe('旧文本\n\n新文本')
  saveComposerDraft(chat, EMPTY_DRAFT)
})

it('keeps the restored-source record across a reload while the draft still holds it', async () => {
  const saved = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => { saved.set(key, value) }
  })
  vi.resetModules()
  const drafts = await import('./composer-drafts')
  const insertions = await import('./composer-insertions')
  const chat = 'restore-reload'
  const message = { id: 'u:reload', text: '原文', images: [] }
  drafts.saveComposerDraft(chat, { text: '手写', images: [], mentions: [] })
  expect(insertions.editInComposer(chat, message)).toBe(true)
  const once = drafts.composerDraft(chat)
  expect(once.text).toBe('手写\n\n原文')

  // A reload builds fresh modules from the stored draft and restored-source record.
  vi.resetModules()
  const reloadedDrafts = await import('./composer-drafts')
  const reloadedInsertions = await import('./composer-insertions')
  expect(reloadedDrafts.composerDraft(chat).text).toBe('手写\n\n原文')
  expect(reloadedInsertions.editInComposer(chat, message)).toBe(true)
  expect(reloadedDrafts.composerDraft(chat)).toEqual(once)

  // Once the draft is cleared, the same message restores again after the reload too.
  reloadedDrafts.saveComposerDraft(chat, reloadedDrafts.EMPTY_DRAFT)
  expect(reloadedInsertions.editInComposer(chat, message)).toBe(true)
  expect(reloadedDrafts.composerDraft(chat).text).toBe('原文')
  reloadedDrafts.saveComposerDraft(chat, reloadedDrafts.EMPTY_DRAFT)
})

it('keeps image dedupe and the image limit on repeated restores', () => {
  storage()
  const chat = 'restore-images'
  const draftImages = Array.from({ length: MAX_CHAT_IMAGES - 1 }, (_, i) => image(i))
  saveComposerDraft(chat, { text: '带图草稿', images: draftImages, mentions: [] })
  const message = { id: 'u:image', text: '图片说明', images: [image(MAX_CHAT_IMAGES - 1)] }
  expect(editInComposer(chat, message)).toBe(true)
  expect(editInComposer(chat, message)).toBe(true)
  expect(composerDraft(chat).images).toEqual([...draftImages, image(MAX_CHAT_IMAGES - 1)])
  expect(composerDraft(chat).text).toBe('带图草稿\n\n图片说明')

  // A new image from another message still respects the limit.
  expect(editInComposer(chat, { id: 'u:other-image', text: '再一张', images: [image(MAX_CHAT_IMAGES + 5)] })).toBe(false)
  expect(composerDraft(chat).text).toBe('带图草稿\n\n图片说明')
  saveComposerDraft(chat, EMPTY_DRAFT)
})

it('keeps a full draft and refuses to consume an edit carrying another image and reference', () => {
  vi.stubGlobal('localStorage', { setItem: vi.fn() })
  const draft = { text: 'existing draft', images: Array.from({ length: MAX_CHAT_IMAGES }, (_, i) => image(i)), mentions: [] }
  saveComposerDraft(id, draft)
  const incoming = { text: 'a.ts', images: [image(MAX_CHAT_IMAGES)], references: [{ start: 0, end: 4, target: { kind: 'file' as const, path: '/work/a.ts', relative: 'a.ts' } }] }
  expect(editInComposer(id, incoming)).toBe(false)
  expect(composerDraft(id)).toMatchObject(draft)
  expect(takeComposerInsertions(id)).toEqual([])
})

it('keeps the withdrawal pending when in-place editing begins before its reply', async () => {
  vi.stubGlobal('localStorage', { setItem: vi.fn() })
  const id = '8c17166a-1d32-4008-91d4-cbb3f4d09b87'
  const stageId = '8c17166a-1d32-4008-91d4-cbb3f4d09b88'
  const entry = { ref: 'queued-pending', text: 'queued message', images: [image(16)], held: false }
  const pending = Promise.withResolvers<() => void>()
  let withdrawals = 0
  const client = createRpcClient((raw) => {
    const request = JSON.parse(raw)
    const reply = (result: unknown) => client.receive(JSON.stringify({ jsonrpc: '2.0', id: request.id, result }))
    if (request.method === 'conversations.rewindCheck') reply({ inPlace: true, reason: null, files: false, preview: null })
    else if (++withdrawals === 1) pending.resolve(() => reply({ ok: true }))
    else reply({ ok: true })
  })
  const rpc: RpcConnection = { ...client, features: ['chat-queue-edit-receipt'], close() {}, closed: Promise.resolve() }
  useCore.setState({ rpc })
  const recovery = beginQueuedEdit(id, entry)
  await editMessage(id, { kind: 'user', stageId, id: 'previous', text: 'history', images: [], at: 1, revision: 1 })
  const reply = await pending.promise
  reply()
  try {
    expect(await recovery).toBe(false)
    expect(queueEditsOf(id)).toEqual([entry])
    expect(takeComposerInsertions(id)).toEqual([])
  } finally {
    endMessageEdit(id)
  }
  expect(await recoverQueuedEdit(id, entry.ref)).toBe(true)
  expect(await recoverQueuedEdit(id, entry.ref)).toBe(false)
  expect(composerDraft(id)).toMatchObject({ text: entry.text, images: entry.images })
  expect(takeComposerInsertions(id)).toHaveLength(1)
  expect(withdrawals).toBe(2)
})

it.each([false, true])('recovers an edit after the reply is lost, dispatched=%s', async (dispatched) => {
  const saved = new Map<string, string>()
  vi.stubGlobal('localStorage', { setItem: (key: string, value: string) => saved.set(key, value) })
  const id = '8c17166a-1d32-4008-91d4-cbb3f4d09b86'
  const ref = dispatched ? 'dispatched' : 'withdrawn'
  const entry = { ref, text: 'a.ts', images: [image(16)], held: false, references: [{ start: 0, end: 4, target: { kind: 'file' as const, path: '/work/a.ts', relative: 'a.ts' } }] }
  saveComposerDraft(id, { text: 'old draft', images: [image(2)], mentions: [] })
  let calls = 0
  const client = createRpcClient((raw) => {
    const frame = JSON.parse(raw)
    calls++
    expect(frame).toMatchObject({ method: 'conversations.cancelQueued', params: { id, ref, requireQueued: true } })
    expect(JSON.parse(saved.get('antumi.composer-drafts') ?? '{}')[`conversation:${id}`].queueEdits).toEqual([entry])
    if (calls === 1) client.failAll(new Error('connection closed'))
    else if (dispatched) client.receive(JSON.stringify({ jsonrpc: '2.0', id: frame.id, error: { code: -32000, message: 'dispatched', data: { reason: 'chat-nothing-queued' } } }))
    else client.receive(JSON.stringify({ jsonrpc: '2.0', id: frame.id, result: { ok: true } }))
  })
  const rpc: RpcConnection = { ...client, features: ['chat-queue-edit-receipt'], close() {}, closed: Promise.resolve() }
  useCore.setState({ rpc })
  expect(await beginQueuedEdit(id, entry)).toBe(false)
  expect(queueEditsOf(id)).toEqual([entry])
  expect(await recoverQueuedEdit(id, ref)).toBe(!dispatched)
  expect(await recoverQueuedEdit(id, ref)).toBe(false)
  expect(queueEditsOf(id)).toEqual([])
  expect(calls).toBe(2)
  if (dispatched) expect(composerDraft(id)).toMatchObject({ text: 'old draft', images: [image(2)], mentions: [] })
  else expect(composerDraft(id)).toMatchObject({ text: 'old draft\n\na.ts', images: [image(2), image(16)], mentions: [{ start: 11, end: 15, target: entry.references[0]?.target }] })
  expect(takeComposerInsertions(id)).toHaveLength(dispatched ? 0 : 1)
})
