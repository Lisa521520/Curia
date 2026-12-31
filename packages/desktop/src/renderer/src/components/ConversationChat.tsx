// Modified for Curia; see MODIFICATIONS.md.
import { LayoutReveal } from './LayoutReveal'
import { ModelBrandIcon } from './ModelBrandIcon'
import { discussionModelId } from '../discussion-model-identity'
import { TeamCallCard } from './TeamCalls'
import { useTeamCalls } from '../team-calls'
import { getLocale, t, tr } from '../i18n'
import { HelperTurnCost } from './HelperTurnCost'
import { addQuote } from '../chat-quotes'
import { focusChatInput, handToHelper, useHelperSupported } from '../helper-conversations'
import { Fragment, createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { agentDescriptor, CODEX_IMAGE_GENERATION, cursorProviderError, isBrowserTool, isPlanApproval, isPreviewTool, chatReferencesIn, parseHandoffMessage, toolImagePath, type AgentKind, type ChatItem, type Conversation, type ConversationStage } from '@antumi/protocol'
import { ChatBrowserTabs, firstBrowserCall, shouldOpenBrowser, useWatchBrowserTabs } from '../browser-state'
import { ChatBrowserCard, ChatBrowserRun, ChatShotCard } from './ChatBrowserCard'
import { chatBlocks, finalReplies, foldsOfTools, itemKey, pathShortener, prependChatPage, previousTodos, saidText, stageAgents, thoughtDurations, timeline, useChat, type ChatBlock, type TimelineEntry, type TurnAgent, type TurnFile, type TurnDeliverable } from '../chat-state'
import { DelegationRequests } from './AgentRequests'
import { holdChat, retryChatWatch, useChatWatch } from '../chat-watch'
import { ChatDisclosureScope, ChatFindExpansion, setOpened, useDisclosure } from '../chat-disclosure'
import { claudeLoginNotice, isCompaction, noticeSummary, readableNotice } from '../chat-notices'
import { parseQuotes, withoutQuoteMarkers } from '../chat-quotes'
import { formatTokens, isSubagent, thoughtFor, workedFor } from '../chat-tools'
import { perform, useCore } from '../core-store'
import { shownAccountName } from '../agent-accounts'
import { ChatSurfaceContext, conversationSurface, useChatSurface, type ChatSurface } from './chat-surface'
import { forkConversation } from './ConversationActions'
import { editMessage, useMessageEdit } from '../message-edits'
import { agentLabel, chatDayAndTime, dayAndTime, messageTime } from '../labels'
import { usePreferences } from '../preferences'
import { ChatDock } from './ChatDock'
import { HistoryPageCache } from '../chat-history-index'
import { maskedCredentialText } from '../credential-display'
import { AgentDelegationResult } from './AgentDelegation'
import { isAgentCallResult, useAgentCalls, useAgentCallsSupported } from '../agent-calls'
import { withDelegations, withTeamDelegations } from '../delegation-timeline'
import { ChatDelegationGroup } from './ChatDelegationGroup'
import { ProjectRunNotice } from './ProjectRunNotice'
import { ChatImageStrip } from './ChatImages'
import { ChatMarkdown, ChatRoots } from './ChatMarkdown'
import { ChatUserText } from './ChatUserText'
import { ChatFilesContext, useChatContextMenu } from './ChatContextMenu'
import { ChatCopyRegion } from './ChatCopyRegion'
import { copyTextForItem } from '../message-copy'
import { ChatRunScope } from './ChatCodeRun'
import { ChatPlanLine } from './ChatPlan'
import { ChatRequestLine, type RequestItem } from './ChatRequestCards'
import { ChatSubagents } from './ChatSubagents'
import { ChatTodosLine, TodoHistory } from './ChatTodos'
import { ChatUsageLimitEntry } from './ChatUsageLimit'
import { ChatWorking, type WorkingPhase } from './ChatWorking'
import { CopyButton } from './CopyButton'
import { ChatEditsCard, ChatPaths, ChatToolCard, ChatToolRun, editDisclosures } from './ChatToolCard'
import { ChatMemoryOwner } from '../agent-memories'
import { ChatPreviewCard, ChatPreviewRun } from './ChatPreviewCard'
import { SelectionComment } from './SelectionComment'
import { effortLabel } from './ChatOptionsBar'
import { useChatTypeface } from '../chat-typeface'
import { chatFirstScreenPending, useChatSkeleton, useFreshEntries, useJustFinished } from '../chat-motion'
import { motionScrollBehavior, motionSettleMs } from '../motion'
import './message-motion.css'
import { acknowledgeInitialMessage, discardFailedInitialMessage, forgetInitialMessage, releaseInitialMessage, sendInitialMessage, useInitialMessages, type InitialMessage } from '../initial-messages'
import { acknowledgeChatDeliveries, discardChatDelivery, forgetChatDelivery, NO_DELIVERIES, useChatDeliveries, withChatDeliveries, type ChatDelivery } from '../chat-deliveries'
import { sendChatDelivery, synchronizeChatDelivery } from '../chat-delivery-send'
import { editInComposer } from '../composer-insertions'
import { Spinner } from './Spinner'
import { InvestigationReference } from './InvestigationReference'
import { TranslateButton, useTranslated } from './TranslateButton'
import { ChatFind, useChatFindState, type ChatHistoryResult } from './ChatFind'
import { ConversationRail, type ChatRailTurn } from './ConversationRail'
import { useChatBlockWindow } from '../chat-block-window'
import { ArrowDownIcon, ChevronDownIcon, ChevronRightIcon, EnterIcon, FileChangesIcon, ForkIcon, PencilIcon } from './icons'
import { StopBackground } from '../background-work'
import { activityOf } from '../chat-activity'
import { ChatActivityStep } from './ChatActivityStep'
import { TurnDeliverables } from './TurnDeliverables'
import { atBottom, bottomGap, ChatScrollFollow, opensHistoryDisclosure, restoreAfterFind, scrollKeyIntent } from '../chat-scroll-follow'

type ToolItem = Extract<ChatItem, { kind: 'tool' }>
const NO_ITEMS: ChatItem[] = []
const InvestigationPrompt = createContext<{ source: NonNullable<Conversation['source']>; title: string; messageKey: string } | null>(null)
// Scrolled back further than this, the list offers a way down to the latest.
const AWAY_SLACK = 240
// A message this close under the top edge already counts as the one in view.
const IN_VIEW_SLACK = 8
// How long the first screen waits for stage metadata before showing the history without it; the
// stages still paint when they arrive, but a hung read must not hold the chat behind its skeleton.
const STAGES_WAIT_MS = 2000

// What a turn sent and received, when the agent counted: "↑ 42k ↓ 6.8k".
function tokensText(item: Extract<ChatItem, { kind: 'turn' }>): string {
  if (!item.usage) return ''
  return 'total' in item.usage
    ? t('ConversationChat.totalTokens', { value1: formatTokens(item.usage.total) })
    : ` · ↑ ${formatTokens(item.usage.input)} ↓ ${formatTokens(item.usage.output)}`
}

// How a turn ended, how long it ran and what it cost: the one place the turn's totals read.
function turnText(item: Extract<ChatItem, { kind: 'turn' }>, hasReply = false): string {
  const took = (item.durationMs !== null ? ` · ${workedFor(item.durationMs)}` : '') + tokensText(item)
  // What opened a turn of the agent's own; an older core, or an agent that does not say, leaves it unnamed.
  const why = !item.resumed ? '' : item.resumedBy === 'command' ? t('ConversationChat.resumedAfterBackgroundCommand') : item.resumedBy === 'subagent' ? t('ConversationChat.resumedAfterSubAgentReturned') : t('ConversationChat.autoResumed')
  if (item.state === 'completed') {
    // On successful replies the outcome is implicit. Keep continuation causes and totals.
    return !why && (took || hasReply) ? took.replace(/^ · /, '') : t('ConversationChat.completed', { why: why, took: took })
  }
  if (item.state === 'interrupted') return t('ConversationChat.interrupted', { why: why, took: took, value3: item.error ? `：${readableNotice(item.error)}` : '' })
  return t('ConversationChat.failed', { why: why, took: took, value3: item.error ? `：${readableNotice(item.error)}` : '' })
}

function MessageTime({ at }: { at: number }) {
  return <time className="chat-message-time" dateTime={new Date(at).toISOString()} title={dayAndTime(at)}>{messageTime(at)}</time>
}

// A task's chat says where each stage ran: only planning beside the projects, or in its worktrees;
// and, once the task was redone, which go at it the stage belongs to.
function StageDivider({ conversationId, stage, task }: { conversationId: string; stage: ConversationStage; task: boolean }) {
  const attempts = useCore((s) => {
    const taskId = s.conversations[conversationId]?.taskId
    return taskId ? s.tasks[taskId]?.attempts : undefined
  })
  const where = stage.planOnly ? t('ConversationChat.readOnlyPlanning') : task ? t('ConversationChat.runningInWorktree') : ''
  const attempt = attempts && attempts.length > 0 ? t('ConversationChat.attempt', { value1: 1 + attempts.filter((each) => each.at <= stage.startedAt).length }) : ''
  const { byStage, current, latest, stageModel, liveTurn } = useContext(ChatAgent)
  // What this stage's turn actually ran with (where the driver recorded it), else as before.
  // A turn still running has no finished-turn snapshot yet: show the pick it is running on,
  // not the model the previous turn of this stage used.
  const stamp = stage.id === latest && (liveTurn === 'running' || liveTurn === 'awaiting') ? undefined : stageModel.get(stage.id)
  const model = stamp?.model ?? (stage.id === latest && current.agent === stage.agent ? current : byStage.get(stage.id))?.model
  return <div className="chat-stage" title={agentLabel(stage.agent)}>{model ? discussionModelId(stage.agent, model) ?? model : agentLabel(stage.agent)} · {chatDayAndTime(stage.startedAt)}{where}{attempt}</div>
}

// How long each finished thought took, by item key.
const Thoughts = createContext<ReadonlyMap<string, number>>(new Map())

// The turn item that closes a final reply, by the reply's block key: its outcome reads on the
// reply's own line of actions, and the turn's own line is left out.
const Endings = createContext<ReadonlyMap<string, TurnItem>>(new Map())
// Each call by its item id, for a request to be told by the call it asks about.
const ToolItems = createContext<ReadonlyMap<string, Extract<ChatItem, { kind: 'tool' }>>>(new Map())
const MergedTurns = createContext<ReadonlySet<string>>(new Set())
// Final replies whose actions a turn's change card carries: finished, though they show no time.
const CarriedReplies = createContext<ReadonlySet<string>>(new Set())

type ReasoningItem = Extract<ChatItem, { kind: 'reasoning' }>

// A thought opens while it streams and closes a moment after, saying how long it took; once the
// user opens or closes it, it stays as they left it.
function Reasoning({ item }: { item: ReasoningItem }) {
  const took = useContext(Thoughts).get(itemKey(item))
  const searching = useContext(ChatFindExpansion)
  // Open while it streams and a moment after; open for good once the user opens it.
  const [kept, keep] = useDisclosure(`thought:${itemKey(item)}`)
  const [streaming, setStreaming] = useState(item.streaming)
  useEffect(() => {
    if (item.streaming) {
      setStreaming(true)
      return
    }
    const timer = setTimeout(() => setStreaming(false), 1000)
    return () => clearTimeout(timer)
  }, [item.streaming])
  const open = kept || streaming
  const label = item.streaming ? t('ConversationChat.thinking') : took !== undefined ? t('ConversationChat.thoughtFor', { value1: thoughtFor(took) }) : t('ConversationChat.reasoning')
  // While it streams, the thought keeps its newest line in view, as the agent writes it.
  const text = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = text.current
    if (item.streaming && element) element.scrollTop = element.scrollHeight
  }, [item.text, item.streaming, open])
  return (
    <div className="chat-reasoning">
      <button
        type="button"
        className="chat-fold-header"
        aria-expanded={open}
        onClick={() => {
          if (searching) return
          keep(!open)
          if (open) setStreaming(false)
        }}
      >
        <span className="chat-tool-chevron" aria-hidden="true"><ChevronRightIcon /></span>
        <span className={item.streaming ? 'chat-sheen' : undefined}>{label}</span>
      </button>
      <LayoutReveal open={open} immediate={searching}>
        <div className="chat-reasoning-body" data-streaming={item.streaming || undefined}>
          <div ref={text} className="chat-reasoning-text">{item.text}</div>
        </div>
      </LayoutReveal>
    </div>
  )
}

