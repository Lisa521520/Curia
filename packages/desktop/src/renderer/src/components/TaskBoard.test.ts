// Modified for Curia; see MODIFICATIONS.md.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { Conversation, createRpcClient, Task, type RpcConnection } from '@antumi/protocol'
import { useCore } from '../core-store'
import { t } from '../i18n'
import { DEFAULT_PREFERENCES, usePreferences } from '../preferences'
import { TaskBoard, boardEmptyMessage, useBoardFilter } from './TaskBoard'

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
const renderBoard = () => renderToStaticMarkup(createElement(TaskBoard))

beforeEach(() => {
  useCore.setState({ ...useCore.getInitialState(), connection: 'connecting', rpc: null, tasks: {}, conversations: {}, discussions: {} }, true)
  usePreferences.setState(DEFAULT_PREFERENCES, true)
  useBoardFilter.setState({ query: '', project: null, agent: null, allDone: false, category: 'all', view: 'list' })
})

describe('board empty messages', () => {
  it('waits while the connection is on its way, whatever the filter says', () => {
    expect(boardEmptyMessage('connecting', false)).toBe('SettingsPage.connecting')
    expect(boardEmptyMessage('connecting', true)).toBe('SettingsPage.connecting')
    expect(boardEmptyMessage('waiting-for-core', false)).toBe('SettingsPage.waitingForCoreToStart')
    expect(boardEmptyMessage('waiting-for-core', true)).toBe('SettingsPage.waitingForCoreToStart')
  })

  it('keeps the real empty and no-match messages for a connected core and for a state without connection', () => {
    expect(boardEmptyMessage('connected', false)).toBe('TaskBoard.noTasks')
    expect(boardEmptyMessage('connected', true)).toBe('DependencyPicker.noMatchingTasks')
    expect(boardEmptyMessage(undefined, false)).toBe('TaskBoard.noTasks')
    expect(boardEmptyMessage(undefined, true)).toBe('DependencyPicker.noMatchingTasks')
  })
})

describe('connection-aware board states', () => {
  it('says it is still connecting instead of calling an empty cache empty', () => {
    const html = renderBoard()
    expect(html).toContain(t('SettingsPage.connecting'))
    expect(html).toContain('aria-busy="true"')
    expect(html).toMatch(/<p class="task-workspace-empty" role="status">/)
    expect(html).not.toContain(t('TaskBoard.noTasks'))
  })

  it('says it is waiting for core to start', () => {
    useCore.setState({ connection: 'waiting-for-core' })
    const html = renderBoard()
    expect(html).toContain(t('SettingsPage.waitingForCoreToStart'))
    expect(html).not.toContain(t('TaskBoard.noTasks'))
  })

  it('keeps the empty message once a connected core has no tasks', () => {
    useCore.setState({ connection: 'connected', rpc: rpcWith() })
    const html = renderBoard()
    expect(html).toContain(t('TaskBoard.noTasks'))
    expect(html).not.toContain(t('SettingsPage.connecting'))
    expect(html).not.toContain(t('SettingsPage.waitingForCoreToStart'))
    expect(html).not.toContain('aria-busy')
  })

  it('keeps cached tasks visible while the connection is still being made', () => {
    useCore.setState({ tasks: { [cachedTask.id]: cachedTask }, conversations: { [cachedTaskChat.id]: cachedTaskChat } })
    const html = renderBoard()
    expect(html).toContain(cachedTask.title)
    expect(html).toContain(`data-task-id="${cachedTask.id}"`)
    expect(html).not.toContain(t('TaskBoard.noTasks'))
    expect(html).not.toContain(t('SettingsPage.connecting'))
    expect(html).not.toContain('aria-busy')
  })

  it('does not report no matching tasks before the connection has answered', () => {
    useBoardFilter.setState({ query: 'missing' })
    const html = renderBoard()
    expect(html).toContain(t('SettingsPage.connecting'))
    expect(html).not.toContain(t('DependencyPicker.noMatchingTasks'))
    expect(html).not.toContain(t('TaskBoard.noTasks'))
  })

  it('also waits in the board view before calling an empty board empty', () => {
    useBoardFilter.setState({ view: 'board' })
    const pending = renderBoard()
    expect(pending).toContain(t('SettingsPage.connecting'))
    expect(pending).toContain('aria-busy="true"')
    expect(pending).not.toContain('task-board-columns')
    expect(pending).not.toContain(t('TaskBoard.noTasks'))

    useBoardFilter.setState({ view: 'list' })
    useCore.setState({ connection: 'connected', rpc: rpcWith() })
    const connected = renderBoard()
    expect(connected).toContain(t('TaskBoard.noTasks'))
    expect(connected).not.toContain('aria-busy')
  })

  it('keeps the old empty behaviour for a state without a connection field', () => {
    useCore.setState({ connection: undefined as never, rpc: null })
    const html = renderBoard()
    expect(html).toContain(t('TaskBoard.noTasks'))
    expect(html).not.toContain(t('SettingsPage.connecting'))
    expect(html).not.toContain('aria-busy')
  })
})

describe('list empty state for a picked status', () => {
  it('asks for another status when the picked one has no tasks, instead of saying there are none', () => {
    useCore.setState({
      connection: 'connected', rpc: rpcWith(),
      tasks: { [cachedTask.id]: cachedTask }, conversations: { [cachedTaskChat.id]: cachedTaskChat }
    })
    useBoardFilter.setState({ category: 'pending', view: 'list' })
    const html = renderBoard()
    expect(html).toContain(t('DependencyPicker.noMatchingTasks'))
    expect(html).not.toContain(t('TaskBoard.noTasks'))
    expect(html).not.toContain(cachedTask.title)
  })

  it('keeps the no-tasks message when all statuses are shown and there are none', () => {
    useCore.setState({ connection: 'connected', rpc: rpcWith(), tasks: {}, conversations: {} })
    useBoardFilter.setState({ category: 'all', view: 'list' })
    const html = renderBoard()
    expect(html).toContain(t('TaskBoard.noTasks'))
    expect(html).not.toContain(t('DependencyPicker.noMatchingTasks'))
  })

  it('keeps the picked column empty message in the board view', () => {
    useCore.setState({
      connection: 'connected', rpc: rpcWith(),
      tasks: { [cachedTask.id]: cachedTask }, conversations: { [cachedTaskChat.id]: cachedTaskChat }
    })
    useBoardFilter.setState({ category: 'pending', view: 'board' })
    const html = renderBoard()
    expect(html).toContain(t('DependencyPicker.noMatchingTasks'))
    expect(html).not.toContain(t('TaskBoard.noTasks'))
  })
})
