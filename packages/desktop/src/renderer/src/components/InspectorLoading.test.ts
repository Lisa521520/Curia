// Modified for Curia; see MODIFICATIONS.md.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { AgentCall, createRpcClient, Task, type ChatItem, type Conversation, type RpcConnection, type TodoGroup } from '@antumi/protocol'
import { useAgentCalls } from '../agent-calls'
import { useCore } from '../core-store'
import { useChat } from '../chat-state'
import { receiveTodos, useTodoStore } from '../conversation-todos'
import { InspectorPanel, inspectorFileCount } from './Inspector'
import { ConversationInspector, conversationInspectorTabs } from './ConversationInspector'
import { TaskInspector, taskInspectorTabs } from './TaskInspector'
import { ConversationView, conversationPanelHasContent } from './ConversationView'

vi.mock('../agent-calls', async (importOriginal) => ({
  ...await importOriginal<typeof import('../agent-calls')>(),
  useAgentCalls: vi.fn(() => ({ calls: null, error: null }))
}))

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

const parent: Conversation = {
  id: '11111111-1111-4111-8111-111111111111', title: 'Main', titleLocked: false, agent: 'claude',
  workspacePath: '/w', projectPaths: [], managedWorkspace: true, sessionId: null, createdAt: 0, updatedAt: 0
}
const project: Conversation = { ...parent, id: '22222222-2222-4222-8222-222222222222', workspacePath: '/w', projectPaths: ['/w'], managedWorkspace: false }
const helper: Conversation = { ...parent, id: '33333333-3333-4333-8333-333333333333', helperOf: parent.id, title: '小助手', chat: { turn: 'awaiting' } }
const task = Task.parse({ id: 'task', title: 'Task', details: '', repos: [], dependsOn: [], conversationId: parent.id, status: 'running', agent: 'claude', createdAt: 0, updatedAt: 0 })
const call: AgentCall = AgentCall.parse({
  result: null, error: null, delivered: false, id: '44444444-4444-4444-8444-444444444444', parentId: parent.id,
  conversationId: '55555555-5555-4555-8555-555555555555', profile: { id: '66666666-6666-4666-8666-666666666666', name: '审查员', agent: 'codex', archivedAt: null, createdAt: 0, updatedAt: 0 },
  instruction: '检查变更', state: 'queued', readOnly: true, permissionMode: 'readOnly', createdAt: 10, updatedAt: 20
})
const plan: Extract<ChatItem, { kind: 'approval' }> = {
  id: 'p:1', stageId: 'stage', revision: 1, at: 0, kind: 'approval', requestId: '1', tool: 'ExitPlanMode', title: 'Plan', toolItemId: null,
  detail: '## Plan\n\nShip it.', decisions: ['allow', 'deny'], resolution: null
}
const group = (id: string, items: readonly { text: string; done: boolean }[]): TodoGroup => ({
  id, title: id, note: null, createdAt: 0, updatedAt: 0,
  items: items.map((item, index) => ({ id: `${id}-${index}`, text: item.text, owner: 'user' as const, done: item.done, createdAt: 0, doneAt: item.done ? 1 : null }))
})

function connect(features: string[], conversations: readonly Conversation[] = [parent]) {
  const client = createRpcClient(() => {})
  const rpc: RpcConnection = { ...client, features, close() {}, closed: new Promise(() => {}) }
  useCore.setState({ rpc, conversations: Object.fromEntries(conversations.map((conversation) => [conversation.id, conversation])) })
}

const renderInspector = (conversation: Conversation = parent) => renderToStaticMarkup(createElement(ConversationInspector, { conversation, widthRatio: 0.35, onWidthRatioChange() {} }))
const renderTaskInspector = (plans: readonly Extract<ChatItem, { kind: 'approval' }>[] = []) => renderToStaticMarkup(createElement(TaskInspector, { task, plans, widthRatio: 0.35, onWidthRatioChange() {} }))
const renderView = (id: string = parent.id) => renderToStaticMarkup(createElement(ConversationView, { id }))
const tabButton = (html: string, tab: string) => new RegExp(`<button[^>]*data-inspector-tab="${tab}"[^>]*>[\\s\\S]*?<\\/button>`).exec(html)?.[0] ?? ''
const tabText = (html: string, tab: string) => tabButton(html, tab).replace(/<[^>]+>/g, '')

