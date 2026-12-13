// Modified for Curia; see MODIFICATIONS.md.
import { conversationRecordFeed } from './conversation-record-feed'
import { useMemo, useSyncExternalStore } from 'react'
import { agentCallOpen, type AgentCall, type ChatItem, type Conversation, type RpcConnection } from '@antumi/protocol'
import { perform, selectConversation, useCore } from './core-store'
import { agentResultCallIds } from './delegation-delivery'

export async function openAgentCall(call: AgentCall): Promise<void> {
  const owner = useCore.getState().rpc
  const child = await perform((rpc) => rpc.call('conversations.get', { id: call.conversationId }))
  if (!child || owner !== useCore.getState().rpc || child.id !== call.conversationId) return
  useCore.setState((state) => ({ conversations: { ...state.conversations, [child.id]: child } }))
  selectConversation(child.id)
}

export const QUEUED_HINT = {
  parent: 'AgentProfiles.waitingForParent',
  writer: 'AgentProfiles.waitingForWriter',
  capacity: 'AgentProfiles.waitingForCapacity',
  unknown: 'AgentProfiles.waitingToStart'
} as const

export type CallFilter = 'all' | 'running' | 'attention' | 'completed'

export function filterAgentCalls(calls: readonly AgentCall[], parent: string, filter: CallFilter, search: string) {
  const needle = search.trim().toLowerCase()
  return calls.filter(call => {
    if (call.parentId !== parent) return false
    if (filter === 'running' && !agentCallOpen(call)) return false
    if (filter === 'attention' && call.state !== 'failed' && call.state !== 'awaiting') return false
    if (filter === 'completed' && call.state !== 'completed') return false
    return !needle || [call.profile.name, call.teamMember?.teamName, call.teamMember?.memberName, call.profile.agent,
      call.profile.model, call.reportedModel, call.instruction, call.error, call.result].some(text => text?.toLowerCase().includes(needle))
  }).sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id))
}

type CallsSnapshot = { calls: readonly AgentCall[] | null; error: string | null }
const EMPTY: CallsSnapshot = { calls: null, error: null }
const EMPTY_FEED = { getSnapshot: () => EMPTY, subscribe: (_listener: () => void) => () => {} }
const feeds = new WeakMap<RpcConnection, Map<string, ReturnType<typeof createCallsFeed>>>()

function createCallsFeed(rpc: RpcConnection, id: string) {
  return conversationRecordFeed(async () => (await rpc.call('agentCalls.list', { id })).filter(call => call.parentId === id),
    receive => rpc.on('agentCalls.changed', ({ call }) => { if (call.parentId === id) receive(call) }))
}

// Chat cards and the inspector share one subscription; late list replies cannot undo live updates.
export function agentCallsFeed(rpc: RpcConnection, id: string) {
  let pool = feeds.get(rpc)
  if (!pool) { pool = new Map(); feeds.set(rpc, pool) }
  let feed = pool.get(id)
  if (!feed) { feed = createCallsFeed(rpc, id); pool.set(id, feed) }
  return feed
}

export function useAgentCalls(id: string | null): CallsSnapshot {
  const rpc = useCore((state) => state.rpc)
  const feed = useMemo(() => rpc && id && rpc.features.includes('agent-profiles') ? agentCallsFeed(rpc, id) : EMPTY_FEED, [rpc, id])
  return useSyncExternalStore(feed.subscribe, feed.getSnapshot, EMPTY_FEED.getSnapshot)
}

export function isAgentCallResult(item: Pick<ChatItem, 'kind' | 'id'>): boolean {
  return agentResultCallIds(item).length > 0
}

// The inspector on its 委派 page; with a call, on that one, picked out and open.
export function showAgentCalls(inspector: 'task' | 'conversation', callId: string | null = null): void {
  // Highlight and navigation are separate. Live updates may keep the highlight indefinitely,
  // but only a new request should move the inspector (including selecting the same call twice).
  const reveal = callId ? { id: callId } : null
  if (inspector === 'task') useCore.setState({ inspectorOpen: true, taskInspectorTab: 'delegation', agentCallFocus: callId, agentCallReveal: reveal })
  else useCore.setState({ conversationInspectorOpen: true, conversationInspectorTab: 'delegation', agentCallFocus: callId, agentCallReveal: reveal })
}

export function revealAgentCall(request: { id: string }, record: HTMLElement): void {
  if (useCore.getState().agentCallReveal !== request) return
  // Reopening must also work if the user manually collapsed this already-highlighted record.
  for (const detail of record.querySelectorAll<HTMLDetailsElement>('.collaboration-record, .delegation-result')) detail.open = true
  // Scroll only the inspector, not the conversation behind it. Keep a long record's heading in view.
  const panel = record.closest<HTMLElement>('.inspector-body')
  if (panel) {
    const bounds = panel.getBoundingClientRect()
    const box = record.getBoundingClientRect()
    if (box.top < bounds.top || (box.height > panel.clientHeight && box.top >= bounds.bottom)) {
      panel.scrollTop += box.top - bounds.top
    } else if (box.height <= panel.clientHeight && box.bottom > bounds.bottom) {
      panel.scrollTop += box.bottom - bounds.bottom
    }
  } else {
    record.scrollIntoView({ block: 'nearest' })
  }
  useCore.setState({ agentCallReveal: null })
}

export function useAgentCallsSupported(conversation: Conversation | undefined): boolean {
  const supported = useCore((state) => state.rpc?.features.includes('agent-profiles') ?? false)
  return supported && Boolean(conversation && !conversation.parentConversationId && !conversation.discussionId && !conversation.squadRunId && !conversation.routineId && !conversation.helperOf)
}
