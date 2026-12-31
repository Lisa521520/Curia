import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const source = () => readFileSync(new URL('./SessionTerminal.tsx', import.meta.url), 'utf8')

describe('the terminal surface outlives a dropped connection', () => {
  it('creates and disposes the surface through the session planner, never by rpc dropping out', () => {
    const code = source()
    // The old effect bailed out and disposed the xterm whenever rpc became null.
    expect(code).not.toContain('if (!element || !bounds || !rpc)')
    expect(code).toContain('terminalLifecycleStep(view.current, { kind: \'sync\', sessionId, rpc })')
    expect(code).toContain('createTerminalSurface(element, step.sessionId,')
    expect(code).not.toContain('createTerminalSurface(element, rpc')
    // rpc only drives the sync (and so the stream); the surface is disposed solely by its planner step
    // and by the unmount teardown.
    expect(code).toContain('const { state, steps } = terminalLifecycleStep(view.current, { kind: \'sync\', sessionId, rpc })')
    expect(code).toContain('}, [rpc, sessionId, apply])')
    expect(code).toContain('if (step.kind === \'dispose-surface\')')
    expect(code).toContain('terminalLifecycleStep(view.current, { kind: \'dispose\' })')
    expect(code).toContain('surface.current?.dispose()')
  })

  it('reattaches the stream from the last rendered offset without writing on a stale connection', () => {
    const code = source()
    expect(code).toContain('fromOffset: replay.current.offset')
    expect(code).toContain('progress: replay.current')
    expect(code).toContain('const current = rpcRef.current')
    expect(code).toContain('if (!current || current !== view.current.rpc) return')
    expect(code).toContain('void current.call(\'sessions.write\'')
  })

  it('shows a non-blocking reconnect notice over the retained terminal while core is away', () => {
    const code = source()
    expect(code).toContain("terminalConnectionState(rpc)")
    expect(code).toContain("data-connection={connection === 'reconnecting' ? 'reconnecting' : undefined}")
    expect(code).toContain("t('PortsPanel.notConnected')")
    expect(code).toContain('role="status"')
    expect(code).toContain("pointerEvents: 'none'")
    // The surface host stays mounted under the notice.
    expect(code).toContain('<div className="terminal" ref={container} />')
  })

  it('reports fitted sizes through the connection current at resize time, not one captured at surface creation', () => {
    const surface = readFileSync(new URL('./terminal-surface.ts', import.meta.url), 'utf8')
    expect(surface).not.toContain("from '@antumi/protocol'")
    expect(surface).toContain('createTerminalSurface(element: HTMLElement, sessionId: string | null, resize: (term: Terminal) => void = () => {})')
    const code = source()
    expect(code).toContain('const current = rpcRef.current')
    expect(code).toContain("void current.call('sessions.resize'")
  })
})
