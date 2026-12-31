import { t, tr } from '../i18n'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { Terminal } from '@antumi/protocol'
import { addQuote } from '../chat-quotes'
import { askConfirm } from '../confirm-dialog'
import { closeTerminal, openTerminal, selectTerminal, setTerminalMaximized, toggleTerminalPanel, useCore, useTerminalCommandsSupported, type CoreState } from '../core-store'
import { hideThisPanel, quoteFromPanel, thisPanelKind } from '../panel-window-page'
import { AgentIcon, CloseIcon, MaximizeIcon, PlusIcon, QuoteIcon, RestoreIcon } from './icons'
import { PanelWindowButton } from './PanelWindowButton'
import { SessionTerminal } from './SessionTerminal'
import { TerminalCommandsButton } from './TerminalCommandsMenu'
import { focusTerminal, terminalSelection } from './terminal-surface'
import { focusPanelToggle } from '../panel-focus'
import { confirmsBeforeClosing } from '../terminal-close'
import { usePanelShortcut } from '../panel-shortcuts'

// Where a passage of the terminal goes: the conversation whose agent runs it, else the chat the
// user has open, a task's included.
function quoteTarget(state: CoreState, terminal: Terminal | undefined): string | null {
  if (terminal?.conversationId) return terminal.conversationId
  if (state.selectedConversationId) return state.selectedConversationId
  return state.selectedId ? state.tasks[state.selectedId]?.conversationId ?? null : null
}

// What the terminal shows, as text to quote: the spaces it pads each row with dropped.
function selectedLines(sessionId: string): string {
  return terminalSelection(sessionId).split('\n').map((line) => line.trimEnd()).join('\n').trim()
}

// Quotes what is selected in the terminal into a chat's input, to ask the agent about it; shown by
// the selection itself. It says where the passage went, then goes.
function QuoteSelection({ terminal, dismiss }: { terminal: Terminal; dismiss: () => void }) {
  const target = useCore((s) => quoteTarget(s, terminal))
  const title = useCore((s) => (target ? s.conversations[target]?.title ?? null : null))
  const [done, setDone] = useState(false)
  useEffect(() => {
    if (!done) return
    const timer = setTimeout(dismiss, 1200)
    return () => clearTimeout(timer)
  }, [done, dismiss])
  const quote = async () => {
    const text = selectedLines(terminal.sessionId)
    if (!target || !text) return
    try {
      if (thisPanelKind()) {
        const accepted = await quoteFromPanel(target, text)
        setDone(accepted)
        if (!accepted) useCore.setState({ error: t('PanelWindow.sendFailed') })
      } else setDone(addQuote(target, null, text) !== null)
    } catch (error) {
      useCore.setState({ error: error instanceof Error ? error.message : String(error) })
    }
  }
  if (done) return <span className="terminal-quote-done" role="status">{title ? t('TerminalPanel.quotedIn', { title: title }) : t('TerminalPanel.quotedInComposer')}</span>
  return (
    <button
      type="button"
      className="button terminal-quote-button"
      disabled={!target}
      title={target ? (title ? t('TerminalPanel.quoteInComposer', { title: title }) : t('TerminalPanel.quoteInChatComposer')) : t('TerminalPanel.openAConversationBeforeQuoting')}
      // Keeps the terminal's selection and focus while the click reads it.
      onMouseDown={(event) => event.preventDefault()}
      onClick={quote}
    >{tr('TerminalPanel.quoteInChat', { value1: <QuoteIcon /> })}</button>
  )
}

// Finite commands show how they ended; agent terminals also show whose they are.
function TabLabel({ terminal }: { terminal: Terminal }) {
  const owner = useCore((s) => (terminal.conversationId ? s.conversations[terminal.conversationId] : undefined))
  if (!terminal.command) return <>{terminal.title}</>
  const failed = terminal.exited && terminal.exitCode !== 0
  return (
    <>
      {terminal.conversationId && <span className="terminal-tab-agent" aria-hidden="true"><AgentIcon agent={owner?.agent ?? null} /></span>}
      {/* Before the command, which a narrow tab cuts short. */}
      {terminal.exited && <span className="terminal-tab-exit" data-failed={failed || undefined}>{failed ? terminal.exitCode ?? t('SquadWorkPanel.ended') : '✓'}</span>}
      {terminal.title}
    </>
  )
}

