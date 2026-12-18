// Modified for Curia; see MODIFICATIONS.md.
import { PassThrough } from 'node:stream'
import { describe, expect, it, vi } from 'vitest'
import { Conversation, ConversationMessage, Discussion, DiscussionMember, DiscussionPost, Task, createRpcClient, type RpcConnection } from '@antumi/protocol'
import { clipMiddle, listHistory, readHistory, type HistoryReadTarget } from './history-reader'
import { historyToolsOverCore, parseWhen } from './mcp-history-tools'
import { createMcpHandler, serveMcpLines } from './mcp-server'

const day = (date: number, hour = 12) => new Date(2026, 9, date, hour).getTime()
const CHAT = 'aaaaaaaa-0000-4000-8000-000000000001'
const OLD = '00000000-0000-4000-8000-000000000002'
const TASK = '00000000-0000-4000-8000-000000000003'
const TASK_CHAT = '00000000-0000-4000-8000-000000000004'
const GROUP = '00000000-0000-4000-8000-000000000005'
const MEMBER = '00000000-0000-4000-8000-000000000006'
const REMOVED = '00000000-0000-4000-8000-000000000007'

const conversation = (id: string, title: string, at: number, agent = 'claude') => Conversation.parse({
  id, title, agent, projectPaths: ['/code/antumi'], workspacePath: '/code/antumi', managedWorkspace: false,
  sessionId: null, titleLocked: false, createdAt: at, updatedAt: at, archivedAt: null
})
const message = (conversationId: string, role: string, text: string, at: number, agent = 'codex') => ConversationMessage.parse({
  conversationId, role, text, agent, createdAt: at, stageId: OLD, sequence: 1, complete: true, eventKey: ''
})
const free = conversation(CHAT, '修登录页', day(8), 'codex')
const task = Task.parse({
  id: TASK, title: '加缓存', details: '给列表接口加缓存', status: 'done', agent: 'claude',
  repos: [{ path: '/code/api', worktreePath: null, branch: null }], dependsOn: [], conversationId: TASK_CHAT,
  createdAt: day(6), updatedAt: day(7)
})
const member = (id: string, name: string) => DiscussionMember.parse({ id, conversationId: id, agent: 'codex', name, model: null, effort: null, role: '' })
const group = Discussion.parse({
  id: GROUP, title: '选型', topic: '用哪个缓存', members: [member(MEMBER, '甲')], formerMembers: [member(REMOVED, '乙')],
  projectPaths: [], chairId: MEMBER, maxRounds: 1, anonymous: false, step: null, round: 0, lastRound: 0, pinnedAt: null,
  createdAt: day(8), updatedAt: day(8)
})
const source = {
  conversations: {
    list: () => [free, conversation(OLD, '上个月的事', day(1))], get: () => free,
    messages: (id: string) => id === CHAT ? [
      message(CHAT, 'user', '按钮点不了', day(8, 9)), message(CHAT, 'assistant', '修好了，是 z-index', day(8, 10)),
      message(CHAT, 'user', '再看看手机上', day(9, 9))
    ] : [message(TASK_CHAT, 'assistant', '用 redis 做了缓存', day(7), 'claude')],
    search: vi.fn((query: string, _includeTasks: boolean, range: { from: number; to: number }) =>
      query === 'redis' && range.from <= day(7) && range.to >= day(7) ? [{ conversationId: TASK_CHAT }] : [])
  },
  tasks: { list: () => [task], get: () => task },
  discussions: { list: () => [], get: () => group, posts: () => [] },
  noteRead: vi.fn()
}
const record = (recordId: string, recordKind: HistoryReadTarget['recordKind'], linkedConversationId: string | null = null): HistoryReadTarget =>
  ({ recordId, recordKind, recordTitle: 'Fixture', linkedConversationId })
const list = { kind: 'list', from: 0, to: day(10), limit: 100 } as const
const read = { kind: 'read', id: CHAT, from: 0, to: day(10), maxChars: 24_000 } as const

function fakeCore(features: string[], sent: unknown[]) {
  const rpc: RpcConnection = {
    ...createRpcClient((frame) => {
      const request = JSON.parse(frame)
      sent.push(request)
      rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: request.id, result: { text: '通过 Core' } }))
    }),
    features, close() {}, closed: Promise.resolve()
  }
  return async <T>(work: (connection: RpcConnection) => Promise<T>): Promise<T> => work(rpc)
}

