// Modified for Curia; see MODIFICATIONS.md.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import type { Conversation, RpcConnection, TodoGroup } from '@antumi/protocol'
import { useCore } from '../core-store'
import { receiveTodos, useTodoStore } from '../conversation-todos'
import { setLocale, t } from '../i18n'
import { ConversationInspector } from './ConversationInspector'
import { TodoPanel } from './TodoPanel'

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

// Read the stores' current state during render, as the app does in the browser; without this the
// server snapshot React asks for is the empty initial state.
vi.mock('zustand', async (importOriginal) => {
  const zustand = await importOriginal<typeof import('zustand')>()
  return { ...zustand, create: <T>() => (initializer: StateCreator<T>) => {
    const store = zustand.create(initializer)
    return Object.assign((selector: (state: T) => unknown) => selector(store.getState()), store)
  } }
})

const rpc = { features: ['conversation-todos'], call: async () => [], close() {}, closed: new Promise(() => {}) } as unknown as RpcConnection

const group = (id: string, title: string, items: readonly { text: string; done: boolean }[]): TodoGroup => ({
  id, title, note: null, createdAt: 0, updatedAt: 0,
  items: items.map((item, index) => ({ id: `${id}-${index}`, text: item.text, owner: 'user' as const, done: item.done, createdAt: 0, doneAt: item.done ? 1 : null }))
})

beforeEach(() => {
  setLocale('en')
  useCore.setState({ ...useCore.getInitialState(), rpc, chatSettings: { promptSuggestions: true, userTodos: true } }, true)
  useTodoStore.setState({}, true)
})

const render = (conversationId = 'chat') => renderToStaticMarkup(createElement(TodoPanel, { conversationId }))
const emptyNote = () => t('TodoPanel.noToDosYetWhenAgentListsThings')

describe('TodoPanel loading state', () => {
  it('holds the empty note and shows a delayed skeleton until core answers for the conversation', () => {
    const html = render()
    expect(html).toContain('aria-busy="true"')
    expect(html).toContain('todo-panel-skeleton')
    expect(html).toContain('role="status"')
    expect(html).toContain(t('DashboardPanel.loading'))
    // Three bars, revealed after the 120ms token rather than immediately.
    expect(html.match(/chat-skeleton-row/g)).toHaveLength(3)
    expect(html).toContain('animation-delay:var(--motion-tint)')
    expect(html).not.toContain(emptyNote())
    expect(html).not.toContain('todo-empty')
    expect(html).toContain(t('chatTools.toDos'))
  })

  it('does not claim an empty list for a conversation missing from the todo overview', () => {
    receiveTodos('other', [])
    const html = render()
    expect(html).toContain('todo-panel-skeleton')
    expect(html).not.toContain(emptyNote())
  })

  it('reports a failed read with a retry instead of leaving the skeleton up forever', () => {
    useTodoStore.setState({ chat: { groups: [], loaded: false, error: 'core unavailable' } })
    const html = render()
    expect(html).toContain('role="alert"')
    expect(html).toContain(t('TodoPanel.loadFailed'))
    expect(html).toContain(t('Common.retry'))
    expect(html).not.toContain('todo-panel-skeleton')
    expect(html).not.toContain(emptyNote())
    expect(html).not.toContain('aria-busy="true"')
  })

  it('shows the empty note once the loaded list is really empty', () => {
    receiveTodos('chat', [])
    const html = render()
    expect(html).toContain(emptyNote())
    expect(html).toContain('todo-empty')
    expect(html).not.toContain('todo-panel-skeleton')
    expect(html).not.toContain('aria-busy="true"')
  })
})

describe('TodoPanel loaded lists', () => {
  it('shows a preloaded list at once, as todos.open and todos.changed deliver it', () => {
    receiveTodos('chat', [group('plan', 'Release', [{ text: 'Tag the build', done: false }, { text: 'Write notes', done: true }])])
    const html = render()
    expect(html).toContain('Release')
    expect(html).toContain('Tag the build')
    expect(html).toContain('Write notes')
    expect(html).toContain('1/2')
    expect(html).not.toContain('todo-panel-skeleton')
    expect(html).not.toContain(emptyNote())
  })

  it('keeps a loaded list whose groups are all done as content, not as empty', () => {
    receiveTodos('chat', [group('done', 'Finished', [{ text: 'Shipped', done: true }])])
    const html = render()
    expect(html).toContain('Finished')
    expect(html).toContain('Shipped')
    expect(html).toContain('todo-finished')
    expect(html).toContain(t('OverviewView.allDone'))
    expect(html).not.toContain(emptyNote())
    expect(html).not.toContain('todo-panel-skeleton')
  })
})

describe('inspector todo count', () => {
  const conversation: Conversation = {
    id: 'chat', title: 'Chat', titleLocked: false, agent: 'claude',
    workspacePath: '/work', projectPaths: [], managedWorkspace: true, sessionId: null, createdAt: 0, updatedAt: 0
  }
  const renderInspector = () => {
    useCore.setState({ conversationInspectorTab: 'todos', conversations: { [conversation.id]: conversation } })
    return renderToStaticMarkup(createElement(ConversationInspector, { conversation, widthRatio: 0.35, onWidthRatioChange() {} }))
  }
  const todoTabText = (html: string) => {
    const button = /<button[^>]*data-inspector-tab="todos"[^>]*>[\s\S]*?<\/button>/.exec(html)?.[0] ?? ''
    return button.replace(/<[^>]+>/g, '')
  }

  it('does not put a zero on the tab before the list has loaded', () => {
    const html = renderInspector()
    expect(html).toContain('data-inspector-tab="todos"')
    expect(html).toContain('todo-panel-skeleton')
    expect(todoTabText(html)).toContain(t('chatTools.toDos'))
    expect(todoTabText(html)).not.toMatch(/\d/)
  })

  it('puts the loaded open count on the tab', () => {
    receiveTodos('chat', [group('plan', 'Release', [{ text: 'Tag the build', done: false }, { text: 'Write notes', done: false }])])
    const html = renderInspector()
    expect(html).not.toContain('todo-panel-skeleton')
    expect(todoTabText(html)).toContain('2')
  })
})
