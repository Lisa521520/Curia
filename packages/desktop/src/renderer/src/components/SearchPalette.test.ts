// Modified for Curia; see MODIFICATIONS.md.
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { Conversation, Discussion, Task, createRpcClient, type RpcConnection } from '@antumi/protocol'
import { forwardPanelShortcut } from '../desktop-bridge'
import { openConversationDraft, openDiscussionDraft, setNewTaskOpen, useCore } from '../core-store'
import { t } from '../i18n'
import { DEFAULT_PREFERENCES, usePreferences } from '../preferences'
import { chooseSearchFolder } from '../search-folder'
import { SEARCH_CATEGORIES } from '../search-palette'
import { SearchPalette, coreListWaitingState, historyEmptyState, paletteActions, runPaletteAction } from './SearchPalette'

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

// No DOM here: the query a user would type is seeded into the panel's own state, and the message
// search reply the RPC would give is handed to the panel as the map useMessageSearch builds from it.
const searchHarness = vi.hoisted(() => ({
  query: null as string | null,
  first: false,
  hits: [] as Array<{ conversationId: string; snippet: string }>
}))

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>()
  return {
    ...actual,
    useState: ((initial: unknown) => {
      if (searchHarness.first && searchHarness.query !== null) {
        searchHarness.first = false
        return [searchHarness.query, () => {}]
      }
      return actual.useState(initial)
    }) as unknown as typeof actual.useState
  }
})

vi.mock('../search-requests', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../search-requests')>()
  return {
    ...actual,
    useMessageSearch: (query: string) => ({
      value: query ? new Map(searchHarness.hits.map((hit) => [hit.conversationId, hit.snippet])) : undefined,
      pending: false, failed: false, disconnected: false, retry: () => {}
    })
  }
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
vi.mock('../search-folder', () => ({ chooseSearchFolder: vi.fn(() => true) }))
vi.mock('../desktop-bridge', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../desktop-bridge')>()
  return { ...actual, forwardPanelShortcut: vi.fn() }
})
vi.mock('../core-store', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../core-store')>()
  return { ...actual, openConversationDraft: vi.fn(), openDiscussionDraft: vi.fn(), setNewTaskOpen: vi.fn() }
})

const rpcWith = (features: readonly string[] = []): RpcConnection => ({
  ...createRpcClient(() => {}), features, close: () => {}, closed: new Promise<void>(() => {})
})
const cachedChat = Conversation.parse({
  id: '00000001-0000-4000-8000-000000000001', title: '缓存会话', titleLocked: false, agent: 'claude',
  workspacePath: '/w', projectPaths: [], managedWorkspace: false, sessionId: null, createdAt: 1, updatedAt: 2
})
const cachedTask = Task.parse({
  id: '00000002-0000-4000-8000-000000000002', title: '缓存任务', details: '', status: 'running', conversationId: null,
  repos: [], dependsOn: [], agent: 'claude', createdAt: 1, updatedAt: 2
})
const renderHistory = () => renderToStaticMarkup(createElement(SearchPalette, { initial: 'conversations' }))
const renderPalette = (initial: 'tasks' | 'agents' | 'projects' | 'actions') => renderToStaticMarkup(createElement(SearchPalette, { initial }))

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

describe('list palettes while the connection is being made', () => {
  it('says it is connecting instead of calling an empty task list nothing found', () => {
    const html = renderPalette('tasks')
    expect(html).toContain(t('SettingsPage.connecting'))
    expect(html).not.toContain(t('SearchPalette.noMatches'))
  })

  it('says it is waiting for core for empty agents and projects', () => {
    useCore.setState({ connection: 'waiting-for-core' })
    for (const initial of ['agents', 'projects'] as const) {
      const html = renderPalette(initial)
      expect(html).toContain(t('SettingsPage.waitingForCoreToStart'))
      expect(html).not.toContain(t('SearchPalette.noMatches'))
    }
  })

  it('still calls a connected, empty task list nothing found', () => {
    useCore.setState({ connection: 'connected', rpc: rpcWith() })
    const html = renderPalette('tasks')
    expect(html).toContain(t('SearchPalette.noMatches'))
    expect(html).not.toContain(t('SettingsPage.connecting'))
    expect(html).not.toContain(t('SettingsPage.waitingForCoreToStart'))
  })

  it('keeps cached tasks visible without calling them empty or holding them for the connection', () => {
    useCore.setState({ tasks: { [cachedTask.id]: cachedTask } })
    const html = renderPalette('tasks')
    expect(html).toContain(cachedTask.title)
    expect(html).not.toContain(t('SearchPalette.noMatches'))
    expect(html).not.toContain(t('SettingsPage.connecting'))
  })

  it('does not hold the local actions tab for the connection', () => {
    const html = renderPalette('actions')
    expect(html).toContain(t('SearchPalette.newChat'))
    expect(html).not.toContain(t('SettingsPage.connecting'))
    expect(html).not.toContain(t('SearchPalette.noMatches'))
  })

  it('only holds the core-list tabs with nothing cached', () => {
    expect(coreListWaitingState('connecting', 'tasks', '', false)).toBe('connecting')
    expect(coreListWaitingState('waiting-for-core', 'agents', '', false)).toBe('waiting-for-core')
    expect(coreListWaitingState('connecting', 'projects', 'repo', false)).toBe('connecting')
    expect(coreListWaitingState('connecting', 'files', '', false)).toBeNull()
    expect(coreListWaitingState('connecting', 'actions', '', false)).toBeNull()
    expect(coreListWaitingState('connecting', 'tasks', '', true)).toBeNull()
    expect(coreListWaitingState('connecting', 'tasks', 'build', false)).toBeNull()
    expect(coreListWaitingState('connected', 'tasks', '', false)).toBeNull()
  })
})

