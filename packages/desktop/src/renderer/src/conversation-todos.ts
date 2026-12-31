import { useEffect } from 'react'
import { create } from 'zustand'
import { openTodoCount, type RpcConnection, type TodoGroup } from '@antumi/protocol'
import { perform, useCore } from './core-store'

// A conversation's to-dos as core last told, with whether core has answered for it at all: no entry
// is unknown (not read yet), while a loaded entry with no groups is core's answer that there are
// none. Keeping those apart stops a panel from showing "none" before it has asked.
export interface ConversationTodos {
  groups: readonly TodoGroup[]
  loaded: boolean
}

export interface OpenTodoCountState {
  count: number | null
  loaded: boolean
}

export type TodoPanelStatus = 'loading' | 'empty' | 'ready'

// Each conversation's to-dos as core last told: read when one of its panels wants them, then kept
// current by todos.changed.
export const useTodoStore = create<Record<string, ConversationTodos>>()(() => ({}))

const UNKNOWN: ConversationTodos = { groups: [], loaded: false }

// todos.list, todos.open, the mutation answers and todos.changed all carry the conversation's whole
// list, empty or not: receiving one is core answering for that conversation.
export function receiveTodos(conversationId: string, groups: readonly TodoGroup[]): void {
  useTodoStore.setState({ [conversationId]: { groups, loaded: true } })
}

// One read per conversation at a time: the header count, the inspector and the panel can all ask
// while the first list is still on its way, and a second ask would only repeat it.
const reading = new Map<string, { rpc: RpcConnection; done: Promise<void> }>()

// Read a conversation's list when nothing has answered for it yet. A failed read leaves it unknown
// (not empty), and an answer from a connection that has since been replaced is dropped.
export function loadTodos(conversationId: string, rpc: RpcConnection): Promise<void> {
  const current = reading.get(conversationId)
  if (current?.rpc === rpc) return current.done
  const done = perform((call) => call.call('todos.list', { id: conversationId })).then((groups) => {
    if (groups && useCore.getState().rpc === rpc) receiveTodos(conversationId, groups)
  }).finally(() => {
    if (reading.get(conversationId)?.done === done) reading.delete(conversationId)
  })
  reading.set(conversationId, { rpc, done })
  return done
}

// Where core keeps to-dos and the user has not turned them off (ChatSettings.userTodos).
export function useTodosShown(): boolean {
  return useCore((s) => (s.rpc?.features.includes('conversation-todos') ?? false) && s.chatSettings?.userTodos !== false)
}

// Every conversation's to-dos known so far, with whether each has been loaded: those with something
// left, all read at connect (todos.open), and any other a panel has read since.
export function useAllTodos(): Readonly<Record<string, ConversationTodos>> {
  return useTodoStore((s) => s)
}

export function useTodoOverviewShown(): boolean {
  return useCore((s) => (s.rpc?.features.includes('todo-overview') ?? false) && s.chatSettings?.userTodos !== false)
}

// The conversation's to-dos with their loaded state, read from core the first time they are wanted.
// Unknown stays distinct from an empty loaded list.
export function useConversationTodosState(conversationId: string | null): ConversationTodos {
  const shown = useTodosShown()
  const rpc = useCore((s) => s.rpc)
  const known = useTodoStore((s) => (conversationId ? s[conversationId] : undefined))
  useEffect(() => {
    if (!shown || !rpc || !conversationId || known !== undefined) return
    void loadTodos(conversationId, rpc)
  }, [shown, rpc, conversationId, known])
  return known ?? UNKNOWN
}

// The group list alone for callers that need no loaded state (empty until read and on a core that
// keeps none); new callers should use useConversationTodosState to tell unknown from empty.
export function useConversationTodos(conversationId: string | null): readonly TodoGroup[] {
  return useConversationTodosState(conversationId).groups
}

// What the panel shows: a pending skeleton only while core has not answered, the empty note only
// once a loaded list has no groups, and the groups (finished ones included) otherwise.
export function todoPanelStatus(todos: ConversationTodos): TodoPanelStatus {
  if (!todos.loaded) return 'loading'
  return todos.groups.length === 0 ? 'empty' : 'ready'
}

// The inspector tab's count: null until the conversation is loaded, so a tab never claims zero
// before core has answered; a loaded empty list is a real zero.
export function todoTabCount(todos: ConversationTodos): number | null {
  return todos.loaded ? openTodoCount(todos.groups) : null
}

export function openTodoState(todos: ConversationTodos): OpenTodoCountState {
  return { count: todoTabCount(todos), loaded: todos.loaded }
}

// How many of a conversation's to-dos are not done, for a badge where the panel is closed.
export function useOpenTodoCountState(conversationId: string | null): OpenTodoCountState {
  return openTodoState(useConversationTodosState(conversationId))
}

// A plain count for badges that only show when there is something left: unknown reads as zero, so
// nothing is drawn until core answers. Callers that could show a zero use useOpenTodoCountState.
export function useOpenTodoCount(conversationId: string | null): number {
  return useOpenTodoCountState(conversationId).count ?? 0
}