// While the chat is read: the shape of a message and a reply, pulsing one row after another.
function ChatSkeleton() {
  const rows = ['user', 'line', 'line', 'short', 'user', 'line', 'short']
  return (
    <div className="chat-skeleton" role="status" aria-label={t('ConversationChat.loadingChatHistory')}>
      {rows.map((row, index) => <span key={index} className="chat-skeleton-row" data-row={row} style={{ animationDelay: `${index * 80}ms` }} />)}
    </div>
  )
}

type UserItem = Extract<ChatItem, { kind: 'user' }>

// Scrolls the chat to an entry and marks it a moment: for a quote, back to the passage it took.
const JumpToEntry = createContext<(key: string) => void>(() => {})
const RetryNotices = createContext<ReadonlyMap<string, NoticeItem>>(new Map())

// Forks the conversation at this item, where the chat's owner allows it: a new conversation that
// holds the chat to here (through the turn for an agent's reply; before the message, which then
// waits in the input, for the user's).
function ForkButton({ item }: { item: ChatItem }) {
  const surface = useChatSurface()
  if (!surface.fork) return null
  const label = item.kind === 'user' ? t('ConversationChat.forkBeforeThisMessageCreateAConversationUp') : t('ConversationChat.forkHereCreateAConversationThroughThisTurn')
  return (
    <button type="button" className="copy-button fork-button" aria-label={label} data-tooltip={label} onClick={() => surface.fork?.(item)}>
      <ForkIcon />
    </button>
  )
}

// Edits the message where it is, the chat going on from it with the new text in its place, or,
// where that cannot be, forks before it.
function EditButton({ conversationId, item }: { conversationId: string; item: UserItem }) {
  const surface = useChatSurface()
  const editing = useMessageEdit(conversationId)
  if (!surface.edit || editing) return null
  return (
    <button type="button" className="copy-button fork-button" aria-label={t('ConversationChat.editMessageTooltip')} data-tooltip={t('ConversationChat.editMessageTooltip')} onClick={() => surface.edit?.(item)}>
      <PencilIcon />
    </button>
  )
}

// The message back in the input, to change and send as a new one. icon: among a message's icons,
// in place of the words a failed send's row shows. The item's id or the delivery's ref names the
// source, so pressing the button again while its text is still in the input adds no second copy.
function EditInComposerButton({ conversationId, message, local = false, icon = false }: {
  conversationId: string; message: Pick<UserItem, 'text' | 'images' | 'references'> & { id?: string; ref?: string }; local?: boolean; icon?: boolean
}) {
  const surface = useChatSurface()
  const editing = useMessageEdit(conversationId)
  if (surface.sendBlocker || editing) return null
  const look = icon ? { className: 'copy-button fork-button', 'aria-label': t('ConversationChat.editAndSendTooltip'), 'data-tooltip': t('ConversationChat.editAndSendTooltip') } : { className: 'link-button' }
  return (
    <button type="button" {...look} onClick={(event) => {
      if (event.detail > 1) return
      if (local) {
        const current = useChatDeliveries.getState()[conversationId]?.find((entry) => entry.ref === message.ref)
        if (!current || current.phase !== 'failed' || current.uncertain) return
        if (!editInComposer(conversationId, current)) return
        discardChatDelivery(conversationId, current.ref)
      } else if (!editInComposer(conversationId, message)) return
      focusChatInput(conversationId)
    }}>{icon ? <EnterIcon /> : t('ChatDelivery.editAndSend')}</button>
  )
}

function UserMessageFooter({ conversationId, item }: { conversationId: string; item: UserItem }) {
  const retry = useContext(RetryNotices).get(itemKey(item))
  return (
    <div className="chat-user-footer">
      {retry && <RetryTurnButton conversationId={conversationId} item={retry} inline />}
      <span className="chat-user-secondary-actions">
        <MessageTime at={item.at} />
        {saidText(item.text) && <CopyButton text={withoutQuoteMarkers(saidText(item.text))} label={t('ConversationChat.copyMessage')} />}
        {(saidText(item.text) || item.images.length > 0) && <EditInComposerButton conversationId={conversationId} message={item} icon />}
        <EditButton conversationId={conversationId} item={item} />
        <ForkButton item={item} />
      </span>
    </div>
  )
}

// The passages a message quotes, over what it says: each opens the reply it came from, where that
// is still in the chat.
function UserQuotes({ quotes }: { quotes: ReturnType<typeof parseQuotes>['quotes'] }) {
  const jump = useContext(JumpToEntry)
  return (
    <div className="chat-user-quotes">
      {quotes.map((quote, index) => (
        <div key={index} className="chat-user-quote">
          <button type="button" className="chat-user-quote-text" disabled={!quote.source} title={quote.source ? t('ConversationChat.jumpToOriginalQuote') : undefined} onClick={() => quote.source && jump(quote.source)}>
            {maskedCredentialText(quote.text)}
          </button>
          {quote.note && <div className="chat-user-quote-note">{maskedCredentialText(quote.note)}</div>}
        </div>
      ))}
    </div>
  )
}

function ChatDeliveryStatus({ conversationId, message }: { conversationId: string; message: ChatDelivery }) {
  const surface = useChatSurface()
  const rpc = useCore((state) => state.rpc)
  const conversation = useCore((state) => state.conversations[conversationId])
  const editing = useMessageEdit(conversationId)
  const delivering = useChatDeliveries((messages) => messages[conversationId]?.some((entry) => entry.phase === 'sending') ?? false)
  const failed = message.phase === 'failed'
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [synchronizing, setSynchronizing] = useState(false)
  const syncLock = useRef(false)
  const detailsId = useId()
  const sync = async () => {
    if (syncLock.current) return
    syncLock.current = true
    setSynchronizing(true)
    try {
      await perform(() => synchronizeChatDelivery(conversationId, message.ref))
      setDetailsOpen(true)
    } finally {
      syncLock.current = false
      setSynchronizing(false)
    }
  }
  return (
    <div className="chat-user-delivery" data-failed={failed || undefined} data-uncertain={failed && message.uncertain || undefined} role={failed ? 'alert' : 'status'}>
      <div className="chat-user-delivery-row">
        <span className="chat-user-delivery-label">{failed ? t(message.uncertain ? 'ChatDelivery.unconfirmed' : 'ChatDelivery.failedSummary') : t('ChatDelivery.sending')}</span>
        {failed && (message.uncertain
          ? <button type="button" className="link-button" disabled={!rpc || synchronizing} onClick={() => void sync()}>{t('ChatDelivery.syncStatus')}</button>
          : <button type="button" className="link-button" disabled={!rpc || delivering || Boolean(surface.sendBlocker) || Boolean(conversation?.starting) || Boolean(conversation?.preparing)} onClick={() => void sendChatDelivery(conversationId, message.ref, surface.prepareSend)}>{t('ChatContextMenu.retry')}</button>)}
        {failed && !message.uncertain && <EditInComposerButton conversationId={conversationId} message={message} local />}
        {failed && message.uncertain && !editing && <button type="button" className="link-button" onClick={() => { if (editInComposer(conversationId, message)) focusChatInput(conversationId) }}>{t('ChatDelivery.restoreInput')}</button>}
        {failed && <button type="button" className="link-button chat-user-delivery-secondary" aria-expanded={detailsOpen} aria-controls={detailsId} onClick={() => setDetailsOpen((open) => !open)}>{t(detailsOpen ? 'ChatDelivery.hideDetails' : 'ChatDelivery.details')}</button>}
        {failed && message.uncertain && <button type="button" className="link-button chat-user-delivery-secondary" title={t('ChatDelivery.removeLocalHint')} onClick={() => forgetChatDelivery(conversationId, message.ref)}>{t('ChatDelivery.removeLocal')}</button>}
      </div>
      {failed && detailsOpen && <div className="chat-user-delivery-details" id={detailsId}>
        {message.uncertain && <p>{t('ChatDelivery.uncertain')}</p>}
        <p>{message.error ?? t('ChatDelivery.notSent')}</p>
      </div>}
    </div>
  )
}

// A long message the user sent, such as a task's first prompt, shows its start until opened.
function UserMessage({ conversationId, item, pending = false }: { conversationId: string; item: UserItem; pending?: boolean }) {
  const delivery = useChatDeliveries((messages) => messages[conversationId]?.find((message) => item.id === `u:${message.ref}`))
  const [open, setOpen] = useDisclosure(`message:${itemKey(item)}`)
  const { byStage, current } = useContext(ChatAgent)
  const investigation = useContext(InvestigationPrompt)
  const reference = investigation?.messageKey === itemKey(item) ? <InvestigationReference source={investigation.source} title={investigation.title} /> : null
  const handoff = parseHandoffMessage(item.text)
  const { quotes, body } = parseQuotes(saidText(item.text))
  // A handoff the user added nothing to: a line saying so, where the agent's head still goes under.
  if (handoff && !body && quotes.length === 0 && item.images.length === 0) {
    return (
      <>
        {reference}
        <div className="chat-user-handoff">{tr('ConversationChat.handedOffToWithNoAdditionalInstructions', { value1: agentLabel((byStage.get(item.stageId) ?? current).agent) })}</div>
        {!pending && <UserMessageFooter conversationId={conversationId} item={item} />}
      </>
    )
  }
  const long = body.split('\n').length > 12 || body.length > 1200
  return (
    <>
      {reference}
      <div className="chat-user" data-size-fold={long || undefined} data-clipped={(long && !open) || undefined} data-steer={item.steer || undefined}>
        {item.steer && <span className="chat-user-steer" title={t('ConversationChat.messageInsertedDuringTheTurn')}>{t('ConversationChat.additionalInstructions')}</span>}
        <ChatImageStrip images={item.images} />
        {quotes.length > 0 && <UserQuotes quotes={quotes} />}
        <ChatUserText text={body} references={chatReferencesIn(item.text, body, item.references)} />
      </div>
      {long && (
        <div className="chat-user-more">
          <button type="button" className="link-button" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? t('ChatPlan.collapse') : t('ConversationChat.expandFullText')}
          </button>
        </div>
      )}
      {!pending && (delivery ? <ChatDeliveryStatus conversationId={conversationId} message={delivery} /> : <UserMessageFooter conversationId={conversationId} item={item} />)}
    </>
  )
}

