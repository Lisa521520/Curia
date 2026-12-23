import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { runBrowserShutdown } from './browser-shutdown'

describe('browser shutdown deadline', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('force-closes transport and withdraws the host when cleanup never settles', async () => {
    const forceClose = vi.fn()
    const withdrawHost = vi.fn(async () => {})
    const log = vi.fn()
    let settled = false
    const shutdown = runBrowserShutdown({ cleanup: () => new Promise<void>(() => {}), forceClose, withdrawHost, timeoutMs: 100, log })
    void shutdown.then(() => { settled = true })

    await vi.advanceTimersByTimeAsync(99)
    expect(settled).toBe(false)
    expect(forceClose).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    await shutdown

    expect(forceClose).toHaveBeenCalledOnce()
    expect(withdrawHost).toHaveBeenCalledOnce()
    expect(log).toHaveBeenCalledWith('[browser] shutdown did not finish within 100 ms; forcing transport closed')
  })

  it('keeps normal cleanup graceful and cancels the deadline', async () => {
    const calls: string[] = []
    const forceClose = vi.fn()
    await runBrowserShutdown({
      cleanup: async () => { calls.push('cleanup') },
      forceClose,
      withdrawHost: async () => { calls.push('withdraw') },
      timeoutMs: 100
    })
    await vi.advanceTimersByTimeAsync(1000)

    expect(calls).toEqual(['cleanup', 'withdraw'])
    expect(forceClose).not.toHaveBeenCalled()
  })

  it('also bounds a host withdrawal that never settles', async () => {
    const forceClose = vi.fn()
    const shutdown = runBrowserShutdown({
      cleanup: async () => {},
      forceClose,
      withdrawHost: () => new Promise<void>(() => {}),
      timeoutMs: 100
    })
    await vi.advanceTimersByTimeAsync(100)
    await shutdown
    expect(forceClose).toHaveBeenCalledOnce()
  })
})
