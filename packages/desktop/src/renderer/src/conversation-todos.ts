// Modified for Curia; see MODIFICATIONS.md.
import { useEffect } from 'react'
import { create } from 'zustand'
import { openTodoCount, type TodoGroup } from '@antumi/protocol'
import { perform, useCore } from './core-store'

// Each conversation's to-dos as core last told: read once a conversation's panel wants them, then
// kept current by todos.changed.
const useTodoStore = create<Record<string, readonly TodoGroup[]>>()(() => ({}))
export const todoSnapshot: () => Readonly<Record<string, readonly TodoGroup[]>> = useTodoStore.getState

const NONE: readonly TodoGroup[] = []

export const useTodoOverviewState = create<{ status: 'ready' | 'loading' | 'failed' }>()(() => ({ status: 'ready' }))

export function resetTodos(): void {
  useTodoStore.setState({}, true)
  useTodoOverviewState.setState({ status: 'ready' })
}

export async function refreshOpenTodos(): Promise<void> {
  const { rpc } = useCore.getState()
  if (!rpc?.features.includes('todo-overview') || useTodoOverviewState.getState().status === 'loading') return
  const before = todoSnapshot()
  useTodoOverviewState.setState({ status: 'loading' })
  const open = await rpc.call('todos.open', {}).catch(() => null)
  if (useCore.getState().rpc !== rpc) return
  if (open) {
    const current = todoSnapshot()
    // todos.open includes the whole list when any item is open. An omitted previously open
    // list needs re-reading by the inspector, since completed groups may still exist there.
    const merged = { ...current }
    for (const [id, groups] of Object.entries(before)) {
      if (groups === current[id] && openTodoCount(groups)) delete merged[id]
    }
    for (const { conversationId: id, groups } of open) {
      if (before[id] === current[id]) merged[id] = groups
    }
    useTodoStore.setState(merged, true)
  }
  useTodoOverviewState.setState({ status: open ? 'ready' : 'failed' })
}

export function receiveTodos(conversationId: string, groups: readonly TodoGroup[]): void {
  useTodoStore.setState({ [conversationId]: groups })
}

// Where core keeps to-dos and the user has not turned them off (ChatSettings.userTodos).
export function useTodosShown(): boolean {
  return useCore((s) => (s.rpc?.features.includes('conversation-todos') ?? false) && s.chatSettings?.userTodos !== false)
}

// Every conversation's to-dos known so far: those with something left, all read at connect
// (todos.open), and any other a panel has read since.
export function useAllTodos(): Readonly<Record<string, readonly TodoGroup[]>> {
  return useTodoStore((s) => s)
}

export function useTodoOverviewShown(): boolean {
  return useCore((s) => (s.rpc?.features.includes('todo-overview') ?? false) && s.chatSettings?.userTodos !== false)
}

// How many of a conversation's to-dos are not done, for a badge where the panel is closed.
export function useOpenTodoCount(conversationId: string | null): number {
  return openTodoCount(useConversationTodos(conversationId))
}

export async function loadConversationTodos(conversationId: string): Promise<void> {
  const owner = useCore.getState().rpc
  const overview = useTodoOverviewState.getState()
  if (!owner || overview.status === 'loading' || todoSnapshot()[conversationId] !== undefined) return
  const groups = await perform((rpc) => rpc.call('todos.list', { id: conversationId }))
  // A new overview also supersedes older single-chat reads for IDs absent from its response.
  if (groups && owner === useCore.getState().rpc && overview === useTodoOverviewState.getState() && todoSnapshot()[conversationId] === undefined) {
    receiveTodos(conversationId, groups)
  }
}

// The conversation's to-dos, read from core the first time they are wanted; empty until then and
// on a core that keeps none.
export function useConversationTodos(conversationId: string | null): readonly TodoGroup[] {
  const shown = useTodosShown()
  // Subscribe to the snapshot, since loading and ready can be batched into a single render.
  const overview = useTodoOverviewState((state) => state)
  const known = useTodoStore((s) => (conversationId ? s[conversationId] : undefined))
  useEffect(() => {
    if (!shown || !conversationId || known !== undefined || overview.status === 'loading') return
    void loadConversationTodos(conversationId)
  }, [shown, conversationId, known, overview])
  return known ?? NONE
}