function InitialMessageEntry({ id, agent, message, inHistory }: { id: string; agent: AgentKind; message: InitialMessage; inHistory: boolean }) {
  const rpc = useCore((state) => state.rpc)
  return (
    <>
      {!inHistory && <div className="chat-entry" data-user>
        <UserMessage conversationId={id} pending item={{ kind: 'user', id: `u:${message.ref}`, stageId: 'pending', revision: 0, at: message.at, text: message.text, images: message.images, references: message.references }} />
      </div>}
      {message.phase === 'failed' ? (
        <div className="chat-initial-error chat-notice" data-level="error" role="alert">
          <span>{message.uncertain ? t('ChatDelivery.uncertain') : tr('ConversationChat.firstMessageNotSent', { value1: message.error })}</span>
          {message.uncertain
            ? <>
                <button type="button" className="button ghost" disabled={!rpc} onClick={() => void perform(() => synchronizeChatDelivery(id, message.ref))}>{t('ChatDelivery.syncStatus')}</button>
                <button type="button" className="button ghost" title={t('ChatDelivery.removeLocalHint')} onClick={() => forgetInitialMessage(id, message.ref)}>{t('ChatDelivery.removeLocal')}</button>
              </>
            : <>
                <button type="button" className="button ghost" disabled={!rpc} onClick={() => { if (rpc) void sendInitialMessage(id, rpc) }}>{t('ChatContextMenu.retry')}</button>
                <button type="button" className="button ghost" onClick={() => {
                  const current = useInitialMessages.getState()[id]
                  if (current?.ref !== message.ref || current.phase !== 'failed' || current.uncertain || !editInComposer(id, current)) return
                  discardFailedInitialMessage(id, message.ref)
                  focusChatInput(id)
                }}>{t('ChatDelivery.editAndSend')}</button>
              </>}
          {!message.released && <button type="button" className="button ghost" onClick={() => {
            releaseInitialMessage(id, message.ref)
            focusChatInput(id)
          }}>{t('ChatDelivery.unlockInput')}</button>}
        </div>
      ) : (
        <div className="chat-working" role="status">
          <Spinner />
          <span>{message.phase === 'starting' ? t('ChatComposer.starting', { value1: agentLabel(agent) }) : t('ChatComposer.sendingFirstMessage')}</span>
        </div>
      )}
    </>
  )
}

type NoticeItem = Extract<ChatItem, { kind: 'notice' }>

function RetryTurnButton({ conversationId, item, inline = false }: { conversationId: string; item: NoticeItem; inline?: boolean }) {
  const [retrying, setRetrying] = useState(false)
  const retryLock = useRef(false)
  const rpc = useCore((state) => state.rpc)
  const surface = useChatSurface()
  const task = useCore((state) => Boolean(state.conversations[conversationId]?.taskId)) || surface.inspector === 'task'
  const ref = item.action?.userItemId
  const local = useChatDeliveries((messages) => messages[conversationId]?.some((message) => `u:${message.ref}` === ref) ?? false)
  const initial = useInitialMessages((messages) => messages[conversationId] && `u:${messages[conversationId].ref}` === ref)
  const action = item.action
  if (action?.kind !== 'retryTurn' || local || initial) return null
  const supportsTaskRetry = !task || rpc?.features.includes('task-turn-retry')
  if (rpc && !supportsTaskRetry) return <span className="muted">{t(action.sync ? 'ChatDelivery.taskRetrySyncUpgrade' : 'ChatDelivery.taskRetryUpgrade')}</span>
  const connected = rpc !== null && (!action.sync || rpc.features.includes('chat-turn-retry-receipt'))
  const retry = async () => {
    if (retryLock.current) return
    retryLock.current = true
    setRetrying(true)
    try {
      await perform((connection) => {
        if ((task && !connection.features.includes('task-turn-retry')) ||
          (action.sync && !connection.features.includes('chat-turn-retry-receipt'))) return Promise.resolve(null)
        return connection.call('conversations.retryTurn', {
          id: conversationId,
          stageId: item.stageId,
          itemId: item.id,
          ...(action.sync ? { syncOnly: true } : {})
        })
      })
    } finally {
      retryLock.current = false
      setRetrying(false)
    }
  }
  return (
    <button type="button" className={inline ? 'link-button' : 'button chat-notice-action'} disabled={retrying || !connected || Boolean(surface.sendBlocker)} onClick={() => void retry()}>
      {action.sync ? t('ChatDelivery.syncStatus') : action.stop ? (retrying ? t('ConversationChat.stopping') : t('ConversationChat.stopAndRetry')) : retrying ? t('ConversationChat.reconnecting') : t('ConversationChat.reconnectAndRetry')}
    </button>
  )
}

// A notice is one line, opening onto the rest; where the context was compacted is a divider.
function ChatNotice({ conversationId, item }: { conversationId: string; item: NoticeItem }) {
  const [open, setOpen] = useDisclosure(`notice:${itemKey(item)}`)
  const retries = useContext(RetryNotices)
  if (isCompaction(item.text)) return <div className="chat-divider" role="separator">{t('ConversationChat.contextCompacted')}</div>
  const text = readableNotice(item.text)
  const { first, more } = noticeSummary(text)
  const action = item.action && retries.get(itemKey({ ...item, id: item.action.userItemId })) !== item && <RetryTurnButton conversationId={conversationId} item={item} />
  if (!more) return <div className="chat-notice chat-notice-actionable" data-level={item.level}><span>{text}</span>{action}</div>
  // The words stay out of the button, so an error's output can be selected and copied.
  return (
    <div className="chat-notice chat-notice-long chat-notice-actionable" data-level={item.level}>
      <button type="button" className="chat-notice-toggle" aria-expanded={open} aria-label={open ? t('ChatPlan.collapse') : t('ConversationChat.expandFullText')} onClick={() => setOpen(!open)}>
        <span className="chat-tool-chevron" aria-hidden="true"><ChevronRightIcon /></span>
      </button>
      <div className="chat-notice-text" data-open={open || undefined} onClick={open ? undefined : () => setOpen(true)}>{open ? text : first}</div>
      {action}
    </div>
  )
}

const ChatVariant = createContext<'full' | 'compact'>('full')
const FoldedTurns = createContext<ReadonlySet<string>>(new Set())

function helperDuration(turn: TurnItem, workMs: number | null = null): string {
  return t('ConversationChat.workedForS', { value1: Math.max(1, Math.round((turn.durationMs ?? workMs ?? 0) / 1000)) })
}

function AssistantReply({ conversationId, item, completedAt, ending, blockKey }: {
  conversationId: string
  item: Extract<ChatItem, { kind: 'assistant' }>
  completedAt: number | undefined
  ending: TurnItem | undefined
  blockKey: string
}) {
  const compact = useContext(ChatVariant) === 'compact'
  const { byStage, current } = useContext(ChatAgent)
  const replyAgent = byStage.get(item.stageId)?.agent ?? current.agent
  const visualization = agentDescriptor(replyAgent).inlineVisualizations === 'codex' ? { conversationId, stageId: item.stageId } : undefined
  const foldedTurns = useContext(FoldedTurns)
  // A stored reply can still end in Cursor's raw transport error. Say what happened instead.
  const failure = item.streaming ? null : cursorProviderError(item.text, getLocale())
  // A Claude Code logged out of the current backend answers with a synthetic English reply.
  const loggedOut = item.streaming ? null : claudeLoginNotice(replyAgent, item.text)
  const text = failure ? failure.rest : loggedOut ?? item.text
  const parentId = useCore((s) => s.conversations[conversationId]?.helperOf)
  const box = useRef<HTMLDivElement>(null)
  // Finished once it has its time, or once a change card below carries its actions.
  const carried = useContext(CarriedReplies).has(blockKey)
  const translated = useTranslated(conversationId, blockKey, text, (completedAt !== undefined || carried) && !item.streaming, box)
  const { shown } = translated
  const endingSummary = ending && (!compact || ending.state !== 'completed' || !foldedTurns.has(itemKey(ending)))
    ? compact && ending.state === 'completed' ? helperDuration(ending) : turnText(ending, true)
    : null
  return (
    <div ref={box} className="chat-assistant" data-streaming={item.streaming || undefined} data-translated={shown !== text || undefined}>
      {shown && <ChatMarkdown text={shown} highlight={!item.streaming} runnable={!item.streaming} visualization={visualization} />}
      {failure && <div className="chat-notice" data-level="warning">{failure.detail}</div>}
      {!carried && (completedAt !== undefined || (parentId && !item.streaming)) && text && (
        <div className="chat-message-actions" data-completed={completedAt !== undefined || undefined}>
          <CopyButton text={shown} label={shown !== text ? t('ChatContextMenu.copyTranslation') : t('ConversationChat.copyReply')} />
          {completedAt !== undefined && <MessageTime at={completedAt} />}
          {ending && endingSummary && <><span className="chat-turn chat-turn-inline" data-state={ending.state}>{endingSummary}</span>{compact && <HelperTurnCost turn={ending} />}</>}
          {translated.foreign && <TranslateButton translated={translated} what={t('ConversationChat.thisReply')} />}
          <ForkButton item={item} />
          {parentId && <button type="button" className="link-button helper-quote-button" onClick={() => { addQuote(parentId, null, shown); focusChatInput(parentId) }}>{t('ConversationChat.quoteInMainConversation')}</button>}
        </div>
      )}
    </div>
  )
}

function Item({ conversationId, item, completedAt, blockKey }: { conversationId: string; item: ChatItem; completedAt: number | undefined; blockKey: string }) {
  const ending = useContext(Endings).get(blockKey)
  const tools = useContext(ToolItems)
  const compact = useContext(ChatVariant) === 'compact'
  const planAgent = useContext(ChatAgent).current.agent
  switch (item.kind) {
    case 'user':
      if (isAgentCallResult(item)) return <AgentDelegationResult conversationId={conversationId} item={item} />
      return <UserMessage conversationId={conversationId} item={item} />
    case 'assistant':
      return <AssistantReply conversationId={conversationId} item={item} completedAt={completedAt} ending={ending} blockKey={blockKey} />
    case 'reasoning':
      return <Reasoning item={item} />
    case 'tool':
      if (isPreviewTool(item.name)) return <ChatPreviewCard conversationId={conversationId} item={item} />
      if (isBrowserTool(item.name)) return <ChatBrowserCard item={item} />
      return item.images?.length || toolImagePath(item) || item.name === CODEX_IMAGE_GENERATION ? <ChatShotCard item={item} /> : <ChatToolCard item={item} />
    case 'approval':
      return isPlanApproval(item) ? <ChatPlanLine item={item} agent={planAgent} /> : <ChatRequestLine item={item} tool={item.toolItemId ? tools.get(item.toolItemId) : undefined} />
    case 'question':
      return <ChatRequestLine item={item} />
    case 'turn':
      return <div className="chat-turn" data-state={item.state}>{compact && item.state === 'completed' ? helperDuration(item) : turnText(item)}{compact && <HelperTurnCost turn={item} />}</div>
    case 'notice':
      return <ChatNotice conversationId={conversationId} item={item} />
    case 'todos':
      return <ChatTodosLine item={item} />
    case 'usageLimit':
      return <ChatUsageLimitEntry conversationId={conversationId} item={item} />
    case 'state':
      return null
  }
}

