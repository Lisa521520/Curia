import { describe, expect, it } from 'vitest'
import { createRpcClient, type RpcConnection } from '@antumi/protocol'
import { NO_TERMINAL_VIEW, terminalConnectionState, terminalLifecycleStep, type TerminalViewState } from './session-terminal-lifecycle'

const rpc = (): RpcConnection => ({ ...createRpcClient(() => {}), features: [], close() {}, closed: new Promise(() => {}) })
const sync = (state: TerminalViewState, sessionId: string, connection: RpcConnection | null) =>
  terminalLifecycleStep(state, { kind: 'sync', sessionId, rpc: connection })

describe('the lifetime of a terminal surface and its stream', () => {
  it('creates the surface and attaches the stream on first show', () => {
    const connection = rpc()
    const first = sync(NO_TERMINAL_VIEW, 'session-1', connection)
    expect(first.steps).toEqual([
      { kind: 'create-surface', sessionId: 'session-1' },
      { kind: 'attach', sessionId: 'session-1', rpc: connection }
    ])
    expect(first.state).toEqual({ sessionId: 'session-1', rpc: connection })
  })

  it('keeps the surface and its scrollback while core is away, detaching only the stream', () => {
    const connection = rpc()
    const attached = sync(NO_TERMINAL_VIEW, 'session-1', connection)
    const away = sync(attached.state, 'session-1', null)
    expect(away.steps).toEqual([{ kind: 'detach', sessionId: 'session-1', rpc: connection }])
    expect(away.state).toEqual({ sessionId: 'session-1', rpc: null })
    expect(away.steps.some((step) => step.kind === 'create-surface' || step.kind === 'dispose-surface')).toBe(false)
    // Repeated renders while still disconnected leave the retained view alone.
    expect(sync(away.state, 'session-1', null)).toEqual({ state: away.state, steps: [] })
  })

  it('attaches a new connection once without rebuilding the surface', () => {
    const first = rpc()
    const second = rpc()
    const away = sync(sync(NO_TERMINAL_VIEW, 'session-1', first).state, 'session-1', null)
    const reconnected = sync(away.state, 'session-1', second)
    expect(reconnected.steps).toEqual([{ kind: 'attach', sessionId: 'session-1', rpc: second }])
    expect(reconnected.state).toEqual({ sessionId: 'session-1', rpc: second })
    expect(reconnected.steps.some((step) => step.kind === 'create-surface' || step.kind === 'dispose-surface')).toBe(false)
  })

  it('replaces a connection that changes without passing through null, still keeping the surface', () => {
    const first = rpc()
    const second = rpc()
    const attached = sync(NO_TERMINAL_VIEW, 'session-1', first)
    const replaced = sync(attached.state, 'session-1', second)
    expect(replaced.steps).toEqual([
      { kind: 'detach', sessionId: 'session-1', rpc: first },
      { kind: 'attach', sessionId: 'session-1', rpc: second }
    ])
    expect(replaced.state).toEqual({ sessionId: 'session-1', rpc: second })
  })

  it('replaces the surface only when the session itself changes', () => {
    const first = rpc()
    const second = rpc()
    const attached = sync(NO_TERMINAL_VIEW, 'session-1', first)
    const switched = sync(attached.state, 'session-2', second)
    expect(switched.steps).toEqual([
      { kind: 'detach', sessionId: 'session-1', rpc: first },
      { kind: 'dispose-surface', sessionId: 'session-1' },
      { kind: 'create-surface', sessionId: 'session-2' },
      { kind: 'attach', sessionId: 'session-2', rpc: second }
    ])
    expect(switched.state).toEqual({ sessionId: 'session-2', rpc: second })
  })

  it('recreates the surface for a new session even before core is back', () => {
    const attached = sync(NO_TERMINAL_VIEW, 'session-1', rpc())
    const away = sync(attached.state, 'session-1', null)
    const switched = sync(away.state, 'session-2', null)
    expect(switched.steps).toEqual([
      { kind: 'dispose-surface', sessionId: 'session-1' },
      { kind: 'create-surface', sessionId: 'session-2' }
    ])
    expect(switched.state).toEqual({ sessionId: 'session-2', rpc: null })
  })

  it('leaves both lifetimes alone when nothing changed', () => {
    const connection = rpc()
    const attached = sync(NO_TERMINAL_VIEW, 'session-1', connection)
    expect(sync(attached.state, 'session-1', connection)).toEqual({ state: attached.state, steps: [] })
  })

  it('disposes the surface and detaches the stream only when leaving the view', () => {
    const connection = rpc()
    const attached = sync(NO_TERMINAL_VIEW, 'session-1', connection)
    const disposed = terminalLifecycleStep(attached.state, { kind: 'dispose' })
    expect(disposed.steps).toEqual([
      { kind: 'detach', sessionId: 'session-1', rpc: connection },
      { kind: 'dispose-surface', sessionId: 'session-1' }
    ])
    expect(disposed.state).toEqual(NO_TERMINAL_VIEW)
    // A shown surface with no stream (core away) still disposes; detaching nothing is not a step.
    const away = sync(attached.state, 'session-1', null)
    expect(terminalLifecycleStep(away.state, { kind: 'dispose' })).toEqual({
      state: NO_TERMINAL_VIEW,
      steps: [{ kind: 'dispose-surface', sessionId: 'session-1' }]
    })
    expect(terminalLifecycleStep(NO_TERMINAL_VIEW, { kind: 'dispose' })).toEqual({ state: NO_TERMINAL_VIEW, steps: [] })
  })
})

describe('the connection state shown over a terminal', () => {
  it('says it is reconnecting only while there is no connection', () => {
    expect(terminalConnectionState(null)).toBe('reconnecting')
    expect(terminalConnectionState(rpc())).toBe('connected')
  })
})
