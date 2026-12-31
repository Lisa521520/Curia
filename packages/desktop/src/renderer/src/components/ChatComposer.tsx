// Modified for Curia; see MODIFICATIONS.md.
import { maskedCredentialText } from '../credential-display'
import { appendComposerInsertion, useComposerInsertions } from '../composer-insertions'
import { beginQueuedEdit, queueEditConnection, recoverQueuedEdit, recoverQueuedEdits } from '../queued-message-edits'
import { useComposerCommandRuns } from '../composer-command-runs'
import { mergeComposerImages } from '../browser-context'
import { getLocale, t, tr } from '../i18n'
import { HelperStartOptions } from './HelperModelPicker'
import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { chatReferencesIn, chatReferencesFor, hasLeadingChatReference, commandOf, agentDescriptor, canDelegate, canReuseConversation, type ChatImage, type ChatItem, type ChatQueued, type Conversation, type SavedChatCommand } from '@antumi/protocol'
import { perform, useChatImagesSupported, useChatOptionsSupported, useCore, useFileMentionsSupported, usePastedTextSupported } from '../core-store'
import { hasHeldPastes, keepHeldPastes, lostPastes, releaseHeldPastes, useComposerFiles } from '../composer-files'
import { agentEntries, antumiEntries, commandExpansionLayout, commandQuery, expandPrompt, isAgentCommand, takesArguments } from '../chat-commands'
import { useAgentCommands } from '../agent-command-catalog'
import { composeMessage, parseQuotes, readQuotes, removeQuote, replaceQuotes, setQuoteNote, setQuoteText, setQuotes, useQuotes, type ChatQuote } from '../chat-quotes'
import { takeDraft } from '../chat-drafts'
import { endMessageEdit, messageEditOf, setMessageEditSubmitting, setRestoreFiles, useMessageEdit, type MessageEdit } from '../message-edits'
import { expandedMentionedText, messageReferences, readMentionedText, writeMentionedText } from '../chat-mentions'
import { saidText, useChat } from '../chat-state'
import { QuotePreview } from './ChatQuoteCards'
import { agentLabel } from '../labels'
import { currentShortcutLabel, isShortcut, recordingShortcut } from '../keyboard-shortcuts'
import { usePreferences } from '../preferences'
import { workingPlaceholder } from '../composer-placeholder'
import { focusChatInput } from '../helper-conversations'
import { useChatSurface } from './chat-surface'
import { ChatAddMenu, ChatImageStrip, useComposerImages } from './ChatImages'
import { useChatCommandMenu } from './ChatCommandMenu'
import { useChatMentionMenu } from './ChatMentionMenu'
import { MentionField, useMentionedText } from './ChatMentionField'
import { ChatOptionsBar, switchesProvider } from './ChatOptionsBar'
import { RouteBadge } from './RouteBadge'
import { LayoutReveal } from './LayoutReveal'
import { ConversationHeaderContext } from './conversation-header-context'
import { HandoffAgentPicker, HandoffModePicker, HandoffModelPicker, HandoffProviderPicker, useComposerHandoff } from './ChatHandoff'
import { ArrowUpIcon, ArrowDownIcon, ChevronDownIcon, CloseIcon, EnterIcon, PencilIcon, SendIcon, StopIcon } from './icons'
import { beginComposerWork, composerDraft, composerPending, EMPTY_DRAFT, finishComposerWork, invalidateComposerWork, saveComposerDraft, updateComposerDraft, useComposerPending, useQueuedEdits } from '../composer-drafts'
import { useOccludesBrowser } from '../browser-occlusion'
import { sendWayKeys, sendWays, type SendWay } from '../chat-send-ways'
import { sendToNewConversation, useReuseConversationSupported } from './ConversationActions'
import { useInitialMessages } from '../initial-messages'
import { usePermissionSwitching } from '../permission-switching'
import { keepChatDelivery, useChatDeliveries } from '../chat-deliveries'
import { sendChatDelivery } from '../chat-delivery-send'
import { useComposerPrediction } from '../composer-predictions'
import { isComposingKey } from '../composer-keys'
import { beginPinnedCommandSend } from '../pinned-command-sends'

export function sendsMessage(event: KeyboardEvent<HTMLElement>): boolean {
  return !isComposingKey(event.nativeEvent) && !event.repeat && isShortcut('send-message', event.nativeEvent)
}

export function sendsToNewConversation(event: KeyboardEvent<HTMLElement>): boolean {
  return !isComposingKey(event.nativeEvent) && !event.repeat && isShortcut('send-new-conversation', event.nativeEvent)
}

export function steersMessage(event: KeyboardEvent<HTMLElement>): boolean {
  return !isComposingKey(event.nativeEvent) && !event.repeat && isShortcut('steer-message', event.nativeEvent)
}

// Whether there is anything to send: text, a quote or an image. An empty composer refuses to send,
// so an empty request never reaches core to come back as a parameter error.
export function composerHasContent(message: string, quoteCount: number, imageCount: number): boolean {
  return message.trim() !== '' || quoteCount > 0 || imageCount > 0
}

export function takesSuggestion(event: KeyboardEvent<HTMLElement>): boolean {
  return !isComposingKey(event.nativeEvent) && !event.repeat && isShortcut('accept-suggestion', event.nativeEvent)
}

export type ComposerKeyAction = 'hand-off' | 'accept-suggestion' | 'new-conversation' | 'steer' | 'send' | 'interrupt'

// What a key does once the command, mention and prediction menus have passed on it. Composition
// keys stay with the input method throughout: no send, steer, suggestion, new conversation or
// interrupt, and no preventDefault, so the browser and CodeMirror can commit the composition.
export function composerKeyAction(
  event: KeyboardEvent<HTMLElement>,
  state: { handingOff: boolean; suggestion: string | null; reusable: boolean; interruptible: boolean }
): ComposerKeyAction | null {
  if (isComposingKey(event.nativeEvent)) return null
  if (state.handingOff && (steersMessage(event) || sendsMessage(event))) return 'hand-off'
  if (state.suggestion && takesSuggestion(event)) return 'accept-suggestion'
  if (state.reusable && sendsToNewConversation(event)) return 'new-conversation'
  if (steersMessage(event)) return 'steer'
  if (sendsMessage(event)) return 'send'
  if (state.interruptible && !event.repeat && isShortcut('interrupt-turn', event.nativeEvent)) return 'interrupt'
  return null
}