// Who answers and on what, for the head that opens each of the agent's turns: the stage the turn ran
// in, for an earlier one (another agent's, before a handoff); the conversation as it is now for the
// latest, or for a stage not known yet.
type TurnStamp = { model: string | null; modelId?: string; effort: string | null }
type ChatAgents = { current: TurnAgent; byStage: ReadonlyMap<string, TurnAgent>; latest: string | null; byTurn: ReadonlyMap<string, TurnStamp>; stageModel: ReadonlyMap<string, TurnStamp>; liveTurn: 'running' | 'awaiting' | null }
const ChatAgent = createContext<ChatAgents>({ current: { agent: 'claude', model: null, effort: null }, byStage: new Map(), latest: null, byTurn: new Map(), stageModel: new Map(), liveTurn: null })

// Opens the agent's turn under the user's message: its icon and name, the model it runs and how
// hard it reasons, and when the message it answers came in. While that turn runs, a ring turns around the icon; one waiting
// on the user holds it still, in the colour of the request.
function TurnHead({ at, stageId, live, turnRef }: { at: number; stageId: string; live: 'running' | 'awaiting' | null; turnRef: string | null }) {
  const { current, byStage, latest, byTurn } = useContext(ChatAgent)
  const base = (stageId !== latest && byStage.get(stageId)) || current
  // What the turn actually ran on, where the driver recorded it: a pick for the next turn changes
  // the stage's state, not what an earlier reply ran with.
  const stamped = turnRef === null ? undefined : byTurn.get(`${stageId}/${turnRef}`)
  const { agent, model, modelId, effort, provider, account } = stamped?.model
    ? { ...base, model: stamped.model, ...(stamped.modelId ? { modelId: stamped.modelId } : {}), effort: stamped.effort }
    : base

  const accountLabel = useCore((s) => shownAccountName(s.accounts, agent, account))
  const actualId = discussionModelId(agent, modelId)
  const name = model ? (discussionModelId(agent, model) ?? model) : agentLabel(agent)
  const details = [agentLabel(agent), actualId && actualId !== name ? actualId : null, provider, accountLabel].filter(Boolean).join(' · ')
  return (
    <div className="chat-turn-head">
      <span className="chat-turn-head-icon" data-live={live ?? undefined} aria-hidden="true"><ModelBrandIcon agent={agent} model={modelId ?? model} /></span>
      <span className="chat-turn-head-name" title={details}>{name}</span>
      {model && effort && effort !== 'off' && <span className="chat-turn-head-effort" title={t('ConversationChat.reasoningEffort', { value1: effortLabel(effort) })}>{effortLabel(effort)}</span>}
      <MessageTime at={at} />
    </div>
  )
}

// The user's message a block is, if it is one: the head goes under it.
function userItem(block: ChatBlock): Extract<ChatItem, { kind: 'user' }> | null {
  const item = block.kind === 'entry' && block.entry.kind === 'item' ? block.entry.item : null
  return item?.kind === 'user' ? item : null
}

function userAt(block: ChatBlock): number | null {
  return userItem(block)?.at ?? null
}

function assistantText(blocks: readonly ChatBlock[]): string {
  const parts: string[] = []
  for (const block of blocks) {
    if (block.kind === 'entry' && block.entry.kind === 'item' && block.entry.item.kind === 'assistant') parts.push(block.entry.item.text)
    else if (block.kind === 'fold') {
      const inner = assistantText(block.blocks)
      if (inner) parts.push(inner)
    }
  }
  return parts.join('\n')
}

// The rail's index of the user's turns. A turn's change card repeats the answer it carries, so the
// changes block adds nothing here: the answer's own entry is already in `shown`.
export function railTurnsOf(blocks: readonly ChatBlock[]): ChatRailTurn[] {
  const found: ChatRailTurn[] = []
  let current: ChatRailTurn | null = null
  const push = () => { if (current) found.push(current) }
  for (const block of blocks) {
    const item = userItem(block)
    if (item && !isAgentCallResult(item)) {
      push()
      // The preview names what the user said, not quote or handoff markers.
      const { quotes, body } = parseQuotes(saidText(item.text))
      const quoteText = quotes.length ? t('ChatComposer.quotes', { value1: quotes.length }) : ''
      const text = body || quoteText || (parseHandoffMessage(item.text) && item.images.length === 0 ? t('ConversationChat.handoff') : '')
      current = { key: block.key, text, reply: '', images: item.images.length }
    } else if (current) {
      const reply = assistantText([block])
      if (reply) current.reply += (current.reply ? '\n' : '') + reply
    }
  }
  push()
  return found
}

// The outermost fold that holds a block key, if any, so a jump can open it first.
function holdsKey(blocks: readonly ChatBlock[], key: string): boolean {
  return blocks.some((block) => block.key === key || (block.kind === 'fold' && holdsKey(block.blocks, key)))
}

// The top-level block a jump target lives in, including a folded turn it belongs to.
export function blockHoldingKey(blocks: readonly ChatBlock[], key: string): number {
  return blocks.findIndex((block) => holdsKey([block], key))
}

function toolsInBlock(block: ChatBlock): Extract<ChatItem, { kind: 'tool' }>[] {
  if (block.kind === 'tools' || block.kind === 'browser' || block.kind === 'edits' || block.kind === 'agents' || block.kind === 'previews') return block.tools
  if (block.kind === 'fold') return block.blocks.flatMap(toolsInBlock)
  const item = block.kind === 'entry' && block.entry.kind === 'item' ? block.entry.item : null
  return item?.kind === 'tool' ? [item] : []
}

// The top-level block a tool call lives in: a run of calls, a subagent, or a folded turn.
export function blockHoldingTool(blocks: readonly ChatBlock[], key: string): number {
  return blocks.findIndex((block) => toolsInBlock(block).some((tool) => itemKey(tool) === key))
}

// The top-level block a turn's edit is shown in: the fold it names, or the card that changed the file.
export function blockHoldingEdit(blocks: readonly ChatBlock[], fold: string | null, path: string): number {
  if (fold) return blockHoldingKey(blocks, fold)
  return blocks.findIndex((block) => toolsInBlock(block).some((tool) => tool.diffs.some((diff) => diff.path === path)))
}

function foldHolding(blocks: readonly ChatBlock[], key: string): string | null {
  for (const block of blocks) {
    if (block.kind === 'fold' && holdsKey(block.blocks, key)) return block.key
  }
  return null
}

function activityStageId(block: ChatBlock): string | undefined {
  if (block.kind === 'entry') return block.entry.kind === 'item' ? block.entry.item.stageId : block.entry.stage.id
  if ('turn' in block) return block.turn.stageId
  if ('tools' in block) return block.tools[0]?.stageId
}

// The user's own messages are what ↑ steps back through.
function isUserEntry(entry: TimelineEntry): boolean {
  return entry.kind === 'item' && entry.item.kind === 'user' && !isAgentCallResult(entry.item)
}

type TurnItem = Extract<ChatItem, { kind: 'turn' }>

// A finished turn's work, behind how long it took; opening it shows the calls, thinking and replies
// on the way to its answer.
// The turn's work in one line: how many calls, and how long they ran before the answer. The kinds
// of call are the expanded list's business, and the turn's outcome and cost read under the answer.
function foldText(steps: number, workMs: number | null): string {
  return [steps > 0 ? t('ConversationChat.steps', { steps: steps }) : t('ConversationChat.workDetails'), workMs !== null ? workedFor(workMs) : null].filter(Boolean).join(' · ')
}

// Opens a turn's work at one of the files it changed: for the list of them under its answer.
type FoldState = { reveal: (key: string | null, path: string) => void }
const Folds = createContext<FoldState>({ reveal: () => {} })

function TurnFold({ foldKey, conversationId, turn, blocks, task, replies, steps, workMs }: { foldKey: string; conversationId: string; turn: TurnItem; blocks: readonly ChatBlock[]; task: boolean; replies: ReadonlyMap<string, number>; steps: number; workMs: number | null }) {
  const compact = useContext(ChatVariant) === 'compact'
  const [open, setOpen] = useDisclosure(foldKey)
  const searching = useContext(ChatFindExpansion)
  // The header stays where the work is, so the fold opens under the line that opened it.
  return (
    <div className="chat-entry">
      <div className="chat-fold" data-fold={foldKey} data-open={open || undefined} data-state={turn.state}>
        <button type="button" className="chat-fold-header" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span className="chat-tool-chevron" aria-hidden="true"><ChevronRightIcon /></span>
          {compact ? helperDuration(turn, workMs) : foldText(steps, workMs)}
          {compact && <HelperTurnCost turn={turn} />}
        </button>
        <LayoutReveal open={open} immediate={searching}>
          <div className="chat-fold-body">
            {blocks.map((block, index) => <ActivityBlock key={block.key} conversationId={conversationId} block={block} next={blocks[index + 1]} task={task} replies={replies} />)}
          </div>
        </LayoutReveal>
      </div>
    </div>
  )
}

