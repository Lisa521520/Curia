// Modified for Curia; see MODIFICATIONS.md.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { createRpcClient, handoffMessage, type ChatItem, type Conversation, type RpcConnection } from '@antumi/protocol'
import { useCore } from '../core-store'
import { useChat } from '../chat-state'
import { useInitialMessages } from '../initial-messages'
import { keepChatDelivery, useChatDeliveries } from '../chat-deliveries'
import { ConversationChat } from './ConversationChat'
import * as working from './ChatWorking'

vi.hoisted(() => {
  vi.stubGlobal('window', { antumi: undefined, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) })
  vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel' })
})
vi.mock('zustand', async (load) => {
  const zustand = await load<typeof import('zustand')>()
  return { ...zustand, create: <T>() => (initializer: StateCreator<T>) => {
    const store = zustand.create(initializer)
    return Object.assign((selector: (state: T) => unknown) => selector(store.getState()), store)
  } }
})

const conversation: Conversation = {
  id: '11111111-1111-4111-8111-111111111111', title: '已重命名的排查', titleLocked: true, agent: 'claude',
  workspacePath: '/repo', projectPaths: [], managedWorkspace: false, sessionId: null, createdAt: 0, updatedAt: 0,
  source: { provider: 'github', instance: 'default', name: 'GitHub', key: 'repo/#42', title: '清空重做后采集失败', url: 'https://example.test/issues/42' }
}
const message = (id: string, text: string): ChatItem => ({ kind: 'user', id, stageId: 'first', revision: 0, at: 1, text, images: [] })
const first = message('first', handoffMessage('/handoffs/issue.md', '看下是什么意思？'))
const next = message('next', '继续排查')
const render = (value = conversation) => renderToStaticMarkup(createElement(ConversationChat, { conversation: value }))

beforeEach(() => {
  useCore.setState(useCore.getInitialState(), true)
  useChat.setState({ [conversation.id]: { items: [first, next], before: null } }, true)
  useInitialMessages.setState({}, true)
  useChatDeliveries.setState({}, true)
})

describe('background navigation', () => {
  const running: Conversation = { ...conversation, sessionId: 'live', chat: { turn: 'running' } }
  const agent = (id: string): Extract<ChatItem, { kind: 'tool' }> => ({
    kind: 'tool', stageId: 'first', id, revision: 0, at: 2, name: 'Task', title: id,
    input: JSON.stringify({ prompt: `instructions for ${id}` }), status: 'running', output: null, diffs: []
  })
  const start = (items: ChatItem[]) => {
    useChat.setState({ [running.id]: { items: [first, ...items], before: null } }, true)
    const line = vi.spyOn(working, 'ChatWorking')
    const html = render(running)
    const pick = (index: number) => {
      const { background, onReveal } = line.mock.calls.at(-1)![0]
      onReveal(background[index]!)
      return render(running)
    }
    return { html, pick }
  }
  afterEach(() => { vi.restoreAllMocks() })

  it.each([0, 44])('opens the named agent with %i earlier messages', (count) => {
    const id = `job-${count}`
    const { html, pick } = start([...Array.from({ length: count }, (_, i) => message(String(i), 'history')), agent(id)])
    expect(html).toContain('class="chat-working-link"')
    expect(html).not.toContain(`instructions for ${id}`)
    const opened = pick(0)
    expect(opened).toMatch(new RegExp(`data-tool-key="first/${id}"[^>]*aria-expanded="true"`))
    expect(opened).toContain(`instructions for ${id}`)
  })

  it('opens the containing turn and switches exclusively between parallel agents', () => {
    const end: ChatItem = { kind: 'turn', id: 'end-parallel', stageId: 'first', revision: 0, at: 4, state: 'completed', error: null, durationMs: 1 }
    const { html, pick } = start([agent('left'), agent('right'), end])
    expect(html).not.toContain('data-tool-key="first/left"')
    expect(pick(0)).toContain('instructions for left')
    const right = pick(1)
    expect(right).toMatch(/data-tool-key="first\/left"[^>]*aria-expanded="false"/)
    expect(right).toMatch(/data-tool-key="first\/right"[^>]*aria-expanded="true"/)
    expect(right).not.toContain('instructions for left')
    expect(right).toContain('instructions for right')
    expect(pick(0)).not.toContain('instructions for right')
  })

  it('still opens an ordinary background command', () => {
    const { html, pick } = start([{ ...agent('server'), name: 'Bash', input: 'npm run dev', background: true }])
    expect(html).not.toContain('class="chat-tool-field"')
    const opened = pick(0)
    expect(opened).toMatch(/data-tool-key="first\/server"[^>]*>\s*<button[^>]*aria-expanded="true"/)
    expect(opened).toContain('class="chat-tool-field"')
  })

  it('opens the containing run by its first call and only the requested line inside it', () => {
    const { html, pick } = start([
      { ...agent('visit'), name: 'antumi.browser_navigate', status: 'done' },
      { ...agent('click'), name: 'antumi.browser_click', background: true }
    ])
    expect(html).not.toContain('data-tool-key="first/click"')
    const opened = pick(0)
    expect(opened).toMatch(/data-tool-key="first\/visit"[^>]*>\s*<button[^>]*aria-expanded="false"/)
    expect(opened).toMatch(/data-tool-key="first\/click"[^>]*>\s*<button[^>]*aria-expanded="true"/)
  })

  it('opens a standalone terminal card by its own disclosure', () => {
    const { html, pick } = start([{ ...agent('terminal'), name: 'antumi.terminal_run', input: 'npm run dev', background: true }])
    expect(html).not.toContain('class="chat-tool-field"')
    const opened = pick(0)
    expect(opened).toContain('data-entry-key="item:first/terminal"')
    expect(opened).toMatch(/class="chat-tool-header"[^>]*aria-expanded="true"/)
    expect(opened).toContain('class="chat-tool-field"')
  })
})

