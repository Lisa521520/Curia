// Modified for Curia; see MODIFICATIONS.md.
import { describe, expect, it, vi } from 'vitest'
import { AgentCall, RpcRequest, createRpcClient, type RpcConnection } from '@antumi/protocol'
import { agentCallsFeed, filterAgentCalls } from './agent-calls'
import { failureDetail, failureHint } from './call-failure'

const call = AgentCall.parse({ result: null, error: null, delivered: false,
  id: '11111111-1111-4111-8111-111111111111', parentId: '22222222-2222-4222-8222-222222222222', conversationId: '33333333-3333-4333-8333-333333333333',
  profile: { id: '44444444-4444-4444-8444-444444444444', name: '审查员', agent: 'codex', archivedAt: null, createdAt: 0, updatedAt: 0 },
  instruction: 'Review', permissionMode: 'readOnly', readOnly: true, state: 'queued', createdAt: 15, updatedAt: 15
})
function connection() {
  const sent: Array<ReturnType<typeof RpcRequest.parse>> = []
  const client = createRpcClient((frame) => sent.push(RpcRequest.parse(JSON.parse(frame))))
  const rpc: RpcConnection = { ...client, features: ['agent-profiles'], close() {}, closed: new Promise(() => {}) }
  return { rpc, sent, reply: (index: number, result: unknown) => rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[index]?.id, result })), notify: (next: AgentCall) => rpc.receive(JSON.stringify({ jsonrpc: '2.0', method: 'agentCalls.changed', params: { call: next } })) }
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('delegation live feed', () => {
  it('strips diagnostic secrets and stack frames before turning explicit service signals into guidance', () => {
    const detail = failureDetail([
      'chat-start-failed', 'HTTP 401', 'Authorization: Bearer placeholder', 'X-Api-Key: demo',
      'set-cookie: a=session', 'key sk-' + '1234567890'.repeat(2), '  at fn (file:///local.js:3:10)',
      '-----BEGIN TEST PRIVATE KEY-----', 'secret material', '-----END TEST PRIVATE KEY-----'
    ].join('\n'))
    expect(detail).toContain('HTTP 401')
    expect(detail).not.toMatch(/placeholder|session|demo|12345|file:|secret material|PRIVATE KEY/)
    expect(failureHint(detail)).toBe('Parallel.checkLogin')
    expect(failureHint('rate_limit_exceeded')).toBe('Parallel.checkQuota')
    expect(failureHint('HTTP 429 Too many requests')).toBe('Parallel.checkQuota')
    expect(failureHint('unknown model name')).toBeNull()
    expect(failureHint('model_not_found')).toBe('Parallel.checkModel')
    expect(failureHint('fetch failed: ENOTFOUND')).toBe('Parallel.checkNetwork')
    expect(failureHint('command-not-found')).toBe('Parallel.checkAgent')
    expect(failureHint('result #429')).toBeNull()
  })

  it('searches only this parent, combines status with text and preserves the source order', () => {
    const calls: AgentCall[] = [
      call, { ...call, id: '2', createdAt: 17, state: 'failed', error: 'Unavailable' },
      { ...call, id: '3', createdAt: 18, state: 'awaiting', reportedModel: 'Model B' },
      { ...call, id: '4', createdAt: 19, state: 'completed', result: 'Checked 51 items' },
      { ...call, id: '5', createdAt: 20, state: 'completed', parentId: 'other', result: 'Checked 51 items' }
    ]
    const ids = (filter: Parameters<typeof filterAgentCalls>[2], q = '') =>
      filterAgentCalls(calls, call.parentId, filter, q).map(item => item.id)
    expect(ids('all')).toEqual(['4', '3', '2', call.id])
    expect(ids('attention')).toEqual(['3', '2'])
    expect(ids('attention', 'unavailable')).toEqual(['2'])
    expect(ids('attention', ' Model b ')).toEqual(['3'])
    expect(ids('running', '审查员')).toEqual(['3', call.id])
    expect(ids('completed', '51')).toEqual(['4'])
    expect(ids('running', '51')).toEqual([])
    expect(calls[0]).toBe(call)
  })

  it('drops foreign rows from the initial listing as well as live notifications', async () => {
    const { rpc, reply } = connection()
    const feed = agentCallsFeed(rpc, call.parentId)
    const stop = feed.subscribe(() => {})
    reply(0, [call, { ...call, id: crypto.randomUUID(), parentId: crypto.randomUUID() }])
    await settle()
    expect(feed.getSnapshot().calls?.map(item => item.id)).toEqual([call.id])
    stop()
  })

  it('shares chat and inspector subscriptions, buffers events during list loading and detaches after the last reader', async () => {
    const { rpc, sent, reply, notify } = connection()
    const feed = agentCallsFeed(rpc, call.parentId)
    expect(agentCallsFeed(rpc, call.parentId)).toBe(feed)
    const changed = vi.fn()
    const stopChat = feed.subscribe(changed)
    const stopInspector = feed.subscribe(() => {})
    expect(sent).toHaveLength(1)
    notify({ ...call, state: 'running' })
    reply(0, [call])
    await settle()
    expect(feed.getSnapshot().calls).toMatchObject([{ state: 'running' }])
    notify({ ...call, parentId: '55555555-5555-4555-8555-555555555555', state: 'failed' })
    expect(feed.getSnapshot().calls?.[0]?.state).toBe('running')
    stopChat()
    notify({ ...call, state: 'completed', result: 'Ready' })
    expect(feed.getSnapshot().calls).toMatchObject([{ state: 'completed', result: 'Ready' }])
    stopInspector()
    const snapshot = feed.getSnapshot()
    notify({ ...call, state: 'cancelled' })
    expect(feed.getSnapshot()).toBe(snapshot)
    expect(changed).toHaveBeenCalledTimes(2)
  })

  it('ignores an abandoned list reply and refreshes on reopen; a different connection starts empty', async () => {
    const { rpc, sent, reply } = connection()
    const feed = agentCallsFeed(rpc, call.parentId)
    const stop = feed.subscribe(() => {})
    stop()
    reply(0, [call])
    await settle()
    expect(feed.getSnapshot().calls).toBeNull()
    const close = feed.subscribe(() => {})
    expect(sent).toHaveLength(2)
    reply(1, [{ ...call, state: 'completed' }])
    await settle()
    expect(feed.getSnapshot().calls?.[0]?.state).toBe('completed')
    expect(agentCallsFeed(connection().rpc, call.parentId).getSnapshot().calls).toBeNull()
    close()
  })
})
