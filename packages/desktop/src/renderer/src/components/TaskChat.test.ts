import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { createRpcClient, Task, type Conversation, type RpcConnection } from '@antumi/protocol'
import { useChat } from '../chat-state'
import { useCore } from '../core-store'
import { setLocale, t } from '../i18n'
import { DEFAULT_PREFERENCES, usePreferences } from '../preferences'
import { chatLoads, loadChatConversation, TaskChat, TaskChatPendingNotice, taskChatBody, type ChatLoads } from './TaskChat'

vi.hoisted(() => {
  const matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('window', { antumi: undefined, matchMedia, addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('matchMedia', matchMedia)
  vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel' })
})

vi.mock('zustand', async (importOriginal) => {
  const zustand = await importOriginal<typeof import('zustand')>()
  return { ...zustand, create: <T>() => (initializer: StateCreator<T>) => {
    const store = zustand.create(initializer)
    return Object.assign((selector: (state: T) => unknown) => selector(store.getState()), store)
  } }
})

const conversation: Conversation = {
  id: '11111111-1111-4111-8111-111111111111', title: 'Main', titleLocked: false, agent: 'claude',
  workspacePath: '/w', projectPaths: [], managedWorkspace: true, sessionId: null, createdAt: 0, updatedAt: 0
}
const memberConversation: Conversation = { ...conversation, id: '22222222-2222-4222-8222-222222222222', title: '成员会话' }
const task = Task.parse({ id: 'task', title: '排查登录失败', details: '', repos: [], dependsOn: [], conversationId: conversation.id, status: 'running', agent: 'claude', createdAt: 0, updatedAt: 0 })
const connection = (features: readonly string[]): RpcConnection => ({ ...createRpcClient(() => {}), features, close() {}, closed: Promise.resolve() })
const renderTaskChat = () => renderToStaticMarkup(createElement(TaskChat, { taskId: task.id }))

beforeEach(() => {
  useCore.setState({ ...useCore.getInitialState(), connection: 'connected', rpc: connection([]), tasks: { [task.id]: task }, conversations: {}, selectedId: task.id, view: 'chat' }, true)
  useChat.setState({}, true)
  usePreferences.setState(DEFAULT_PREFERENCES, true)
  setLocale('zh-CN')
})

describe('task chat while its conversation is missing', () => {
  it('shows a loading status and keeps the task header while the chat is being read', () => {
    const html = renderTaskChat()
    expect(html).toContain('排查登录失败')
    expect(html).toContain('class="task-chat-starting" role="status" aria-busy="true"')
    expect(html).toContain(t('TaskChat.loadingChatHistory'))
    expect(html).not.toContain(t('TaskChat.chatHistoryLoadFailed'))
    expect(html).not.toContain(t('Common.retry'))
  })

  it('shows a readable failure with a retry button for a task chat and a member chat', () => {
    const failedTask = renderToStaticMarkup(createElement(TaskChatPendingNotice, { member: false, failed: true, onRetry() {} }))
    expect(failedTask).toContain('role="alert"')
    expect(failedTask).toContain(t('TaskChat.chatHistoryLoadFailed'))
    expect(failedTask).toContain(t('Common.retry'))
    expect(failedTask).toContain('<button')

    const failedMember = renderToStaticMarkup(createElement(TaskChatPendingNotice, { member: true, failed: true, onRetry() {} }))
    expect(failedMember).toContain('role="alert"')
    expect(failedMember).toContain(t('TaskChat.memberConversationLoadFailed'))
    expect(failedMember).toContain(t('Common.retry'))

    const loadingMember = renderToStaticMarkup(createElement(TaskChatPendingNotice, { member: true, failed: false, onRetry() {} }))
    expect(loadingMember).toContain('role="status"')
    expect(loadingMember).toContain('aria-busy="true"')
    expect(loadingMember).toContain(t('TaskChat.loadingMemberConversation'))
    expect(loadingMember).not.toContain(t('Common.retry'))
  })
})

describe('task chat conversation loading state', () => {
  it('moves a failed task chat back to loading on retry and shows it once it loads', () => {
    const id = conversation.id
    const absent = { conversationId: id, conversation: undefined, memberChatId: null, memberConversation: undefined, starting: false }
    let loads: ChatLoads = {}
    expect(taskChatBody({ ...absent, loads }).kind).toBe('loading')

    loads = chatLoads(loads, { kind: 'start', id })
    expect(loads[id]).toBe('loading')
    expect(taskChatBody({ ...absent, loads }).kind).toBe('loading')

    loads = chatLoads(loads, { kind: 'settled', id, loaded: false })
    expect(loads[id]).toBe('failed')
    expect(taskChatBody({ ...absent, loads }).kind).toBe('failed')

    loads = chatLoads(loads, { kind: 'start', id })
    expect(loads[id]).toBe('loading')
    expect(taskChatBody({ ...absent, loads }).kind).toBe('loading')

    loads = chatLoads(loads, { kind: 'settled', id, loaded: true })
    expect(loads[id]).toBeUndefined()
    expect(taskChatBody({ ...absent, conversation, loads })).toEqual({ kind: 'conversation', conversation })
    // A stale failure never hides a conversation that is already in the store.
    expect(taskChatBody({ ...absent, conversation, loads: { [id]: 'failed' } }).kind).toBe('conversation')
  })

  it('uses the same loading, failure and success states for a member chat', () => {
    const base = { conversationId: conversation.id, conversation, memberConversation: undefined, starting: false }
    expect(taskChatBody({ ...base, memberChatId: memberConversation.id, loads: {} }).kind).toBe('member-loading')
    expect(taskChatBody({ ...base, memberChatId: memberConversation.id, loads: { [memberConversation.id]: 'failed' } }).kind).toBe('member-failed')
    expect(taskChatBody({ ...base, memberChatId: memberConversation.id, memberConversation, loads: { [memberConversation.id]: 'failed' } })).toEqual({ kind: 'member', conversation: memberConversation })
    expect(taskChatBody({ ...base, memberChatId: null, loads: {} }).kind).toBe('conversation')
  })

  it('keeps the starting state while core prepares the workspace, then surfaces a failed read', () => {
    const base = { conversationId: conversation.id, conversation: undefined, memberChatId: null, memberConversation: undefined, loads: { [conversation.id]: 'failed' as const } }
    expect(taskChatBody({ ...base, starting: true }).kind).toBe('starting')
    expect(taskChatBody({ ...base, starting: false }).kind).toBe('failed')
    expect(taskChatBody({ ...base, conversationId: null, starting: false }).kind).toBe('loading')
  })

  it('reports a failed read until a retry puts the conversation in the store', async () => {
    const id = conversation.id
    let reads = 0
    const load = async (target: string) => {
      reads += 1
      if (reads === 2) useCore.setState((state) => ({ conversations: { ...state.conversations, [target]: conversation } }))
    }
    await expect(loadChatConversation(id, load)).resolves.toBe(false)
    expect(useCore.getState().conversations[id]).toBeUndefined()
    await expect(loadChatConversation(id, load)).resolves.toBe(true)
    expect(useCore.getState().conversations[id]).toEqual(conversation)
    expect(reads).toBe(2)
  })

  it('treats a rejected read as a failure rather than success', async () => {
    await expect(loadChatConversation(conversation.id, async () => { throw new Error('network down') })).resolves.toBe(false)
    expect(useCore.getState().conversations[conversation.id]).toBeUndefined()
  })
})