describe('palette actions', () => {
  const run = (id: 'new chat' | 'new task' | 'new group chat' | 'open folder', fileWindow: boolean) =>
    runPaletteAction({ id }, { fileWindow })

  beforeEach(() => {
    vi.mocked(forwardPanelShortcut).mockClear()
    vi.mocked(openConversationDraft).mockClear()
    vi.mocked(openDiscussionDraft).mockClear()
    vi.mocked(setNewTaskOpen).mockClear()
    vi.mocked(chooseSearchFolder).mockClear()
  })

  it('offers new chat, new task and new group chat in a file panel window', () => {
    expect(paletteActions(true, true).map(action => action.id)).toEqual(['new chat', 'open folder', 'new group chat', 'new task'])
  })

  it('forwards the three main-window actions from a file panel window instead of changing its own store', () => {
    run('new chat', true)
    run('new task', true)
    run('new group chat', true)
    expect(vi.mocked(forwardPanelShortcut).mock.calls).toEqual([
      [{ action: 'new-chat', addressFocused: false }],
      [{ action: 'new-task', addressFocused: false }],
      [{ action: 'new-group-chat', addressFocused: false }]
    ])
    expect(openConversationDraft).not.toHaveBeenCalled()
    expect(openDiscussionDraft).not.toHaveBeenCalled()
    expect(setNewTaskOpen).not.toHaveBeenCalled()
  })

  it('runs the same actions locally outside a file panel window', () => {
    run('new chat', false)
    run('new task', false)
    run('new group chat', false)
    expect(openConversationDraft).toHaveBeenCalledOnce()
    expect(setNewTaskOpen).toHaveBeenCalledExactlyOnceWith(true)
    expect(openDiscussionDraft).toHaveBeenCalledOnce()
    expect(forwardPanelShortcut).not.toHaveBeenCalled()
  })

  it('opens a folder in the window that asked, never by forwarding', () => {
    run('open folder', true)
    run('open folder', false)
    expect(chooseSearchFolder).toHaveBeenCalledTimes(2)
    expect(forwardPanelShortcut).not.toHaveBeenCalled()
    expect(openConversationDraft).not.toHaveBeenCalled()
    expect(openDiscussionDraft).not.toHaveBeenCalled()
    expect(setNewTaskOpen).not.toHaveBeenCalled()
  })
})

describe('palette category tabs', () => {
  const tabTags = (html: string) => html.match(/<button[^>]*role="tab"[^>]*>[^<]*<\/button>/g) ?? []

  it('keeps only the selected category in the Tab order and marks it selected', () => {
    const tabs = tabTags(renderPalette('tasks'))
    expect(tabs).toHaveLength(SEARCH_CATEGORIES.length)
    const selected = tabs.filter((tab) => tab.includes('aria-selected="true"'))
    expect(selected).toHaveLength(1)
    expect(selected[0]).toContain('tabindex="0"')
    expect(selected[0]).toContain(t('SearchPalette.tasks'))
    for (const tab of tabs.filter((tab) => tab !== selected[0])) {
      expect(tab).toContain('aria-selected="false"')
      expect(tab).toContain('tabindex="-1"')
    }
  })

  it('does not render category tabs in history mode', () => {
    expect(tabTags(renderHistory())).toEqual([])
  })
})

describe('message search results', () => {
  const discussion = (id: string, title: string) => Discussion.parse({
    id, title, topic: title, projectPaths: [], members: [], chairId: '00000099-0000-4000-8000-000000000099',
    maxRounds: 3, anonymous: false, state: 'done', step: null, round: 1, lastRound: 1, pinnedAt: null, archivedAt: null, createdAt: 1, updatedAt: 2
  })
  const bodyGroup = discussion('00000003-0000-4000-8000-000000000003', 'Release review')
  const titleGroup = discussion('00000004-0000-4000-8000-000000000004', 'QL583 planning')
  const snippet = '…The report confirms QL583…'
  // Seed the query as if typed, then render the panel with the reply useMessageSearch would hold.
  const renderQuery = (initial: 'all' | 'conversations' | 'text') => {
    searchHarness.query = 'QL583'
    searchHarness.first = true
    try { return renderToStaticMarkup(createElement(SearchPalette, { initial })) }
    finally { searchHarness.query = null; searchHarness.first = false }
  }

  beforeEach(() => {
    searchHarness.hits = [{ conversationId: bodyGroup.id, snippet }]
    useCore.setState({
      ...useCore.getInitialState(), connection: 'connected', rpc: rpcWith(['discussions']), conversations: {},
      discussions: { [bodyGroup.id]: bodyGroup, [titleGroup.id]: titleGroup }, tasks: {}
    }, true)
  })
  afterEach(() => { searchHarness.hits = [] })

  it('shows a group found only by a published post in history and all, with the post text as its detail', () => {
    for (const initial of ['conversations', 'all'] as const) {
      const html = renderQuery(initial)
      expect(html).toContain(bodyGroup.title)
      expect(html).toContain(snippet)
    }
  })

  it('keeps only body matches in the text tab, including a group and dropping a title-only one', () => {
    const html = renderQuery('text')
    expect(html).toContain(bodyGroup.title)
    expect(html).toContain(snippet)
    expect(html).not.toContain(titleGroup.title)
  })

  it('passes the message snippets through to history, group rows and text matching', () => {
    const source = readFileSync(new URL('./SearchPalette.tsx', import.meta.url), 'utf8')
    expect(source).toContain('historyEntries(allChats, allGroups, conversationProject, needle, snippets, includeArchived, external.entries, snippets)')
    expect(source).toContain('discussionEntries(allGroups, needle, conversationProject, snippets)')
    expect(source).toContain('textMatches(messageRows, snippets, snippets,')
  })
})
