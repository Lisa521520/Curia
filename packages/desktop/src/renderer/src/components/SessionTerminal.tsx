import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useCore } from '../core-store'
import { t } from '../i18n'
import { createTerminalSurface, setTerminalEnded } from './terminal-surface'
import { attachTerminalSession } from './terminal-session'
import { terminalSelectionPlace, trackTerminalSelection, type TerminalSelectionPoint } from './terminal-selection'
import { NO_TERMINAL_VIEW, terminalConnectionState, terminalLifecycleStep, type TerminalLifecycleStep, type TerminalViewState } from './session-terminal-lifecycle'

const ignore = () => {}

// selectionAction: shown by a passage just selected with the mouse, until it is cleared, the view
// scrolls or the user types; dismiss puts it away.
export function SessionTerminal({ sessionId, selectionAction, ended = false }: { sessionId: string; selectionAction?: (dismiss: () => void) => ReactNode; ended?: boolean }) {
  const container = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const rpc = useCore((s) => s.rpc)
  const rpcRef = useRef(rpc)
  // The xterm surface belongs to one session; the RPC stream follows the current connection. Keeping
  // them apart is what lets a reconnect keep the rendered buffer and selection on screen.
  const view = useRef<TerminalViewState>(NO_TERMINAL_VIEW)
  const replay = useRef({ offset: 0 })
  const surface = useRef<ReturnType<typeof createTerminalSurface> | null>(null)
  const listeners = useRef<(() => void) | null>(null)
  const attached = useRef<(() => void) | null>(null)
  const [picked, setPicked] = useState<TerminalSelectionPoint | null>(null)
  const dismiss = useCallback(() => setPicked(null), [])
  const connection = terminalConnectionState(rpc)
  const reconnecting = connection === 'reconnecting'

  const apply = useCallback((steps: TerminalLifecycleStep[], element: HTMLDivElement | null, bounds: HTMLDivElement | null) => {
    for (const step of steps) {
      if (step.kind === 'detach') {
        attached.current?.()
        attached.current = null
      } else if (step.kind === 'dispose-surface') {
        listeners.current?.()
        listeners.current = null
        surface.current?.dispose()
        surface.current = null
      } else if (step.kind === 'create-surface') {
        if (!element || !bounds) continue
        // A new surface shows the session from its start: the first attach replays the whole buffer.
        replay.current = { offset: 0 }
        const created = createTerminalSurface(element, step.sessionId, (term) => {
          const current = rpcRef.current
          if (!current) return
          void current.call('sessions.resize', { sessionId: step.sessionId, cols: term.cols, rows: term.rows }).catch(ignore)
        })
        const { term, sendSize } = created
        const surfacedAt = performance.now()
        // Opened by the user, so keystrokes should reach the shell at once.
        term.focus()

        const input = term.onData((data) => {
          setPicked(null)
          // xterm answers the shell's device-attribute query (DA1/DA2) itself. When a hidden terminal
          // is shown again, PowerShell's prompt can read that early answer as typed text ("[?1;2c"). Drop
          // only those replies right after the surface appears; later DA answers belong to programs like vim.
          if (/^\x1b\[(?:\?[0-9;]*|>[0-9;]*)c$/.test(data) && performance.now() - surfacedAt < 3000) return
          const current = rpcRef.current
          // With core away there is no stream to type into, and a reconnect must write on its new one.
          if (!current || current !== view.current.rpc) return
          void current.call('sessions.write', { sessionId: step.sessionId, data }).catch(ignore)
        })
        const stopPicking = trackTerminalSelection({ element, frame: bounds, getSelection: () => term.getSelection(), onPicked: setPicked })
        const selection = term.onSelectionChange(() => { if (!term.hasSelection()) setPicked(null) })
        const scroll = term.onScroll(() => setPicked(null))
        surface.current = { term, sendSize, dispose: created.dispose }
        listeners.current = () => { input.dispose(); stopPicking(); selection.dispose(); scroll.dispose() }
      } else if (step.kind === 'attach') {
        const current = surface.current
        if (!current) continue
        attached.current = attachTerminalSession({
          rpc: step.rpc,
          term: current.term,
          sessionId: step.sessionId,
          sendSize: current.sendSize,
          fromOffset: replay.current.offset,
          progress: replay.current
        })
      }
    }
  }, [])

  // Sync both lifetimes: dropping `rpc` only detaches the stream and leaves the surface in place; a new
  // rpc attaches once more from the last rendered offset; only a changed session replaces the surface.
  useEffect(() => {
    rpcRef.current = rpc
    const element = container.current
    const bounds = frame.current
    if (!element || !bounds) return
    const { state, steps } = terminalLifecycleStep(view.current, { kind: 'sync', sessionId, rpc })
    view.current = state
    apply(steps, element, bounds)
  }, [rpc, sessionId, apply])

  // Leaving the view ends both lifetimes. A dropped connection never reaches this effect, so the
  // surface and its scrollback survive while core is away.
  useEffect(() => () => {
    const { state, steps } = terminalLifecycleStep(view.current, { kind: 'dispose' })
    view.current = state
    apply(steps, null, null)
  }, [apply])

  // The surface above exists after its effect ran; apply the read-only state now and whenever it
  // changes. A shell remains interactive, only a finite command that has exited is frozen.
  useEffect(() => { setTerminalEnded(sessionId, ended) }, [ended, sessionId])

  // FitAddon sizes rows from the host's box and ignores its padding, so the
  // padding and background live on a frame around a padding-free host.
  return (
    <div className="terminal-frame" ref={frame} data-ended={ended || undefined} data-connection={connection === 'reconnecting' ? 'reconnecting' : undefined}>
      <div className="terminal" ref={container} />
      {reconnecting && (
        // Overlays the terminal without taking space from it or blocking the mouse: the rendered
        // buffer, scrollback and selection stay visible and copyable underneath while core is away.
        <p className="terminal-ended-note terminal-reconnecting" role="status" style={{ position: 'absolute', top: 8, right: 8, zIndex: 1, maxWidth: 'calc(100% - 16px)', pointerEvents: 'none' }}>
          {t('PortsPanel.notConnected')}
        </p>
      )}
      {picked && selectionAction && <SelectionAction at={picked} frame={frame.current}>{selectionAction(dismiss)}</SelectionAction>}
    </div>
  )
}

function SelectionAction({ at, frame, children }: { at: TerminalSelectionPoint; frame: HTMLDivElement | null; children: ReactNode }) {
  const action = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState(at)
  useLayoutEffect(() => {
    const element = action.current
    if (!element || !frame) return
    const position = () => setPlace(terminalSelectionPlace({
      at,
      frame: { width: frame.clientWidth, height: frame.clientHeight },
      action: { width: element.offsetWidth, height: element.offsetHeight }
    }))
    position()
    const observer = new ResizeObserver(position)
    observer.observe(element)
    observer.observe(frame)
    return () => observer.disconnect()
  }, [at, frame])
  return <div ref={action} className="terminal-selection-action" style={{ left: place.x, top: place.y }}>{children}</div>
}