it('offers edit-to-input among a message\'s icons in both free and task chat', () => {
  for (const taskId of [undefined, 'task']) {
    const html = render({ ...conversation, taskId })
    expect(html).toContain('aria-label="编辑后作为新消息发送"')
    expect(html).not.toContain('>编辑后发送</button>')
  }
})

describe('outgoing messages', () => {
  const ref = '22222222-2222-4222-8222-222222222222'
  const outgoing = { ref, text: '立即发送的内容', images: [], stageId: 'pending', at: 2 }

  it('shows the local bubble with sending status before any server message', () => {
    keepChatDelivery(conversation.id, outgoing)
    const html = render()
    expect(html.match(/立即发送的内容/g)).toHaveLength(1)
    expect(html).toContain('发送中…')
  })

  it('shows failure and retry below one bubble even when core already recorded it', () => {
    keepChatDelivery(conversation.id, outgoing)
    useChatDeliveries.setState({ [conversation.id]: [{ ...outgoing, phase: 'failed', error: '网络断开' }] })
    useChat.setState({ [conversation.id]: { items: [first, message(`u:${ref}`, outgoing.text)], before: null } }, true)
    const html = render()
    expect(html.match(/立即发送的内容/g)).toHaveLength(1)
    expect(html).toContain('发送失败')
    expect(html).toContain('查看详情')
    expect(html).toContain('aria-expanded="false"')
    expect(html).not.toContain('网络断开')
    expect(html).toContain('重试')
    expect(html).toContain('编辑后发送')
    expect(html).not.toContain('support-actions')
    expect(html.indexOf('立即发送的内容')).toBeLessThan(html.indexOf('发送失败'))
  })
})

describe('recovering the first message after a reload', () => {
  it.each([undefined, 'undelivered', 'missing'] as const)('keeps recovery controls for %s delivery', (delivery) => {
    const ref = '33333333-3333-4333-8333-333333333333'
    useInitialMessages.setState({ [conversation.id]: { ref, text: '首条消息', at: 2, images: [], phase: 'failed', uncertain: delivery !== 'undelivered', error: '离线' } })
    const user = { ...message(`u:${ref}`, '首条消息'), delivery: delivery === 'undelivered' ? delivery : undefined }
    useChat.setState({ [conversation.id]: { items: delivery === 'missing' ? [] : [user], before: null } }, true)
    const html = render()
    expect(html.match(/首条消息/g)?.length).toBeGreaterThan(0)
    if (delivery === 'undelivered') expect(html).toContain('重试')
    else {
      expect(html).toContain('同步发送状态')
      expect(html).toContain('解除输入锁定')
    }
  })
})

it.each([true, false])('negotiates both task turn retry entries (supported=%s)', (supported) => {
  const taskConversation = { ...conversation, taskId: 'task' }
  const rpc: RpcConnection = { ...createRpcClient(() => {}), features: supported ? ['chat-turn-retry-receipt', 'task-turn-retry'] : ['chat-turn-retry-receipt'], close() {}, closed: Promise.resolve() }
  const notice = (id: string, userItemId: string): ChatItem => ({
    kind: 'notice', id, stageId: 'first', revision: 0, at: 2, level: 'error', text: id, action: { kind: 'retryTurn', userItemId }
  })
  useChat.setState({ [conversation.id]: { items: [first, notice('inline', first.id), notice('history', 'off-page')], before: null } })
  useCore.setState({ rpc, conversations: { [conversation.id]: taskConversation } })
  const html = render(taskConversation)
  expect(html.match(/重新连接并重试/g) ?? []).toHaveLength(supported ? 2 : 0)
  expect(html.match(/请在任务页的输入框发送新消息/g) ?? []).toHaveLength(supported ? 0 : 2)
})

