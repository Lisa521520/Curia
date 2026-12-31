import { afterEach, describe, expect, it, vi } from 'vitest'
import { BrowserHostLifecycle } from './browser-host-lifecycle'

type FakeHost = { shutdown: () => Promise<void> }

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail })
  return { promise, resolve, reject }
}

afterEach(() => { vi.useRealTimers() })

describe('browser host lifecycle', () => {
  it('closes a host that finishes starting after quit and does not hand it to core', async () => {
    const pending = deferred<FakeHost>()
    const shutdown = vi.fn(async () => {})
    const onStarted = vi.fn()
    const quit = vi.fn()
    const exit = vi.fn()
    const lifecycle = new BrowserHostLifecycle<FakeHost>({ start: () => pending.promise, onStarted, quit, exit, timeoutMs: 100 })
    const starting = lifecycle.start()

    expect(lifecycle.beforeQuit()).toBe(true)
    expect(quit).not.toHaveBeenCalled()
    pending.resolve({ shutdown })
    await starting

    expect(shutdown).toHaveBeenCalledOnce()
    expect(onStarted).not.toHaveBeenCalled()
    await vi.waitFor(() => expect(quit).toHaveBeenCalledOnce())
    expect(exit).not.toHaveBeenCalled()
  })

  it('hands a normally started host over once and closes it on the next quit', async () => {
    const shutdown = vi.fn(async () => {})
    const host = { shutdown }
    const onStarted = vi.fn()
    const quit = vi.fn()
    const exit = vi.fn()
    const lifecycle = new BrowserHostLifecycle<FakeHost>({ start: async () => host, onStarted, quit, exit })
    await lifecycle.start()

    expect(onStarted).toHaveBeenCalledExactlyOnceWith(host)
    expect(shutdown).not.toHaveBeenCalled()
    expect(lifecycle.beforeQuit()).toBe(true)
    await vi.waitFor(() => expect(quit).toHaveBeenCalledOnce())
    expect(shutdown).toHaveBeenCalledOnce()
    // The quit after cleanup must not be held back by the same shutdown again.
    expect(lifecycle.beforeQuit()).toBe(false)
    expect(exit).not.toHaveBeenCalled()
  })

  it('quits without hanging when the start in flight fails after quit', async () => {
    const pending = deferred<FakeHost>()
    const failure = new Error('no host')
    const onStarted = vi.fn()
    const quit = vi.fn()
    const exit = vi.fn()
    const log = vi.fn()
    const lifecycle = new BrowserHostLifecycle<FakeHost>({ start: () => pending.promise, onStarted, quit, exit, log })
    const starting = lifecycle.start()

    expect(lifecycle.beforeQuit()).toBe(true)
    pending.reject(failure)
    await starting

    expect(onStarted).not.toHaveBeenCalled()
    expect(log).toHaveBeenCalledWith('[antumi] the browser host did not start', failure)
    await vi.waitFor(() => expect(quit).toHaveBeenCalledOnce())
    expect(exit).not.toHaveBeenCalled()
  })

  it('lets a quit through when the start already failed and there is no host to close', async () => {
    const onStarted = vi.fn()
    const quit = vi.fn()
    const exit = vi.fn()
    const log = vi.fn()
    const lifecycle = new BrowserHostLifecycle<FakeHost>({ start: async () => { throw new Error('no host') }, onStarted, quit, exit, log })
    await lifecycle.start()

    expect(lifecycle.beforeQuit()).toBe(false)
    expect(quit).not.toHaveBeenCalled()
    expect(onStarted).not.toHaveBeenCalled()
  })

  it('still quits when a host that started during quit fails to shut down', async () => {
    const pending = deferred<FakeHost>()
    const failure = new Error('shutdown failed')
    const shutdown = vi.fn(async () => { throw failure })
    const quit = vi.fn()
    const exit = vi.fn()
    const log = vi.fn()
    const lifecycle = new BrowserHostLifecycle<FakeHost>({ start: () => pending.promise, onStarted: vi.fn(), quit, exit, log })
    const starting = lifecycle.start()

    expect(lifecycle.beforeQuit()).toBe(true)
    pending.resolve({ shutdown })
    await starting

    await vi.waitFor(() => expect(quit).toHaveBeenCalledOnce())
    expect(exit).not.toHaveBeenCalled()
    expect(log).toHaveBeenCalledWith('[antumi] browser shutdown failed; quitting without waiting again', failure)
  })

  it('forces exit when an already running host never finishes shutting down', async () => {
    vi.useFakeTimers()
    const shutdown = vi.fn(() => new Promise<void>(() => {}))
    const quit = vi.fn()
    const exit = vi.fn()
    const log = vi.fn()
    const lifecycle = new BrowserHostLifecycle<FakeHost>({ start: async () => ({ shutdown }), onStarted: vi.fn(), quit, exit, timeoutMs: 100, log })
    await lifecycle.start()

    expect(lifecycle.beforeQuit()).toBe(true)
    expect(lifecycle.beforeQuit()).toBe(false)
    await vi.advanceTimersByTimeAsync(100)

    expect(exit).toHaveBeenCalledExactlyOnceWith(1)
    expect(quit).not.toHaveBeenCalled()
    expect(log).toHaveBeenCalledWith('[antumi] browser shutdown did not finish within 100 ms; forcing app exit')
  })
})
