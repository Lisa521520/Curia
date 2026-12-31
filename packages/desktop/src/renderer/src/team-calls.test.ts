import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { z } from 'zod'
import { createRpcClient, Squad, SquadCall, type RpcConnection } from '@antumi/protocol'
import { useCore } from './core-store'
import { teamCallsFeed } from './team-calls'

const id = (n: number) => '11111111-1111-4111-8111-' + String(n).padStart(12, '0')
const parentId = id(1)
const otherParentId = id(2)
const squad = Squad.parse({ id: id(30), name: 'Team', members: [
  { id: id(31), name: 'Lead', role: 'coordinate', agent: 'codex', capability: 'readOnly' },
  { id: id(32), name: 'Worker', role: 'execute', agent: 'codex', capability: 'develop' }
], leaderId: id(31), archivedAt: null, createdAt: 0, updatedAt: 0 })
const call = SquadCall.parse({
  id: id(40), parentId, taskId: 'task', ref: 'team', squad, instruction: 'Review', sources: [],
  permissionMode: 'acceptEdits', allowBypass: false, runId: null, state: 'queued', result: null, error: null,
  version: 0, deliveredVersion: 0, outcomes: [], createdAt: 10, updatedAt: 10
})
const staleCall = { ...call, id: id(41), createdAt: 5, updatedAt: 5 }
const freshCall = { ...call, id: id(42), createdAt: 20, updatedAt: 20 }

const Request = z.object({ id: z.number(), method: z.string(), params: z.object({ id: z.string() }).optional() })

function connection(features = ['squad-calls']) {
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
    notify: (next: SquadCall) => client.receive(JSON.stringify({ jsonrpc: '2.0', method: 'squadCalls.changed', params: { call: next } }))
  }
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

const releases: (() => void)[] = []
function subscribe(feed: ReturnType<typeof teamCallsFeed>) {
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

describe('team calls live feed', () => {
  it('keeps loaded team records across a reconnect and overlays the new list with events received while it was out', async () => {
    const before = connection()
    useCore.setState({ rpc: before.rpc })
    const feed = teamCallsFeed(parentId)
    const stop = subscribe(feed)
    before.reply(0, [call, staleCall])
    await settle()
    expect(feed.getSnapshot().calls?.map((item) => item.id)).toEqual([call.id, staleCall.id])

    useCore.setState({ rpc: null })
    expect(feed.getSnapshot().calls?.map((item) => item.id)).toEqual([call.id, staleCall.id])

    const after = connection()
    useCore.setState({ rpc: after.rpc })
    expect(feed.getSnapshot().calls?.map((item) => item.id)).toEqual([call.id, staleCall.id])
    expect(after.sent).toHaveLength(1)
    expect(after.sent[0]).toMatchObject({ method: 'squadCalls.list', params: { id: parentId } })

    after.notify({ ...call, state: 'running' })
    after.notify({ ...call, parentId: otherParentId, state: 'failed' })
    expect(feed.getSnapshot().calls?.find((item) => item.id === call.id)?.state).toBe('running')
    after.reply(0, [call, freshCall])
    await settle()
    expect(feed.getSnapshot().calls?.map((item) => [item.id, item.state])).toEqual([[call.id, 'running'], [freshCall.id, 'queued']])
    stop()
    expect(feed.getSnapshot().calls).toBeNull()
  })

  it('ignores a replaced connection\'s late list reply and events', async () => {
    const before = connection()
    useCore.setState({ rpc: before.rpc })
    const feed = teamCallsFeed(parentId)
    subscribe(feed)
    const after = connection()
    useCore.setState({ rpc: after.rpc })
    expect(feed.getSnapshot().calls).toBeNull()
    after.reply(0, [{ ...call, state: 'review' }])
    await settle()
    expect(feed.getSnapshot().calls?.map((item) => [item.id, item.state])).toEqual([[call.id, 'review']])

    before.reply(0, [{ ...call, state: 'failed' }])
    before.notify({ ...call, state: 'cancelled' })
    await settle()
    expect(feed.getSnapshot().calls?.map((item) => [item.id, item.state])).toEqual([[call.id, 'review']])
  })

  it('shows nothing from a core without the feature and does not ask it', async () => {
    const before = connection()
    useCore.setState({ rpc: before.rpc })
    const feed = teamCallsFeed(parentId)
    subscribe(feed)
    before.reply(0, [call])
    await settle()
    const after = connection([])
    useCore.setState({ rpc: after.rpc })
    await settle()
    expect(feed.getSnapshot().calls).toBeNull()
    expect(after.sent).toHaveLength(0)
  })
})
