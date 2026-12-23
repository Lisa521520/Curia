import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { quitAfterBrowserShutdown } from './app-quit'

describe('app quit deadline', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('forces exit 1 when browser shutdown never settles', async () => {
    const quit = vi.fn()
    const exit = vi.fn()
    const log = vi.fn()
    let settled = false
    const quitting = quitAfterBrowserShutdown({ shutdown: () => new Promise<void>(() => {}), quit, exit, timeoutMs: 100, log })
    void quitting.then(() => { settled = true })

    await vi.advanceTimersByTimeAsync(99)
    expect(settled).toBe(false)
    expect(quit).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    await quitting

    expect(exit).toHaveBeenCalledExactlyOnceWith(1)
    expect(quit).not.toHaveBeenCalled()
    expect(log).toHaveBeenCalledWith('[antumi] browser shutdown did not finish within 100 ms; forcing app exit')
  })

  it('uses the normal quit path after complete cleanup and cancels the deadline', async () => {
    const quit = vi.fn()
    const exit = vi.fn()
    const shutdown = vi.fn(async () => {})
    await quitAfterBrowserShutdown({ shutdown, quit, exit, timeoutMs: 100 })
    await vi.advanceTimersByTimeAsync(1000)

    expect(shutdown).toHaveBeenCalledOnce()
    expect(quit).toHaveBeenCalledOnce()
    expect(exit).not.toHaveBeenCalled()
  })

  it('still quits once when cleanup rejects', async () => {
    const quit = vi.fn()
    const exit = vi.fn()
    const log = vi.fn()
    const failure = new Error('close failed')
    await quitAfterBrowserShutdown({ shutdown: async () => { throw failure }, quit, exit, log })

    expect(quit).toHaveBeenCalledOnce()
    expect(exit).not.toHaveBeenCalled()
    expect(log).toHaveBeenCalledWith('[antumi] browser shutdown failed; quitting without waiting again', failure)
  })

  it('does not take a late cleanup as a second quit after the last-resort exit', async () => {
    const quit = vi.fn()
    const exit = vi.fn()
    let finishCleanup = () => {}
    const quitting = quitAfterBrowserShutdown({
      shutdown: () => new Promise<void>((resolve) => { finishCleanup = resolve }),
      quit, exit, timeoutMs: 100
    })
    await vi.advanceTimersByTimeAsync(100)
    await quitting
    finishCleanup()
    await Promise.resolve()
    await Promise.resolve()

    expect(exit).toHaveBeenCalledExactlyOnceWith(1)
    expect(quit).not.toHaveBeenCalled()
  })
})
