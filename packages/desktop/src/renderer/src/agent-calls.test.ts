import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { AgentCall, createRpcClient, type RpcConnection } from '@antumi/protocol'
import { agentCallsFeed } from './agent-calls'
import { useCore } from './core-store'

const call = AgentCall.parse({ result: null, error: null, delivered: false,
  id: '11111111-1111-4111-8111-111111111111', parentId: '22222222-2222-4222-8222-222222222222', conversationId: '33333333-3333-4333-8333-333333333333',
  profile: { id: '44444444-4444-4444-8444-444444444444', name: '审查员', agent: 'codex', archivedAt: null, createdAt: 0, updatedAt: 0 },
  instruction: 'Review', permissionMode: 'readOnly', readOnly: true, state: 'queued', createdAt: 15, updatedAt: 15
})
const parentId = call.parentId
const otherParentId = '55555555-5555-4555-8555-555555555555'
const otherCall = { ...call, id: '66666666-6666-4666-8666-666666666666', parentId: otherParentId, createdAt: 5, updatedAt: 5 }
const staleCall = { ...call, id: '88888888-8888-4888-8888-888888888888', createdAt: 5, updatedAt: 5 }
const freshCall = { ...call, id: '77777777-7777-4777-8777-777777777777', createdAt: 25, updatedAt: 25 }

const Request = z.object({ id: z.number(), method: z.string(), params: z.object({ id: z.string() }).optional() })

