import { useEffect } from 'react'
import { create } from 'zustand'
import { openTodoCount, type RpcConnection, type TodoGroup } from '@antumi/protocol'
import { rpcErrorMessage, useCore } from './core-store'

// A conversation's to-dos as core last told, with whether core has answered for it at all: no entry
// is unknown (not read yet), while a loaded entry with no groups is core's answer that there are
// none. Keeping those apart stops a panel from showing "none" before it has asked.
export interface ConversationTodos {
  groups: readonly TodoGroup[]
  loaded: boolean
  // Why the last read failed, while core has not answered for the conversation yet.
  error: string | null
}

export interface OpenTodoCountState {
  count: number | null
  loaded: boolean
}

export type TodoPanelStatus = 'loading' | 'empty' | 'ready' | 'error'

// Each conversation's to-dos as core last told: read when one of its panels wants them, then kept
// current by todos.changed.
export const useTodoStore = create<Record<string, ConversationTodos>>()(() => ({}))

const UNKNOWN: ConversationTodos = { groups: [], loaded: false, error: null }

// Counts answers and live changes per conversation, so a slow list cannot overwrite a todos.changed
// notification or mutation answer that landed while it was out.
const revisions = new Map<string, number>()
const revision = (conversationId: string): number => revisions.get(conversationId) ?? 0

// todos.list, todos.open, the mutation answers and todos.changed all carry the conversation's whole
// list, empty or not: receiving one is core answering for that conversation.
export function receiveTodos(conversationId: string, groups: readonly TodoGroup[]): void {
  revisions.set(conversationId, revision(conversationId) + 1)
  useTodoStore.setState({ [conversationId]: { groups, loaded: true, error: null } })
}

// todos.open at connect lists only conversations with open to-dos. It fills conversations nothing
// else has answered for, and never replaces a full list a panel already read or is still reading.
export function receiveTodoOverview(entries: readonly { conversationId: string; groups: readonly TodoGroup[] }[]): void {
  const next: Record<string, ConversationTodos> = {}
  for (const { conversationId, groups } of entries) {
    if (useTodoStore.getState()[conversationId] === undefined) next[conversationId] = { groups, loaded: true, error: null }
  }
  if (Object.keys(next).length > 0) useTodoStore.setState(next)
}

// One read per conversation at a time: the header count, the inspector and the panel can all ask
// while the first list is still on its way, and a second ask would only repeat it.
const reading = new Map<string, { rpc: RpcConnection; done: Promise<void> }>()

// Read a conversation's list when nothing has answered for it yet. A failed read records why (not as
// empty) for the panel to retry; an answer from a replaced connection or overtaken by a live change
// is dropped.
export function loadTodos(conversationId: string, rpc: RpcConnection): Promise<void> {
  const current = reading.get(conversationId)
  if (current?.rpc === rpc) return current.done
  const seen = revision(conversationId)
  const done = rpc.call('todos.list', { id: conversationId }).then((groups) => {
    if (useCore.getState().rpc !== rpc || revision(conversationId) !== seen) return
    receiveTodos(conversationId, groups)
  }, (error: unknown) => {
    if (useCore.getState().rpc !== rpc || revision(conversationId) !== seen) return
    useTodoStore.setState({ [conversationId]: { groups: [], loaded: false, error: rpcErrorMessage(error) } })
  }).finally(() => {
    if (reading.get(conversationId)?.done === done) reading.delete(conversationId)
  })
  reading.set(conversationId, { rpc, done })
  return done
}

// A failed read stays on screen until the user asks again; the retry shares the in-flight read.
export function retryTodos(conversationId: string): void {
  const rpc = useCore.getState().rpc
  if (rpc) void loadTodos(conversationId, rpc)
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
    if (!shown || !rpc || !conversationId || known?.loaded || known?.error) return
    void loadTodos(conversationId, rpc)
  }, [shown, rpc, conversationId, known?.loaded, known?.error])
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
  if (!todos.loaded) return todos.error ? 'error' : 'loading'
  return todos.groups.length === 0 ? 'empty' : 'ready'
}

// The inspector tab's count: null until the conversation is loaded, so a tab never claims zero
// before core has answered; a loaded empty list is a real zero.
export function todoTabCount(todos: ConversationTodos): number | null {
  if (!todos.loaded) return todos.error ? 0 : null
  return openTodoCount(todos.groups)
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
