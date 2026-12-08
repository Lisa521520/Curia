import { describe, expect, it, vi } from 'vitest'
import { createJobObserver } from './job-observer'

describe('DSH native background observation', () => {
  it('uses owned registry status and non-consuming output, not tool result status', () => {
    const id = 'pwsh-0123456789abcdef'
    let view = { id, owner: 'session', kind: 'pwsh', status: 'running', output: { total: 5, earliest: 0 } }
    let output = 'first'
    let listen: (event: unknown) => void = () => {}
    const publish = vi.fn()
    const registry = {
      get: vi.fn(() => view),
      readAt: vi.fn(() => ({ chunks: [{ text: output }] })),
      events: { subscribe: vi.fn((_filter: unknown, fn: (event: unknown) => void) => { listen = fn; return () => {} }) }
    }
    const observer = createJobObserver(registry, 'session', publish)
    observer.track('call', 'pwsh', 'started background job ' + id)
    expect(publish).toHaveBeenLastCalledWith({ callId: 'call', status: 'running', output: 'first' })
    output = 'first last'; view = { ...view, status: 'completed' }
    listen({ type: 'settled', job: view })
    expect(publish).toHaveBeenLastCalledWith({ callId: 'call', status: 'done', output: 'first last' })
    expect(registry.readAt).toHaveBeenLastCalledWith(id, 0, 'session')
    observer.close()
    expect(registry.events.subscribe).toHaveBeenCalledWith({ owner: 'session' }, expect.any(Function))
  })
  it('ignores foreign owners and ordinary shell output', () => {
    const id = 'bash-0123456789abcdef'
    const publish = vi.fn()
    const registry = { get: vi.fn(() => ({ id, owner: 'foreign', kind: 'bash', status: 'running', output: { total: 0, earliest: 0 } })), readAt: vi.fn(), events: { subscribe: () => () => {} } }
    const observer = createJobObserver(registry, 'session', publish)
    observer.track('call', 'bash', 'normal output: ' + id)
    expect(registry.get).not.toHaveBeenCalled()
    observer.track('call', 'bash', 'started background job ' + id)
    expect(registry.readAt).not.toHaveBeenCalled()
    expect(publish).not.toHaveBeenCalled()
    observer.close()
  })
})