describe('private chat errors', () => {
  const privateError = '内部项目 /repo/private：连接失败'
  const failures: ChatItem[] = [
    { kind: 'notice', id: 'notice', stageId: 'first', revision: 0, at: 2, level: 'error', text: privateError, action: { kind: 'retryTurn', userItemId: first.id } },
    { kind: 'notice', id: 'long-notice', stageId: 'first', revision: 0, at: 2, level: 'error', text: `${privateError}\n${'详细错误\n'.repeat(20)}` },
    { kind: 'turn', id: 'failed-turn', stageId: 'first', revision: 0, at: 2, state: 'failed', error: privateError, durationMs: null, usage: null }
  ]

  it.each(failures)('keeps $kind errors in the chat without author or issue actions', (item) => {
    useChat.setState({ [conversation.id]: { items: [first, item], before: null } }, true)
    const html = render()
    expect(html).toContain(privateError)
    expect(html).not.toContain('support-actions')
    expect(html).not.toContain('找作者')
    expect(html).not.toContain('GitHub Issue')
  })

  it('keeps retry available for a failed first message without a feedback link', () => {
    useChat.setState({}, true)
    useInitialMessages.setState({ [conversation.id]: { ref: 'pending', text: '私人消息', at: 1, images: [], phase: 'failed', error: privateError } }, true)
    const html = render()
    expect(html).toContain(privateError)
    expect(html).toContain('重试')
    expect(html).toContain('编辑后发送')
    expect(html).not.toContain('support-actions')
    expect(html).not.toContain('GitHub Issue')
  })
})

describe('investigation prompt reference', () => {
  it('links the original issue above the first instruction for any source', () => {
    const html = render()
    expect(html.match(/class="chat-investigation-reference"/g)).toHaveLength(1)
    expect(html).toContain('href="https://example.test/issues/42" target="_blank" rel="noreferrer"')
    expect(html).toContain('引用问题 · GitHub')
    expect(html).toContain('repo/#42')
    expect(html).toContain('清空重做后采集失败')
    expect(html.indexOf('清空重做后采集失败')).toBeLessThan(html.indexOf('看下是什么意思？'))
    expect(html).not.toContain('/handoffs/issue.md')
    expect(html).not.toContain('已重命名的排查')
  })

  it('does not label later messages when earlier history has not loaded', () => {
    useChat.setState({ [conversation.id]: { items: [next], before: 'older' } }, true)
    expect(render()).not.toContain('chat-investigation-reference')
    useChat.setState({ [conversation.id]: { items: [first, next], before: null } }, true)
    expect(render()).toContain('chat-investigation-reference')
  })

  it('keeps ordinary conversations unchanged and supports older issue metadata', () => {
    expect(render({ ...conversation, source: null })).not.toContain('chat-investigation-reference')
    const { title: _title, ...source } = conversation.source!
    expect(render({ ...conversation, title: '旧排查标题', source })).toContain('旧排查标题')
  })

  it('shows the same reference while the first message is still being delivered', () => {
    useChat.setState({}, true)
    useInitialMessages.setState({ [conversation.id]: { ref: 'pending', text: '看下是什么意思？', at: 1, images: [], phase: 'starting', error: null } }, true)
    const html = render()
    expect(html.match(/class="chat-investigation-reference"/g)).toHaveLength(1)
    expect(html.indexOf('清空重做后采集失败')).toBeLessThan(html.indexOf('看下是什么意思？'))
  })
})


it('keeps completed turn totals and errors while omitting redundant success text from ordinary replies', () => {
  const reply: ChatItem = { kind: 'assistant', stageId: 'first', revision: 0, id: 'reply-copy', at: 2, text: '已核对。', streaming: false }
  const turn: Extract<ChatItem, { kind: 'turn' }> = { kind: 'turn', stageId: 'first', revision: 0, id: 'turn-copy', at: 3, state: 'completed', durationMs: 5000, usage: { input: 1200, output: 25 }, error: null }
  useChat.setState({ [conversation.id]: { items: [next, reply, turn], before: null } }, true)
  const normal = render()
  expect(normal).toContain('5 秒')
  expect(normal).toContain('↑')
  expect(normal).toContain('↓')
  expect(normal).not.toMatch(/data-state="completed">完成/)
  useChat.setState({ [conversation.id]: { items: [next, reply, { ...turn, state: 'interrupted', error: '中断原因' }], before: null } }, true)
  expect(render()).toContain('已中断')
  expect(render()).toContain('中断原因')
})