export type PinnedCommandAction = 'send' | 'input' | 'ignore'

// What a pinned command's trigger does: while a submit or pinned send is in flight it is dropped,
// before it can fall through to writing the expanded prompt into the input. A no-argument command
// goes straight out when the composer can take it; everything else opens in the input.
export function pinnedCommandAction(state: {
  editing: boolean
  submitting: boolean
  resolving: boolean
  sending: boolean
  takesArguments: boolean
  canTake: boolean
}): PinnedCommandAction {
  if (state.submitting || state.resolving || state.sending) return 'ignore'
  return !state.editing && !state.takesArguments && state.canTake ? 'send' : 'input'
}

// Images from two sources in order, each once.
export function mergeImages(first: readonly ChatImage[], second: readonly ChatImage[]): ChatImage[] {
  const known = new Set(first.map((image) => image.id))
  return [...first, ...second.filter((image) => !known.has(image.id))]
}

type StateItem = Extract<ChatItem, { kind: 'state' }>

// A waiting message as its row reads it: what the user wrote, and how many passages it quotes.
function queuedText(text: string): string {
  const { quotes, body } = parseQuotes(text)
  const quoted = quotes.length ? t('ChatComposer.quotes', { value1: quotes.length }) : ''
  return `${quoted}${maskedCredentialText(body)}` || t('ChatComposer.imagesOnly')
}

// The messages waiting above the input, in the order they will go: one per turn as each ends. A
// failed turn holds them; the first is released from the header, any of them from its row. Each
// can be edited back into the input, dropped, or, where the agent takes it, put into the running
// turn at once.
// now: how a waiting message goes at once, into the running turn or after stopping it; null: it waits.
type SendNow = 'steer' | 'interrupt' | null

function QueuedRow({ entry, index, count, now, onMove, onEdit, onRelease, onNow, onCancel }: {
  entry: ChatQueued
  index: number
  count?: number
  onMove?: (ref: string, direction: 'up' | 'down') => void
  now: SendNow
  onEdit?: (entry: ChatQueued) => void
  onRelease: (ref: string) => void
  onNow: (ref: string) => void
  onCancel: (ref: string) => void
}) {
  return (
    <>
      {index >= 0 && <span className="chat-queued-index">{index + 1}.</span>}
      <span className="chat-queued-text" title={maskedCredentialText(entry.text)}>{queuedText(entry.text)}</span>
      {entry.images.length > 0 && <span className="chat-queued-images">{tr('ChatComposer.images', { value1: entry.images.length })}</span>}
      <span className="chat-queued-actions">
        {onMove && count !== undefined && count > 1 && <>
          <button type="button" className="chat-queued-action" disabled={index === 0} aria-label={t('ChatComposer.moveUp')} data-tooltip={t('ChatComposer.moveUp')} data-tooltip-side="top-end" onClick={() => onMove(entry.ref, 'up')}><ArrowUpIcon /></button>
          <button type="button" className="chat-queued-action" disabled={index === count - 1} aria-label={t('ChatComposer.moveDown')} data-tooltip={t('ChatComposer.moveDown')} data-tooltip-side="top-end" onClick={() => onMove(entry.ref, 'down')}><ArrowDownIcon /></button>
        </>}
        {/* A single held row has no header to release it from; keep the action beside it. */}
        {entry.held && (index > 0 || count === undefined) && (
          <button type="button" className="chat-queued-action" aria-label={t('ChatComposer.sendThisMessage')} data-tooltip={t('ChatComposer.sendThisMessage')} data-tooltip-side="top-end" onClick={() => onRelease(entry.ref)}><EnterIcon /></button>
        )}
        {now && (
          <button type="button" className="chat-queued-action" aria-label={t(now === 'steer' ? 'ChatComposer.insertIntoTheCurrentTurnImmediately' : 'ChatComposer.interruptAndSendQueued')} data-tooltip={t(now === 'steer' ? 'ChatComposer.insertNow' : 'ChatComposer.interruptAndSend')} data-tooltip-side="top-end" onClick={() => onNow(entry.ref)}><EnterIcon /></button>
        )}
        {onEdit && entry.ref && <button type="button" className="chat-queued-action" aria-label={t('ChatComposer.editInComposer')} data-tooltip={t('chatTools.edit')} data-tooltip-side="top-end" onClick={() => onEdit(entry)}><PencilIcon /></button>}
        <button type="button" className="chat-queued-action" aria-label={t('Common.delete')} data-tooltip={t('Common.delete')} data-tooltip-side="top-end" onClick={() => onCancel(entry.ref)}><CloseIcon /></button>
      </span>
    </>
  )
}

