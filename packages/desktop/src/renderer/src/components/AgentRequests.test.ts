// Modified for Curia; see MODIFICATIONS.md.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { createRpcClient, type Conversation, type DiscussionMember, type RpcConnection } from '@antumi/protocol'
import { t } from '../i18n'
import { useCore } from '../core-store'
import { AgentRequests, MemberRequestNotice, memberRequestLoad, memberRequestView, openMember, type MemberRequestLoad as LoadState } from './AgentRequests'

vi.hoisted(() => {
  const matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  const values = new Map<string, string>()
  const localStorage = {
    get length() { return values.size },
    key: (index: number) => [...values.keys()][index] ?? null,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, String(value)) },
    removeItem: (key: string) => { values.delete(key) },
    clear: () => { values.clear() }
  }
  vi.stubGlobal('window', { antumi: undefined, matchMedia, localStorage, addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('localStorage', localStorage)
  vi.stubGlobal('matchMedia', matchMedia)
  vi.stubGlobal('navigator', { userAgent: 'Windows', platform: 'Win32', languages: ['en-US'] })
})

// Read the live store instead of Zustand's fixed SSR hydration snapshot.
vi.mock('zustand', async (importOriginal) => {
  const zustand = await importOriginal<typeof import('zustand')>()
  const make = <T,>(initializer: StateCreator<T>) => {
    const store = zustand.create(initializer)
    return Object.assign((selector?: (state: T) => unknown) => (selector ? selector(store.getState()) : store.getState()), store)
  }
  return { ...zustand, create: <T,>(initializer?: StateCreator<T>) => (initializer ? make(initializer) : make) }
})
vi.mock('../chat-watch', () => ({ useWatchedChat: () => [] }))
vi.mock('../appearance', () => ({ isDarkTheme: () => false, onThemeChange: () => () => {} }))

const conversation: Conversation = {
  id: '00000001-0000-4000-8000-000000000001', title: 'Review', titleLocked: false, agent: 'claude',
  workspacePath: '/w', projectPaths: [], managedWorkspace: false, sessionId: null, createdAt: 1, updatedAt: 2
}
const member: DiscussionMember = {
  id: '00000001-0000-4000-8000-000000000002', conversationId: conversation.id, agent: 'claude',
  name: 'Alpha', model: null, effort: null, role: '', status: 'awaiting'
}
const waiter = { id: member.id, name: member.name, agent: member.agent, conversationId: member.conversationId, open() {} }

beforeEach(() => useCore.setState(useCore.getInitialState(), true))

const viewOf = (load: LoadState | null, stored?: Conversation) => memberRequestView({
  conversation: stored,
  loading: load?.loading ?? false,
  error: load?.error ?? false
})

describe('member request read state', () => {
  it('shows loading, then a failure with a retry, then the request once the conversation is in the store', () => {
    let load: LoadState | null = null
    expect(viewOf(load)).toEqual({ kind: 'loading' })

    load = memberRequestLoad(load, { kind: 'start', id: conversation.id })
    expect(load).toEqual({ id: conversation.id, loading: true, error: false })
    expect(viewOf(load)).toEqual({ kind: 'loading' })

    load = memberRequestLoad(load, { kind: 'settled', id: conversation.id, loaded: false })
    expect(load).toEqual({ id: conversation.id, loading: false, error: true })
    expect(viewOf(load)).toEqual({ kind: 'failed' })

    // Retry starts the same member's read again and clears the failure.
    load = memberRequestLoad(load, { kind: 'start', id: conversation.id })
    expect(load).toEqual({ id: conversation.id, loading: true, error: false })
    expect(viewOf(load)).toEqual({ kind: 'loading' })

    load = memberRequestLoad(load, { kind: 'settled', id: conversation.id, loaded: true })
    expect(load).toBeNull()
    expect(viewOf(load, conversation)).toEqual({ kind: 'ready', conversation })
  })

  it('keeps a conversation that is already in the store above a stale read or failure', () => {
    expect(memberRequestView({ conversation, loading: true, error: false })).toEqual({ kind: 'ready', conversation })
    expect(memberRequestView({ conversation, loading: false, error: true })).toEqual({ kind: 'ready', conversation })
    expect(memberRequestView({ conversation: undefined, loading: false, error: false })).toEqual({ kind: 'loading' })
  })

  it('starts the picked member fresh and ignores a reply for the member left behind', () => {
    const other = '00000001-0000-4000-8000-000000000009'
    let load = memberRequestLoad(null, { kind: 'start', id: conversation.id })
    load = memberRequestLoad(load, { kind: 'settled', id: conversation.id, loaded: false })
    expect(viewOf(load)).toEqual({ kind: 'failed' })

    load = memberRequestLoad(load, { kind: 'start', id: other })
    expect(load).toEqual({ id: other, loading: true, error: false })
    expect(viewOf(load)).toEqual({ kind: 'loading' })

    // A late failure for the member left behind must not fail the member now on screen.
    expect(memberRequestLoad(load, { kind: 'settled', id: conversation.id, loaded: false })).toBe(load)
    expect(viewOf(load)).toEqual({ kind: 'loading' })
    // A retry already loading is not restarted by a repeated start.
    expect(memberRequestLoad(load, { kind: 'start', id: other })).toBe(load)
  })
})