function tabTitle(terminal: Terminal, owner: string | null): string {
  if (!terminal.command) return terminal.cwd
  const ended = terminal.exited ? t('TerminalPanel.ended', { value1: terminal.exitCode === null || terminal.exitCode === undefined ? '' : t('TerminalPanel.exitCode', { value1: terminal.exitCode }) }) : ''
  return `${terminal.conversationId ? t('TerminalPanel.agentRun', { value1: owner ?? t('BrowserPanel.conversation') }) : ''}${terminal.command}\n${terminal.cwd}${ended}`
}

const terminalTabId = (terminalId: string) => `terminal-tab-${terminalId}`
const TERMINAL_TABPANEL_ID = 'terminal-panel-tabpanel'

// What the panel body shows: the terminal itself, a shell still opening, the connection still
// coming up before the list is known, or the empty state once the list is loaded and nothing is open.
export type TerminalPanelBody =
  | { kind: 'terminal' }
  | { kind: 'opening' }
  | { kind: 'connecting' }
  | { kind: 'empty' }

export function terminalPanelBody(state: { hasTerminal: boolean; opening: boolean; connected: boolean }): TerminalPanelBody {
  if (state.hasTerminal) return { kind: 'terminal' }
  if (state.opening) return { kind: 'opening' }
  return state.connected ? { kind: 'empty' } : { kind: 'connecting' }
}

