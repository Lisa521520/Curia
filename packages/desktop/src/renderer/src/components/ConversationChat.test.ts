// Modified for Curia; see MODIFICATIONS.md.
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { createRpcClient, handoffMessage, type ChatItem, type Conversation, type RpcConnection } from '@antumi/protocol'
import { useCore } from '../core-store'
import { chatBlocks, useChat } from '../chat-state'
import { useChatWatches } from '../chat-watch'
import { useInitialMessages } from '../initial-messages'
import { keepChatDelivery, useChatDeliveries } from '../chat-deliveries'
import { editMessage, endMessageEdit } from '../message-edits'
import type { ChatHistoryResult } from './ChatFind'
import { ConversationChat, OlderHistoryControl, blockHoldingEdit, blockHoldingKey, blockHoldingTool, olderLoadRunner, railTurnsOf, type OlderLoadState } from './ConversationChat'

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
  useChatWatches.setState({}, true)
  useInitialMessages.setState({}, true)
  useChatDeliveries.setState({}, true)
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

describe('recovering an uncertain send while editing a historical message', () => {
  const ref = '44444444-4444-4444-8444-444444444444'
  const outgoing = { ref, text: '结果未知的消息', images: [], stageId: 'pending', at: 2 }
  const editable: Extract<ChatItem, { kind: 'user' }> = { kind: 'user', id: 'editable', stageId: 'first', revision: 0, at: 1, text: '要改的历史消息', images: [] }

  it('does not write the restored text into the hidden ordinary draft', async () => {
    const client = createRpcClient((raw) => {
      const request = JSON.parse(raw)
      if (request.method === 'conversations.rewindCheck') {
        client.receive(JSON.stringify({ jsonrpc: '2.0', id: request.id, result: { inPlace: true, reason: null, files: false, preview: null } }))
      }
    })
    useCore.setState({ rpc: { ...client, features: [], close() {}, closed: Promise.resolve() } })
    useChat.setState({ [conversation.id]: { items: [editable, message(`u:${ref}`, outgoing.text), next], before: null } }, true)
    useChatDeliveries.setState({ [conversation.id]: [{ ...outgoing, phase: 'failed', uncertain: true, error: '结果未知' }] })

    expect(render()).toContain('恢复到输入框')

    await editMessage(conversation.id, editable)
    try {
      expect(render()).not.toContain('恢复到输入框')
    } finally {
      endMessageEdit(conversation.id)
    }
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

describe('turn rail preview', () => {
  const base = { stageId: 'first', revision: 1, at: 10 }
  const user: ChatItem = { ...base, id: 'rail-user', kind: 'user', text: 'please', images: [] }
  const reply: ChatItem = { ...base, id: 'rail-reply', at: 12, kind: 'assistant', text: 'Done', streaming: false }
  const edit: ChatItem = { ...base, id: 'rail-edit', at: 11, kind: 'tool', name: 'Edit', title: 'rail-edit', input: null, status: 'done', output: null, diffs: [{ path: 'a.ts', change: 'update', patch: '+x' }] }
  const turn: ChatItem = { ...base, id: 'rail-turn', at: 13, kind: 'turn', state: 'completed', error: null, durationMs: 1000 }
  const blocksOf = (...items: ChatItem[]) => chatBlocks(items.map((item) => ({ kind: 'item' as const, item })))

  it('shows a changed turn\'s answer once although its change card repeats it', () => {
    const blocks = blocksOf(user, edit, reply, turn)
    expect(blocks.at(-1)).toMatchObject({ kind: 'changes', reply: { text: 'Done' } })
    expect(railTurnsOf(blocks)).toEqual([expect.objectContaining({ text: 'please', reply: 'Done' })])
  })

  it('keeps an ordinary turn\'s answer in the preview', () => {
    expect(railTurnsOf(blocksOf(user, reply, turn))).toEqual([expect.objectContaining({ text: 'please', reply: 'Done' })])
  })
})

describe('long-chat jump targets', () => {
  const base = { stageId: 'first', revision: 1, at: 10 }
  // A running turn is not folded yet; its first block is the one the target belongs to.
  const user: ChatItem = { ...base, id: 'jump-user', kind: 'user', text: 'go', images: [] }
  const read: ChatItem = { ...base, id: 'jump-read', at: 11, kind: 'tool', name: 'Read', title: 'jump-read', input: null, status: 'running', output: null, diffs: [] }
  const reply: ChatItem = { ...base, id: 'jump-reply', at: 12, kind: 'assistant', text: 'Done', streaming: false }
  const turn: ChatItem = { ...base, id: 'jump-turn', at: 13, kind: 'turn', state: 'completed', error: null, durationMs: 1000 }
  const blocksOf = (...items: ChatItem[]) => chatBlocks(items.map((item) => ({ kind: 'item' as const, item })))

  it('finds a tool call in a subagent run, not only in a plain tools run', () => {
    const blocks = blocksOf(user, { ...base, id: 'jump-agent', at: 11, kind: 'tool', name: 'Agent', title: 'jump-agent', input: null, status: 'running', output: null, diffs: [] })
    expect(blocks.map((block) => block.kind)).toContain('agents')
    expect(blockHoldingTool(blocks, 'first/jump-agent')).toBe(blocks.findIndex((block) => block.kind === 'agents'))
  })

  it('finds a folded call and the answer inside its turn', () => {
    const progress: ChatItem = { ...base, id: 'jump-progress', at: 10.5, kind: 'assistant', text: 'checking', streaming: false }
    const blocks = blocksOf(user, progress, { ...read, at: 11.5 }, reply, turn)
    expect(blocks[1]?.kind).toBe('fold')
    expect(blockHoldingKey(blocks, 'item:first/jump-progress')).toBe(1)
    expect(blockHoldingTool(blocks, 'first/jump-read')).toBe(1)
    expect(blockHoldingKey(blocks, 'item:first/jump-reply')).toBe(2)
  })
})

describe('long-chat edit reveals', () => {
  const base = { stageId: 'first', revision: 1, at: 10 }
  const user: ChatItem = { ...base, id: 'reveal-user', kind: 'user', text: '改一下', images: [] }
  const edit: ChatItem = { ...base, id: 'reveal-edit', at: 11, kind: 'tool', name: 'Edit', title: 'src/a.ts', input: null, status: 'done', output: null, diffs: [{ path: 'src/a.ts', change: 'update', patch: '+x' }] }
  const reply: ChatItem = { ...base, id: 'reveal-reply', at: 12, kind: 'assistant', text: 'Done', streaming: false }
  const turn: ChatItem = { ...base, id: 'reveal-turn', at: 13, kind: 'turn', state: 'completed', error: null, durationMs: 1000 }
  const blocksOf = (foldTurns: boolean, ...items: ChatItem[]) => chatBlocks(items.map((item) => ({ kind: 'item' as const, item })), { foldTurns })

  it('finds the fold of the turn the inspector named, not an earlier edit of the same file', () => {
    const laterUser: ChatItem = { ...user, id: 'later-user', at: 20 }
    const laterEdit: ChatItem = { ...edit, id: 'later-edit', at: 21 }
    const laterReply: ChatItem = { ...reply, id: 'later-reply', at: 22 }
    const laterTurn: ChatItem = { ...turn, id: 'later-turn', at: 23 }
    const blocks = blocksOf(true, user, edit, reply, turn, laterUser, laterEdit, laterReply, laterTurn)
    const first = blocks.findIndex((block) => block.kind === 'fold' && block.turn.id === 'reveal-turn')
    const second = blocks.findIndex((block) => block.kind === 'fold' && block.turn.id === 'later-turn')
    expect(first).toBeGreaterThanOrEqual(0)
    expect(second).toBeGreaterThan(first)
    expect(blockHoldingEdit(blocks, blocks[first]?.key ?? null, 'src/a.ts')).toBe(first)
    expect(blockHoldingEdit(blocks, blocks[second]?.key ?? null, 'src/a.ts')).toBe(second)
  })

  it('finds the card of an unfolded turn by the file it changed', () => {
    const blocks = blocksOf(false, user, edit, reply, turn)
    expect(blocks.some((block) => block.kind === 'fold')).toBe(false)
    const at = blockHoldingEdit(blocks, null, 'src/a.ts')
    expect(blocks[at]).toMatchObject({ kind: 'entry', entry: { kind: 'item', item: { kind: 'tool', id: 'reveal-edit' } } })
    expect(blockHoldingEdit(blocks, null, 'src/b.ts')).toBe(-1)
  })

  it('finds a run of edits to one file through its grouped card', () => {
    const again: ChatItem = { ...edit, id: 'reveal-edit-2', at: 11.5 }
    const blocks = blocksOf(false, user, edit, again, reply, turn)
    const at = blockHoldingEdit(blocks, null, 'src/a.ts')
    expect(blocks[at]?.kind).toBe('edits')
  })
})

describe('chat history loading', () => {
  it('leaves the history empty with the composer in place before the skeleton is due', () => {
    useChat.setState({}, true)
    const html = render()
    expect(html).toContain('class="chat-list"')
    expect(html).toContain('class="chat-dock"')
    expect(html).not.toContain('chat-skeleton')
    expect(html).not.toContain('data-reveal')
  })

  it('paints a page that is already loaded at once, with no skeleton or reveal', () => {
    const html = render()
    expect(html).toContain('继续排查')
    expect(html).not.toContain('chat-skeleton')
    expect(html).not.toContain('data-reveal')
  })

  it('does not show the skeleton while the conversation is still being prepared', () => {
    useChat.setState({}, true)
    const html = render({ ...conversation, preparing: { step: 'issue', error: null } })
    expect(html).not.toContain('chat-skeleton')
  })

  it('does not show the skeleton for a first message already in flight', () => {
    useChat.setState({}, true)
    useInitialMessages.setState({ [conversation.id]: { ref: 'pending', text: '首条消息', at: 1, images: [], phase: 'starting', error: null } }, true)
    expect(render()).not.toContain('chat-skeleton')
  })
})

describe('chat history load failure', () => {
  const failed = { failed: true, snapshot: false }

  it('shows a readable error and retry instead of an endless skeleton when no page arrived', () => {
    useChat.setState({}, true)
    useChatWatches.setState({ [conversation.id]: failed }, true)
    const html = render()
    expect(html).toContain('role="alert"')
    expect(html).toContain('未能读取聊天记录。')
    expect(html).toContain('重试')
    expect(html).not.toContain('chat-skeleton')
  })

  it('shows the watch failure without waiting for stages that have not settled', () => {
    useChat.setState({}, true)
    useChatWatches.setState({ [conversation.id]: failed }, true)
    useCore.setState({ rpc: { ...createRpcClient(() => {}), features: [], close() {}, closed: Promise.resolve() } })
    const html = render()
    expect(html).toContain('未能读取聊天记录。')
    expect(html).toContain('重试')
    expect(html).not.toContain('chat-skeleton')
  })

  it('keeps the loaded history and offers a retry when a refresh watch fails', () => {
    useChatWatches.setState({ [conversation.id]: failed }, true)
    const html = render()
    expect(html).toContain('继续排查')
    expect(html).toContain('未能刷新聊天记录，当前显示之前加载的内容。')
    expect(html).toContain('重试')
    expect(html).not.toContain('未能读取聊天记录。')
    expect(html).not.toContain('chat-skeleton')
    expect(html.indexOf('未能刷新聊天记录')).toBeLessThan(html.indexOf('继续排查'))
  })

  it('keeps a snapshot-painted history on screen when its refresh fails', () => {
    useChatWatches.setState({ [conversation.id]: { failed: true, snapshot: true } }, true)
    const html = render()
    expect(html).toContain('继续排查')
    expect(html).toContain('未能刷新聊天记录')
    expect(html).not.toContain('chat-skeleton')
  })
})

describe('older history loading', () => {
  const control = (state: OlderLoadState) => renderToStaticMarkup(createElement(OlderHistoryControl, { state, onLoad: () => {} }))

  it('shows the load button at the top while more history exists', () => {
    useChat.setState({ [conversation.id]: { items: [first, next], before: 'older' } }, true)
    const html = render()
    expect(html).toContain('加载更早的聊天记录')
    expect(html).not.toContain('正在加载更早的消息')
    expect(html).not.toContain('未能加载更早的消息')
  })

  it('leaves the button ready when idle', () => {
    const html = control('idle')
    expect(html).toContain('加载更早的聊天记录')
    expect(html).not.toContain('disabled')
    expect(html).not.toContain('aria-busy')
  })

  it('disables the button and marks it busy while the older page is read', () => {
    const html = control('loading')
    expect(html).toContain('正在加载更早的消息…')
    expect(html).toContain('disabled=""')
    expect(html).toContain('aria-busy="true"')
    expect(html).not.toContain('加载更早的聊天记录')
    expect(html).not.toContain('未能加载更早的消息')
  })

  it('shows a readable failure next to the load button, with a retry', () => {
    const html = control('failed')
    expect(html).toContain('role="status"')
    expect(html).toContain('未能加载更早的消息。')
    expect(html).toContain('重试')
    expect(html).toContain('加载更早的聊天记录')
    expect(html).not.toContain('disabled')
    expect(html).not.toContain('aria-busy')
  })

  it('runs one older page at a time and returns to idle once it arrives', async () => {
    const pending = Promise.withResolvers<ChatHistoryResult>()
    const load = vi.fn(() => pending.promise)
    const states: OlderLoadState[] = []
    const read = olderLoadRunner(load, (state) => states.push(state))
    const first = read()
    expect(states).toEqual(['loading'])
    await read()
    expect(load).toHaveBeenCalledTimes(1)
    expect(states).toEqual(['loading'])
    pending.resolve('loaded')
    await first
    expect(states).toEqual(['loading', 'idle'])
  })

  it('returns to idle when there is no more history', async () => {
    const states: OlderLoadState[] = []
    await olderLoadRunner(async (): Promise<ChatHistoryResult> => 'done', (state) => states.push(state))()
    expect(states).toEqual(['loading', 'idle'])
  })

  it('reports a failed read and lets the retry ask again', async () => {
    const load = vi.fn<() => Promise<ChatHistoryResult>>().mockResolvedValueOnce('failed').mockResolvedValueOnce('loaded')
    const states: OlderLoadState[] = []
    const read = olderLoadRunner(load, (state) => states.push(state))
    await read()
    expect(states).toEqual(['loading', 'failed'])
    await read()
    expect(states).toEqual(['loading', 'failed', 'loading', 'idle'])
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('reports a rejected read as failed and retries', async () => {
    const load = vi.fn<() => Promise<ChatHistoryResult>>().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce('done')
    const states: OlderLoadState[] = []
    const read = olderLoadRunner(load, (state) => states.push(state))
    await read()
    await read()
    expect(states).toEqual(['loading', 'failed', 'loading', 'idle'])
  })
})

// No jsdom here: ChatFind's close paths only run in Electron. These read the components to keep
// the find close callback wired to the follow restore rule the scroll helper tests cover.
describe('chat find follow wiring', () => {
  const findSource = readFileSync(new URL('./ChatFind.tsx', import.meta.url), 'utf8')
  const chatSource = readFileSync(new URL('./ConversationChat.tsx', import.meta.url), 'utf8')

  it('reports every close of find, whether by Esc or by the close button', () => {
    expect(findSource).toContain('onClose?: () => void')
    const close = findSource.slice(findSource.indexOf('const close = useCallback'), findSource.indexOf('useEffect(() => {', findSource.indexOf('const close = useCallback')))
    expect(close).toContain('setOpen(false)')
    expect(close).toContain('onClose?.()')
    // close() is the only path that hides find; Esc and the close button both go through it.
    expect(findSource.match(/setOpen\(false\)/g)).toHaveLength(1)
    expect(findSource).toContain('onClick={close}')
    const keys = findSource.slice(findSource.indexOf('const keys = (event: KeyboardEvent)'), findSource.indexOf('window.addEventListener'))
    expect(keys).toContain("else if (open && event.key === 'Escape')")
    expect(keys).toContain('close()')
  })

  it('reports an open once, even when Ctrl+F is pressed while find is already open', () => {
    const keys = findSource.slice(findSource.indexOf('const keys = (event: KeyboardEvent)'), findSource.indexOf('window.addEventListener'))
    expect(keys.match(/onOpen\(\)/g)).toHaveLength(1)
    expect(keys.slice(keys.indexOf('if (!open) {'), keys.indexOf('setOpen(true)'))).toContain('onOpen()')
  })

  it('records follow state once when find opens and restores it from the end when find closes', () => {
    expect(chatSource).toContain('restoreAfterFind')
    expect(chatSource).toContain('atBottom')
    expect(chatSource).toContain('const findBefore = useRef<boolean | null>(null)')
    const find = chatSource.slice(chatSource.indexOf('const findBefore = useRef'), chatSource.indexOf('const olderRequest = useRef'))
    expect(find).toContain('if (findBefore.current !== null) return')
    expect(find).toContain('findBefore.current = follow.current.following')
    expect(find).toContain('follow.current.pause()')
    expect(find).toContain('const wasFollowing = findBefore.current')
    expect(find).toContain('findBefore.current = null')
    expect(find).toContain('restoreAfterFind(wasFollowing, list.current !== null && atBottom(list.current))')
    expect(find).toContain("if (restore === 'resume') follow.current.resume()")
    expect(find).toContain("else if (restore === 'release') follow.current.scrollIntent()")
    // The chat hands both callbacks to find; a close without the callback would leave it paused.
    expect(chatSource.match(/<ChatFind /g)).toHaveLength(1)
    expect(chatSource).toContain('onOpen={findOpened} onClose={findClosed}')
  })
})

// No clicks run here: these read the component and the insertion layer to keep every restore entry
// named by its message, so pressing it again while the draft holds its text adds no second copy.
describe('restore to composer wiring', () => {
  const chatSource = readFileSync(new URL('./ConversationChat.tsx', import.meta.url), 'utf8')
  const insertions = readFileSync(new URL('../composer-insertions.ts', import.meta.url), 'utf8')

  it('hands the source message to editInComposer from the footer and both failed-send rows', () => {
    expect(chatSource).toContain('<EditInComposerButton conversationId={conversationId} message={item} icon />')
    expect(chatSource).toContain('<EditInComposerButton conversationId={conversationId} message={message} local />')
    expect(chatSource).toContain('if (editInComposer(conversationId, message)) focusChatInput(conversationId)')
    expect(chatSource).toContain('!editInComposer(id, current)')
  })

  it('names the source by message id or ref and remembers what that source restored', () => {
    expect(insertions).toContain('message.id ?? (message.ref === undefined ? undefined : `u:${message.ref}`)')
    expect(insertions).toContain('restoredSourcesIn(key, current, existing)')
    expect(insertions).toContain('restored.set(key, sources)')
    // The repeat path consumes a still-pending withdrawal without appending to the draft.
    expect(insertions).toContain('if (prior !== undefined && textRestored && quotesRestored && imagesRestored)')
  })
})
