import { t } from '../i18n'
import { useEffect, useMemo, useReducer, useState } from 'react'
import type { AgentKind, ChatItem, Conversation, Discussion, DiscussionMember } from '@antumi/protocol'
import { openAgentCall, useAgentCalls, useAgentCallsSupported } from '../agent-calls'
import { pathShortener } from '../chat-state'
import { useWatchedChat } from '../chat-watch'
import { loadConversation, selectConversation, useCore } from '../core-store'
import { conversationSurface, ChatSurfaceContext } from './chat-surface'
import { PendingRequests } from './ChatDock'
import { ChatRoots } from './ChatMarkdown'
import type { RequestItem } from './ChatRequestCards'
import { ChatPaths } from './ChatToolCard'
import { AgentIcon } from './icons'
import { SlidingSegments } from './SlidingSegments'

type StateItem = Extract<ChatItem, { kind: 'state' }>

// An agent working for the page in a conversation of its own (a group chat member, a delegated
// agent) that waits on the user. open: its own conversation, where all of its turn is.
export type Waiter = { id: string; name: string; agent: AgentKind; conversationId: string; open: () => void }

// A member's own conversation, where all of its turn is: it is kept out of the list, so it may need
// fetching before it can be shown. A failed read stays on the group chat rather than opening a
// conversation the store does not have.
export async function openMember(member: DiscussionMember): Promise<void> {
  if (!useCore.getState().conversations[member.conversationId] && !(await loadConversation(member.conversationId))) return
  selectConversation(member.conversationId)
}

// What an agent asks of the user, answered here with the chat's own cards: its chat is held only
// while it waits. What the cards open beyond themselves (a plan, the changes, the browser) is in the
// agent's own conversation.
function WaiterRequest({ waiter, conversation }: { waiter: Waiter; conversation: Conversation }) {
  const items = useWatchedChat(waiter.conversationId)
  const pending = useMemo(() => items.filter((item): item is RequestItem => (item.kind === 'approval' || item.kind === 'question') && item.resolution === null), [items])
  const tools = useMemo(() => new Map(items.flatMap((item) => (item.kind === 'tool' ? [[item.id, item] as const] : []))), [items])
  const modes = useMemo(() => items.findLast((item): item is StateItem => item.kind === 'state')?.permissionModes ?? [], [items])
  const roots = useMemo(() => (conversation.projectPaths.length ? conversation.projectPaths : [conversation.workspacePath]), [conversation])
  const shorten = useMemo(() => pathShortener(roots), [roots])
  const surface = useMemo(() => {
    const open = () => waiter.open()
    return { ...conversationSurface(conversation), showPlan: open, showChanges: open, showFileChange: open, showBrowser: open, handoff: null, fork: null }
  }, [conversation, waiter])
  if (pending.length === 0) return <p className="agent-request-loading muted">{t('DashboardPanel.loading')}</p>
  return (
    <ChatSurfaceContext.Provider value={surface}>
      <ChatPaths.Provider value={shorten}>
        <ChatRoots.Provider value={roots}>
          <PendingRequests conversation={conversation} pending={pending} tools={tools} modes={modes} />
        </ChatRoots.Provider>
      </ChatPaths.Provider>
    </ChatSurfaceContext.Provider>
  )
}

export type MemberRequestLoad = { readonly id: string; readonly loading: boolean; readonly error: boolean }
type MemberRequestLoadEvent = { kind: 'start'; id: string } | { kind: 'settled'; id: string; loaded: boolean }

// A shown member's read: another member or a retry starts loading, a failure stays until then, and
// a reply for a member no longer shown never changes the current state.
export function memberRequestLoad(state: MemberRequestLoad | null, event: MemberRequestLoadEvent): MemberRequestLoad | null {
  if (event.kind === 'start') return state?.id === event.id && state.loading && !state.error ? state : { id: event.id, loading: true, error: false }
  if (state?.id !== event.id) return state
  return event.loaded ? null : { id: event.id, loading: false, error: true }
}

export type MemberRequestView =
  | { kind: 'loading' }
  | { kind: 'failed' }
  | { kind: 'ready'; conversation: Conversation }

// What the panel shows for the member on screen: its conversation once the store has it, so a late
// read or failure never hides it; otherwise the read in flight or its failure with a retry.
export function memberRequestView({ conversation, loading, error }: {
  conversation: Conversation | undefined
  loading: boolean
  error: boolean
}): MemberRequestView {
  if (conversation) return { kind: 'ready', conversation }
  return error && !loading ? { kind: 'failed' } : { kind: 'loading' }
}

