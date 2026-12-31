import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSystemNotifications, type ActivationDetails, type SystemNotificationOptions } from './system-notifications'

type FailedListener = (event: unknown, error: string) => void

class FakeNotification {
  readonly clickListeners: Array<() => void> = []
  readonly showListeners: Array<() => void> = []
  readonly closeListeners: Array<() => void> = []
  readonly failedListeners: Array<FailedListener> = []
  show = vi.fn()

  on(event: 'click', listener: () => void): this
  on(event: 'show', listener: () => void): this
  on(event: 'close', listener: () => void): this
  on(event: 'failed', listener: FailedListener): this
  on(event: 'click' | 'show' | 'close' | 'failed', listener: (() => void) | FailedListener): this {
    if (event === 'click') this.clickListeners.push(listener as () => void)
    else if (event === 'show') this.showListeners.push(listener as () => void)
    else if (event === 'close') this.closeListeners.push(listener as () => void)
    else this.failedListeners.push(listener as FailedListener)
    return this
  }

  emitClick(): void { for (const listener of this.clickListeners) listener() }
  emitShow(): void { for (const listener of this.showListeners) listener() }
  emitClose(): void { for (const listener of this.closeListeners) listener() }
  emitFailed(error: string): void { for (const listener of this.failedListeners) listener(undefined, error) }
}

function setup(overrides: Partial<SystemNotificationOptions> = {}) {
  const created: FakeNotification[] = []
  const ids: string[] = []
  const reveal = vi.fn()
  const log = vi.fn()
  const center = createSystemNotifications({
    supported: () => true,
    create: (options) => {
      ids.push(options.id)
      const notification = new FakeNotification()
      created.push(notification)
      return notification
    },
    reveal,
    log,
    platform: 'linux',
    ...overrides
  })
  return { center, created, ids, reveal, log }
}

function first<T>(items: readonly T[]): T {
  const item = items[0]
  if (item === undefined) throw new Error('expected at least one item')
  return item
}

afterEach(() => { vi.useRealTimers() })

describe('system notifications', () => {
  it('keeps a shown notification referenced so its click still reaches the target, and releases it on close', async () => {
    const { center, created, reveal } = setup()
    const target = { kind: 'task', id: 'task-1' }
    const shown = center.notify({ title: 'Curia', body: 'Finished', target })

    expect(created).toHaveLength(1)
    expect(center.held()).toBe(1)
    first(created).emitShow()
    await expect(shown).resolves.toBe(true)
    expect(center.held()).toBe(1)

    first(created).emitClick()
    expect(reveal).toHaveBeenCalledExactlyOnceWith(target)
    expect(center.held()).toBe(1)

    first(created).emitClose()
    expect(center.held()).toBe(0)
  })

  it('reports failure, logs it, and releases the notification', async () => {
    const { center, created, log } = setup()
    const failing = center.notify({ title: 'Curia', body: 'Finished', target: { kind: 'conversation', id: 'c1' } })
    expect(center.held()).toBe(1)

    first(created).emitFailed('notifications are not allowed')

    await expect(failing).resolves.toBe(false)
    expect(center.held()).toBe(0)
    expect(log).toHaveBeenCalledWith('[antumi] the system notification failed', 'notifications are not allowed')
  })

  it('does not claim delivery when the platform reports neither shown nor failed', async () => {
    vi.useFakeTimers()
    const { center, created, log } = setup({ deliveryTimeoutMs: 100 })
    const pending = center.notify({ title: 'Curia', body: 'Finished', target: { kind: 'task', id: 't1' } })

    await vi.advanceTimersByTimeAsync(99)
    let settled = false
    void pending.then(() => { settled = true })
    await Promise.resolve()
    expect(settled).toBe(false)
    await vi.advanceTimersByTimeAsync(1)

    await expect(pending).resolves.toBe(false)
    expect(log).toHaveBeenCalledWith('[antumi] the system notification was not confirmed shown')
    // A late click on a notification the user can still see must still reach its target.
    first(created).emitClick()
    expect(center.held()).toBe(1)
    first(created).emitClose()
    expect(center.held()).toBe(0)
  })

  it('treats a close without a failure as delivered', async () => {
    const { center, created } = setup()
    const pending = center.notify({ title: 'Curia', body: 'Finished', target: { kind: 'task', id: 't1' } })
    first(created).emitClose()
    await expect(pending).resolves.toBe(true)
    expect(center.held()).toBe(0)
  })

  it('does not create a notification when the platform does not support them', async () => {
    const { center, created } = setup({ supported: () => false })
    await expect(center.notify({ title: 'Curia', body: 'Finished', target: { kind: 'task', id: 't1' } })).resolves.toBe(false)
    expect(created).toEqual([])
    expect(center.held()).toBe(0)
  })

  it('reports false when creating or showing the native notification throws', async () => {
    const creating = setup({ create: () => { throw new Error('denied') } })
    await expect(creating.center.notify({ title: 'Curia', body: 'Finished', target: { kind: 'task', id: 't1' } })).resolves.toBe(false)
    expect(creating.log).toHaveBeenCalledWith('[antumi] the system notification could not be created', expect.any(Error))

    const log = vi.fn()
    const center = createSystemNotifications({
      supported: () => true,
      create: () => {
        const notification = new FakeNotification()
        notification.show.mockImplementation(() => { throw new Error('no toast') })
        return notification
      },
      reveal: vi.fn(),
      log
    })
    await expect(center.notify({ title: 'Curia', body: 'Finished', target: { kind: 'task', id: 't1' } })).resolves.toBe(false)
    expect(center.held()).toBe(0)
    expect(log).toHaveBeenCalledWith('[antumi] the system notification could not be shown', expect.any(Error))
  })
})

