// Modified for Curia; see MODIFICATIONS.md.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { Conversation, createRpcClient, Task, type RpcConnection } from '@antumi/protocol'
import { useCore } from '../core-store'
import { t } from '../i18n'
import { DEFAULT_PREFERENCES, usePreferences } from '../preferences'
import { ConversationList, listsTaskRows, metaProjects, rowStatusText, waitsForConnection } from './ConversationList'

// Read the live store instead of Zustand's fixed SSR hydration snapshot.
vi.mock('zustand', async (importOriginal) => {
  const zustand = await importOriginal<typeof import('zustand')>()
  // A store read outside a browser, in either way of making one, with a selector or whole.
  const make = <T>(initializer: StateCreator<T>) => {
    const store = zustand.create(initializer)
    return Object.assign((selector?: (state: T) => unknown) => (selector ? selector(store.getState()) : store.getState()), store)
  }
  return { ...zustand, create: <T>(initializer?: StateCreator<T>) => (initializer ? make(initializer) : make) }
})

vi.mock('../appearance', () => ({ isDarkTheme: () => false, onThemeChange: () => () => {} }))

const chat = (patch: Partial<Conversation> = {}): Conversation => Conversation.parse({
  id: '11111111-1111-4111-8111-111111111111', title: '对话', titleLocked: false, agent: 'claude',
  workspacePath: '/w', projectPaths: [], managedWorkspace: false, sessionId: null, createdAt: 1, updatedAt: 1, ...patch
})

const id = (n: number) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`
const rpcWith = (features: readonly string[] = []): RpcConnection => ({
  ...createRpcClient(() => {}), features, close: () => {}, closed: new Promise<void>(() => {})
})
const cachedTask = Task.parse({
  id: id(50), title: '缓存任务', details: '', status: 'running', conversationId: id(51),
  repos: [], dependsOn: [], agent: 'claude', createdAt: 1, updatedAt: 2
})
const cachedTaskChat = Conversation.parse({
  id: id(51), title: '缓存任务', titleLocked: false, agent: 'claude', workspacePath: '/w', projectPaths: [],
  managedWorkspace: false, sessionId: null, taskId: cachedTask.id, createdAt: 1, updatedAt: 2
})
const renderList = () => renderToStaticMarkup(createElement(ConversationList))

beforeEach(() => {
  useCore.setState({ ...useCore.getInitialState(), connection: 'connecting', rpc: null, conversations: {}, discussions: {}, tasks: {} }, true)
  usePreferences.setState(DEFAULT_PREFERENCES, true)
})

describe('metaProjects', () => {
  it('leaves the primary project to its heading, naming only the others it reaches', () => {
    expect(metaProjects(['/code/antumi', '/code/orca', '/code/multica'], true)).toBe('+orca、multica')
    expect(metaProjects(['/code/antumi'], true)).toBeNull()
    expect(metaProjects([], true)).toBeNull()
    expect(metaProjects(['/code/antumi', '/code/orca'], false)).toBe('antumi、orca')
    expect(metaProjects([], false)).toBeNull()
    expect(metaProjects(['/work/Codex/2026-05-10/new-chat'], false)).toBeNull()
    expect(metaProjects(['/work/Codex/2026-05-10/new-chat', '/work/notes'], false)).toBe('notes')
    expect(metaProjects(['/work/new-chat'], false)).toBe('new-chat')
  })
})

describe('compact row labels', () => {
  it('names the status the icon rail shows instead of hiding it behind the title', () => {
    const running = chat({ sessionId: 's', chat: { turn: 'running' } })
    expect(rowStatusText(running, false)).toBe(t('ConversationList.running'))
    // Work in progress outranks an unseen reply, matching the ring.
    expect(rowStatusText(running, true)).toBe(t('ConversationList.running'))
    const idle = chat()
    expect(rowStatusText(idle, true)).toBe(t('ConversationStatus.newActivity'))
    expect(rowStatusText(idle, false)).toBe(t('SquadWorkPanel.idle'))
  })
})

describe('connection-aware list states', () => {
  it('only waits for known pending connection states', () => {
    expect(waitsForConnection('connecting')).toBe(true)
    expect(waitsForConnection('waiting-for-core')).toBe(true)
    expect(waitsForConnection('connected')).toBe(false)
    // A state from a client without the connection field keeps its old behavior.
    expect(waitsForConnection(undefined)).toBe(false)
  })

  it('lists cached task rows while waiting, then follows the connected core’s summary support', () => {
    expect(listsTaskRows(null, 'connecting')).toBe(true)
    expect(listsTaskRows(null, 'waiting-for-core')).toBe(true)
    expect(listsTaskRows(null, 'connected')).toBe(false)
    expect(listsTaskRows(null, undefined)).toBe(false)
    expect(listsTaskRows({ features: ['task-conversation-summaries'] }, 'connected')).toBe(true)
    expect(listsTaskRows({ features: [] }, 'connected')).toBe(false)
  })

  it('says it is still connecting instead of calling an empty cache empty', () => {
    const html = renderList()
    expect(html).toContain(t('SettingsPage.connecting'))
    expect(html).toContain('aria-busy="true"')
    expect(html).toMatch(/<p class="task-list-empty" role="status">/)
    expect(html).not.toContain(t('ConversationList.noConversationsYetClickAtTheTopRight'))
  })

  it('says it is waiting for core to start', () => {
    useCore.setState({ connection: 'waiting-for-core' })
    const html = renderList()
    expect(html).toContain(t('SettingsPage.waitingForCoreToStart'))
    expect(html).not.toContain(t('ConversationList.noConversationsYetClickAtTheTopRight'))
  })

  it('keeps the empty message once a connected core has no conversations', () => {
    useCore.setState({ connection: 'connected', rpc: rpcWith() })
    const html = renderList()
    expect(html).toContain(t('ConversationList.noConversationsYetClickAtTheTopRight'))
    expect(html).not.toContain(t('SettingsPage.connecting'))
    expect(html).not.toContain(t('SettingsPage.waitingForCoreToStart'))
    expect(html).not.toContain('aria-busy')
  })

  it('lists cached task conversations while the connection is still being made', () => {
    useCore.setState({ tasks: { [cachedTask.id]: cachedTask }, conversations: { [cachedTaskChat.id]: cachedTaskChat } })
    const html = renderList()
    expect(html).toContain(cachedTask.title)
    expect(html).toContain(`data-task-id="${cachedTask.id}"`)
    expect(html).not.toContain(t('ConversationList.noConversationsYetClickAtTheTopRight'))
    expect(html).not.toContain(t('SettingsPage.connecting'))
    expect(html).not.toContain('aria-busy')
  })

  it('keeps the old empty behaviour for a state without a connection field', () => {
    useCore.setState({ connection: undefined as never, rpc: null })
    const html = renderList()
    expect(html).toContain(t('ConversationList.noConversationsYetClickAtTheTopRight'))
    expect(html).not.toContain(t('SettingsPage.connecting'))
    expect(html).not.toContain('aria-busy')
  })
})