// The app's own terminals: the user's shells, and commands agents run where the user can watch.
// The dock puts them below the browser when both are open. Hiding the panel leaves them running in
// the daemon; closing a tab ends what runs in it.
export function TerminalPanel({ windowed = false }: { windowed?: boolean }) {
  const shortcut = usePanelShortcut('toggle-terminal')
  const terminals = useCore((s) => s.terminals)
  const activeId = useCore((s) => s.activeTerminalId)
  const maximized = useCore((s) => s.terminalMaximized)
  const opening = useCore((s) => s.openingTerminals > 0)
  const connected = useCore((s) => s.connection === 'connected')
  const commandsSupported = useTerminalCommandsSupported()
  const conversations = useCore((s) => s.conversations)
  const active = terminals.find((terminal) => terminal.id === activeId) ?? terminals.at(-1)
  const body = terminalPanelBody({ hasTerminal: Boolean(active), opening, connected })
  const tabStrip = useRef<HTMLDivElement>(null)
  // Keep the shown tab in sight when the terminals overflow the strip, including after the
  // strip itself is resized (narrowing the panel can otherwise leave that tab off-screen).
  useEffect(() => {
    if (!active?.id) return
    const element = tabStrip.current
    if (!element) return
    const show = () => element.querySelector<HTMLElement>('[data-active]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    show()
    const observer = new ResizeObserver(show)
    observer.observe(element)
    return () => observer.disconnect()
  }, [active?.id, terminals.length])
  // Closing a background tab must not take the keyboard out of the shell that is still on show.
  const closeTab = async (terminal: Terminal) => {
    // One misclick on the close button must not silently kill a running dev server or long command.
    if (confirmsBeforeClosing(terminal) && !await askConfirm({
      message: t('TerminalPanel.commandStillRunningClose', { value1: terminal.title }),
      confirm: t('TerminalPanel.endAndClose'),
      danger: true
    })) return
    const wasActive = terminal.id === active?.id
    const remaining = terminals.filter((each) => each.id !== terminal.id)
    // The new active terminal is the last remaining one (core-store's activeAmong), not the first:
    // closing the active tab with three or more open must land focus on the tab that now shows.
    const next = remaining.at(-1)
    closeTerminal(terminal.id)
    if (!wasActive && active) requestAnimationFrame(() => focusTerminal(active.sessionId))
    if (wasActive) {
      // The closed tab and its × go away; if no terminal took focus (the last tab, or an exited
      // shell), put it on the new active tab or the new-tab button instead of the page body.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (window.document.activeElement !== window.document.body) return
        const strip = tabStrip.current
        // Prefer the tab the list has actually made active; before that update lands, use the last
        // remaining terminal (what activeAmong will select).
        const renderedActive = strip?.querySelector<HTMLElement>(`[data-terminal-id="${CSS.escape(terminal.id)}"]`)
          ? null : strip?.querySelector<HTMLElement>('.terminal-tab[data-active] [role="tab"]')
        const target = renderedActive ?? (next
          ? strip?.querySelector<HTMLElement>(`[data-terminal-id="${CSS.escape(next.id)}"]`)
          : strip?.parentElement?.querySelector<HTMLElement>('.terminal-tab-add'))
        target?.focus()
      }))
    }
  }
  const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    const index = terminals.findIndex((each) => each.id === active?.id)
    if (index < 0) return
    event.preventDefault()
    const next = event.key === 'Home' ? terminals[0] : event.key === 'End' ? terminals.at(-1) : terminals[(index + (event.key === 'ArrowRight' ? 1 : -1) + terminals.length) % terminals.length]
    if (!next) return
    selectTerminal(next.id)
    requestAnimationFrame(() => { tabStrip.current?.querySelector<HTMLElement>(`[data-terminal-id="${CSS.escape(next.id)}"]`)?.focus() })
  }
  return (
    <aside className="side-panel terminal-panel" aria-label={t('SettingsPage.terminal')} data-maximized={maximized || undefined}>
      <header className="terminal-panel-header">
        <div className="terminal-tab-strip">
          <div className="terminal-tabs" role="tablist" aria-label={t('SettingsPage.terminal')} ref={tabStrip} onKeyDown={onTabKey}>
            {terminals.map((terminal) => (
              <div key={terminal.id} className="terminal-tab" data-active={terminal.id === active?.id || undefined} data-agent={terminal.conversationId ? true : undefined}>
                <button
                  type="button"
                  role="tab"
                  id={terminalTabId(terminal.id)}
                  aria-controls={TERMINAL_TABPANEL_ID}
                  data-terminal-id={terminal.id}
                  tabIndex={terminal.id === active?.id ? 0 : -1}
                  aria-selected={terminal.id === active?.id}
                  title={tabTitle(terminal, terminal.conversationId ? conversations[terminal.conversationId]?.title ?? null : null)}
                  onClick={() => { selectTerminal(terminal.id); if (terminal.id === active?.id) focusTerminal(terminal.sessionId) }}
                >
                  <TabLabel terminal={terminal} />
                </button>
                <button type="button" className="terminal-tab-close" aria-label={t('TerminalPanel.closeTerminal', { value1: terminal.title })} title={t('TerminalPanel.closeEndThisTerminal')} onClick={() => void closeTab(terminal)}>
                  <CloseIcon />
                </button>
              </div>
            ))}
          </div>
          <button type="button" className="tool-button terminal-tab-add" aria-label={t('TerminalPanel.newTerminal')} data-tooltip={t('TerminalPanel.newTerminal')} onClick={() => void openTerminal()}>
            <PlusIcon />
          </button>
        </div>
        {commandsSupported && <TerminalCommandsButton terminal={active} />}
        <PanelWindowButton kind="terminal" windowed={windowed} />
        {!windowed && (
          <button
            type="button"
            className="tool-button"
            aria-label={maximized ? t('BrowserSidePanel.restore') : t('BrowserSidePanel.maximize')}
            data-tooltip={maximized ? t('BrowserSidePanel.restore') : t('BrowserSidePanel.maximize')}
            onClick={() => setTerminalMaximized(!maximized)}
          >
            {maximized ? <RestoreIcon /> : <MaximizeIcon />}
          </button>
        )}
        <button type="button" className="tool-button" aria-label={t('TerminalPanel.hideTerminal')} data-tooltip={[t('TerminalPanel.hideTerminalKeepsRunning'), shortcut].filter(Boolean).join(' ')} onClick={windowed ? hideThisPanel : () => { void toggleTerminalPanel(); focusPanelToggle('terminal') }}>
          <CloseIcon />
        </button>
      </header>
      <div className="terminal-panel-body" id={TERMINAL_TABPANEL_ID} role="tabpanel" aria-labelledby={active ? terminalTabId(active.id) : undefined} data-ended={active?.exited || undefined} aria-busy={body.kind === 'opening' || body.kind === 'connecting' || undefined}>
        {body.kind === 'terminal' && active ? (
          <>
            <SessionTerminal key={active.sessionId} sessionId={active.sessionId} ended={Boolean(active.exited)} selectionAction={(dismiss) => <QuoteSelection terminal={active} dismiss={dismiss} />} />
            {active.exited && <p className="terminal-ended-note" role="status">
              {active.exitCode === null || active.exitCode === undefined ? t('TerminalPanel.commandEnded') : t('TerminalPanel.commandEndedWithCode', { value1: active.exitCode })}
            </p>}
          </>
        ) : body.kind === 'opening' ? (
          <p className="inspector-empty muted" role="status">{t('InstalledAgentsSettings.openingTerminal')}</p>
        ) : body.kind === 'connecting' ? (
          <p className="inspector-empty muted" role="status">{t('PortsPanel.notConnected')}</p>
        ) : (
          <p className="inspector-empty muted">{t('TerminalPanel.noOpenTerminals')}</p>
        )}
      </div>
    </aside>
  )
}