beforeEach(() => {
  useCore.setState(useCore.getInitialState(), true)
  useChat.setState({}, true)
  useTodoStore.setState({}, true)
  vi.mocked(useAgentCalls).mockReturnValue({ calls: null, error: null })
})

describe('when the inspector has something to show', () => {
  it('shows panels the conversation itself decides at once, even while records are still out', () => {
    expect(conversationPanelHasContent({ inspectable: true, wire: false, todosShown: false, helper: false, calls: false, plans: false, delegationPending: true })).toBe(true)
    expect(conversationPanelHasContent({ inspectable: false, wire: true, todosShown: false, helper: false, calls: false, plans: false, delegationPending: true })).toBe(true)
    expect(conversationPanelHasContent({ inspectable: false, wire: false, todosShown: true, helper: false, calls: false, plans: false, delegationPending: true })).toBe(true)
    expect(conversationPanelHasContent({ inspectable: false, wire: false, todosShown: false, helper: true, calls: false, plans: false, delegationPending: true, requested: true })).toBe(true)
    connect(['agent-profiles'])
    useCore.setState({ conversations: { [project.id]: project } })
    expect(renderView(project.id)).toContain('aria-label="检查器"')
  })

  it('holds a helper-only entry until the record list settles, so the button and its tab arrive together', () => {
    connect(['agent-profiles', 'conversation-helper'], [parent, helper])
    expect(renderView()).not.toContain('aria-label="检查器"')
    expect(renderInspector()).not.toContain('data-inspector-tab="helper"')
    vi.mocked(useAgentCalls).mockReturnValue({ calls: [], error: null })
    expect(renderView()).toContain('aria-label="检查器"')
    expect(renderInspector()).toContain('data-inspector-tab="helper"')
  })

  it('settles the entry when the record read fails, rather than hiding a helper forever', () => {
    connect(['agent-profiles', 'conversation-helper'], [parent, helper])
    vi.mocked(useAgentCalls).mockReturnValue({ calls: null, error: 'agent calls unavailable' })
    expect(renderView()).toContain('aria-label="检查器"')
    expect(renderInspector()).toContain('data-inspector-tab="helper"')
  })

  it('offers a to-do inspector at once and adds its badge only once the count is known', () => {
    connect(['conversation-todos'])
    expect(renderView()).toContain('aria-label="检查器"')
    expect(renderView()).not.toContain('tool-button-badge')
    receiveTodos(parent.id, [group('plan', [{ text: 'one', done: false }])])
    const loaded = renderView()
    expect(loaded).toContain('tool-button-badge')
    expect(loaded).toContain('aria-label="检查器')
  })

  it('keeps a plan tab waiting with the helper and calls instead of inserting it on its own', () => {
    connect(['agent-profiles'])
    useChat.setState({ [parent.id]: { items: [plan], before: null } })
    expect(renderInspector()).not.toContain('data-inspector-tab="plan"')
    vi.mocked(useAgentCalls).mockReturnValue({ calls: [], error: null })
    expect(renderInspector()).toContain('data-inspector-tab="plan"')
  })

  it('opens the helper or plan the user already asked for without waiting for the record list', () => {
    connect(['agent-profiles', 'conversation-helper'], [parent, helper])
    useCore.setState({ conversationInspectorOpen: true, conversationInspectorTab: 'helper' })
    expect(renderView()).toContain('aria-label="检查器"')
    expect(renderView()).toContain('data-inspector-tab="helper"')
    useCore.setState({ conversationInspectorOpen: false, conversationInspectorTab: 'changes' })
    useCore.setState({ conversations: { [parent.id]: parent } })
    connect(['agent-profiles'])
    useChat.setState({ [parent.id]: { items: [plan], before: null } })
    useCore.setState({ conversationInspectorOpen: true, conversationInspectorTab: 'plan' })
    expect(renderView()).toContain('aria-label="检查器"')
    expect(renderView()).toContain('data-inspector-tab="plan"')
  })
})