// The panel reports its own read failure: the shared toast can be replaced by another action or
// hidden under a dialog while the request area is still on screen.
export function MemberRequestNotice({ view, onRetry }: { view: Exclude<MemberRequestView, { kind: 'ready' }>; onRetry: () => void }) {
  if (view.kind === 'loading') return <p className="agent-request-loading muted" role="status" aria-busy="true">{t('DashboardPanel.loading')}</p>
  return (
    <p className="agent-request-loading muted" role="alert">
      {t('ChatMentionMenu.loadFailed')}{' '}
      <button type="button" className="link-button" onClick={onRetry}>{t('Common.retry')}</button>
    </p>
  )
}

// The agents waiting on the user, above the page's composer: one at a time, a tab for each when
// several wait, so nothing needs their own conversations opened to be answered.
export function AgentRequests({ waiting, label }: { waiting: readonly Waiter[]; label: string }) {
  const conversations = useCore((s) => s.conversations)
  const [picked, setPicked] = useState<string | null>(null)
  const shown = waiting.find((waiter) => waiter.id === picked) ?? waiting[0]
  const conversation = shown ? conversations[shown.conversationId] : undefined
  const [load, dispatchLoad] = useReducer(memberRequestLoad, null)
  const [attempt, setAttempt] = useState(0)
  const memberLoad = shown && load?.id === shown.conversationId ? load : null
  // Their conversations are out of the list, so one may not be here yet. A failed read stays failed
  // until Retry asks again, so the effect cannot loop on the same failing request.
  useEffect(() => {
    if (!shown || conversation) return
    let active = true
    const id = shown.conversationId
    dispatchLoad({ kind: 'start', id })
    void loadConversation(id).then((loaded) => {
      if (active) dispatchLoad({ kind: 'settled', id, loaded })
    })
    return () => { active = false }
  }, [shown, conversation, attempt])
  if (!shown) return null
  const view = memberRequestView({ conversation, loading: memberLoad?.loading ?? false, error: memberLoad?.error ?? false })
  const retry = () => setAttempt((value) => value + 1)
  return (
    <section className="agent-requests" aria-label={label}>
      <div className="agent-requests-head">
        {waiting.length > 1
          ? <SlidingSegments className="segmented agent-requests-tabs" selection={shown.id} role="tablist" aria-label={label}>
            {waiting.map((waiter) => (
              <button key={waiter.id} type="button" role="tab" aria-selected={waiter === shown} tabIndex={waiter === shown ? 0 : -1} className="agent-requests-tab" onClick={() => setPicked(waiter.id)}>
                <AgentIcon agent={waiter.agent} />{waiter.name}
              </button>
            ))}
          </SlidingSegments>
          : <span className="agent-requests-who"><AgentIcon agent={shown.agent} />{t('AgentRequests.waits', { name: shown.name })}</span>}
        <span className="chat-dock-spacer" />
        <button type="button" className="link-button" onClick={shown.open}>{t('AgentRequests.openConversation')}</button>
      </div>
      {view.kind === 'ready'
        ? <WaiterRequest key={shown.id} waiter={shown} conversation={view.conversation} />
        : <MemberRequestNotice view={view} onRetry={retry} />}
    </section>
  )
}

// A group chat's members waiting on the user.
export function DiscussionRequests({ discussion }: { discussion: Discussion }) {
  const waiting = useMemo(() => discussion.members.filter((member) => member.status === 'awaiting').map((member): Waiter => ({
    id: member.id, name: member.name, agent: member.agent, conversationId: member.conversationId, open: () => void openMember(member)
  })), [discussion.members])
  return <AgentRequests waiting={waiting} label={t('AgentRequests.membersLabel')} />
}

// A conversation's delegated agents waiting on the user, answered in the conversation that sent them.
export function DelegationRequests({ conversation }: { conversation: Conversation }) {
  const supported = useAgentCallsSupported(conversation)
  const { calls } = useAgentCalls(supported ? conversation.id : null)
  const waiting = useMemo(() => (calls ?? []).filter((call) => call.state === 'awaiting').map((call): Waiter => ({
    id: call.id, name: call.profile.name, agent: call.profile.agent, conversationId: call.conversationId, open: () => void openAgentCall(call)
  })), [calls])
  return <AgentRequests waiting={waiting} label={t('AgentRequests.delegationsLabel')} />
}
