// Modified for Curia; see MODIFICATIONS.md.
import { beforeEach, describe, expect, it } from 'vitest'
import { ChangeSet } from '@codemirror/state'
import { createRpcClient, type RpcConnection } from '@antumi/protocol'
import { placeTargets, writeMentionedText } from './chat-mentions'
import { expandedPastes, hasHeldPastes, holdPaste, keepHeldPastes, lostPastes, mapPasteRange, pastedLines, releaseHeldPastes, temporaryPasteTexts, watchTemporaryPastes } from './composer-files'
import { EMPTY_DRAFT, saveComposerDraft } from './composer-drafts'
import { useCore } from './core-store'

const CONVERSATION = '0b5c3a1e-7f2d-4c8e-9a61-2d4f8e7c1b30'

// A core that answers an upload, keeping its text at a path named for the conversation, or fails it.
function connect(commit: 'keep' | 'fail' | 'unresolved') {
  const methods: string[] = []
  const client = createRpcClient((frame) => {
    const { id, method, params } = JSON.parse(frame)
    methods.push(method)
    const reply = method === 'attachments.begin' ? { result: { uploadId: 'u1' } }
      : method === 'attachments.append' ? { result: { ok: true } }
        : commit === 'unresolved' ? { result: { path: 'antumi-held-paste:unresolved' } }
        : commit === 'keep' ? { result: { path: `/core/pasted/${params.conversationId}/pasted-1.txt` } }
          : { error: { code: -32000, message: 'disk full' } }
    queueMicrotask(() => client.receive(JSON.stringify({ jsonrpc: '2.0', id, ...reply })))
  })
  const rpc: RpcConnection = { ...client, features: ['pasted-text'], close() {}, closed: new Promise(() => {}) }
  useCore.setState({ rpc, connection: 'connected' })
  return methods
}

beforeEach(() => useCore.setState(useCore.getInitialState(), true))

describe('pastedLines', () => {
  it('counts lines however they end, a last line break adding none', () => {
    expect(pastedLines('one')).toBe(1)
    expect(pastedLines('one\ntwo\n')).toBe(2)
    expect(pastedLines('one\r\ntwo\r\nthree')).toBe(3)
    expect(pastedLines('one\n\n')).toBe(2)
  })
})

describe('an upload in progress', () => {
  it('follows changes before the original selection and ignores unrelated typing after it', () => {
    const changes = ChangeSet.of([{ from: 1, insert: 'new' }, { from: 8, insert: '!' }], 9)
    expect(mapPasteRange({ from: 3, to: 7 }, changes)).toEqual({ from: 6, to: 10 })
  })

  it('never overwrites text typed in place of the old selection', () => {
    const changes = ChangeSet.of({ from: 3, to: 7, insert: 'replacement' }, 9)
    expect(mapPasteRange({ from: 3, to: 7 }, changes)).toEqual({ from: 3, to: 3 })
    expect(mapPasteRange({ from: 3, to: 3 }, ChangeSet.of({ from: 3, insert: 'later' }, 6))).toEqual({ from: 3, to: 3 })
  })
})

