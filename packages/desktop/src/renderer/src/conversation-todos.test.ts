// Modified for Curia; see MODIFICATIONS.md.
import { beforeEach, describe, expect, it } from 'vitest'
import type { RpcConnection, TodoGroup } from '@antumi/protocol'
import { useCore } from './core-store'
import { loadTodos, openTodoState, receiveTodos, todoPanelStatus, todoTabCount, useTodoStore } from './conversation-todos'

const group = (id: string, items: readonly { text: string; done: boolean }[]): TodoGroup => ({
  id, title: id, note: null, createdAt: 0, updatedAt: 0,
  items: items.map((item, index) => ({ id: `${id}-${index}`, text: item.text, owner: 'user' as const, done: item.done, createdAt: 0, doneAt: item.done ? 1 : null }))
})

function connection(call: (method: string, params: unknown) => Promise<unknown>): RpcConnection {
  return { features: ['conversation-todos', 'todo-overview'], call, close() {}, closed: new Promise(() => {}) } as unknown as RpcConnection
}

// perform() reads the connection from the core store, so a read needs it connected first.
function connect(rpc: RpcConnection): RpcConnection {
  useCore.setState({ rpc })
  return rpc
}

beforeEach(() => {
  useCore.setState(useCore.getInitialState(), true)
  useTodoStore.setState({}, true)
})

describe('todo loaded state', () => {
  it('keeps a conversation nobody has read unknown, not empty', () => {
    expect(useTodoStore.getState()['chat']).toBeUndefined()
    const unknown = { groups: [], loaded: false }
    expect(todoPanelStatus(unknown)).toBe('loading')
    expect(todoTabCount(unknown)).toBeNull()
    expect(openTodoState(unknown)).toEqual({ count: null, loaded: false })
  })

  it('shows the empty note only for a loaded empty list', () => {
    const empty = { groups: [], loaded: true }
    expect(todoPanelStatus(empty)).toBe('empty')
    expect(todoTabCount(empty)).toBe(0)
    expect(openTodoState(empty)).toEqual({ count: 0, loaded: true })
  })

  it('counts a loaded list and treats finished groups as loaded content', () => {
    const groups = [group('open', [{ text: 'one', done: false }, { text: 'two', done: true }]), group('done', [{ text: 'three', done: true }])]
    const loaded = { groups, loaded: true }
    expect(todoPanelStatus(loaded)).toBe('ready')
    expect(todoTabCount(loaded)).toBe(1)
    expect(openTodoState(loaded)).toEqual({ count: 1, loaded: true })
    const finishedOnly = { groups: [groups[1]!], loaded: true }
    expect(todoPanelStatus(finishedOnly)).toBe('ready')
    expect(todoTabCount(finishedOnly)).toBe(0)
  })
})

describe('reading todos', () => {
  it('marks the conversation loaded once todos.list answers, empty included', async () => {
    const rpc = connect(connection(async () => []))
    await loadTodos('chat', rpc)
    expect(useTodoStore.getState()['chat']).toEqual({ groups: [], loaded: true })
    expect(todoPanelStatus(useTodoStore.getState()['chat']!)).toBe('empty')
  })

  it('stores the groups a todos.list answer carries as loaded', async () => {
    const groups = [group('plan', [{ text: 'ship', done: false }])]
    const rpc = connect(connection(async () => groups))
    await loadTodos('chat', rpc)
    expect(useTodoStore.getState()['chat']).toEqual({ groups, loaded: true })
    expect(todoTabCount(useTodoStore.getState()['chat']!)).toBe(1)
  })

  it('leaves the list unknown when the read fails instead of calling it empty', async () => {
    const rpc = connect(connection(async () => { throw new Error('core unavailable') }))
    await loadTodos('chat', rpc)
    expect(useTodoStore.getState()['chat']).toBeUndefined()
    expect(useCore.getState().error).toBe('core unavailable')
  })

  it('shares one todos.list request while the same read is in flight', async () => {
    const pending = Promise.withResolvers<TodoGroup[]>()
    let calls = 0
    const rpc = connect(connection(() => { calls += 1; return pending.promise }))
    const first = loadTodos('chat', rpc)
    const second = loadTodos('chat', rpc)
    expect(calls).toBe(1)
    pending.resolve([group('plan', [{ text: 'ship', done: false }])])
    await Promise.all([first, second])
    expect(calls).toBe(1)
    expect(useTodoStore.getState()['chat']?.loaded).toBe(true)
  })

  it('asks again on a new connection and ignores the old answer', async () => {
    const oldReply = Promise.withResolvers<TodoGroup[]>()
    const oldRpc = connect(connection(() => oldReply.promise))
    const oldRead = loadTodos('chat', oldRpc)
    const newGroups = [group('plan', [{ text: 'new', done: false }])]
    const newRpc = connect(connection(async () => newGroups))
    await loadTodos('chat', newRpc)
    expect(useTodoStore.getState()['chat']).toEqual({ groups: newGroups, loaded: true })
    oldReply.resolve([group('plan', [{ text: 'old', done: true }])])
    await oldRead
    expect(useTodoStore.getState()['chat']).toEqual({ groups: newGroups, loaded: true })
  })
})

describe('todos.open and todos.changed', () => {
  it('treats lists received from open or changed notifications as loaded', () => {
    const open = [group('plan', [{ text: 'ship', done: false }])]
    receiveTodos('opened', open)
    receiveTodos('changed', [])
    expect(useTodoStore.getState()['opened']).toEqual({ groups: open, loaded: true })
    expect(useTodoStore.getState()['changed']).toEqual({ groups: [], loaded: true })
    expect(useTodoStore.getState()['unlisted']).toBeUndefined()
  })
})