// The files a finished turn changed, under its answer: three up front, then the rest on demand.
// A file in the projects opens its current diff in the inspector, where changes are available; one
// outside them (a plan under ~/.claude, say) has no git diff, so it opens the turn's own edit, and
// review is offered only when some file is in the projects.
function TurnChanges({ conversationId, fold, files, deliverables = [], turn, reply, collapsible }: { conversationId: string; fold: string; files: readonly TurnFile[]; deliverables?: readonly TurnDeliverable[]; turn: TurnItem; reply: { key: string; text: string } | null; collapsible: boolean }) {
  const compact = useContext(ChatVariant) === 'compact'
  const folded = useContext(FoldedTurns).has(itemKey(turn))
  const parentId = useCore((s) => s.conversations[conversationId]?.helperOf)
  const [showAll, setShowAll] = useDisclosure(`changes:${fold}`)
  // The reply above shares its translation by its key; it is the one that comes into view to start
  // one on its own, so this keeps no box.
  const noBox = useRef<HTMLElement>(null)
  const translated = useTranslated(reply ? conversationId : null, reply?.key ?? '', reply?.text ?? '', reply !== null, noBox)
  const folds = useContext(Folds)
  const surface = useChatSurface()
  const shorten = useContext(ChatPaths)
  const { added, removed } = files.reduce((sum, file) => ({ added: sum.added + file.added, removed: sum.removed + file.removed }), { added: 0, removed: 0 })
  const hidden = Math.max(files.length - 3, 0)
  const inProject = (path: string) => surface.changes !== null && surface.inProject(path)
  const reviewable = files.some((file) => inProject(file.path))
  const turnSummary = compact && turn.state === 'completed' ? helperDuration(turn) : turnText(turn, Boolean(reply))
  const changeRow = (file: TurnFile) => {
    const path = shorten(file.path)
    const slash = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'))
    const directory = slash === -1 ? '' : path.slice(0, slash + 1)
    const name = slash === -1 ? path : path.slice(slash + 1)
    const edit = { conversationId, fold: collapsible ? fold : null, path: file.path }
    const outside = surface.changes !== null && !inProject(file.path)
    return (
      <button key={file.path} type="button" className="chat-changes-file" data-change={file.change} data-file-path={file.path} title={outside ? t('ConversationChat.outsideProjectClickToViewThisTurnS', { value1: file.path }) : file.path}
        onClick={() => inProject(file.path) ? surface.showFileChange(file.path, edit) : folds.reveal(edit.fold, file.path)}>
        {outside && <span className="chat-changes-kind" data-kind="outside">{t('ConversationChat.outsideProject')}</span>}
        {file.change !== 'update' && (
          <span className="chat-changes-kind" data-kind={file.change}>{file.change === 'add' ? t('ConversationChat.new') : t('Common.delete')}</span>
        )}
        <span className="chat-changes-path mono">
          {directory && <span className="chat-changes-directory">{directory}</span>}
          <span className="chat-changes-name">{name}</span>
        </span>
        <span className="chat-diff-count mono">
          <span className="chat-diff-added">+{file.added}</span>
          <span className="chat-diff-removed">−{file.removed}</span>
        </span>
      </button>
    )
  }
  return (
    <div className="chat-turn-result">
      {deliverables.length > 0 && <TurnDeliverables files={deliverables} turnKey={fold} />}
      {!compact && files.length > 0 && <div className="chat-changes-rollup">
        <div className="chat-changes-header">
          <span className="chat-changes-icon" aria-hidden="true"><FileChangesIcon /></span>
          <div className="chat-changes-summary">
            <strong>{tr('ConversationChat.modifiedFiles', { value1: files.length })}</strong>
            <span className="chat-diff-count mono">
              <span className="chat-diff-added">+{added}</span>
              <span className="chat-diff-removed">−{removed}</span>
            </span>
          </div>
          {reviewable && (
            <button type="button" className="button chat-changes-review" onClick={surface.showChanges} title={t('ConversationChat.viewAllProjectChangesInInspector')}>{t('ConversationChat.review')}</button>
          )}
        </div>
        <div className="chat-changes-files">
          {files.slice(0, 3).map(changeRow)}
          <LayoutReveal open={showAll}>
            <div className="chat-changes-extra">{files.slice(3).map(changeRow)}</div>
          </LayoutReveal>
          {hidden > 0 && (
            <button type="button" className="chat-changes-more" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
              {showAll ? t('ConversationChat.collapseFileList') : t('ConversationChat.showMoreFiles', { hidden: hidden })}
              <span aria-hidden="true"><ChevronDownIcon /></span>
            </button>
          )}
        </div>
      </div>}
      <div className="chat-message-actions chat-turn-actions">
        {reply && <CopyButton text={translated.shown} label={translated.shown !== reply.text ? t('ChatContextMenu.copyTranslation') : t('ConversationChat.copyReply')} />}
        {reply && <MessageTime at={turn.at} />}
        {(!compact || turn.state !== 'completed' || !folded) && turnSummary && <><span className="chat-turn-summary-static" data-state={turn.state}>{turnSummary}</span>{compact && <HelperTurnCost turn={turn} />}</>}
        {translated.foreign && <TranslateButton translated={translated} what={t('ConversationChat.thisReply')} />}
        <ForkButton item={turn} />
        {reply && parentId && <button type="button" className="link-button helper-quote-button" onClick={() => { addQuote(parentId, null, translated.shown); focusChatInput(parentId) }}>{t('ConversationChat.quoteInMainConversation')}</button>}
      </div>
    </div>
  )
}

function ActivityBlock({ next, ...props }: Parameters<typeof Block>[0] & { next: ChatBlock | undefined }) {
  const activity = activityOf(props.block)
  return <ChatActivityStep activity={activity} connected={Boolean(activity && next && activityOf(next))}><Block {...props} /></ChatActivityStep>
}

// `fresh` is a block that arrived while the chat was open: it enters with a motion.
function Block({ conversationId, block, task, replies, fresh }: { conversationId: string; block: ChatBlock; task: boolean; replies: ReadonlyMap<string, number>; fresh?: boolean }) {
  const compact = useContext(ChatVariant) === 'compact'
  const entering = fresh || undefined
  if (block.kind === 'teamDelegation') return <div className="chat-entry" data-entry-key={block.key}>{block.calls.map((call) => <TeamCallCard key={call.id} call={call} />)}</div>
  if (block.kind === 'delegation') return <div className="chat-entry" data-entry-key={block.key}><ChatDelegationGroup calls={block.calls} fresh={fresh} /></div>
  if (compact && block.kind === 'changes' && !block.deliverables?.length) return null
  if (block.kind === 'browser') return <ChatCopyRegion text={block.tools.map(copyTextForItem).join('\n\n')}><div className="chat-entry" data-fresh={entering}><ChatBrowserRun tools={block.tools} /></div></ChatCopyRegion>
  if (block.kind === 'tools') return <ChatCopyRegion text={block.tools.map(copyTextForItem).join('\n\n')}><div className="chat-entry" data-fresh={entering}><ChatToolRun tools={block.tools} /></div></ChatCopyRegion>
  if (block.kind === 'agents') return <ChatCopyRegion text={block.tools.map(copyTextForItem).join('\n\n')}><div className="chat-entry" data-fresh={entering}><ChatSubagents tools={block.tools} fresh={fresh} /></div></ChatCopyRegion>
  if (block.kind === 'previews') return <ChatCopyRegion text={block.tools.map(copyTextForItem).join('\n\n')}><div className="chat-entry" data-entry-key={block.key} data-fresh={entering}><ChatPreviewRun conversationId={conversationId} tools={block.tools} /></div></ChatCopyRegion>
  if (block.kind === 'edits') return <ChatCopyRegion text={block.tools.map(copyTextForItem).join('\n\n')}><div className="chat-entry" data-fresh={entering}><ChatEditsCard path={block.path} tools={block.tools} /></div></ChatCopyRegion>
  if (block.kind === 'changes') return <ChatCopyRegion text={[...(block.deliverables ?? []).map((file) => file.path), ...block.files.map((file) => `${file.path} +${file.added} −${file.removed}`)].join('\n')}><div className="chat-entry" data-fresh={entering}><TurnChanges conversationId={conversationId} fold={block.fold} files={block.files} deliverables={block.deliverables} turn={block.turn} reply={block.reply} collapsible={block.collapsible} /></div></ChatCopyRegion>
  if (block.kind === 'fold') return <TurnFold foldKey={block.key} conversationId={conversationId} turn={block.turn} blocks={block.blocks} task={task} replies={replies} steps={block.steps} workMs={block.workMs} />
  const { entry } = block
  const merged = useContext(MergedTurns)
  if (compact && entry.kind === 'stage') return null
  if (entry.kind === 'item' && entry.item.kind === 'turn' && merged.has(block.key)) return null
  return (
    <ChatCopyRegion text={entry.kind === 'item' ? copyTextForItem(entry.item) : ''}>
    <div className="chat-entry" data-user={isUserEntry(entry) || undefined} data-entry-key={block.key} data-fresh={entering}>
      {entry.kind === 'stage' ? <StageDivider conversationId={conversationId} stage={entry.stage} task={task} />
        : <Item conversationId={conversationId} item={entry.item} completedAt={replies.get(block.key)} blockKey={block.key} />}
    </div>
    </ChatCopyRegion>
  )
}

// One page read at a time from the older-history button: busy while it runs, failed when it could
// not be read, and idle again once the list has more or none.
export type OlderLoadState = 'idle' | 'loading' | 'failed'

export function olderLoadRunner(load: () => Promise<ChatHistoryResult>, report: (state: OlderLoadState) => void): () => Promise<void> {
  let running = false
  return async () => {
    if (running) return
    running = true
    report('loading')
    let state: OlderLoadState = 'failed'
    try {
      const result = await load()
      state = result === 'failed' ? 'failed' : 'idle'
    } catch {
      state = 'failed'
    } finally {
      running = false
    }
    report(state)
  }
}

// The control at the top of the list for reading the next older page, with its progress or failure.
export function OlderHistoryControl({ state, onLoad }: { state: OlderLoadState; onLoad: () => void }) {
  return (
    <>
      <button type="button" className="link-button chat-older" disabled={state === 'loading'} aria-busy={state === 'loading' || undefined} onClick={onLoad}>
        {state === 'loading' ? t('ConversationChat.loadingEarlierMessages') : t('ConversationChat.loadEarlierMessages')}
      </button>
      {state === 'failed' && (
        <div className="chat-older muted" role="status">
          {tr('ConversationChat.failedToLoadEarlierMessages', { value1: <button type="button" className="link-button" onClick={onLoad}>{t('ChatContextMenu.retry')}</button> })}
        </div>
      )}
    </>
  )
}

// A conversation whose latest stage runs in chat mode: every stage in order, then the composer.
// What it does beyond itself comes from the surface it is shown on: a free conversation's own
// unless another is given, as a task's chat does.
type ConversationChatProps = { conversation: Conversation; surface?: ChatSurface; onHandoff?: (agent?: AgentKind) => void; variant?: 'full' | 'compact' }

export function ConversationChat(props: ConversationChatProps) {
  // Task member navigation can reuse the same view; history and scroll follow belong to a chat.
  return <ConversationChatContent key={props.conversation.id} {...props} />
}

