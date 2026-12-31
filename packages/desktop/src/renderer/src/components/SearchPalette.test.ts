// Modified for Curia; see MODIFICATIONS.md.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { Conversation, createRpcClient, type RpcConnection } from '@antumi/protocol'
import { useCore } from '../core-store'
import { t } from '../i18n'
import { DEFAULT_PREFERENCES, usePreferences } from '../preferences'
import { SearchPalette, historyEmptyState } from './SearchPalette'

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
  // A store read outside a browser, in either way of making one, with a selector or whole.
  const make = <T>(initializer: StateCreator<T>) => {
    const store = zustand.create(initializer)
    return Object.assign((selector?: (state: T) => unknown) => (selector ? selector(store.getState()) : store.getState()), store)
  }
  return { ...zustand, create: <T>(initializer?: StateCreator<T>) => (initializer ? make(initializer) : make) }
})

vi.mock('../appearance', () => ({ isDarkTheme: () => false, onThemeChange: () => () => {} }))

const rpcWith = (features: readonly string[] = []): RpcConnection => ({
  ...createRpcClient(() => {}), features, close: () => {}, closed: new Promise<void>(() => {})
})
const cachedChat = Conversation.parse({
  id: '00000001-0000-4000-8000-000000000001', title: '缓存会话', titleLocked: false, agent: 'claude',
  workspacePath: '/w', projectPaths: [], managedWorkspace: false, sessionId: null, createdAt: 1, updatedAt: 2
})
const renderHistory = () => renderToStaticMarkup(createElement(SearchPalette, { initial: 'conversations' }))

beforeEach(() => {
  useCore.setState({ ...useCore.getInitialState(), connection: 'connecting', rpc: null, conversations: {}, discussions: {}, tasks: {} }, true)
  usePreferences.setState(DEFAULT_PREFERENCES, true)
})

describe('history empty state', () => {
  it('only holds the empty history for a known pending connection with an empty query', () => {
    expect(historyEmptyState('connecting', true, '')).toBe('connecting')
    expect(historyEmptyState('waiting-for-core', true, '')).toBe('waiting-for-core')
    expect(historyEmptyState('connected', true, '')).toBeNull()
    // A state from a client without the connection field keeps its old behavior.
    expect(historyEmptyState(undefined, true, '')).toBeNull()
    expect(historyEmptyState('connecting', true, 'quota')).toBeNull()
    expect(historyEmptyState('connecting', false, '')).toBeNull()
  })
})

describe('history palette while disconnected', () => {
  it('says it is still connecting instead of calling the history empty', () => {
    const html = renderHistory()
    expect(html).toContain(t('SettingsPage.connecting'))
    expect(html).toMatch(/<p class="search-palette-notice" role="status">/)
    expect(html).not.toContain(t('ConversationList.noConversationsYetClickAtTheTopRight'))
  })

  it('says it is waiting for core to start', () => {
    useCore.setState({ connection: 'waiting-for-core' })
    const html = renderHistory()
    expect(html).toContain(t('SettingsPage.waitingForCoreToStart'))
    expect(html).not.toContain(t('ConversationList.noConversationsYetClickAtTheTopRight'))
  })

  it('keeps cached history visible and still says the connection is on its way', () => {
    useCore.setState({ conversations: { [cachedChat.id]: cachedChat } })
    const html = renderHistory()
    expect(html).toContain(cachedChat.title)
    expect(html).toContain(t('SettingsPage.connecting'))
    expect(html).not.toContain(t('ConversationList.noConversationsYetClickAtTheTopRight'))
  })

  it('keeps the empty history once a connected core has no conversations', () => {
    useCore.setState({ connection: 'connected', rpc: rpcWith() })
    const html = renderHistory()
    expect(html).toContain(t('ConversationList.noConversationsYetClickAtTheTopRight'))
    expect(html).not.toContain(t('SettingsPage.connecting'))
    expect(html).not.toContain(t('SettingsPage.waitingForCoreToStart'))
  })

  it('keeps the old empty history for a state without a connection field', () => {
    useCore.setState({ connection: undefined as never, rpc: null })
    const html = renderHistory()
    expect(html).toContain(t('ConversationList.noConversationsYetClickAtTheTopRight'))
    expect(html).not.toContain(t('SettingsPage.connecting'))
  })
})
