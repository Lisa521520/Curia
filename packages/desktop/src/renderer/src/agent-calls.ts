// Modified for Curia; see MODIFICATIONS.md.
import { conversationRecordFeed } from './conversation-record-feed'
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import type { AgentCall, ChatItem, Conversation } from '@antumi/protocol'
import { perform, selectConversation, useCore } from './core-store'
import { agentResultCallIds } from './delegation-delivery'

export async function openAgentCall(call: AgentCall): Promise<void> {
  const child = await perform((rpc) => rpc.call('conversations.get', { id: call.conversationId }))
  if (!child) return
  useCore.setState((state) => ({ conversations: { ...state.conversations, [child.id]: child } }))
  selectConversation(child.id)
}

type CallsSnapshot = { calls: readonly AgentCall[] | null; error: string | null }
const EMPTY: CallsSnapshot = { calls: null, error: null }
const EMPTY_FEED = { getSnapshot: () => EMPTY, subscribe: (_listener: () => void) => () => {} }
const feeds = conversationRecordFeed<AgentCall>({
  feature: 'agent-profiles',
  list: (rpc, id) => rpc.call('agentCalls.list', { id }),
  watch: (rpc, id, receive) => rpc.on('agentCalls.changed', ({ call }) => { if (call.parentId === id) receive(call) })
})

// Chat cards and the inspector share one subscription per conversation; it follows core, so a
// reconnect keeps loaded records until the new connection's list answers.
export function agentCallsFeed(id: string) {
  return feeds(id)
}

export function useAgentCalls(id: string | null): CallsSnapshot {
  const feed = useMemo(() => id ? agentCallsFeed(id) : EMPTY_FEED, [id])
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
  const rpc = useCore((state) => state.rpc)
  // The feature belongs to core, not to this socket: remember the last answer so a brief
  // disconnect neither drops loaded cards nor passes a null id to useAgentCalls.
  const profiles = useRef(rpc ? rpc.features.includes('agent-profiles') : false)
  useEffect(() => {
    if (rpc) profiles.current = rpc.features.includes('agent-profiles')
  }, [rpc])
  const supported = rpc ? rpc.features.includes('agent-profiles') : profiles.current
  return supported && Boolean(conversation && !conversation.parentConversationId && !conversation.discussionId && !conversation.squadRunId && !conversation.routineId && !conversation.helperOf)
}
