import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { z } from 'zod'
import { createRpcClient, type ChatItem, type RpcConnection } from '@antumi/protocol'
import { useCore } from './core-store'
import { prependChatPage, useChat } from './chat-state'
import { holdChat } from './chat-watch'

type Page = { items: ChatItem[]; before: string | null }

// A core connection whose watch answers the test sends when it wants, so a reconnect can be observed
// while the old and the new page are each still out.
function fakeRpc() {
  const calls: string[] = []
  const watches: { id: number; conversationId: string }[] = []
  const client = createRpcClient((frame) => {
    const request = z.object({
      id: z.number(),
      method: z.string(),
      params: z.object({ id: z.string() }).optional()
    }).parse(JSON.parse(frame))
    calls.push(request.method)
    if (request.method === 'conversations.watchChat') {
      watches.push({ id: request.id, conversationId: request.params?.id ?? '' })
      return
    }
    queueMicrotask(() => client.receive(JSON.stringify({ jsonrpc: '2.0', id: request.id, result: { ok: true } })))
  })
  const answer = (at: number, page: Page) => {
    const watch = watches[at]
    if (!watch) throw new Error(`no watch request at ${at}`)
    client.receive(JSON.stringify({ jsonrpc: '2.0', id: watch.id, result: page }))
  }
  const connection: RpcConnection = { ...client, features: [], close() {}, closed: Promise.resolve() }
  return { calls, watches, answer, connection }
}

const settled = () => new Promise((resolve) => setTimeout(resolve, 0))
const message = (id: string, text: string, stageId = 'first'): ChatItem => ({ kind: 'user', id, stageId, revision: 0, at: 1, text, images: [] })

// A hold made by a test is released after it, whether or not the test reached its own release.
const releases: (() => void)[] = []
function hold(id: string): () => void {
  const release = holdChat(id)
  releases.push(release)
  return release
}

beforeEach(() => {
  useCore.setState({ rpc: null })
  useChat.setState({}, true)
})

afterEach(() => {
  for (const release of releases.splice(0)) release()
  useCore.setState({ rpc: null })
  useChat.setState({}, true)
})

