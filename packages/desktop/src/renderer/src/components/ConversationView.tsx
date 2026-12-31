// Modified for Curia; see MODIFICATIONS.md.
import './conversation-workspace.css'
import { maskedCredentialTitle } from '../credential-display'
import { useAgentCalls, useAgentCallsSupported } from '../agent-calls'
import { t, tr } from '../i18n'
import { RouteBadge } from './RouteBadge'
import { useHelper, useHelperSupported } from '../helper-conversations'
import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react'
import { usePlans } from '../chat-state'
import { markRoutineRunSeen, openBeside, openOverview, selectConversation, selectDiscussion, setConversationInspectorOpen, useCore, useWireLogShown } from '../core-store'
import { conversationGlyph, conversationState } from '../conversation-state'
import { BranchStatus } from './BranchStatus'
import { SourceLink } from './SourceLink'
import { ConversationChat } from './ConversationChat'
import { ConversationInspector } from './ConversationInspector'
import { useInspectorPresence } from './InspectorMotionPane'
import { ConversationStatus } from './ConversationStatus'
import { beginHandoff, newConversationFrom, renameConversation, useReuseConversationSupported } from './ConversationActions'
import { ClockIcon, CloseIcon, CopyIcon, ForkIcon, InspectorIcon, SplitIcon } from './icons'
import { useShortcutLabel } from '../keyboard-shortcuts'
import { DEFAULT_SIDE_PANEL_RATIO } from './side-panel-size'
import { useInspectorConversationListRoom } from './ConversationListToggle'
import { TitleEditor } from './TitleEditor'
import { useOpenTodoCountState, useTodosShown } from '../conversation-todos'
import { CONVERSATION_DRAG_TYPE, draggedConversation } from '../conversation-drag'
import { canSplit } from '../conversation-split'
import type { ConversationPane } from './conversation-pane'
import { ConversationHeaderContext } from './conversation-header-context'
import { canReuseConversation, type AgentKind, type Conversation } from '@antumi/protocol'

// Where a fork came from: a way back while the source is still here.
function ForkOrigin({ id }: { id: string }) {
  const source = useCore((state) => state.conversations[id])
  if (!source) return null
  const label = t('ConversationView.forkedFrom', { value1: maskedCredentialTitle(source.title) })
  return <button type="button" className="tool-button conversation-origin-icon" aria-label={label} data-tooltip={label} onClick={() => selectConversation(id)}><ForkIcon /></button>
}

// What the header's inspector button should show as an entry: panels known from the conversation
// itself (its projects, raw log, to-dos) are there at once; a panel that only exists once records
// or plans are read waits for the record list to settle, so the button and those tabs appear
// together instead of one by one.
export function conversationPanelHasContent(state: { inspectable: boolean; wire: boolean; todosShown: boolean; helper: boolean; calls: boolean; plans: boolean; delegationPending: boolean; requested?: boolean }): boolean {
  if (state.inspectable || state.wire || state.todosShown || state.requested) return true
  if (state.delegationPending) return false
  return state.helper || state.calls || state.plans
}

// Whether the conversation has anything for the inspector to show, and what its button says.
export function useConversationPanel(conversation: Conversation | undefined) {
  const id = conversation?.id ?? ''
  const delegationSupported = useAgentCallsSupported(conversation)
  const { calls, error: callsError } = useAgentCalls(delegationSupported ? id : null)
  const helperSupported = useHelperSupported(conversation)
  const helper = useHelper(helperSupported ? id : null)
  const plans = usePlans(id)
  const wire = useWireLogShown()
  const todosShown = useTodosShown()
  const { count: todoLeft } = useOpenTodoCountState(todosShown && conversation ? id : null)
  const wanted = useCore((state) => state.conversationInspectorTab)
  // A managed workspace is Curia's own scratch folder: nothing of the user's to compare, but the
  // inspector still shows the agent's plans.
  const inspectable = (conversation?.projectPaths.length ?? 0) > 0
  const delegationPending = delegationSupported && calls === null && callsError === null
  // A helper or plan the user just opened must not wait for the record list; that hold is only
  // for deciding what the header offers before anything is asked for.
  const requested = (wanted === 'helper' && helper !== null) || (wanted === 'plan' && plans.length > 0)
  const hasPanel = conversationPanelHasContent({ inspectable, wire, todosShown, helper: helper !== null, calls: (calls?.length ?? 0) > 0, plans: plans.length > 0, delegationPending, requested })
  const openTodos = todoLeft ?? 0
  const hint = openTodos > 0 ? t('ConversationView.inspectorToDos', { todoLeft: openTodos }) : inspectable ? t('ConversationView.viewChanges') : plans.length > 0 ? t('ConversationView.viewPlan') : wire ? t('ConversationView.viewRawData') : t('chatTools.listToDos')
  return { hasPanel, wire, todoLeft, hint }
}

