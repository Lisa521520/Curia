import type { RpcConnection } from '@antumi/protocol'

// A terminal view has two lifetimes: its xterm surface belongs to one session, while the RPC stream
// that feeds it belongs to the current core connection. Losing the connection must keep the surface
// (and so its scrollback and selection); only another session or leaving the view disposes it.
export type TerminalViewState = {
  sessionId: string | null
  rpc: RpcConnection | null
}

export type TerminalLifecycleEvent =
  | { kind: 'sync'; sessionId: string; rpc: RpcConnection | null }
  | { kind: 'dispose' }

export type TerminalLifecycleStep =
  | { kind: 'create-surface'; sessionId: string }
  | { kind: 'dispose-surface'; sessionId: string }
  | { kind: 'attach'; sessionId: string; rpc: RpcConnection }
  | { kind: 'detach'; sessionId: string; rpc: RpcConnection }

export type TerminalLifecycle = {
  state: TerminalViewState
  steps: TerminalLifecycleStep[]
}

export const NO_TERMINAL_VIEW: TerminalViewState = { sessionId: null, rpc: null }

// What must happen to bring the view to the given session and connection. Repeated syncs report no
// steps, so a disconnected view is left exactly as it is until a new connection can attach.
export function terminalLifecycleStep(state: TerminalViewState, event: TerminalLifecycleEvent): TerminalLifecycle {
  if (event.kind === 'dispose') {
    const steps: TerminalLifecycleStep[] = []
    if (state.sessionId !== null && state.rpc !== null) steps.push({ kind: 'detach', sessionId: state.sessionId, rpc: state.rpc })
    if (state.sessionId !== null) steps.push({ kind: 'dispose-surface', sessionId: state.sessionId })
    return { state: NO_TERMINAL_VIEW, steps }
  }
  const steps: TerminalLifecycleStep[] = []
  let next = state
  // A different session replaces the surface, after detaching the stream that wrote into it.
  if (next.sessionId !== null && next.sessionId !== event.sessionId) {
    if (next.rpc !== null) steps.push({ kind: 'detach', sessionId: next.sessionId, rpc: next.rpc })
    steps.push({ kind: 'dispose-surface', sessionId: next.sessionId })
    next = NO_TERMINAL_VIEW
  }
  if (next.sessionId === null) {
    steps.push({ kind: 'create-surface', sessionId: event.sessionId })
    next = { sessionId: event.sessionId, rpc: null }
  }
  // The stream follows the connection: detach the old stream and attach the new one, keeping the
  // surface, its scrollback and its selection.
  if (next.sessionId !== null && next.rpc !== null && next.rpc !== event.rpc) {
    steps.push({ kind: 'detach', sessionId: next.sessionId, rpc: next.rpc })
    next = { ...next, rpc: null }
  }
  if (next.sessionId !== null && next.rpc === null && event.rpc !== null) {
    steps.push({ kind: 'attach', sessionId: next.sessionId, rpc: event.rpc })
    next = { ...next, rpc: event.rpc }
  }
  return { state: next, steps }
}

export type TerminalConnectionState = 'connected' | 'reconnecting'

// The overlay is about the connection, not the surface: while core is away the view stays, and the
// terminal area says it is reconnecting.
export function terminalConnectionState(rpc: RpcConnection | null): TerminalConnectionState {
  return rpc === null ? 'reconnecting' : 'connected'
}