describe('inspector tab order while records load', () => {
  it('keeps static tabs and holds helper, delegation and plan until records settle, then adds them in place', () => {
    const base = { helper: true, calls: null as readonly AgentCall[] | null, callsError: null as string | null, delegationSupported: true, inspectable: true, plans: [plan], todosShown: true, wire: true }
    expect(conversationInspectorTabs(base)).toEqual(['changes', 'branch', 'todos', 'wire'])
    expect(conversationInspectorTabs({ ...base, wanted: 'helper' })).toEqual(['helper', 'changes', 'branch', 'todos', 'wire'])
    expect(conversationInspectorTabs({ ...base, wanted: 'plan' })).toEqual(['changes', 'branch', 'plan', 'todos', 'wire'])
    const loaded = conversationInspectorTabs({ helper: true, calls: [call], callsError: null, delegationSupported: true, inspectable: true, plans: [plan], todosShown: true, wire: true })
    expect(loaded).toEqual(['helper', 'delegation', 'changes', 'branch', 'plan', 'todos', 'wire'])
    const empty = conversationInspectorTabs({ helper: true, calls: [], callsError: null, delegationSupported: true, inspectable: true, plans: [plan], todosShown: false, wire: false })
    expect(empty).toEqual(['helper', 'changes', 'branch', 'plan'])
    const failed = conversationInspectorTabs({ helper: true, calls: null, callsError: 'unavailable', delegationSupported: true, inspectable: false, plans: [plan], todosShown: false, wire: false })
    expect(failed).toEqual(['helper', 'plan'])
    const unsupported = conversationInspectorTabs({ helper: true, calls: null, callsError: null, delegationSupported: false, inspectable: false, plans: [], todosShown: false, wire: false })
    expect(unsupported).toEqual(['helper'])
  })

  it('does the same for a task inspector and keeps the tabs the task itself decides', () => {
    const base = { helper: true, calls: null as readonly AgentCall[] | null, callsError: null as string | null, delegationSupported: true, squadRuns: 1, worktree: true, pullRequests: 1, plans: 1, todosShown: true, wire: true, conversationId: parent.id }
    expect(taskInspectorTabs(base)).toEqual(['squad', 'changes', 'branch', 'pullRequest', 'todos', 'wire'])
    expect(taskInspectorTabs({ ...base, wanted: 'helper' })).toEqual(['helper', 'squad', 'changes', 'branch', 'pullRequest', 'todos', 'wire'])
    expect(taskInspectorTabs({ ...base, wanted: 'plan' })).toEqual(['squad', 'changes', 'branch', 'pullRequest', 'plan', 'todos', 'wire'])
    expect(taskInspectorTabs({ ...base, calls: [call] })).toEqual(['helper', 'delegation', 'squad', 'changes', 'branch', 'pullRequest', 'plan', 'todos', 'wire'])
    expect(taskInspectorTabs({ ...base, calls: null, callsError: 'unavailable' })).toEqual(['helper', 'squad', 'changes', 'branch', 'pullRequest', 'plan', 'todos', 'wire'])
    expect(taskInspectorTabs({ ...base, calls: [], wire: true, conversationId: null })).toEqual(['helper', 'squad', 'changes', 'branch', 'pullRequest', 'plan', 'todos'])
  })

  it('keeps the task inspector helper and plan tabs waiting for the same record read', () => {
    connect(['agent-profiles', 'conversation-helper'], [parent, helper])
    expect(renderTaskInspector([plan])).not.toContain('data-inspector-tab="helper"')
    expect(renderTaskInspector([plan])).not.toContain('data-inspector-tab="plan"')
    vi.mocked(useAgentCalls).mockReturnValue({ calls: [], error: null })
    expect(renderTaskInspector([plan])).toContain('data-inspector-tab="helper"')
    expect(renderTaskInspector([plan])).toContain('data-inspector-tab="plan"')
  })
})