// One conversation: the whole pane, or, in a split, one of its two columns (pane), whose header
// says which and closes the column rather than the conversation. A split's inspector is its own.
export function ConversationView({ id, pane }: { id: string; pane?: ConversationPane & { onClose: () => void } }) {
  const paneKey = useShortcutLabel(pane?.index === 1 ? 'focus-right' : 'focus-left')
  const conversation = useCore((state) => state.conversations[id])
  const helperSupported = useHelperSupported(conversation)
  const helper = useHelper(helperSupported ? id : null)
  // Stable, so the chat's surface is not rebuilt on every render.
  const openHandoff = useCallback((agent?: AgentKind) => {
    const current = useCore.getState().conversations[id]
    if (current) beginHandoff(current, agent)
  }, [id])
  const [renaming, setRenaming] = useState(false)
  const [busy, setBusy] = useState(false)
  const reuseSupported = useReuseConversationSupported()
  const inspectorOpen = useCore((state) => state.conversationInspectorOpen)
  const [panelRatio, setPanelRatio] = useState(DEFAULT_SIDE_PANEL_RATIO)
  const split = useRef<HTMLDivElement>(null)
  const { hasPanel, wire, todoLeft, hint } = useConversationPanel(conversation)
  const showInspector = !pane && hasPanel && inspectorOpen
  const inspectorPresent = useInspectorPresence(showInspector)
  useInspectorConversationListRoom(showInspector, split)
  // A conversation dragged from the list over the right half opens there, beside this one.
  const [dropping, setDropping] = useState(false)
  const routine = useCore((state) => state.routines.find((each) => each.id === conversation?.routineId) ?? null)
  const discussion = useCore((state) => (conversation?.discussionId ? state.discussions[conversation.discussionId] : undefined) ?? null)
  const routineId = conversation?.routineId ?? null
  const turn = conversation?.chat?.turn ?? null
  // Looking at a routine's conversation, with the window in front, is looking at its run: when
  // it opens, when the window comes back, and when the run ends while it is in view.
  useEffect(() => {
    if (!routineId) return
    const look = () => { if (document.hasFocus()) markRoutineRunSeen(id) }
    look()
    window.addEventListener('focus', look)
    return () => window.removeEventListener('focus', look)
  }, [id, routineId, turn])
  if (!conversation) return null
  // The agent starts with the next message and goes when idle: no continue or stop to press.
  const state = conversationState(conversation)
  const archived = conversation.archivedAt != null
  const groupMember = Boolean(conversation.discussionId)
  const memberName = discussion?.members.find((member) => member.conversationId === id)?.name
    ?? discussion?.formerMembers.find((member) => member.conversationId === id)?.name
    ?? conversation.title
  const action = async (run: () => Promise<unknown>) => {
    if (busy) return
    setBusy(true)
    await run()
    setBusy(false)
  }
  const rename = (title: string) => void action(() => renameConversation(id, title))
  // Finishing the header title editor removes the focused input; put focus back on the title
  // button that replaces it instead of letting it fall to the page body.
  const finishRename = () => {
    setRenaming(false)
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (window.document.activeElement !== window.document.body) return
      window.document.querySelector<HTMLElement>(`.conversation-header [data-conversation-id="${CSS.escape(conversation.id)}"]`)?.focus()
    }))
  }
  const inspecting = inspectorOpen && (!pane || pane.active)
  const dropProps = pane ? {} : {
    onDragOver: (event: DragEvent) => {
      if (!canSplit(conversation) || !event.dataTransfer.types.includes(CONVERSATION_DRAG_TYPE) || draggedConversation() === id) return
      event.preventDefault()
      event.dataTransfer.dropEffect = 'move'
      if (!dropping) setDropping(true)
    },
    onDragLeave: (event: DragEvent) => {
      if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) setDropping(false)
    },
    onDrop: (event: DragEvent) => {
      const dropped = event.dataTransfer.getData(CONVERSATION_DRAG_TYPE)
      setDropping(false)
      // An archived chat or other conversation that cannot stand in the list's split takes no drop.
      if (!canSplit(conversation)) return
      if (dropped && dropped !== id) {
        event.preventDefault()
        openBeside(dropped)
      }
    }
  }
  // Focusing the back column's inspector button would bring that column forward before the click
  // runs, turning its "open inspector" press into a close of the front column's inspector. Leave
  // that one button to its click handler, which brings the column forward and opens the panel.
  const activatePane = (event: { target: EventTarget | null }) => {
    if (pane && !pane.active && !(event.target instanceof Element && event.target.closest('[data-pane-inspector]'))) pane.focus()
  }
  const view = <section
    className={`detail terminal-view conversation-view${groupMember ? ' group-member-view' : ''}`}
    aria-label={pane ? t('ConversationView.pane', { value1: pane.index + 1, value2: maskedCredentialTitle(conversation.title) }) : t('ConversationView.conversation', { value1: maskedCredentialTitle(conversation.title) })}
    data-split-pane={pane ? pane.index + 1 : undefined}
    data-pane-active={pane ? pane.active : undefined}
    // Working anywhere in a column brings it to the front, the click or key going on as it was.
    onPointerDownCapture={pane && !pane.active ? activatePane : undefined}
    onFocusCapture={pane && !pane.active ? activatePane : undefined}
    {...dropProps}
  >
    <header className="detail-header conversation-header" data-group-member={groupMember || Boolean(conversation.parentConversationId) || undefined}>
      {pane && <button type="button" className="pane-chip" data-active={pane.active} aria-label={[t('ConversationView.paneLabel', { number: pane.index + 1, active: pane.active ? t('ConversationView.active') : '' }), paneKey].filter(Boolean).join(' · ')} data-tooltip={paneKey || undefined} onClick={pane.focus}>{pane.index + 1}</button>}
      {groupMember && (
        <button type="button" className="link-button group-member-back" title={discussion?.title} onClick={() => conversation.discussionId && selectDiscussion(conversation.discussionId)}>{t('ConversationView.backToGroupChat')}</button>
      )}
      <div className="header-meta">
        <div className="conversation-heading">
          <span className="chat-header-status"><ConversationStatus conversation={conversation} /></span>
          {groupMember ? <span className="terminal-view-title" title={maskedCredentialTitle(conversation.title)}>{maskedCredentialTitle(memberName)}</span> : renaming
            ? <TitleEditor title={conversation.title} label={t('ConversationList.conversationTitle')} onSave={rename} onDone={finishRename} />
            : <button type="button" className="terminal-view-title conversation-title" data-conversation-id={conversation.id} title={t('ConversationView.clickToRename', { value1: maskedCredentialTitle(conversation.title) })} disabled={busy} onClick={() => setRenaming(true)}>{maskedCredentialTitle(conversation.title)}</button>}
        </div>
        {conversation.route && conversation.route.reason !== 'served' && <RouteBadge conversation={conversation} />}
        {(groupMember ? state.label !== t('SquadWorkPanel.idle') : state.failed || conversationGlyph(conversation, false) === 'awaiting' || Boolean(conversation.chat?.request?.async)) && <span className={state.failed ? 'conversation-exit-failed' : 'muted'} title={state.detail ?? undefined}>{state.label}</span>}
        {archived && <span className="archived-tag">{t('ConversationList.archived')}</span>}
        {conversation.parentConversationId && <button type="button" className="link-button" onClick={() => selectConversation(conversation.parentConversationId ?? null)}>{t('AgentProfiles.parent')}</button>}
        {conversation.profile && <span className="muted">{conversation.profile.name}</span>}
        {conversation.forkedFromId && <ForkOrigin id={conversation.forkedFromId} />}
        {conversation.source && <span className="muted conversation-origin">{tr('ConversationView.investigate', { value1: conversation.source.name, value2: <SourceLink source={conversation.source} /> })}</span>}
        {routine && <span className="conversation-origin-icon" role="img" tabIndex={0} aria-label={t('ConversationView.fromRoutine', { value1: maskedCredentialTitle(routine.title) })} data-tooltip={t('ConversationView.fromRoutine', { value1: maskedCredentialTitle(routine.title) })}><ClockIcon /></span>}
      </div>
      <div className="toolbar">
        {!groupMember && conversation.projectPaths.length > 0 && <BranchStatus target={{ kind: 'conversation', id }} updatedAt={conversation.updatedAt} compact />}
        {reuseSupported && canReuseConversation(conversation) && <button type="button" className="tool-button" aria-label={t('ConversationActions.newWithSameConfiguration')} data-tooltip={t('ConversationView.startABlankConversationWithTheCurrentConfiguration')} disabled={busy} onClick={() => void action(() => newConversationFrom(conversation))}><CopyIcon /></button>}
        {hasPanel && (
          <button
            type="button"
            className="tool-button"
            aria-label={todoLeft != null && todoLeft > 0 ? t('ConversationView.inspectorToDos_739', { todoLeft: todoLeft }) : t('ConversationView.inspector')}
            aria-pressed={inspecting}
            data-tooltip={inspecting ? t('ConversationView.collapseInspector') : hint}
            data-pane-inspector=""
            onClick={() => {
              if (pane && !pane.active) {
                pane.focus()
                setConversationInspectorOpen(true)
                return
              }
              setConversationInspectorOpen(!inspecting)
            }}
          >
            <InspectorIcon />
            {helper?.chat?.turn === 'awaiting' && <span className="helper-attention-dot tool-button-dot" role="img" aria-label={t('ConversationView.helperNeedsYourResponse')} />}
            {!inspecting && todoLeft != null && todoLeft > 0 && <span className="tool-button-badge" aria-hidden="true">{todoLeft}</span>}
          </button>
        )}
        <span className="toolbar-separator" aria-hidden="true" />
        {pane
          ? <button type="button" className="tool-button" aria-label={t('ConversationView.closeThisPane')} data-tooltip={t('ConversationView.closeThisPane')} onClick={pane.onClose}><CloseIcon /></button>
          : <button type="button" className="tool-button" aria-label={t('Common.close')} data-tooltip={t('Common.close')} onClick={openOverview}><CloseIcon /></button>}
      </div>
    </header>
    <div className="terminal-body">
      <ConversationHeaderContext.Provider value={id}>
        <ConversationChat conversation={conversation} onHandoff={conversation.discussionId || conversation.parentConversationId ? undefined : openHandoff} />
      </ConversationHeaderContext.Provider>
    </div>
    {dropping && <div className="split-drop" aria-hidden="true"><SplitIcon /><strong>{t('ConversationView.releaseToOpenInARightSplitPane')}</strong></div>}
  </section>
  if (pane) return view
  // The inspector stands beside the whole conversation, header and all, as it does beside a split.
  return (
    <div className="conversation-split" ref={split}>
      <div className="inspector-motion-primary">{view}</div>
      {inspectorPresent && <ConversationInspector shown={showInspector} conversation={conversation} widthRatio={panelRatio} onWidthRatioChange={setPanelRatio} wire={wire} />}
    </div>
  )
}