describe('member request notice (SSR)', () => {
  it('renders loading as a status without a retry button', () => {
    const html = renderToStaticMarkup(createElement(MemberRequestNotice, { view: { kind: 'loading' }, onRetry() {} }))
    expect(html).toContain('role="status"')
    expect(html).toContain('aria-busy="true"')
    expect(html).toContain(t('DashboardPanel.loading'))
    expect(html).not.toContain('role="alert"')
    expect(html).not.toContain(t('Common.retry'))
  })

  it('renders a failed read as an alert with a readable reason and a retry button', () => {
    const html = renderToStaticMarkup(createElement(MemberRequestNotice, { view: { kind: 'failed' }, onRetry() {} }))
    expect(html).toContain('role="alert"')
    expect(html).toContain(t('ChatMentionMenu.loadFailed'))
    expect(html).toContain(`>${t('Common.retry')}</button>`)
    expect(html).toContain('type="button"')
  })
})

describe('agent requests panel (SSR)', () => {
  it('shows a loading status under the header while the member conversation is missing', () => {
    const html = renderToStaticMarkup(createElement(AgentRequests, { waiting: [waiter], label: 'Waiting agents' }))
    expect(html).toContain(t('AgentRequests.waits', { name: 'Alpha' }))
    expect(html).toContain('role="status"')
    expect(html).toContain(t('DashboardPanel.loading'))
    expect(html).not.toContain('role="alert"')
    expect(html).not.toContain(t('Common.retry'))
  })

  it('shows the request area once the conversation is already in the store', () => {
    useCore.setState({ conversations: { [conversation.id]: conversation } })
    const html = renderToStaticMarkup(createElement(AgentRequests, { waiting: [waiter], label: 'Waiting agents' }))
    expect(html).not.toContain('role="alert"')
    expect(html).not.toContain('role="status"')
    expect(html).not.toContain(t('Common.retry'))
  })
})

describe('opening a member conversation', () => {
  function connect() {
    const sent: Array<{ id: number; method: string; params: unknown }> = []
    const client = createRpcClient((frame) => sent.push(JSON.parse(frame)))
    const rpc: RpcConnection = { ...client, features: [], close: () => {}, closed: new Promise(() => {}) }
    useCore.setState({ rpc, connection: 'connected' })
    return { rpc, sent }
  }

  it('selects the member once its conversation is loaded', async () => {
    const { rpc, sent } = connect()
    const opening = openMember(member)
    await vi.waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]).toMatchObject({ method: 'conversations.get', params: { id: conversation.id } })
    rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[0]?.id, result: conversation }))
    await opening
    expect(useCore.getState()).toMatchObject({ section: 'conversations', selectedConversationId: conversation.id })
    expect(useCore.getState().conversations[conversation.id]).toEqual(conversation)
  })

  it('stays on the group chat when the read fails, with the shared error still reported', async () => {
    const { rpc, sent } = connect()
    const opening = openMember(member)
    await vi.waitFor(() => expect(sent).toHaveLength(1))
    rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[0]?.id, error: { code: -32000, message: 'read failed' } }))
    await opening
    expect(useCore.getState().selectedConversationId).toBeNull()
    expect(useCore.getState().conversations[conversation.id]).toBeUndefined()
    expect(useCore.getState().error).toBe('read failed')
  })
})