describe('holding a chat', () => {
  it('watches it once for every holder, and lets go only when the last one does', async () => {
    const rpc = fakeRpc()
    useCore.setState({ rpc: rpc.connection })
    const first = hold('c1')
    const second = hold('c1')
    expect(rpc.watches).toHaveLength(1)
    expect(rpc.watches[0]?.conversationId).toBe('c1')
    rpc.answer(0, { items: [message('a', 'hello')], before: 'older' })
    await settled()
    expect(rpc.calls).toEqual(['conversations.watchChat'])
    expect(useChat.getState().c1).toEqual({ items: [message('a', 'hello')], before: 'older' })
    first()
    first()
    expect(rpc.calls).toEqual(['conversations.watchChat'])
    expect(useChat.getState().c1).toBeDefined()
    second()
    await settled()
    expect(rpc.calls).toEqual(['conversations.watchChat', 'conversations.unwatchChat'])
    expect(useChat.getState().c1).toBeUndefined()
  })

  it('keeps the page for a holder that came while the first fetch was out, though the first let go', async () => {
    const rpc = fakeRpc()
    useCore.setState({ rpc: rpc.connection })
    const first = hold('c2')
    const second = hold('c2')
    first()
    rpc.answer(0, { items: [message('a', 'kept')], before: null })
    await settled()
    expect(rpc.calls).toEqual(['conversations.watchChat'])
    expect(useChat.getState().c2).toEqual({ items: [message('a', 'kept')], before: null })
    second()
    await settled()
    expect(useChat.getState().c2).toBeUndefined()
  })

  it('keeps the loaded page while a reconnected core answers, then merges its page', async () => {
    const before = fakeRpc()
    const after = fakeRpc()
    useCore.setState({ rpc: before.connection })
    hold('c3')
    before.answer(0, { items: [message('a', 'first'), message('b', 'second')], before: 'older' })
    await settled()
    const loaded = useChat.getState().c3

    useCore.setState({ rpc: after.connection })
    expect(useChat.getState().c3).toBe(loaded)
    expect(before.calls).toEqual(['conversations.watchChat', 'conversations.unwatchChat'])
    expect(after.calls).toEqual(['conversations.watchChat'])
    expect(after.watches.map((watch) => watch.conversationId)).toEqual(['c3'])

    after.answer(0, { items: [message('a', 'first'), message('b', 'second, revised'), message('c', 'third')], before: 'older' })
    await settled()
    expect(useChat.getState().c3).toEqual({
      items: [message('a', 'first'), message('b', 'second, revised'), message('c', 'third')],
      before: 'older'
    })
  })

  it('keeps older pages already loaded when the reconnected core sends only its latest page', async () => {
    const before = fakeRpc()
    const after = fakeRpc()
    useCore.setState({ rpc: before.connection })
    hold('c4')
    before.answer(0, { items: [message('recent', 'newest', 's3')], before: 's2' })
    await settled()
    prependChatPage('c4', { items: [message('old', 'older page', 's1')], before: 's0' })
    expect(useChat.getState().c4).toEqual({
      items: [message('old', 'older page', 's1'), message('recent', 'newest', 's3')],
      before: 's0'
    })

    useCore.setState({ rpc: after.connection })
    after.answer(0, { items: [message('recent', 'newest', 's3'), message('later', 'next', 's4')], before: 's2' })
    await settled()
    expect(useChat.getState().c4).toEqual({
      items: [message('old', 'older page', 's1'), message('recent', 'newest', 's3'), message('later', 'next', 's4')],
      before: 's0'
    })
  })

  it('does not show a replaced connection\'s page while the new watch is out', async () => {
    const before = fakeRpc()
    const after = fakeRpc()
    useCore.setState({ rpc: before.connection })
    hold('c5')
    useCore.setState({ rpc: after.connection })
    before.answer(0, { items: [message('stale', 'from the old core')], before: null })
    await settled()
    expect(useChat.getState().c5).toBeUndefined()
    after.answer(0, { items: [message('fresh', 'from the new core')], before: null })
    await settled()
    expect(useChat.getState().c5).toEqual({ items: [message('fresh', 'from the new core')], before: null })
  })

  it('ignores a late page from the connection that was replaced', async () => {
    const before = fakeRpc()
    const after = fakeRpc()
    useCore.setState({ rpc: before.connection })
    hold('c6')
    useCore.setState({ rpc: after.connection })
    after.answer(0, { items: [message('fresh', 'from the new core')], before: null })
    await settled()
    expect(useChat.getState().c6).toEqual({ items: [message('fresh', 'from the new core')], before: null })
    before.answer(0, { items: [message('stale', 'from the old core')], before: null })
    await settled()
    expect(useChat.getState().c6).toEqual({ items: [message('fresh', 'from the new core')], before: null })
  })

  it('keeps the loaded page across a disconnect and drops it only when the view lets go', async () => {
    const before = fakeRpc()
    const after = fakeRpc()
    useCore.setState({ rpc: before.connection })
    const release = hold('c7')
    before.answer(0, { items: [message('a', 'loaded')], before: null })
    await settled()
    const loaded = useChat.getState().c7

    useCore.setState({ rpc: null })
    expect(useChat.getState().c7).toBe(loaded)
    expect(before.calls).toEqual(['conversations.watchChat', 'conversations.unwatchChat'])

    useCore.setState({ rpc: after.connection })
    expect(useChat.getState().c7).toBe(loaded)
    expect(after.calls).toEqual(['conversations.watchChat'])
    after.answer(0, { items: [message('a', 'loaded'), message('b', 'arrived while away')], before: null })
    await settled()
    expect(useChat.getState().c7).toEqual({ items: [message('a', 'loaded'), message('b', 'arrived while away')], before: null })

    release()
    await settled()
    expect(useChat.getState().c7).toBeUndefined()
    expect(after.calls).toEqual(['conversations.watchChat', 'conversations.unwatchChat'])
  })

  it('starts a different chat fresh after the previous view lets go', async () => {
    const rpc = fakeRpc()
    useCore.setState({ rpc: rpc.connection })
    const first = hold('c8')
    rpc.answer(0, { items: [message('a', 'first chat')], before: null })
    await settled()
    first()
    const second = hold('c9')
    expect(useChat.getState().c8).toBeUndefined()
    expect(useChat.getState().c9).toBeUndefined()
    expect(rpc.calls).toEqual(['conversations.watchChat', 'conversations.unwatchChat', 'conversations.watchChat'])
    rpc.answer(1, { items: [message('b', 'second chat')], before: null })
    await settled()
    expect(useChat.getState().c9).toEqual({ items: [message('b', 'second chat')], before: null })
    second()
  })

  it('starts watching once core connects for a chat held while disconnected', async () => {
    const rpc = fakeRpc()
    hold('c10')
    expect(rpc.calls).toEqual([])
    expect(useChat.getState().c10).toBeUndefined()
    useCore.setState({ rpc: rpc.connection })
    expect(rpc.calls).toEqual(['conversations.watchChat'])
    rpc.answer(0, { items: [message('a', 'loaded')], before: null })
    await settled()
    expect(useChat.getState().c10).toEqual({ items: [message('a', 'loaded')], before: null })
  })

  it('keeps the page for the other holder when one lets go after a reconnect', async () => {
    const before = fakeRpc()
    const after = fakeRpc()
    useCore.setState({ rpc: before.connection })
    const first = hold('c12')
    const second = hold('c12')
    before.answer(0, { items: [message('a', 'loaded')], before: null })
    await settled()
    useCore.setState({ rpc: after.connection })
    after.answer(0, { items: [message('a', 'loaded')], before: null })
    await settled()
    first()
    expect(useChat.getState().c12).toEqual({ items: [message('a', 'loaded')], before: null })
    expect(after.calls).toEqual(['conversations.watchChat'])
    second()
    await settled()
    expect(useChat.getState().c12).toBeUndefined()
    expect(after.calls).toEqual(['conversations.watchChat', 'conversations.unwatchChat'])
  })

  it('adopts the fresh page when the held page had no items', async () => {
    const before = fakeRpc()
    const after = fakeRpc()
    useCore.setState({ rpc: before.connection })
    hold('c11')
    before.answer(0, { items: [], before: null })
    await settled()
    expect(useChat.getState().c11).toEqual({ items: [], before: null })
    useCore.setState({ rpc: after.connection })
    after.answer(0, { items: [message('a', 'new')], before: 'older' })
    await settled()
    expect(useChat.getState().c11).toEqual({ items: [message('a', 'new')], before: 'older' })
  })
})