describe('inspector tab counts while loading', () => {
  it('counts the files read so far, keeping loading apart from an error', () => {
    expect(inspectorFileCount(null, null)).toBeNull()
    expect(inspectorFileCount(null, 'unavailable')).toBe(0)
    expect(inspectorFileCount([], null)).toBe(0)
    expect(inspectorFileCount([{ files: [1, 2] }, { files: [3] }], null)).toBe(3)
  })

  it('reserves a digit slot instead of showing zero, and shows a real count once it is read', () => {
    const loading = renderToStaticMarkup(createElement(InspectorPanel, {
      label: 'Inspector', ratio: 0.35, onRatioChange() {}, tabs: ['changes', 'todos', 'source'], tab: 'changes', onTab() {},
      fileCount: null, todoCount: null, sourceCount: null, onRefresh() {}, onClose() {}, children: createElement('p', null, 'body')
    }))
    for (const tab of ['changes', 'todos', 'source']) {
      const button = tabButton(loading, tab)
      expect(button).toContain('data-loading=""')
      expect(button).toContain('min-width:2ch')
      expect(button).toContain('aria-hidden="true"')
      expect(tabText(loading, tab)).not.toMatch(/\d/)
    }
    const loaded = renderToStaticMarkup(createElement(InspectorPanel, {
      label: 'Inspector', ratio: 0.35, onRatioChange() {}, tabs: ['changes', 'todos', 'source'], tab: 'changes', onTab() {},
      fileCount: 3, todoCount: 0, sourceCount: 2, onRefresh() {}, onClose() {}, children: createElement('p', null, 'body')
    }))
    expect(tabText(loaded, 'changes')).toContain('3')
    expect(tabText(loaded, 'source')).toContain('2')
    expect(tabButton(loaded, 'todos')).toContain('data-empty="true"')
    expect(tabText(loaded, 'todos')).not.toMatch(/\d/)
    expect(tabButton(loaded, 'todos')).not.toContain('data-loading')
  })

  it('reserves the changes and to-do count slots in the inspectors until their reads answer', () => {
    connect(['conversation-todos'], [project])
    const loading = renderInspector(project)
    expect(tabButton(loading, 'changes')).toContain('data-loading=""')
    expect(tabButton(loading, 'todos')).toContain('data-loading=""')
    expect(tabText(loading, 'changes')).not.toMatch(/\d/)
    expect(tabText(loading, 'todos')).not.toMatch(/\d/)
    receiveTodos(project.id, [group('plan', [{ text: 'one', done: false }, { text: 'two', done: false }])])
    const loaded = renderInspector(project)
    expect(tabText(loaded, 'todos')).toContain('2')
    expect(tabButton(loaded, 'todos')).not.toContain('data-loading')
    expect(tabButton(loaded, 'changes')).toContain('data-loading=""')
  })

  it('does the same in the task inspector, and uses the task file read', () => {
    connect(['conversation-todos'], [parent])
    const loading = renderTaskInspector()
    expect(tabButton(loading, 'todos')).toContain('data-loading=""')
    expect(tabText(loading, 'todos')).not.toMatch(/\d/)
    receiveTodos(parent.id, [group('plan', [{ text: 'one', done: false }])])
    expect(tabText(renderTaskInspector(), 'todos')).toContain('1')
    connect([], [parent])
    const worktree = Task.parse({ ...task, repos: [{ path: '/w', worktreePath: '/wt', branch: 'work', startRef: 'HEAD' }] })
    const changes = renderToStaticMarkup(createElement(TaskInspector, { task: worktree, widthRatio: 0.35, onWidthRatioChange() {} }))
    expect(tabButton(changes, 'changes')).toContain('data-loading=""')
    expect(tabText(changes, 'changes')).not.toMatch(/\d/)
  })
})