describe("a draft's long paste", () => {
  const long = 'line\n'.repeat(1000)

  it('guards only unsent long pastes still referenced by drafts, even when switching views', () => {
    const changes: boolean[] = []
    const stop = watchTemporaryPastes((present) => changes.push(present))
    const draft = { ...placeTargets(EMPTY_DRAFT, 0, 0, [holdPaste(long), holdPaste('second')]).value, images: [] }
    try {
      expect(temporaryPasteTexts(draft)).toEqual([long, 'second'])
      expect(draft.text).not.toContain(long)
      saveComposerDraft(null, draft)
      saveComposerDraft('handoff', draft)
      saveComposerDraft(null, EMPTY_DRAFT)
      expect(changes).toEqual([false, true])
      saveComposerDraft('handoff', EMPTY_DRAFT)
      releaseHeldPastes(draft)
      expect(temporaryPasteTexts(draft)).toEqual([])
      saveComposerDraft(null, draft)
      expect(lostPastes(draft)).toBe(true)
      expect(changes).toEqual([false, true, false])
    } finally {
      stop()
      saveComposerDraft(null, EMPTY_DRAFT)
      saveComposerDraft('handoff', EMPTY_DRAFT)
      releaseHeldPastes(draft)
    }
  })

  it('is held until the conversation is made, then kept for it where its mention was', async () => {
    const methods = connect('keep')
    const draft = placeTargets({ text: '看看 再说', mentions: [] }, 3, 3, [holdPaste(long)]).value
    expect(lostPastes(draft)).toBe(false)
    const kept = await keepHeldPastes(CONVERSATION, draft)
    if (!kept) throw new Error('the paste should still be in memory')
    expect(methods).toEqual(['attachments.begin', 'attachments.append', 'attachments.commitText'])
    expect(kept.text).toBe(draft.text)
    expect(kept.mentions).toEqual([{ ...draft.mentions[0], target: { kind: 'file', path: `/core/pasted/${CONVERSATION}/pasted-1.txt`, relative: null, pasted: { lines: 1000 } } }])
  })

  it('goes in as the text it was when core cannot keep it', async () => {
    connect('fail')
    const draft = placeTargets({ text: '看看', mentions: [] }, 2, 2, [holdPaste(long)]).value
    const kept = await keepHeldPastes(CONVERSATION, draft)
    expect(kept).toEqual({ text: `看看 ${long} `, mentions: [] })
    expect(useCore.getState().error).not.toBeNull()
  })

  it('uploads each distinct paste only once, including repeated command arguments', async () => {
    const methods = connect('keep')
    const paste = holdPaste(long)
    const original = placeTargets({ text: '', mentions: [] }, 0, 0, [paste, paste]).value
    const written = writeMentionedText(original, 'codex')
    const repeated = expandedPastes(`Check ${written.text} and ${written.text}`, original)
    expect(repeated.text).not.toContain('antumi-held-paste:')
    expect(repeated.mentions).toHaveLength(4)
    const kept = await keepHeldPastes(CONVERSATION, repeated)
    if (!kept) throw new Error('the paste should still be in memory')
    expect(hasHeldPastes(kept)).toBe(false)
    expect(kept.mentions).toHaveLength(4)
    expect(writeMentionedText(kept, 'codex').text.match(/pasted-1\.txt/g)).toHaveLength(4)
    expect(methods).toEqual(['attachments.begin', 'attachments.append', 'attachments.commitText'])
    // Sending a copy must leave the unsent original usable.
    saveComposerDraft(null, { ...original, images: [] })
    releaseHeldPastes(repeated)
    expect(lostPastes(original)).toBe(false)
    saveComposerDraft(null, EMPTY_DRAFT)
    releaseHeldPastes(original)
    expect(lostPastes(original)).toBe(true)
  })

  it('restores every occurrence on upload failure without leaking a placeholder', async () => {
    const methods = connect('fail')
    const paste = holdPaste(long)
    const original = placeTargets({ text: '', mentions: [] }, 0, 0, [paste, paste]).value
    expect(await keepHeldPastes(CONVERSATION, original)).toEqual({ text: `${long} ${long} `, mentions: [] })
    expect(methods.filter((method) => method === 'attachments.commitText')).toHaveLength(1)
  })

  it('is caught as lost once the app reopened without it', async () => {
    const methods = connect('keep')
    const lost = { text: 'x', mentions: [{ start: 0, end: 1, target: { kind: 'file' as const, path: 'antumi-held-paste:gone', relative: null, pasted: { lines: 3 } } }] }
    expect(lostPastes(lost)).toBe(true)
    expect(await keepHeldPastes(CONVERSATION, lost)).toBeNull()
    expect(methods).toEqual([])
  })

  it('blocks an unresolved upload result and keeps the original available to retry', async () => {
    connect('unresolved')
    const draft = placeTargets({ text: '', mentions: [] }, 0, 0, [holdPaste(long)]).value
    expect(await keepHeldPastes(CONVERSATION, draft)).toBeNull()
    expect(lostPastes(draft)).toBe(false)
    connect('keep')
    expect(await keepHeldPastes(CONVERSATION, draft)).not.toBeNull()
  })
})