// The messages waiting to go, at the top of the dock. One shows as it is; several fold to a line
// saying how many and which goes next, opening on a click. A failed turn holds them; the first is
// released from the header, any other from its row. Each can be edited back into the input,
// dropped, or, where the agent takes it, put into the running turn at once.
function QueuedList({ queue, held, now, ...actions }: {
  queue: readonly ChatQueued[]
  onMove?: (ref: string, direction: 'up' | 'down') => void
  held: boolean
  now: SendNow
  onEdit?: (entry: ChatQueued) => void
  onRelease: (ref: string) => void
  onNow: (ref: string) => void
  onCancel: (ref: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [first] = queue
  if (first && queue.length === 1) {
    return (
      <div className="chat-queue chat-queue-one chat-queued" data-held={held || undefined}>
        <span className="chat-queue-label">{held ? t('ChatComposer.previousTurnUnfinishedNotSent') : t('ChatComposer.sendAfterThisTurn')}</span>
        <QueuedRow entry={first} index={-1} now={now} {...actions} />
      </div>
    )
  }
  return (
    <div className="chat-queue" data-held={held || undefined}>
      <div className="chat-queue-head">
        <button type="button" className="chat-queue-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span className="chat-queue-label">{held ? t('ChatComposer.unsentMessages', { value1: queue.length }) : t('ChatComposer.queuedMessages', { value1: queue.length })}</span>
          {!open && first && <span className="chat-queue-next">{tr('ChatComposer.next', { value1: <span>{queuedText(first.text)}</span> })}</span>}
          <span className="chat-tool-chevron" aria-hidden="true"><ChevronDownIcon /></span>
        </button>
        {held && first && <button type="button" className="link-button" onClick={() => actions.onRelease(first.ref)}>{t('ChatComposer.resumeSendingTheFirstMessage')}</button>}
      </div>
      <LayoutReveal open={open}>
        <ol className="chat-queue-list">
          {queue.map((entry, index) => (
            <li key={entry.ref} className="chat-queued" data-held={entry.held || undefined}>
              <QueuedRow entry={entry} index={index} count={queue.length} now={now} {...actions} />
            </li>
          ))}
        </ol>
      </LayoutReveal>
    </div>
  )
}

// Over the input while one of the user's messages is edited where it is: what sending it does, the
// files the agent could put back, and the way out.
function EditingBanner({ conversationId, editing, onCancel }: { conversationId: string; editing: MessageEdit; onCancel: () => void }) {
  const { preview } = editing
  const detail = !preview?.canRewind ? '' : preview.files.length === 0 ? t('ChatComposer.restoreFilesNothing')
    : t('ChatComposer.restoreFilesPreview', { count: preview.files.length, insertions: preview.insertions, deletions: preview.deletions })
  return (
    <div className="chat-queue chat-queue-one chat-editing">
      <span className="chat-queue-label">{t('ChatComposer.editingMessage')}</span>
      {editing.files && (
        <label className="chat-editing-files" title={[...(preview?.files ?? []), t('ChatComposer.restoreFilesHint')].join('\n')}>
          <input type="checkbox" checked={editing.restoreFiles} disabled={editing.submitting} onChange={(event) => setRestoreFiles(conversationId, event.target.checked)} />
          {t('ChatComposer.restoreFiles')}{detail}
        </label>
      )}
      <button type="button" className="link-button" disabled={editing.submitting} onClick={onCancel}>{t('ChatComposer.cancelEdit')}</button>
    </div>
  )
}

type SendRow = { way: SendWay; label: string; disabled: boolean; run: () => void }

// Over send (or stop): every way the input can go now, each with its keys, as Claude's desktop app
// shows them. A row also does what it names, for whoever reaches for the pointer.
function SendCard({ rows, note, children }: { rows: readonly SendRow[]; note: string | null; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const later = (next: boolean, delay: number) => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setOpen(next), delay)
  }
  useEffect(() => () => window.clearTimeout(timer.current), [])
  return (
    <span
      className="chat-send-anchor"
      // As slow to come as a tooltip; a moment to go, so the pointer can cross to the card.
      onPointerEnter={() => later(true, open ? 0 : 300)}
      onPointerLeave={() => later(false, 120)}
      onFocusCapture={() => later(true, 0)}
      onBlurCapture={(event) => { if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) later(false, 0) }}
      onClickCapture={() => later(false, 0)}
    >
      {children}
      {open && <SendCardRows rows={rows} note={note} />}
    </span>
  )
}

function SendCardRows({ rows, note }: { rows: readonly SendRow[]; note: string | null }) {
  const shortcuts = usePreferences((state) => state.panelShortcuts)
  useOccludesBrowser()
  return (
    <div className="chat-send-card" role="group" aria-label={t('ChatComposer.waysToSend')}>
      {note && <div className="chat-send-card-note">{note}</div>}
      {rows.map((row) => (
        <button key={row.way} type="button" className="chat-send-card-row" disabled={row.disabled} onClick={row.run}>
          <span>{row.label}</span>
          <span className="chat-send-card-keys">{sendWayKeys(row.way, shortcuts).map((key) => <kbd key={key}>{key}</kbd>)}</span>
        </button>
      ))}
    </div>
  )
}

type ComposerProps = { conversation: Conversation; state: StateItem | null; onSendNow: () => void; compact?: boolean }
type ComposerInput = ReturnType<typeof useMentionedText> & {
  attached: ReturnType<typeof useComposerImages>
  quotes: readonly ChatQuote[]
  onQuoteNote: (id: string, note: string) => void
  onQuoteText: (id: string, text: string) => void
  onClearQuotes: () => void
  onRemoveQuote: (id: string) => void
}

export function ChatComposer(props: ComposerProps) {
  return <ConversationComposer key={props.conversation.id} {...props} />
}

