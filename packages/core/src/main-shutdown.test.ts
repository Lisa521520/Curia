import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { runCoreShutdown } from './main-shutdown'

describe('core shutdown deadline', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('exits 1 with a clear log when the whole cleanup never settles', async () => {
    const exit = vi.fn()
    const log = vi.fn()
    let settled = false
    const shutdown = runCoreShutdown(() => new Promise<void>(() => {}), { timeoutMs: 100, exit, log })
    void shutdown.then(() => { settled = true })

    await vi.advanceTimersByTimeAsync(99)
    expect(settled).toBe(false)
    expect(exit).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    await shutdown

    expect(exit).toHaveBeenCalledOnce()
    expect(exit).toHaveBeenCalledWith(1)
    expect(log).toHaveBeenCalledWith('[antumi-core] shutdown did not finish within 100 ms; exiting with unfinished cleanup')
  })

  it('prefers complete cleanup, exits 0 and cancels the watchdog', async () => {
    const exit = vi.fn()
    const log = vi.fn()
    const cleanup = vi.fn(async () => {})
    await runCoreShutdown(cleanup, { timeoutMs: 100, exit, log })
    await vi.advanceTimersByTimeAsync(1000)

    expect(cleanup).toHaveBeenCalledOnce()
    expect(exit).toHaveBeenCalledExactlyOnceWith(0)
    expect(log).not.toHaveBeenCalled()
  })

  it('reports a cleanup rejection instead of leaving core alive', async () => {
    const exit = vi.fn()
    const log = vi.fn()
    const failure = new Error('close failed')
    await runCoreShutdown(async () => { throw failure }, { exit, log })

    expect(exit).toHaveBeenCalledExactlyOnceWith(1)
    expect(log).toHaveBeenCalledWith('[antumi-core] shutdown cleanup failed; exiting', failure)
  })
})