describe('Windows notification activation', () => {
  it('registers once and brings the app up for a click whose notification object is gone', () => {
    let activation: ((details: ActivationDetails) => void) | undefined
    const handleActivation = vi.fn((listener: (details: ActivationDetails) => void) => { activation = listener })
    const { center, reveal } = setup({ platform: 'win32', handleActivation })
    center.listen()
    center.listen()
    expect(handleActivation).toHaveBeenCalledOnce()
    if (!activation) throw new Error('Activation handler was not registered')

    activation({ type: 'click', arguments: 'curia-notice=999' })
    expect(reveal).toHaveBeenCalledExactlyOnceWith(undefined)
  })

  it('lets a live notification route its own click instead of revealing twice', () => {
    let activation: ((details: ActivationDetails) => void) | undefined
    const handleActivation = vi.fn((listener: (details: ActivationDetails) => void) => { activation = listener })
    const { center, created, ids, reveal } = setup({ platform: 'win32', handleActivation })
    center.listen()
    if (!activation) throw new Error('Activation handler was not registered')
    const target = { kind: 'conversation', id: 'c1' }
    const pending = center.notify({ title: 'Curia', body: 'Finished', target })

    activation({ type: 'click', arguments: `curia-notice=${first(ids)}` })
    expect(reveal).not.toHaveBeenCalled()
    first(created).emitShow()
    first(created).emitClick()
    return pending.then(() => {
      expect(reveal).toHaveBeenCalledExactlyOnceWith(target)
    })
  })

  it('does not register activation outside Windows or when the runtime has no such API', () => {
    const handleActivation = vi.fn()
    setup({ platform: 'darwin', handleActivation }).center.listen()
    setup({ platform: 'win32' }).center.listen()
    expect(handleActivation).not.toHaveBeenCalled()
  })

  it('ignores activation types that are not clicks', () => {
    let activation: ((details: ActivationDetails) => void) | undefined
    const handleActivation = vi.fn((listener: (details: ActivationDetails) => void) => { activation = listener })
    const { center, reveal } = setup({ platform: 'win32', handleActivation })
    center.listen()
    if (!activation) throw new Error('Activation handler was not registered')
    activation({ type: 'reply', arguments: 'curia-notice=1' })
    activation({ type: 'action', arguments: 'curia-notice=2' })
    expect(reveal).not.toHaveBeenCalled()
  })
})