// The ordinary draft stays live while the editor shows a historical message. Insertions and
// uploads started in the ordinary draft still belong to it.
function ConversationComposer(props: ComposerProps) {
  const { id } = props.conversation
  const [draft] = useState(() => composerDraft(id))
  const input = useMentionedText(draft, id)
  const attached = useComposerImages(draft.images, id)
  const quotes = useQuotes(id)
  useComposerInsertions(id, (insertion) => {
    if (insertion.draft) {
      input.setValue(insertion.draft)
      attached.setImages([...insertion.draft.images])
      replaceQuotes(id, insertion.draft.quotes ?? [])
    } else {
      input.setValue((current) => appendComposerInsertion(current, insertion))
      attached.setImages((current) => mergeComposerImages(current, insertion.images))
    }
  })
  // Text and images already use the shared draft; quotes have their own live store.
  useLayoutEffect(() => {
    updateComposerDraft(id, (current) => current.quotes === quotes || (!current.quotes?.length && !quotes.length) ? current : { ...current, quotes })
  }, [id, quotes])
  const editing = useMessageEdit(id)
  const queueEditRpc = useCore((state) => queueEditConnection(state.rpc))
  useEffect(() => {
    if (queueEditRpc && !editing) recoverQueuedEdits(id)
  }, [id, queueEditRpc, editing])
  // A fork leaves the message it stopped before in the new conversation's input.
  useEffect(() => {
    const offered = takeDraft(id)
    if (!offered) return
    const { quotes: quoted, body } = parseQuotes(saidText(offered.text))
    input.setValue(readMentionedText(body, chatReferencesIn(offered.text, body, offered.references)))
    if (quoted.length > 0) setQuotes(id, quoted)
    attached.setImages([...offered.images])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  return <>
    {editing && <HistoryComposer {...props} editing={editing} />}
    <ComposerBody {...props} hidden={Boolean(editing)} input={{
      ...input, attached, quotes,
      onQuoteNote: (quoteId, note) => setQuoteNote(id, quoteId, note),
      onQuoteText: (quoteId, text) => setQuoteText(id, quoteId, text),
      onClearQuotes: () => replaceQuotes(id, []),
      onRemoveQuote: (quoteId) => removeQuote(id, quoteId)
    }} />
  </>
}

function HistoryComposer({ editing, ...props }: ComposerProps & { editing: MessageEdit }) {
  const input = useMentionedText(editing.draft.current)
  const attached = useComposerImages(editing.draft.current.images)
  const [quotes, setHistoryQuotes] = useState<readonly ChatQuote[]>(() => editing.draft.current.quotes ?? [])
  useLayoutEffect(() => {
    editing.draft.show = input.setValue
    return () => { delete editing.draft.show }
  }, [editing.draft, input.setValue])
  useLayoutEffect(() => {
    editing.draft.current = { ...input.value, images: attached.images, quotes }
  }, [editing.draft, input.value, attached.images, quotes])
  return <ComposerBody {...props} editing={editing} input={{
    ...input, attached, quotes,
    onQuoteNote: (id, note) => setHistoryQuotes((current) => current.map((quote) => quote.id === id ? { ...quote, note } : quote)),
    onClearQuotes: () => setHistoryQuotes([]),
    onQuoteText: (id, text) => { if (text.trim()) setHistoryQuotes((current) => current.map((quote) => quote.id === id ? { ...quote, text: text.trim() } : quote)) },
    onRemoveQuote: (id) => setHistoryQuotes((current) => current.filter((quote) => quote.id !== id))
  }} />
}

// Enter sends when idle and queues while the agent works. The historical editor confirms a rewind.
function ComposerBody({ conversation, state, onSendNow, compact = false, input, editing, hidden = false }: ComposerProps & {
  input: ComposerInput; editing?: MessageEdit; hidden?: boolean
}) {
  const shortcuts = usePreferences((state) => state.panelShortcuts)
  const steerKey = currentShortcutLabel('steer-message', shortcuts)
  const sendKey = currentShortcutLabel('send-message', shortcuts)
  const sendLabel = [t('ChatComposer.send'), sendKey].filter(Boolean).join(' · ')
  const interruptLabel = [t('ChatComposer.interrupt'), currentShortcutLabel('interrupt-turn', shortcuts)].filter(Boolean).join(' · ')
  const sendHint = sendKey ? t('ChatComposer.sendKeyHint', { keys: sendKey }) : ''
  const { id } = conversation
  const initialMessage = useInitialMessages((messages) => messages[id])
  const surface = useChatSurface()
  const exceptionalRouteInHeader = useContext(ConversationHeaderContext) === id && Boolean(conversation.route && conversation.route.reason !== 'served')
  const { value, setText, setValue, attached, quotes } = input
  const { text } = value
  const [busy, setBusy] = useState(false)
  const resolving = useComposerPending(editing ? undefined : id).sending > 0
  const pasteBlocked = resolving || lostPastes(value)
  const manualDelegation = useCore((s) => Boolean(s.rpc?.features.includes('agent-profiles') && canDelegate(conversation, Boolean(conversation.taskId && s.tasks[conversation.taskId]?.squadId)))) && !compact && !editing
  const submitting = useRef(false)
  // A pinned command's direct send is under way: a second trigger is dropped, not written back.
  const pinnedSending = useRef(false)
  const delivering = useChatDeliveries((messages) => messages[id]?.some((message) => message.phase === 'sending') ?? false)
  const queueEditRpc = useCore((state) => queueEditConnection(state.rpc))
  const queuedEdits = useQueuedEdits(id)
  const queueOrderSupported = useCore((state) => state.rpc?.features.includes('chat-queue-order') ?? false)
  // A member editing this conversation's directories: an older core refuses any message meanwhile;
  // a newer one takes the user's, telling the agent to keep its hands off the files.
  const memberEditing = Boolean(conversation.delegation?.writing)
  const delegationChat = useCore((state) => state.rpc?.features.includes('delegation-chat') ?? false)
  const imagesSupported = useChatImagesSupported()
  const deliveryRefsSupported = useCore((state) => !state.rpc || state.rpc.features.includes('deferred-conversation-start'))
  const optionsSupported = useChatOptionsSupported()
  const providerSwitchable = useCore((s) => switchesProvider(conversation, s.rpc?.features ?? []))
  const mentionsSupported = useFileMentionsSupported()
  const pastedTextSupported = usePastedTextSupported()
  const running = conversation.sessionId !== null
  const switchingPermission = usePermissionSwitching(id) !== null
  // An older core reports only the first waiting message, without a ref to act on it by.
  const queue: readonly ChatQueued[] = !running || !state ? []
    : state.queue.length > 0 ? state.queue
      : state.queued ? [{ ref: '', text: state.queued.text, held: state.queued.held, images: state.queued.images }] : []
  const steerable = Boolean(state?.steerable)
  const turn = conversation.chat?.turn ?? null
  // With only background work left running, the turn is over: a message starts the next one.
  const betweenTurns = running && Boolean(conversation.chat?.betweenTurns)
  const idle = running && (turn === 'idle' || betweenTurns)
  const working = running && !betweenTurns && (turn === 'running' || turn === 'awaiting')
  const opening = running && Boolean(conversation.starting)
  const interruptible = working || (opening && !switchingPermission)
  // An older core takes a message only between turns.
  const queueable = optionsSupported && working
  const stopped = !running
  // An issue's conversation takes nothing until its agent has started on the issue.
  const preparing = conversation.preparing ?? null
  const initialBlocksInput = Boolean(initialMessage && (!initialMessage.released || initialMessage.phase !== 'failed'))
  const starting = Boolean(conversation.starting) || (stopped && busy) || initialBlocksInput || preparing !== null
  // Keep the editor writable while a process starts or restarts (e.g. bypass switch); only sending waits.
  const inputReadOnly = initialBlocksInput || preparing !== null || Boolean(editing?.submitting) || resolving
  const mentionMenu = useChatMentionMenu({ conversationId: conversation.id, value, setText, setValue, roots: conversation.projectPaths, cwd: conversation.workspacePath, agent: conversation.agent })
  const files = useComposerFiles({
    conversationId: id, draftId: editing ? undefined : id, editPasting: editing?.pasting, cwd: conversation.workspacePath, input: mentionMenu.inputProps.input, setValue, addImages: attached.add,
    images: imagesSupported, mentions: mentionsSupported, pastes: pastedTextSupported, readOnly: inputReadOnly
  })
  const initialHint = initialBlocksInput && initialMessage ? initialMessage.phase === 'failed' ? t('ChatComposer.retryTheFirstMessageAboveFirst') : initialMessage.phase === 'sending' ? t('ChatComposer.sendingFirstMessage') : t('ChatComposer.starting', { value1: agentLabel(conversation.agent) }) : null
  const canTake = !hidden && (idle || queueable || stopped) && !busy && !pasteBlocked && !editing?.submitting && !delivering && !starting && !switchingPermission && !surface.sendBlocker && (delegationChat || !memberEditing) && attached.uploading === 0 && files.pasting === 0
  const canSend = canTake && (text.trim() !== '' || attached.images.length > 0 || quotes.length > 0)
  // What the agent guesses comes next, as Claude Code shows it: grey in the empty input, Tab or →
  // takes it, typing anything else puts it away for good.
  const [dismissed, setDismissed] = useState<string | null>(null)
  const offered = idle ? conversation.chat?.suggestion ?? null : null
  // Another agent picked in the agent switch: the next send hands the chat to it instead.
  const handoff = useComposerHandoff(conversation, attached.images)
  const handingOff = editing || hidden ? null : handoff.target?.agent ?? null
  // The toolbar shows for a running agent's state, or for the next start's saved choices.
  const optionsBar = optionsSupported && (Boolean(conversation.discussionId) || (conversation.sessionId !== null ? Boolean(state) : Boolean(conversation.chatOptions)))
  const suggestion = !editing && !handingOff && offered && offered !== dismissed && text === '' && attached.images.length === 0 && quotes.length === 0 && !surface.sendBlocker ? offered : null
  const canSteer = !editing && !handingOff && queueable && steerable && canSend
  // An agent that takes nothing into its turn is stopped instead, and the message goes as the next.
  const interruptSendable = useCore((s) => s.rpc?.features.includes('chat-interrupt-settle') ?? false) && deliveryRefsSupported && !steerable
  const canInterruptSend = !editing && !handingOff && queueable && interruptSendable && canSend
  // Not held by this conversation's turn: the new one runs beside it.
  const reusable = useReuseConversationSupported() && canReuseConversation(conversation) && !compact && !editing && !hidden
  const canSendNew = reusable && !handingOff && !busy && !pasteBlocked && !starting && !switchingPermission && attached.uploading === 0 && files.pasting === 0 && (text.trim() !== '' || attached.images.length > 0 || quotes.length > 0)
  const chatCommands = useCore((s) => s.chatCommands)
  const builtInCommands = conversation.channel ? undefined : agentDescriptor(conversation.agent).builtInChatCommands
  const commandDiscoverySupported = useCore((s) => s.rpc?.features.includes('chat-command-discovery') ?? false)
  const discoverable = commandDiscoverySupported && surface.inspector === 'conversation' && !conversation.taskId && !conversation.discussionId && !conversation.channel
  const discoveredCommands = useAgentCommands(
    discoverable ? { id } : null,
    stopped && !starting && !handingOff && commandQuery(text) !== null,
    JSON.stringify([conversation.agent, conversation.projectPaths, conversation.workspacePath, conversation.profile, conversation.chatOptions?.account, conversation.modelProvider])
  )
  // What the last run offered stays on offer until a read of the agent as it is now comes back.
  const commands = (stopped && discoverable ? discoveredCommands.commands : null) ?? state?.commands ?? builtInCommands
  const commandEntries = useMemo(
    () => [...antumiEntries(chatCommands, conversation.projectPaths), ...agentEntries(commands ?? [], builtInCommands)],
    [chatCommands, conversation.projectPaths, commands, builtInCommands, getLocale()]
  )
  // Look at the written offsets: a short label can spell a command once written as a path.
  const write = (draft: typeof value) => writeMentionedText(draft, handingOff ?? conversation.agent, conversation.workspacePath)
  const preview = write(value)
  const leadingReference = hasLeadingChatReference(preview.text, preview.references)
  // A paste copied from a new chat can arrive at any send action, including rewind and handoff.
  const withPastes = async (enabled: boolean, run: (message: typeof preview) => Promise<void>) => {
    if (!hasHeldPastes(value)) return run(preview)
    if (!enabled || pasteBlocked) return
    const draft = composerDraft(id)
    if (editing ? messageEditOf(id)?.submitting : composerPending(id).sending) return
    const work = editing ? null : beginComposerWork(id, 'sending', 1)
    if (editing) setMessageEditSubmitting(id, true)
    try {
      const resolved = await keepHeldPastes(id, value)
      if (!resolved || (editing ? messageEditOf(id)?.draft !== editing.draft : composerDraft(id) !== draft)) return
      if (editing) setMessageEditSubmitting(id, false)
      await run(write(resolved))
      if (!editing || !messageEditOf(id)) releaseHeldPastes(value)
    } finally {
      if (work) finishComposerWork(work)
      if (editing && messageEditOf(id)?.draft === editing.draft) setMessageEditSubmitting(id, false)
    }
  }
  const commandMenu = useChatCommandMenu({
    text: leadingReference ? '' : text,
    entries: commandEntries,
    agentLabel: agentLabel(conversation.agent),
    input: mentionMenu.inputProps.input,
    loading: discoveredCommands.loading,
    sendCommand: (command, fromAgentMenu) => void send(false, command, false, fromAgentMenu)
  })
  const prediction = useComposerPrediction({ route: { id },
    routeRevision: [conversation.agent, conversation.sessionId, conversation.modelProvider, conversation.chatOptions?.account,
      conversation.chatOptions?.model, conversation.chatOptions?.effort, state?.model, state?.effort, conversation.providerChangePending],
    draft: text, input: mentionMenu.inputProps.input,
    allowed: !compact && !editing && !hidden && !starting && !working && !busy && !handingOff && !suggestion
      && !surface.sendBlocker && !memberEditing && !conversation.delegation?.open && !inputReadOnly
      && !quotes.length && !value.mentions.length && !attached.images.length && !attached.uploading && !files.pasting })
  const shouldQuote = (message: string, startsWithReference: boolean, entries = commandEntries) =>
    quotes.length > 0 && (startsWithReference || !isAgentCommand(message, entries))
  // steer: into the running turn now; interrupting: the turn is stopped first and the message goes
  // as the next once it has ended; otherwise a message while the agent works waits its turn.
  // The user's own command expands into the input to be read over, rather than going. An agent
  // command picked from the menu goes as it stands, even when the user has one of the same name.
  const send = (steer = false, command?: string, interrupting = false, fromAgentMenu = false) => withPastes(canTake, async (writtenMessage) => {
    const message = command ?? writtenMessage.text
    const startsWithReference = command === undefined && hasLeadingChatReference(message, writtenMessage.references)
    const expansion = startsWithReference ? null : commandExpansionLayout(message, commandEntries, fromAgentMenu)
    if (expansion !== null) {
      // Expand from what the input shows, with the arguments' mentions back under their labels, so
      // the next send writes each referenced path once instead of beside its written form.
      setValue(expandedMentionedText(expansion.text, writtenMessage, expansion, value))
      return
    }
    if (!canTake || submitting.current || (!editing && (composerPending(id).uploading || composerPending(id).pasting)) || !composerHasContent(message, quotes.length, attached.images.length) || (steer && !canSteer) || (interrupting && !canInterruptSend)) return
    const images = attached.images
    // Keep the edit in memory on a failed or missing reply. The ordinary draft is independent.
    if (editing) {
      const composed = shouldQuote(message, startsWithReference) ? composeMessage(quotes, message) : message.trim()
      if (messageEditOf(id)?.submitting) return
      setMessageEditSubmitting(id, true)
      const sent = await perform((rpc) => rpc.call('conversations.rewind', {
        id, stageId: editing.stageId, itemId: editing.itemId, text: composed,
        ...(images.length ? { images: images.map((image) => image.id) } : {}),
        references: messageReferences(writtenMessage, composed),
        ...(editing.restoreFiles ? { restoreFiles: true } : {})
      }))
      if (sent) {
        endMessageEdit(id)
        focusChatInput(id)
      } else setMessageEditSubmitting(id, false)
      return
    }
    submitting.current = true
    setBusy(true)
    const draft = composerDraft(id)
    try {
      let prepareSend = surface.prepareSend
      let latestState = state
      let entries = commandEntries
      const stoppedForSend = !useCore.getState().conversations[id]?.sessionId
      const maybeCommand = quotes.length > 0 && !startsWithReference && commandOf(message) !== null
      const refreshCommands = stoppedForSend && maybeCommand
      // Resuming can change which slash commands the agent offers before it accepts a message.
      if (refreshCommands) {
        if (!await prepareSend(true)) return
        prepareSend = async () => true
      }
      if (maybeCommand) {
        latestState = useChat.getState()[id]?.items.findLast((item) => item.kind === 'state') ?? (refreshCommands ? null : state)
        entries = agentEntries(latestState?.commands ?? builtInCommands ?? [], builtInCommands)
      }
      const quoting = shouldQuote(message, startsWithReference, entries)
      const composed = quoting ? composeMessage(quotes, message) : message.trim()
      const clear = () => {
        if (composerDraft(id) !== draft || composerPending(id).uploading || composerPending(id).pasting) return
        if (quoting) setQuotes(id, [])
        invalidateComposerWork(id)
        saveComposerDraft(id, quoting ? EMPTY_DRAFT : { ...EMPTY_DRAFT, quotes: readQuotes(id) })
      }
      if (!deliveryRefsSupported && !interrupting) {
        const ready = await prepareSend(stoppedForSend)
        const sent = ready && await perform((rpc) => rpc.call('conversations.send', {
          id, text: composed,
          ...(steer ? { steer: true } : queueable || stopped ? { queue: true } : {}),
          ...(rpc.features.includes('chat-references') ? { references: messageReferences(writtenMessage, composed) } : {}),
          ...(images.length ? { images: images.map((image) => image.id) } : {})
        }))
        if (sent) clear()
      } else {
        const ref = crypto.randomUUID()
        onSendNow()
        keepChatDelivery(id, {
          ref, text: composed, images: [...images], references: messageReferences(writtenMessage, composed),
          stageId: latestState?.stageId ?? 'pending', at: Date.now(), ...(steer ? { steer: true } : {})
        })
        clear()
        // Sent however the stop went: to the turn's end, or after it, still running, in the queue.
        if (interrupting) await perform((rpc) => rpc.call('conversations.interrupt', { id, settle: true }))
        await sendChatDelivery(id, ref, prepareSend)
      }
    } finally {
      submitting.current = false
      setBusy(false)
    }
  })
  // A pinned command clicked above the composer. One that takes arguments opens the input for them,
  // ahead of whatever is typed there; one that takes none goes as it stands and leaves the input
  // alone, unless the agent cannot take it now, when it waits in the input instead.
  const runPinned = async (command: SavedChatCommand) => {
    const action = pinnedCommandAction({
      editing: Boolean(editing), submitting: Boolean(editing?.submitting), resolving,
      sending: pinnedSending.current, takesArguments: takesArguments(command), canTake
    })
    if (action === 'ignore') return
    const prompt = expandPrompt(command.prompt, '')
    if (action === 'send') {
      pinnedSending.current = true
      setBusy(true)
      const release = beginPinnedCommandSend(id)
      let sent = false
      try {
        const ready = await surface.prepareSend(stopped)
        sent = Boolean(ready) && Boolean(await perform((rpc) => rpc.call('conversations.send', { id, text: prompt, ...(queueable || stopped ? { queue: true } : {}) })))
      } finally {
        release()
        pinnedSending.current = false
        setBusy(false)
      }
      if (sent) return
    }
    const opening = takesArguments(command) ? `/${command.name} ` : prompt
    setText((current) => !current.trim() ? opening : takesArguments(command) ? opening + current.trimStart() : `${opening}\n\n${current}`)
    // After the editor has taken the new text: the caret goes where the arguments are typed.
    requestAnimationFrame(() => {
      const view = mentionMenu.inputProps.input.current
      if (!view) return
      view.focus()
      view.dispatch({ selection: { anchor: Math.min(opening.length, view.state.doc.length) } })
    })
  }
  useComposerCommandRuns(hidden ? null : id, (command) => void runPinned(command))
  // The view moves to the new conversation as it opens, so the input is cleared in storage too.
  const sendNew = () => withPastes(canSendNew, async (writtenMessage) => {
    const written = writtenMessage.text
    const startsWithReference = hasLeadingChatReference(written, writtenMessage.references)
    const expansion = startsWithReference ? null : commandExpansionLayout(written, commandEntries)
    if (expansion !== null) {
      setValue(expandedMentionedText(expansion.text, writtenMessage, expansion, value))
      return
    }
    const quoting = shouldQuote(written, startsWithReference)
    const composed = quoting ? composeMessage(quotes, written) : written.trim()
    if (!canSendNew || composerPending(id).uploading || composerPending(id).pasting || (composed === '' && attached.images.length === 0)) return
    const draft = composerDraft(id)
    setBusy(true)
    const went = await sendToNewConversation(conversation, composed, attached.images, messageReferences(writtenMessage, composed))
    setBusy(false)
    if (!went || composerDraft(id) !== draft || composerPending(id).uploading || composerPending(id).pasting) return
    if (quoting) setQuotes(id, [])
    invalidateComposerWork(id)
    saveComposerDraft(id, quoting ? EMPTY_DRAFT : { ...EMPTY_DRAFT, quotes: readQuotes(id) })
  })
  // The note and images go together in the new agent's first message.
  const canHandOff = !busy && !pasteBlocked && !starting && !switchingPermission && !handoff.blocker && !attached.uploading && !files.pasting
  const handOff = () => withPastes(canHandOff, async (writtenMessage) => {
    if (!canHandOff || submitting.current || composerPending(id).uploading || composerPending(id).pasting) return
    const written = writtenMessage.text
    const draft = composerDraft(id)
    const quoting = quotes.length > 0
    submitting.current = true
    setBusy(true)
    const message = quoting ? composeMessage(quotes, written) : written.trim()
    try {
      if (await handoff.send(message, messageReferences(writtenMessage, message))) {
        if (composerDraft(id) !== draft || composerPending(id).uploading || composerPending(id).pasting) return
        if (quoting) setQuotes(id, [])
        saveComposerDraft(id, EMPTY_DRAFT)
      }
    } finally {
      submitting.current = false
      setBusy(false)
    }
  })
  // Picking an agent to hand to, here or from elsewhere, leads to the input that sends it.
  useEffect(() => {
    if (handingOff) mentionMenu.inputProps.input.current?.focus()
    // Only when the agent picked changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handingOff])
  const cancelQueued = (ref: string) => perform((rpc) => rpc.call('conversations.cancelQueued', { id, ...(ref ? { ref } : {}) }))
  const releaseQueued = (ref: string) => void perform((rpc) => rpc.call('conversations.sendQueued', { id, ...(ref ? { ref } : {}) }))
  const sendQueuedNow = (ref: string) => void perform((rpc) => rpc.call('conversations.sendQueued', { id, ...(ref ? { ref } : {}), now: true }))
  // Stops the turn, then sends the waiting message as the next, once an agent stopped with the
  // turn has started again.
  const interruptThenSendQueued = async (ref: string) => {
    await perform((rpc) => rpc.call('conversations.interrupt', { id, settle: true }))
    if (!useCore.getState().conversations[id]?.sessionId && !await surface.prepareSend(true)) return
    sendQueuedNow(ref)
  }
  const editQueued = async (entry: ChatQueued) => {
    if (editing || !queueEditRpc) return
    if (await beginQueuedEdit(id, entry)) mentionMenu.inputProps.input.current?.focus()
  }
  const interrupt = () => void perform((rpc) => rpc.call('conversations.interrupt', { id }))
  const sendRow: Record<SendWay, Omit<SendRow, 'way'>> = {
    send: { label: t('ChatComposer.send'), disabled: !canSend, run: () => void send() },
    interrupt: { label: t(opening ? 'ChatComposer.cancelStartup' : 'ChatComposer.interrupt'), disabled: false, run: interrupt },
    queue: { label: t('ChatComposer.sendAfterTheTurn'), disabled: !canSend, run: () => void send() },
    steer: { label: t('ChatComposer.insertNow'), disabled: !canSteer, run: () => void send(true) },
    interruptSend: { label: t('ChatComposer.interruptAndSend'), disabled: !canInterruptSend, run: () => void send(false, undefined, true) },
    newConversation: { label: t('ChatComposer.sendToNewConversation'), disabled: !canSendNew, run: () => void sendNew() }
  }
  const ways: SendWay[] = editing ? ['send'] : sendWays({ working: interruptible, queueable, steerable, reusable, interruptSendable })
  const sendRows = ways.map((way) => ({ way, ...sendRow[way] }))
  const cancelEdit = () => {
    if (messageEditOf(id)?.submitting) return
    endMessageEdit(id)
    releaseHeldPastes(value)
    focusChatInput(id)
  }
  return (
    <>
    {editing && <EditingBanner conversationId={id} editing={editing} onCancel={cancelEdit} />}
    {!hidden && queue.length > 0 && (
      <QueuedList
        queue={queue}
        held={queue.some((entry) => entry.held)}
        now={!working ? null : steerable ? 'steer' : interruptSendable && queueable ? 'interrupt' : null}
        onEdit={queueEditRpc ? (entry) => void editQueued(entry) : undefined}
        onRelease={releaseQueued}
        onMove={queueOrderSupported ? (ref, direction) => { void perform((rpc) => rpc.call('conversations.moveQueued', { id, ref, direction })) } : undefined}
        onNow={(ref) => void (steerable ? sendQueuedNow(ref) : interruptThenSendQueued(ref))}
        onCancel={(ref) => void cancelQueued(ref)}
      />
    )}
    <div
      className="chat-input-card"
      hidden={hidden}
      inert={hidden || editing?.submitting || resolving}
      data-working={working || starting || switchingPermission || undefined}
      data-awaiting={turn === 'awaiting' || undefined}
      onDragOver={files.onDragOver}
      onDropCapture={files.onDropCapture}
    >
      {!hidden && queuedEdits.map((entry) => (
        <button key={entry.ref} type="button" className="button ghost chat-queued-recover" disabled={!queueEditRpc || Boolean(editing)} onClick={() => {
          void recoverQueuedEdit(id, entry.ref).then((restored) => { if (restored) mentionMenu.inputProps.input.current?.focus() })
        }}>{t('ChatDelivery.recoverQueuedEdit', { message: queuedText(entry.text) })}</button>
      ))}
      {!hidden && commandMenu.menu}
      {!hidden && mentionMenu.menu}
      {!hidden && quotes.length > 0 && <QuotePreview
        quotes={quotes} onNote={input.onQuoteNote} onText={input.onQuoteText} onRemove={input.onRemoveQuote} onClear={input.onClearQuotes}
        onDone={() => mentionMenu.inputProps.input.current?.focus()}
      />}
      {!hidden && imagesSupported && <ChatImageStrip images={attached.images} uploading={attached.uploading} onRemove={attached.remove} />}
      <MentionField
        value={value}
        aria-label={t('ChatComposer.messageToAgent')}
        {...commandMenu.inputProps}
        {...mentionMenu.inputProps}
        readOnly={inputReadOnly}
        prediction={text ? prediction.current : ''}
        autoFocus={!hidden && (compact || Boolean(editing))}
        placeholder={compact ? t('ChatComposer.askHelper') :
          handingOff ? t('ChatComposer.handOffToAddInstructionsOrPressEnter')
          : surface.sendBlocker ?? (initialHint ? (initialMessage?.phase === 'failed' ? initialHint : '') : null) ?? (switchingPermission && !optionsBar ? t('ChatOptionsBar.switchingPermission') : null) ?? suggestion ?? (!text && prediction.current ? prediction.current : null) ?? (memberEditing && delegationChat ? t('ChatComposer.memberEditing') : null) ?? (idle || stopped ? t('ChatComposer.messagePlaceholder')
            : workingPlaceholder({ awaiting: turn === 'awaiting' }))
        }
        setValue={(next) => {
          if (suggestion && next.text) setDismissed(suggestion)
          setValue(next)
        }}
        onPasteCapture={(event) => {
          if (inputReadOnly) return
          commandMenu.onPaste(event.clipboardData.getData('text/plain'))
          if (imagesSupported) attached.handlers.onPaste(event)
          files.onPasteCapture(event)
        }}
        onKeyDownCapture={(event) => {
          if (isComposingKey(event.nativeEvent)) return
          if (recordingShortcut() || event.defaultPrevented || commandMenu.onKeyDown(event) || mentionMenu.onKeyDown(event) || prediction.onKeyDown(event)) return
          const action = composerKeyAction(event, { handingOff: Boolean(handingOff), suggestion, reusable, interruptible })
          if (action === 'hand-off') {
            event.preventDefault()
            void handOff()
          } else if (action === 'accept-suggestion') {
            event.preventDefault()
            if (suggestion) setText(suggestion)
          } else if (action === 'new-conversation') {
            event.preventDefault()
            void sendNew()
          } else if (action === 'steer') {
            event.preventDefault()
            void (canInterruptSend ? send(false, undefined, true) : send(true))
          } else if (action === 'send') {
            event.preventDefault()
            void send()
          } else if (action === 'interrupt') {
            event.preventDefault()
            interrupt()
          }
        }}
      />
      {/* Under the input, inside its box: what goes with the message, how the agent runs, and send. */}
      {!hidden && <div className="chat-options">
        {(imagesSupported || files.picksFiles || manualDelegation) && <ChatAddMenu disabled={inputReadOnly} onAdd={attached.add} onFiles={files.picksFiles ? files.addPicked : undefined} allowAttachments={Boolean(imagesSupported || files.picksFiles)} onDelegate={manualDelegation ? mentionMenu.openAgents : undefined} />}
        {!editing && !compact && handoff.targets.length > 0 && <HandoffAgentPicker conversationId={id} handoff={handoff} disabled={busy || starting || switchingPermission} />}
        {!compact && !handoff.target && !exceptionalRouteInHeader && !(optionsBar && providerSwitchable) && <RouteBadge conversation={conversation} locked={Boolean(conversation.profile || conversation.helperOf || conversation.squadRunId || conversation.discussionId)} />}
        {handingOff ? (
          <>
            <HandoffModePicker conversationId={id} handoff={handoff} />
            <span className="chat-dock-spacer" />
            <HandoffProviderPicker conversationId={id} agent={handingOff} />
            <HandoffModelPicker conversationId={id} agent={handingOff} />
          </>
        ) : optionsBar ? <ChatOptionsBar compact={compact} conversation={conversation} state={state} /> : compact ? <HelperStartOptions conversation={conversation} /> : null}
        {canSteer && (
          <button type="button" className="button ghost chat-steer-button" data-tooltip-side="top-end" data-tooltip={t('ChatComposer.sendToAgentNow', { keys: steerKey ? `（${steerKey}）` : '' })} onClick={() => void send(true)}>{t('ChatComposer.insertNow')}</button>
        )}
        {canInterruptSend && (
          <button type="button" className="button ghost chat-steer-button" data-tooltip-side="top-end" data-tooltip={t('ChatComposer.interruptAndSendTooltip', { value1: agentLabel(conversation.agent), keys: steerKey ? `（${steerKey}）` : '' })} onClick={() => void send(false, undefined, true)}>{t('ChatComposer.interruptAndSend')}</button>
        )}
        {handingOff && !opening ? (
          <button
            type="button"
            className="chat-input-button chat-handoff-send"
            aria-label={t('ChatComposer.handOffTo', { value1: agentLabel(handingOff) })}
            data-tooltip-side="top-end"
            aria-disabled={handoff.blocker !== null}
            data-tooltip={handoff.blocker ? t('ChatComposer.cannotHandOffYet', { value1: handoff.blocker }) : t('ChatComposer.handOffToEnter', { value1: handoff.stopsRunning ? t('ChatComposer.stop', { value1: agentLabel(handoff.from) }) : '', value2: agentLabel(handingOff), keys: sendKey ? ` · ${sendKey}` : '' })}
            disabled={busy || pasteBlocked || starting || switchingPermission || attached.uploading > 0 || files.pasting > 0}
            onClick={() => void handOff()}
          ><SendIcon /></button>
        ) : (
          <SendCard rows={sendRows} note={initialHint ?? (switchingPermission ? t('ChatComposer.switchingPermission') : preparing ? t(preparing.error === null ? 'ChatComposer.preparingWait' : 'ChatComposer.preparingRetry') : starting ? t('ChatComposer.starting', { value1: agentLabel(conversation.agent) }) : null)}>
            {interruptible && !editing ? (
              <button type="button" className="chat-input-button" data-stop aria-label={opening ? t('ChatComposer.cancelStartup') : interruptLabel} onClick={interrupt}>
                <StopIcon />
              </button>
            ) : (
              <button type="button" className="chat-input-button" aria-label={sendLabel} disabled={!canSend} onClick={() => void send()}>
                <SendIcon />
              </button>
            )}
          </SendCard>
        )}
      </div>}
    </div>
    </>
  )
}