function ConversationChatContent({ conversation, surface, onHandoff, variant = 'full' }: ConversationChatProps) {
  const { id } = conversation
  const initialMessage = useInitialMessages((messages) => messages[id])
  const deliveries = useChatDeliveries((messages) => messages[id] ?? NO_DELIVERIES)
  const width = usePreferences((s) => s.chatWidth)
  const typeface = useChatTypeface()
  const view = useRef<HTMLDivElement>(null)
  const forkSupported = useCore((s) => s.rpc?.features.includes('conversation-fork') ?? false)
  const fork = useCallback((item: ChatItem) => void forkConversation(conversation.id, item), [conversation.id])
  const rewindSupported = useCore((s) => s.rpc?.features.includes('conversation-rewind') ?? false)
  const edit = useCallback((item: UserItem) => void editMessage(conversation.id, item), [conversation.id])
  const own = useMemo(() => conversationSurface(conversation, onHandoff ?? null, forkSupported ? fork : null, forkSupported && rewindSupported ? edit : null), [conversation, onHandoff, forkSupported, fork, rewindSupported, edit, getLocale()])
  const shown = surface ?? own
  const canAskSideChat = useHelperSupported(conversation)
  const editingReply = useMessageEdit(id)
  const rpc = useCore((s) => s.rpc)
  const page = useChat((s) => s[id])
  const watch = useChatWatch(id)
  const watchFailed = watch?.failed ?? false
  const snapshotPainted = watch?.snapshot ?? false
  const hasPage = page !== undefined
  const hadPageAtMount = useRef(hasPage).current
  const atOnce = Boolean(initialMessage) || deliveries.length > 0 || Boolean(conversation.preparing)
  const [stages, setStages] = useState<ConversationStage[]>([])
  const [stagesSettled, setStagesSettled] = useState(rpc === null)
  const [firstScreenOpened, setFirstScreenOpened] = useState(false)
  const firstScreenPending = chatFirstScreenPending({
    page: hasPage,
    watchFailed,
    stagesSettled,
    snapshot: snapshotPainted,
    immediate: hadPageAtMount || atOnce,
    opened: firstScreenOpened
  })
  // Only a history that is really still on its way waits behind the skeleton; a cached page, a
  // first message in flight or a prepared chat shows at once.
  const { skeleton: showingSkeleton, reveal: revealing } = useChatSkeleton(firstScreenPending)
  const list = useRef<HTMLDivElement>(null)
  // Programmatic reveals must measure/scroll the final layout, even while the user normally animates it.
  const immediateLayoutTimer = useRef<number | undefined>(undefined)
  const skipRevealMotion = useCallback(() => {
    const element = list.current
    if (!element) return
    element.dataset.layoutImmediate = ''
    window.clearTimeout(immediateLayoutTimer.current)
    immediateLayoutTimer.current = window.setTimeout(() => { delete element.dataset.layoutImmediate }, motionSettleMs('layout'))
  }, [])
  useEffect(() => () => window.clearTimeout(immediateLayoutTimer.current), [])
  const follow = useRef(new ChatScrollFollow())
  const find = useChatFindState(id)
  // Whether the list was following before find opened, kept until find closes. find pauses the
  // list while it is open; only the state from before the first open decides how to come back.
  const findBefore = useRef<boolean | null>(null)
  const findOpened = useCallback(() => {
    if (findBefore.current !== null) return
    findBefore.current = follow.current.following
    follow.current.pause()
  }, [])
  const findClosed = useCallback(() => {
    const wasFollowing = findBefore.current
    findBefore.current = null
    if (wasFollowing === null) return
    const restore = restoreAfterFind(wasFollowing, list.current !== null && atBottom(list.current))
    // A reader who searched their way to an older match keeps their place instead of being pulled
    // to the end. Releasing the hold without following lets a later scroll to the end resume.
    if (restore === 'resume') follow.current.resume()
    else if (restore === 'release') follow.current.scrollIntent()
  }, [])
  const olderRequest = useRef<{ id: string; promise: Promise<ChatHistoryResult> } | null>(null)
  // The list's older-history button reports its own reads; find and jumps read pages without it.
  const [olderLoad, setOlderLoad] = useState<OlderLoadState>('idle')
  const [away, setAway] = useState(false)
  const olderLoaded = useRef(false)
  // A page replaced by a reload, find or jump starts the button over, not stuck on its last failure.
  useEffect(() => { setOlderLoad('idle') }, [page?.before])

  // Watching makes core send this conversation's item changes to this window until it lets go.
  // Held, not just watched: a panel answering this chat's requests may show it at the same time.
  // The hold follows core, so a reconnect keeps what is loaded until the new watch answers.
  useEffect(() => holdChat(id), [id])

  // Once the first screen has opened, a later stage refresh (a project added, a reconnect) cannot
  // put the content back behind the skeleton.
  useEffect(() => {
    if (!firstScreenPending && (hasPage || atOnce || snapshotPainted)) setFirstScreenOpened(true)
  }, [firstScreenPending, hasPage, atOnce, snapshotPainted])

  // Adding a project also records where earlier stages ran. The first screen waits for stages so
  // dividers and delegation cards arrive with the history rather than reflowing it; a failed read
  // settles that wait as well, and a late answer still paints when it arrives.
  useEffect(() => {
    let current = true
    if (!rpc) {
      setStagesSettled(true)
      return
    }
    setStagesSettled(false)
    const timer = window.setTimeout(() => {
      if (current) setStagesSettled(true)
    }, STAGES_WAIT_MS)
    rpc.call('conversations.stages', { id }).then(
      (nextStages) => {
        if (!current) return
        window.clearTimeout(timer)
        setStages(nextStages)
        setStagesSettled(true)
      },
      () => {
        if (!current) return
        window.clearTimeout(timer)
        setStagesSettled(true)
      }
    )
    return () => {
      current = false
      window.clearTimeout(timer)
    }
  }, [rpc, id, conversation.sessionId, conversation.workspacePath])

  const actualItems = page?.items ?? NO_ITEMS
  const items = useMemo(() => withChatDeliveries(actualItems, deliveries), [actualItems, deliveries])
  const retryNotices = useMemo(() => {
    const local = new Set(deliveries.map((delivery) => `u:${delivery.ref}`))
    const users = new Set(actualItems.filter((item) => item.kind === 'user' && !local.has(item.id) && !isAgentCallResult(item)).map(itemKey))
    const notices = new Map<string, NoticeItem>()
    for (const item of actualItems) {
      if (item.kind !== 'notice' || !item.action) continue
      const key = itemKey({ ...item, id: item.action.userItemId })
      if (users.has(key)) notices.set(key, item)
    }
    return notices
  }, [actualItems, deliveries])
  // A partial history must not label a later message as the original investigation prompt.
  const firstPrompt = !page?.before ? items.find((item) => item.kind === 'user' && !isAgentCallResult(item)) : undefined
  const investigation = conversation.source && !page?.before ? {
    source: conversation.source,
    title: conversation.title,
    messageKey: firstPrompt ? itemKey(firstPrompt) : initialMessage ? itemKey({ stageId: 'pending', id: `u:${initialMessage.ref}` }) : ''
  } : null
  const browserTabs = useWatchBrowserTabs(items.some((item) => item.kind === 'tool' && isBrowserTool(item.name)) ? id : null)
  useEffect(() => acknowledgeInitialMessage(id, items), [id, initialMessage?.phase, items])
  useEffect(() => acknowledgeChatDeliveries(id, actualItems), [id, actualItems, deliveries])
  // A task's redos, each starting its chat over.
  const attempts = useCore((s) => (conversation.taskId ? s.tasks[conversation.taskId]?.attempts : undefined))
  const redoneAt = useMemo(() => (attempts ?? []).map((attempt) => attempt.at), [attempts, getLocale()])
  const entries = useMemo(() => {
    // A plan shows with its approval; the call's own card would only repeat it.
    const plans = new Set(items.flatMap((item) =>
      item.kind === 'approval' && isPlanApproval(item) && item.toolItemId ? [itemKey({ stageId: item.stageId, id: item.toolItemId })] : []))
    // A turn the usage limit stopped says so on a line of its own, after it: the turn's error and
    // the words the CLI ended it with would only repeat that.
    const limited = new Set(items.flatMap((item) =>
      item.kind === 'usageLimit' ? [itemKey({ stageId: item.stageId, id: item.id.replace(/^limit:/, 'turn:') })] : []))
    const limitWords = new Set(items.flatMap((item) => (item.kind === 'usageLimit' && item.message ? [`${item.stageId}\n${item.message.trim()}`] : [])))
    return timeline(stages, items, redoneAt).flatMap((entry): TimelineEntry[] => {
      if (entry.kind !== 'item') return [entry]
      const { item } = entry
      if (plans.has(itemKey(item))) return []
      if (item.kind === 'assistant' && limitWords.has(`${item.stageId}\n${item.text.trim()}`)) return []
      return item.kind === 'turn' && limited.has(itemKey(item)) ? [{ kind: 'item', item: { ...item, error: null } }] : [entry]
    })
  }, [stages, items, redoneAt, getLocale()])
  const foldTurns = usePreferences((s) => s.foldTurns)
  const delegationSupported = useAgentCallsSupported(conversation)
  const { calls } = useAgentCalls(delegationSupported ? id : null)
  const { calls: teamCalls } = useTeamCalls(id)
  const blocks = useMemo(() => {
    const grouped = chatBlocks(entries, { foldTurns: variant === 'compact' || foldTurns })
    const agents = page && calls?.length ? withDelegations(grouped, calls, Boolean(page.before)) : grouped
    return page && teamCalls?.length ? withTeamDelegations(agents, teamCalls, Boolean(page.before)) : agents
  }, [entries, foldTurns, variant, calls, teamCalls, page?.before, Boolean(page), getLocale()])
  const entered = useFreshEntries(id, blocks.map((block) => block.key), Boolean(page), olderLoaded.current)
  // Very long chats draw only the blocks near the viewport. A jump or a reveal first expands the
  // list for one beat so the target is measured, then scrolls to its real offset; find searches the
  // DOM and so switches the window off while it is open.
  const [forceBlock, setForceBlock] = useState<number | null>(null)
  const blockWindow = useChatBlockWindow({ scrollerRef: list, count: blocks.length, enabled: blocks.length >= 40 && !find.searching && forceBlock === null })
  useEffect(() => {
    if (page) olderLoaded.current = false
  }, [page, blocks])
  const foldedTurns = useMemo(() => new Set(blocks.flatMap((block) => block.kind === 'fold' ? [itemKey(block.turn)] : [])), [blocks, getLocale()])
  const { replies, carried } = useMemo(() => {
    const found = finalReplies(entries)
    const carried = new Set<string>()
    // A turn with a change card moves these actions below that card.
    for (const block of blocks) {
      if (block.kind === 'changes' && block.reply && (variant !== 'compact' || block.deliverables?.length)) {
        found.delete(block.reply.key)
        carried.add(block.reply.key)
      }
    }
    return { replies: found, carried }
  }, [entries, blocks, variant, getLocale()])
  // A turn's own line, when it follows the reply it closes and that reply keeps its actions, joins
  // that line instead of standing under it.
  const { endings, mergedTurns } = useMemo(() => {
    const endings = new Map<string, TurnItem>()
    const mergedTurns = new Set<string>()
    blocks.forEach((block, index) => {
      const previous = blocks[index - 1]
      const turn = block.kind === 'entry' && block.entry.kind === 'item' && block.entry.item.kind === 'turn' ? block.entry.item : null
      if (turn && previous && replies.has(previous.key)) {
        endings.set(previous.key, turn)
        mergedTurns.add(block.key)
      }
    })
    return { endings, mergedTurns }
  }, [blocks, replies, getLocale()])
  const folds = useMemo<FoldState>(() => ({
    // Opens the turn's work and the cards that edited the file, then brings its diff into view.
    reveal: (key, path) => {
      skipRevealMotion()
      if (key) setOpened(id, key, true)
      follow.current.pause()
      const scope = () => key ? list.current?.querySelector(`[data-fold="${CSS.escape(key)}"]`) : list.current
      // A block outside the drawn window is not in the DOM to open, so force it in for one beat,
      // as a jump does, and only then open its cards and measure the diff.
      const at = blockWindow.enabled ? blockHoldingEdit(blocks, key, path) : -1
      const revealIn = () => {
        const found = scope()
        if (!found) {
          if (at >= 0) setForceBlock(null)
          return
        }
        for (const disclosure of editDisclosures(found, path)) setOpened(id, disclosure, true)
        requestAnimationFrame(() => requestAnimationFrame(() => {
          scope()?.querySelector(`[data-diff-path="${CSS.escape(path)}"]`)?.scrollIntoView({ block: 'start', behavior: motionScrollBehavior() })
          if (at >= 0) setForceBlock(null)
        }))
      }
      if (at < 0) {
        requestAnimationFrame(() => requestAnimationFrame(revealIn))
        return
      }
      setForceBlock(at)
      setTimeout(revealIn, 220)
    }
  }), [id, skipRevealMotion, getLocale(), blocks, blockWindow.enabled])
  // The inspector sends the user back here when git has nothing left of a file this chat edited.
  const reveal = useCore((s) => s.chatReveal?.conversationId === id ? s.chatReveal : null)
  useEffect(() => {
    if (reveal) folds.reveal(reveal.fold, reveal.path)
  }, [reveal?.seq])
  const thoughts = useMemo(() => thoughtDurations(items), [items, getLocale()])
  const todoHistory = useMemo(() => previousTodos(items), [items, getLocale()])
  // What the user sent, in order, for the dock's list of them.
  const sent = useMemo(() => blocks.flatMap((block) => {
    if (block.kind !== 'entry' || !isUserEntry(block.entry)) return []
    const { entry } = block
    if (entry.kind !== 'item' || entry.item.kind !== 'user') return [{ key: block.key, text: '', at: 0 }]
    const { quotes, body } = parseQuotes(saidText(entry.item.text))
    return [{ key: block.key, text: `${quotes.length ? t('ChatComposer.quotes', { value1: quotes.length }) : ''}${body || t('ConversationChat.handoff')}`, at: entry.item.at }]
  }), [blocks, getLocale()])
  const tools = useMemo(
    () => new Map(items.flatMap((item) => (item.kind === 'tool' ? [[item.id, item] as const] : []))),
    [items, getLocale()]
  )
  const pending = useMemo(
    () => items.filter((item): item is RequestItem => (item.kind === 'approval' || item.kind === 'question') && item.resolution === null),
    [items, getLocale()]
  )
  const finishedCalls = useMemo(() => items.filter((item) => item.kind === 'tool' && item.status !== 'running').length, [items, getLocale()])
  // Each stage has one; the running stage's is the newest.
  const state = useMemo(() => items.findLast((item): item is Extract<ChatItem, { kind: 'state' }> => item.kind === 'state') ?? null, [items, getLocale()])

  // A plan the agent proposes opens beside the conversation, once; the user may close it again.
  const waitingPlan = pending.find(isPlanApproval)
  const waitingPlanKey = waitingPlan ? itemKey(waitingPlan) : null
  const shownPlan = useRef<string | null>(null)
  const showPlan = shown.showPlan
  useEffect(() => {
    if (!waitingPlanKey || shownPlan.current === waitingPlanKey) return
    shownPlan.current = waitingPlanKey
    showPlan(waitingPlanKey)
  }, [waitingPlanKey, showPlan])

  // The browser's live view opens beside the conversation when the agent first uses it, once per
  // conversation; a call still running keeps old history from opening it on a revisit.
  const browserCall = useMemo(() => firstBrowserCall(items), [items, getLocale()])
  const shownBrowser = useRef<string | null>(null)
  const showBrowser = shown.showBrowser
  useEffect(() => {
    if (!browserCall || shownBrowser.current === conversation.id || !shouldOpenBrowser()) return
    shownBrowser.current = conversation.id
    showBrowser()
  }, [browserCall, conversation.id, showBrowser])

  // The working line comes and goes with the turn, below the entries: pinned to the end, the list
  // follows it too.
  const turnState = conversation.chat?.turn
  useLayoutEffect(() => {
    const element = list.current
    if (!element) return
    if (!find.open && follow.current.following) element.scrollTop = element.scrollHeight
    follow.current.rememberLayout(element)
    setAway(bottomGap(element) > AWAY_SLACK)
  }, [entries, blocks, turnState, find.open])

  // A request docking below makes the list shorter; one pinned to the end stays there.
  useEffect(() => {
    const element = list.current
    if (!element) return
    const observer = new ResizeObserver(() => {
      if (!find.open && follow.current.following) element.scrollTop = element.scrollHeight
      follow.current.rememberLayout(element)
      setAway(bottomGap(element) > AWAY_SLACK)
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [find.open])

  // Scrolls to the nearest of the user's messages above what is in view.
  const previous = () => {
    const element = list.current
    if (!element) return
    if (blockWindow.enabled) {
      for (let index = blockWindow.indexAtTop(element, IN_VIEW_SLACK) - 1; index >= 0; index--) {
        const block = blocks[index]!
        if (userItem(block)) { jump(block.key); return }
      }
      return
    }
    const scrollTop = element.scrollTop
    const base = element.getBoundingClientRect().top
    const above = [...element.querySelectorAll<HTMLElement>('[data-user]')]
      .map((entry) => ({ entry, top: scrollTop + entry.getBoundingClientRect().top - base }))
      .filter((each) => each.top < scrollTop - IN_VIEW_SLACK)
    const target = above.at(-1)
    if (!target) return
    follow.current.pause()
    element.scrollTo({ top: Math.max(0, target.top - IN_VIEW_SLACK), behavior: motionScrollBehavior() })
  }

  // Brings a call into view from the working line's list of background work: opens the fold that
  // holds it and the call itself, then marks it for a moment so the eye finds it.
  const foldOf = useMemo(() => foldsOfTools(blocks), [blocks])
  const revealTool = useCallback((tool: Extract<ChatItem, { kind: 'tool' }>) => {
    skipRevealMotion()
    const key = itemKey(tool)
    const fold = foldOf.get(key)
    if (fold) setOpened(id, fold, true)
    setOpened(id, `call:${key}`, true)
    follow.current.pause()
    if (blockWindow.enabled) {
      const at = blockHoldingTool(blocks, key)
      if (at >= 0) {
        setForceBlock(at)
        setTimeout(() => {
          list.current?.querySelector<HTMLElement>(`[data-tool-key="${CSS.escape(key)}"]`)?.scrollIntoView({ block: 'center' })
          setForceBlock(null)
        }, 220)
      }
      return
    }
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const element = list.current
      const target = element?.querySelector<HTMLElement>(`[data-tool-key="${CSS.escape(key)}"]`)
      if (!element || !target) return
    target.scrollIntoView({ block: 'center', behavior: motionScrollBehavior() })
      target.dataset.flash = ''
      setTimeout(() => delete target.dataset.flash, 1500)
    }))
  }, [id, foldOf, skipRevealMotion])

  // Brings one of the user's messages into view, and marks it for a moment so the eye finds it.
  const jump = (key: string, behavior: ScrollBehavior = motionScrollBehavior()) => {
    const element = list.current
    if (!element) return
    follow.current.pause()
    // Measure against the list itself: offsetTop is relative to a different ancestor.
    const scrollTo = (target: HTMLElement) => {
      const top = element.scrollTop + target.getBoundingClientRect().top - element.getBoundingClientRect().top
      element.scrollTo({ top: Math.max(0, top - IN_VIEW_SLACK), behavior })
      target.dataset.flash = ''
      setTimeout(() => delete target.dataset.flash, 1500)
    }
    const locate = () => element.querySelector<HTMLElement>(`[data-entry-key="${CSS.escape(key)}"]`)
    const rendered = locate()
    if (rendered && !rendered.closest(".layout-reveal[data-open='false']")) { skipRevealMotion(); scrollTo(rendered); return }
    // A turn that is folded away, or outside the windowed range, needs one render first.
    const fold = foldHolding(blocks, key)
    if (fold) {
      skipRevealMotion()
      setOpened(id, fold, true)
    }
    // A target inside a folded turn still needs its turn rendered while the jump measures it.
    const index = blockHoldingKey(blocks, key)
    if (blockWindow.enabled && index >= 0) setForceBlock(index)
    setTimeout(() => {
      const target = locate()
      if (target) scrollTo(target)
      if (blockWindow.enabled && index >= 0) setForceBlock(null)
    }, 220)
  }
  // Not memoised: the window it uses changes with every scroll, and a stale copy made jumps no-ops.
  const jumpTo = (key: string, behavior?: ScrollBehavior) => jump(key, behavior)

  const historyCache = useMemo(() => new HistoryPageCache((before) => perform((connection) => connection.call('conversations.chatItems', { id, before }))), [id, rpc])
  const readHistoryPage = useCallback((before: string) => historyCache.get(before), [historyCache])
  const loadOlder = useCallback((): Promise<ChatHistoryResult> => {
    if (olderRequest.current?.id === id) return olderRequest.current.promise
    const load = async (): Promise<ChatHistoryResult> => {
      const before = useChat.getState()[id]?.before
      if (!before) return 'done'
      const older = await readHistoryPage(before)
      if (!useChat.getState()[id]) return 'done'
      if (!older || older.before === before) {
        // A page that did not move the cursor is no use to a retry either; read it again.
        historyCache.consumed(before)
        return 'failed'
      }
      follow.current.pause()
      olderLoaded.current = true
      prependChatPage(id, older)
      historyCache.consumed(before)
      return 'loaded'
    }
    const promise = load().finally(() => { if (olderRequest.current?.promise === promise) olderRequest.current = null })
    olderRequest.current = { id, promise }
    return promise
  }, [id, readHistoryPage, historyCache])
  const loadEarlier = useMemo(() => olderLoadRunner(loadOlder, setOlderLoad), [loadOlder])

  const pendingHistoryJump = useRef<string | null>(null)
  const historyJumpRunning = useRef(false)
  // Whether the target is already in the loaded data. Asking the DOM was wrong once the list draws
  // only a window of blocks: an older turn exists in the data long before it is rendered.
  const hasJumpTarget = useCallback((key: string) => {
    const loaded = useChat.getState()[id]
    return Boolean(loaded?.items.some((item) => `item:${itemKey(item)}` === key)) || blocks.some((block) => block.key === key || holdsKey([block], key))
  }, [id, blocks])
  const jumpHistorical = async (key: string) => {
    pendingHistoryJump.current = key
    if (hasJumpTarget(key)) { pendingHistoryJump.current = null; jump(key); return }
    if (historyJumpRunning.current) return
    historyJumpRunning.current = true
    try {
      while (pendingHistoryJump.current) {
        if (hasJumpTarget(pendingHistoryJump.current)) break
        if (await loadOlder() !== 'loaded') { pendingHistoryJump.current = null; break }
      }
    } finally { historyJumpRunning.current = false }
  }
  useLayoutEffect(() => {
    const key = pendingHistoryJump.current
    if (key && hasJumpTarget(key)) {
      pendingHistoryJump.current = null
      jump(key)
    }
  }, [blocks])

  const roots = useMemo(
    () => (conversation.projectPaths.length ? conversation.projectPaths : [conversation.workspacePath]),
    [conversation.projectPaths, conversation.workspacePath, getLocale()]
  )
  const shorten = useMemo(() => pathShortener(roots), [roots, getLocale()])
  // A reply's shell blocks run in this conversation's own terminal tab, in its folder.
  const runScope = useMemo(() => ({ key: JSON.stringify([id, conversation.workspacePath]), cwd: conversation.workspacePath }), [id, conversation.workspacePath])
  const formerScopes = useMemo(() => new Map(stages.flatMap((stage) => {
    const cwd = stage.workspacePath
    return cwd && cwd !== conversation.workspacePath ? [[stage.id, { run: { key: JSON.stringify([id, cwd]), cwd }, roots: [cwd] }] as const] : []
  })), [id, stages, conversation.workspacePath])
  const turn = conversation.sessionId ? (conversation.chat?.turn ?? null) : null
  // What kind of step the turn is at, and what it has out in the background (subagents, and
  // commands run there), for the working line; the step itself shows in the conversation, just above it.
  const running = useMemo(() => {
    const tools = items.filter((item): item is Extract<ChatItem, { kind: 'tool' }> => item.kind === 'tool' && item.status === 'running')
    const background = tools.filter((tool) => isSubagent(tool.name) || tool.background)
    const last = items.at(-1)
    const phase: WorkingPhase = turn === 'awaiting' ? 'asking'
      : tools.some((tool) => !isSubagent(tool.name) && !tool.background) ? 'tools'
      : last?.kind === 'reasoning' && last.streaming ? 'thinking'
        : last?.kind === 'assistant' && last.streaming ? 'replying'
          : tools.length > 0 ? 'waiting' : 'working'
    return { phase, background }
  }, [items, turn, getLocale()])
  // The model as the stage runs it, or as the next stage would start; by its label where the agent gives one.
  const modelId = state?.model ?? conversation.chatOptions?.model ?? null
  // The effort the same way; left out where the agent runs its default without saying which.
  const effort = state?.effort ?? conversation.chatOptions?.effort ?? null
  const { byTurn, stageModel } = useMemo(() => {
    const byTurn = new Map<string, TurnStamp>()
    const stageModel = new Map<string, TurnStamp>()
    for (const item of items) {
      if (item.kind !== 'turn' || !item.model) continue
      const ref = item.id.startsWith('turn:') ? item.id.slice(5) : item.id
      const stamp = { model: item.model, ...(item.modelId ? { modelId: item.modelId } : {}), effort: item.effort ?? null }
      // Turn refs start over at 1 in every driver (and stage), so scope the key by stage.
      byTurn.set(`${item.stageId}/${ref}`, stamp)
      stageModel.set(item.stageId, stamp)
    }
    return { byTurn, stageModel }
  }, [items])
  const agentInfo = useMemo(() => ({
    current: { agent: conversation.agent, model: modelId ? (state?.models.find((each) => each.id === modelId)?.label ?? discussionModelId(conversation.agent, modelId)) : null, ...(modelId ? { modelId } : {}), effort, provider: conversation.route?.reason === 'served' ? conversation.route.name : null, account: stages.at(-1)?.agent === conversation.agent ? stages.at(-1)?.account ?? null : null },
    byStage: stageAgents(stages, items),
    latest: stages.at(-1)?.id ?? null,
    byTurn,
    stageModel,
    // The turn state of the conversation prop (live updates); a store selector for it didn't re-render the divider during a real run.
    liveTurn: (turn === 'running' || turn === 'awaiting' ? turn : null) as 'running' | 'awaiting' | null
  }), [conversation.agent, conversation.route, modelId, state?.models, effort, stages, items, getLocale(), byTurn, stageModel, turn])
  const turnStartedAt = conversation.chat?.turnStartedAt
  const since = turnStartedAt === undefined ? items.findLast((item) => item.kind === 'user' && !isAgentCallResult(item))?.at ?? null : turnStartedAt
  const followSentMessage = useCallback(() => { follow.current.resume() }, [])
  const lastUserKey = blocks.findLast((block) => block.kind === 'entry' && isUserEntry(block.entry))?.key
  const railTurns = useMemo<ChatRailTurn[]>(() => railTurnsOf(blocks), [blocks])
  const fileScope = useMemo(() => ({ conversationId: id, inspector: shown.inspector, roots }), [id, shown.inspector, roots, getLocale()])
  const contextMenu = useChatContextMenu(list, fileScope)
  const stopBackground = useCallback(async (tool: { id: string }) => (await perform((rpc) => rpc.call('conversations.stopBackground', { id, itemId: tool.id }))) !== null, [id])
  const renderBlock = (block: ChatBlock, index: number) => {
    const next = blocks[index + 1]
    const message = userItem(block)
    const sentAt = message?.at ?? null
    const entering = entered.has(block.key)
    // The head under the latest message is the running turn's, while it runs.
    const live = (turn === 'running' || turn === 'awaiting') && block.key === lastUserKey ? turn : null
    // A message's answer opens with the agent's head, under the message: as soon as it is sent
    // and the turn runs, before the agent has said anything, and kept in place once it does.
    const head = sentAt !== null && (next ? userAt(next) === null : live !== null)
    const stageId = activityStageId(block)
    const former = stageId ? formerScopes.get(stageId) : undefined
    const activity = <ActivityBlock conversationId={id} block={block} next={next} task={Boolean(conversation.taskId)} replies={replies} fresh={entering} />
    return (
      <Fragment key={block.key}>
        {former ? (
          <ChatRunScope.Provider value={former.run}>
            <ChatRoots.Provider value={former.roots}>{activity}</ChatRoots.Provider>
          </ChatRunScope.Provider>
        ) : activity}
        {variant !== 'compact' && head && message && <div className="chat-entry" data-fresh={entering || undefined}><TurnHead at={message.at} stageId={message.stageId} live={live} turnRef={message.id.startsWith('u:') ? message.id.slice(2) : null} /></div>}
      </Fragment>
    )
  }
  return (
    <ChatVariant.Provider value={variant}>
    <InvestigationPrompt.Provider value={investigation}>
    <FoldedTurns.Provider value={foldedTurns}>
    <ChatSurfaceContext.Provider value={shown}>
    <RetryNotices.Provider value={retryNotices}>
    <ChatMemoryOwner.Provider value={conversation.profile?.id ?? null}>
    <ChatAgent.Provider value={agentInfo}>
    <ChatPaths.Provider value={shorten}>
    <StopBackground.Provider value={stopBackground}>
    <ChatRoots.Provider value={roots}>
    <ChatBrowserTabs.Provider value={browserTabs}>
    <ChatFilesContext.Provider value={fileScope}>
    <ChatRunScope.Provider value={runScope}>
    <Thoughts.Provider value={thoughts}>
    <Endings.Provider value={endings}>
    <ToolItems.Provider value={tools}>
    <MergedTurns.Provider value={mergedTurns}>
    <CarriedReplies.Provider value={carried}>
    <ChatDisclosureScope.Provider value={id}>
    <ChatFindExpansion.Provider value={find.searching}>
    <Folds.Provider value={folds}>
    <TodoHistory.Provider value={todoHistory}>
    <JumpToEntry.Provider value={jumpTo}>
    <div className="chat-view" data-variant={variant} data-conversation-id={id} ref={view} data-searching={find.searching || undefined} data-width={width} {...typeface}>
      {variant !== 'compact' && <ChatFind key={id} state={find} scope={view} container={list} onOpen={findOpened} onClose={findClosed} hasOlder={Boolean(page?.before)} loadOlder={loadOlder} />}
      <div
        className="chat-list"
        ref={list}
        data-reveal={revealing || undefined}
        onContextMenu={contextMenu.onContextMenu}
        onKeyDown={contextMenu.onKeyDown}
        onKeyDownCapture={(event) => {
          const intent = scrollKeyIntent(event.key)
          if (intent && !(event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]'))) follow.current.scrollIntent(intent === 'up')
        }}
        onPointerDownCapture={(event) => {
          if (event.target === event.currentTarget) follow.current.scrollIntent()
          contextMenu.onPointerDown(event)
        }}
        onTouchStartCapture={() => follow.current.scrollIntent()}
        onWheelCapture={(event) => follow.current.scrollIntent(event.deltaY < 0)}
        onClickCapture={(event) => {
          if (opensHistoryDisclosure(event.target)) follow.current.pause()
        }}
        onScroll={(event) => setAway(follow.current.observe(event.currentTarget, find.open) > AWAY_SLACK)}
      >
        {showingSkeleton ? <ChatSkeleton /> : (
          <>
            {watchFailed && (hasPage ? (
              <div className="chat-notice chat-notice-actionable" data-level="warning" role="status">
                <span>{t('ConversationChat.chatHistoryRefreshFailed')}</span>
                <button type="button" className="chat-notice-action" disabled={!rpc} onClick={() => retryChatWatch(id)}>{t('Common.retry')}</button>
              </div>
            ) : (
              <div className="chat-notice chat-initial-error" data-level="error" role="alert">
                <span>{t('ConversationChat.chatHistoryLoadFailed')}</span>
                <button type="button" className="button ghost" disabled={!rpc} onClick={() => retryChatWatch(id)}>{t('Common.retry')}</button>
              </div>
            ))}
            {page?.before && <OlderHistoryControl state={olderLoad} onLoad={() => void loadEarlier()} />}
            {blockWindow.enabled || forceBlock !== null ? (
              <div className="chat-blocks">
                {blockWindow.start > 0 && <div aria-hidden="true" style={{ height: blockWindow.offsets[blockWindow.start] }} />}
                {blocks.slice(blockWindow.start, blockWindow.end).map((block, at) => (
                  <div key={block.key} ref={blockWindow.measure(blockWindow.start + at)} style={{ display: 'flow-root' }}>{renderBlock(block, blockWindow.start + at)}</div>
                ))}
                {blockWindow.end < blocks.length && <div aria-hidden="true" style={{ height: Math.max(0, blockWindow.total - (blockWindow.offsets[blockWindow.end] ?? 0)) }} />}
              </div>
            ) : blocks.map((block, index) => renderBlock(block, index))}
            {initialMessage && !items.some((item) => item.kind === 'user' && item.id === `u:${initialMessage.ref}` && item.delivery === 'submitted') && (
              <InitialMessageEntry id={id} agent={conversation.agent} message={initialMessage} inHistory={items.some((item) => item.kind === 'user' && item.id === `u:${initialMessage.ref}`)} />
            )}
            {(turn === 'running' || turn === 'awaiting') && (
              <ChatWorking
                phase={running.phase}
                tokens={state?.turnUsage?.output ?? null}
                background={running.background}
                since={since}
                onReveal={revealTool}
              />
            )}
            {away && (
              <button
                type="button"
                className="chat-latest"
                onClick={() => {
                  follow.current.resume()
                  if (list.current) list.current.scrollTop = list.current.scrollHeight
                }}
              >{tr('ConversationChat.jumpToLatest', { value1: <ArrowDownIcon /> })}</button>
            )}
          </>
        )}
      </div>
      <ConversationRail conversationId={id} list={list} turns={railTurns} onJump={jumpTo} hidden={showingSkeleton || variant === 'compact' || find.searching || find.open} />
      <ProjectRunNotice conversationId={conversation.id} />
      <ChatDock compact={variant === 'compact'} conversation={conversation} state={state} pending={pending} tools={tools} finishedCalls={finishedCalls} onPrevious={previous} sent={sent} historyItems={actualItems} historyBefore={page?.before ?? null} readHistoryPage={readHistoryPage} onJump={jumpHistorical} onSendNow={followSentMessage} waiting={<DelegationRequests conversation={conversation} />} />
      {variant !== 'compact' && conversation.archivedAt == null && !editingReply && <SelectionComment
        conversationId={id}
        container={list}
        region=".chat-assistant"
        sourceOf={(reply) => reply.closest<HTMLElement>('[data-entry-key]')?.dataset.entryKey ?? null}
        name="reply"
        label={t('SelectionComment.selectedText')}
        selectionActions={{ askInSideChat: canAskSideChat ? (text) => void handToHelper(conversation, text, shown.inspector) : undefined }}
        hidden={contextMenu.open}
        onAdded={() => list.current?.closest('.chat-view')?.querySelector<HTMLElement>('.chat-input')?.focus()}
      />}
      {contextMenu.menu}
    </div>
    </JumpToEntry.Provider>
    </TodoHistory.Provider>
    </Folds.Provider>
    </ChatFindExpansion.Provider>
    </ChatDisclosureScope.Provider>
    </CarriedReplies.Provider>
    </MergedTurns.Provider>
    </ToolItems.Provider>
    </Endings.Provider>
    </Thoughts.Provider>
    </ChatRunScope.Provider>
    </ChatFilesContext.Provider>
    </ChatBrowserTabs.Provider>
    </ChatRoots.Provider>
    </StopBackground.Provider>
    </ChatPaths.Provider>
    </ChatAgent.Provider>
    </ChatMemoryOwner.Provider>
    </RetryNotices.Provider>
    </ChatSurfaceContext.Provider>
    </FoldedTurns.Provider>
    </InvestigationPrompt.Provider>
    </ChatVariant.Provider>
  )
}