describe('history tools', () => {
  it('lists activity newest first, searches opt-in task chats in the approved date range', () => {
    const { text } = listHistory(source, CHAT, { ...list, from: day(5) }, day(10))
    expect(text).toContain('现在是 2026-10-10 12:00。共 2 条：')
    expect(text.indexOf('修登录页')).toBeLessThan(text.indexOf('加缓存'))
    expect(text).toContain('就是这条会话')
    expect(text).not.toContain('上个月的事')
    expect(listHistory(source, CHAT, { ...list, query: 'redis' }, day(10)).text).toContain('共 1 条：\n- 任务 ' + TASK)
    expect(listHistory(source, CHAT, { ...list, query: 'redis', to: day(6) }, day(10)).text).toContain('没有会话、任务或群聊')
    expect(source.conversations.search).toHaveBeenCalledWith('redis', true, expect.objectContaining({ to: day(6) }))
  })

  it('finds group chats by topic and by finished posts within the approved dates', () => {
    const post = (id: string, text: string, state: 'done' | 'failed' | 'pending', at: number) => DiscussionPost.parse({
      id, discussionId: GROUP, sequence: 1, round: 1, memberId: MEMBER, kind: 'reply', text, mentions: [], state, error: null, createdAt: at, updatedAt: at
    })
    const posts = [
      post('00000000-0000-4000-8000-000000000011', 'oldredis note', 'done', day(5)),
      post('00000000-0000-4000-8000-000000000012', 'failedredis note', 'failed', day(9)),
      post('00000000-0000-4000-8000-000000000013', 'pendingredis note', 'pending', day(9)),
      post('00000000-0000-4000-8000-000000000014', 'redis answer', 'done', day(9))
    ]
    const groupSource = {
      ...source,
      conversations: { ...source.conversations, search: vi.fn(() => []) },
      discussions: { list: () => [group], get: () => group, posts: () => posts },
      noteRead: vi.fn()
    }
    const range = { ...list, from: day(8), to: day(10) }
    for (const term of ['缓存', 'redis', '甲']) {
      expect(listHistory(groupSource, CHAT, { ...range, query: term }, day(10)).text).toContain('- 群聊 ' + GROUP + '「选型」')
    }
    for (const term of ['oldredis', 'failedredis', 'pendingredis']) {
      expect(listHistory(groupSource, CHAT, { ...range, query: term }, day(10)).text).toContain('没有会话、任务或群聊')
    }
    // The group itself is outside the range, so its topic must not surface it.
    expect(listHistory(groupSource, CHAT, { ...list, from: day(10), query: '缓存' }, day(10)).text).toContain('没有会话、任务或群聊')
  })

  it('reads chat messages within the approved dates and a task with its linked chat', () => {
    source.noteRead.mockClear()
    const chat = readHistory(source, CHAT, record(CHAT, 'conversation'), { ...read, to: day(8, 23) }).text
    expect(chat).toContain('会话「修登录页」· Codex')
    expect(chat).toContain('[2026-10-08 09:00] 用户：\n按钮点不了\n\n[2026-10-08 10:00] Codex：\n修好了，是 z-index')
    expect(chat).not.toContain('再看看手机上')
    const taskText = readHistory(source, CHAT, record(TASK, 'task', TASK_CHAT), read).text
    expect(taskText).toContain('任务「加缓存」· 已完成 · Claude Code · api\n详情：\n给列表接口加缓存')
    expect(taskText).toContain('Claude Code：\n用 redis 做了缓存')
    expect(readHistory(source, CHAT, record(TASK, 'task', REMOVED), read)).toMatchObject({ isError: true })
    expect(readHistory(source, CHAT, record(GROUP, 'discussion'), read).text).toContain('用哪个缓存')
    expect(source.noteRead.mock.calls).toEqual([
      [CHAT, { conversations: [CHAT] }], [CHAT, { tasks: [TASK], conversations: [TASK_CHAT] }], [CHAT, { conversations: [MEMBER] }]
    ])
  })

  it('keeps head and tail within the confirmed limit', () => {
    const clipped = clipMiddle('a'.repeat(50) + 'b'.repeat(50), 32)
    expect(clipped).toMatch(/^a+\n\n……（中间省略）……\n\nb+$/)
    expect(clipped).toHaveLength(32)
    expect(parseWhen('2026-10-05', true)).toBe(new Date(2026, 9, 6).getTime() - 1)
  })

  it('rejects impossible calendar dates instead of rolling them into another day', () => {
    expect(parseWhen('2026-02-29', false)).toBeNull()
    expect(parseWhen('2026-02-30', false)).toBeNull()
    expect(parseWhen('2026-13-01', false)).toBeNull()
    expect(parseWhen('2026-04-31', true)).toBeNull()
    expect(parseWhen('2026-02-30T10:00', false)).toBeNull()
    expect(parseWhen('2026-02-30T10:00:00Z', false)).toBeNull()
    expect(parseWhen('2024-02-29', false)).toBe(new Date(2024, 1, 29).getTime())
    expect(parseWhen('2026-12-31', true)).toBe(new Date(2027, 0, 1).getTime() - 1)
  })

  it('only calls the consent-enforcing Core method, preserving explicit URLs and validating ranges', async () => {
    const sent: unknown[] = []
    const tools = historyToolsOverCore(fakeCore(['history-consent'], sent), CHAT, 9001, () => day(10))
    const id = 'antumi://conversation/' + CHAT
    expect(await tools.call('read', { id })).toEqual({ text: '通过 Core' })
    expect(sent).toEqual([expect.objectContaining({
      method: 'history.query', params: { conversationId: CHAT, pid: 9001, query: { ...read, id } }
    })])
    expect(await tools.call('list', { since: 'last week' })).toMatchObject({ isError: true })
    expect(await tools.call('list', { since: '2026-10-10', until: '2026-10-09' })).toMatchObject({ isError: true })
    expect(await tools.call('list', { since: '2026-02-30' })).toMatchObject({ isError: true })
    expect(await tools.call('read', { id, until: '2026-13-01' })).toMatchObject({ isError: true })
    expect(sent).toHaveLength(1)
    const older = historyToolsOverCore(fakeCore([], sent), CHAT, 9001)
    expect(await older.call('read', { id })).toMatchObject({ isError: true })
    expect(sent).toHaveLength(1)
  })

  it('honors a matching stdio cancellation while leaving other tools in order', async () => {
    const input = new PassThrough()
    const write = vi.fn()
    const gate = vi.fn(async () => null)
    const called = vi.fn()
    const handle = createMcpHandler({
      preview: async () => {}, gate,
      history: { call: async (_kind, _args, signal) => {
        called(signal)
        return new Promise((resolve) => signal?.addEventListener('abort', () => resolve({ text: 'private' }), { once: true }))
      } }
    })
    const running = serveMcpLines(input, handle, write, true)
    const send = (frame: object) => input.write(JSON.stringify({ jsonrpc: '2.0', ...frame }) + '\n')
    send({ id: 3, method: 'tools/call', params: { name: 'history_read', arguments: { id: CHAT } } })
    await vi.waitFor(() => expect(called).toHaveBeenCalledTimes(1))
    expect(called.mock.calls[0]?.[0]).toBeInstanceOf(AbortSignal)
    send({ method: 'notifications/cancelled', params: { requestId: '3' } })
    send({ id: 4, method: 'ping' })
    expect(write).not.toHaveBeenCalled()
    send({ method: 'notifications/cancelled', params: { requestId: 3 } })
    await vi.waitFor(() => expect(write).toHaveBeenCalledExactlyOnceWith({ id: 4, jsonrpc: '2.0', result: {} }))
    expect(gate).not.toHaveBeenCalled()
    input.end()
    await running
  })

  it('is offered only where the user allows it, planning included', async () => {
    const history = historyToolsOverCore(fakeCore([], []), CHAT, 9001)
    const listed = async (enabled: boolean) => {
      const handle = createMcpHandler({ preview: async () => {}, planOnly: true, ...(enabled ? { history } : {}) })
      const response = await handle(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }))
      return JSON.stringify(response?.result)
    }
    expect(await listed(true)).toContain('history_read')
    expect(await listed(true)).toContain('antumi://conversation/<id>')
    expect(await listed(false)).not.toContain('history_')
  })
})