function connection(features = ['agent-profiles']) {
  const sent: Array<z.infer<typeof Request>> = []
  const client = createRpcClient((frame) => { sent.push(Request.parse(JSON.parse(frame))) })
  const rpc: RpcConnection = { ...client, features, close() {}, closed: new Promise(() => {}) }
  const request = (index: number) => {
    const found = sent[index]
    if (!found) throw new Error(`no request at ${index}`)
    return found
  }
  return {
    rpc, sent,
    reply: (index: number, result: unknown) => client.receive(JSON.stringify({ jsonrpc: '2.0', id: request(index).id, result })),
    fail: (index: number, message: string) => client.receive(JSON.stringify({ jsonrpc: '2.0', id: request(index).id, error: { code: -32000, message } })),
    notify: (next: AgentCall) => client.receive(JSON.stringify({ jsonrpc: '2.0', method: 'agentCalls.changed', params: { call: next } }))
  }
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

// A subscription made by a test is released after it, whether or not the test reached its own stop.
const releases: (() => void)[] = []
function subscribe(feed: ReturnType<typeof agentCallsFeed>) {
  const stop = feed.subscribe(() => {})
  releases.push(stop)
  return stop
}

beforeEach(() => {
  useCore.setState({ rpc: null })
})

afterEach(() => {
  for (const stop of releases.splice(0)) stop()
  useCore.setState({ rpc: null })
})

describe('delegation live feed', () => {
  it('shares chat and inspector subscriptions, buffers events during list loading and clears after the last reader', async () => {
    const { rpc, sent, reply, notify } = connection()
    useCore.setState({ rpc })
    const feed = agentCallsFeed(parentId)
    expect(agentCallsFeed(parentId)).toBe(feed)
    const changed = vi.fn()
    const stopChat = feed.subscribe(changed)
    releases.push(stopChat)
    const stopInspector = feed.subscribe(() => {})
    releases.push(stopInspector)
    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({ method: 'agentCalls.list', params: { id: parentId } })
    notify({ ...call, state: 'running' })
    reply(0, [call])
    await settle()
    expect(feed.getSnapshot().calls).toMatchObject([{ state: 'running' }])
    notify({ ...call, parentId: otherParentId, state: 'failed' })
    expect(feed.getSnapshot().calls?.[0]?.state).toBe('running')
    stopChat()
    notify({ ...call, state: 'completed', result: 'Ready' })
    expect(feed.getSnapshot().calls).toMatchObject([{ state: 'completed', result: 'Ready' }])
    stopInspector()
    expect(feed.getSnapshot().calls).toBeNull()
    notify({ ...call, state: 'cancelled' })
    expect(feed.getSnapshot().calls).toBeNull()
    expect(changed).toHaveBeenCalledTimes(2)
  })

  it('keeps loaded records through a disconnect and a new connection, then replaces them with the new list', async () => {
    const before = connection()
    useCore.setState({ rpc: before.rpc })
    const feed = agentCallsFeed(parentId)
    subscribe(feed)
    before.reply(0, [call, staleCall])
    await settle()
    expect(feed.getSnapshot().calls?.map((item) => item.id)).toEqual([call.id, staleCall.id])

    // The socket drops: the loaded records stay on screen.
    useCore.setState({ rpc: null })
    expect(feed.getSnapshot().calls?.map((item) => item.id)).toEqual([call.id, staleCall.id])

    // The next core connects: still retained while its list is out, and that list is asked for.
    const after = connection()
    useCore.setState({ rpc: after.rpc })
    expect(feed.getSnapshot().calls?.map((item) => item.id)).toEqual([call.id, staleCall.id])
    expect(after.sent).toHaveLength(1)
    expect(after.sent[0]).toMatchObject({ method: 'agentCalls.list', params: { id: parentId } })

    // An announcement made while the list is out is newer than the list and survives it.
    after.notify({ ...call, state: 'running' })
    expect(feed.getSnapshot().calls?.find((item) => item.id === call.id)?.state).toBe('running')
    after.reply(0, [call, freshCall])
    await settle()
    expect(feed.getSnapshot().calls?.map((item) => [item.id, item.state])).toEqual([[call.id, 'running'], [freshCall.id, 'queued']])
    expect(feed.getSnapshot().error).toBeNull()
  })

  it('ignores the replaced connection\'s late list reply and events', async () => {
    const before = connection()
    useCore.setState({ rpc: before.rpc })
    const feed = agentCallsFeed(parentId)
    subscribe(feed)
    const after = connection()
    useCore.setState({ rpc: after.rpc })
    expect(feed.getSnapshot().calls).toBeNull()
    after.reply(0, [{ ...call, state: 'completed' }])
    await settle()
    expect(feed.getSnapshot().calls?.map((item) => [item.id, item.state])).toEqual([[call.id, 'completed']])

    before.reply(0, [{ ...call, state: 'failed' }])
    before.notify({ ...call, state: 'cancelled' })
    await settle()
    expect(feed.getSnapshot().calls?.map((item) => [item.id, item.state])).toEqual([[call.id, 'completed']])
  })

  it('keeps loaded records when the new connection\'s list fails', async () => {
    const before = connection()
    useCore.setState({ rpc: before.rpc })
    const feed = agentCallsFeed(parentId)
    subscribe(feed)
    before.reply(0, [call])
    await settle()
    const after = connection()
    useCore.setState({ rpc: after.rpc })
    after.fail(0, 'list failed')
    await settle()
    expect(feed.getSnapshot().calls?.map((item) => item.id)).toEqual([call.id])
    expect(feed.getSnapshot().error).toContain('list failed')
  })

  it('shows nothing from a core without the feature and does not ask it', async () => {
    const before = connection()
    useCore.setState({ rpc: before.rpc })
    const feed = agentCallsFeed(parentId)
    subscribe(feed)
    before.reply(0, [call])
    await settle()
    const after = connection([])
    useCore.setState({ rpc: after.rpc })
    await settle()
    expect(feed.getSnapshot().calls).toBeNull()
    expect(after.sent).toHaveLength(0)
  })

  it('ignores an abandoned list reply and refreshes on reopen', async () => {
    const { rpc, sent, reply } = connection()
    useCore.setState({ rpc })
    const feed = agentCallsFeed(parentId)
    const stop = subscribe(feed)
    stop()
    reply(0, [call])
    await settle()
    expect(feed.getSnapshot().calls).toBeNull()
    subscribe(feed)
    expect(sent).toHaveLength(2)
    reply(1, [{ ...call, state: 'completed' }])
    await settle()
    expect(feed.getSnapshot().calls?.[0]?.state).toBe('completed')
  })

  it('keeps conversations apart and clears only the conversation whose last reader leaves', async () => {
    const { rpc, sent, reply } = connection()
    useCore.setState({ rpc })
    const first = agentCallsFeed(parentId)
    const stopFirst = subscribe(first)
    const second = agentCallsFeed(otherParentId)
    const stopSecond = subscribe(second)
    expect(sent.map((request) => request.params?.id)).toEqual([parentId, otherParentId])
    reply(0, [call])
    reply(1, [otherCall])
    await settle()
    expect(first.getSnapshot().calls?.map((item) => item.id)).toEqual([call.id])
    expect(second.getSnapshot().calls?.map((item) => item.id)).toEqual([otherCall.id])
    stopFirst()
    expect(first.getSnapshot().calls).toBeNull()
    expect(second.getSnapshot().calls?.map((item) => item.id)).toEqual([otherCall.id])
    stopSecond()
  })
})
