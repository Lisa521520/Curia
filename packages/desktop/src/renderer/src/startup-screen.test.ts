import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useCore } from './core-store'
import { MIN_STARTUP_SCREEN_MS, removeStartupScreen, startStartupScreen, STARTUP_SCREEN_TIMEOUT_MS } from './startup-screen'

function setupBoot() {
  const attrs = new Map<string, string>()
  const rootAttrs = new Set(['data-booting', 'data-boot-motion'])
  const bootMarks: [string, number][] = []
  const boot = {
    removed: false,
    attrs,
    setAttribute: (name: string, value: string) => { attrs.set(name, value) },
    remove: () => { boot.removed = true }
  }
  vi.stubGlobal('document', {
    getElementById: (id: string) => id === 'boot' ? boot : null,
    documentElement: { dataset: { bootMotion: 'on' }, removeAttribute: (name: string) => { rootAttrs.delete(name) } }
  })
  vi.stubGlobal('window', { __boot: bootMarks, matchMedia: () => ({ matches: false }) })
  return { boot, rootAttrs, bootMarks }
}

describe('startup screen', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useCore.setState(useCore.getInitialState(), true)
    useCore.setState({ connection: 'connecting' })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    useCore.setState(useCore.getInitialState(), true)
  })

  it('holds the skeleton until the first core connection is ready, then fades it out', () => {
    const { boot, rootAttrs, bootMarks } = setupBoot()
    startStartupScreen()
    expect(boot.removed).toBe(false)
    expect(boot.attrs.has('data-hidden')).toBe(false)

    useCore.setState({ connection: 'connected' })
    // A warm start still shows the buffer briefly instead of flashing it away before the window paints.
    expect(boot.attrs.has('data-hidden')).toBe(false)
    vi.advanceTimersByTime(MIN_STARTUP_SCREEN_MS)
    expect(boot.attrs.get('data-hidden')).toBe('')
    expect(boot.removed).toBe(false)

    vi.advanceTimersByTime(300)
    expect(boot.removed).toBe(true)
    expect(rootAttrs.has('data-booting')).toBe(false)
    expect(bootMarks.map(([name]) => name)).toContain('boot:hidden')
  })

  it('reveals the app after the boot timeout when core never answers', () => {
    const { boot } = setupBoot()
    startStartupScreen()
    useCore.setState({ connection: 'waiting-for-core' })

    vi.advanceTimersByTime(STARTUP_SCREEN_TIMEOUT_MS - 1)
    expect(boot.removed).toBe(false)
    vi.advanceTimersByTime(1 + 300)
    expect(boot.removed).toBe(true)
  })

  it('waits for the environment scan when the core supports it', () => {
    const { boot } = setupBoot()
    startStartupScreen()
    useCore.setState({ connection: 'connected', rpc: { features: ['environment'] } as never, environment: null, environmentSettled: false })
    expect(boot.attrs.has('data-hidden')).toBe(false)
    useCore.setState({ environment: {} as never, environmentSettled: true })
    expect(boot.attrs.has('data-hidden')).toBe(false)
    vi.advanceTimersByTime(MIN_STARTUP_SCREEN_MS)
    expect(boot.attrs.get('data-hidden')).toBe('')
    vi.advanceTimersByTime(300)
    expect(boot.removed).toBe(true)
  })

  it('does not trust a cached environment until this connection finishes scanning', () => {
    const { boot } = setupBoot()
    useCore.setState({ environment: {} as never })
    startStartupScreen()
    useCore.setState({ connection: 'connected', rpc: { features: ['environment'] } as never, environmentSettled: false })
    vi.advanceTimersByTime(MIN_STARTUP_SCREEN_MS + 200)
    expect(boot.attrs.has('data-hidden')).toBe(false)
    useCore.setState({ environmentSettled: true })
    expect(boot.attrs.get('data-hidden')).toBe('')
    vi.advanceTimersByTime(300)
    expect(boot.removed).toBe(true)
  })

  it('reveals the app when the environment scan settles with an error', () => {
    const { boot } = setupBoot()
    startStartupScreen()
    useCore.setState({ connection: 'connected', rpc: { features: ['environment'] } as never, environmentSettled: false })
    vi.advanceTimersByTime(MIN_STARTUP_SCREEN_MS)
    useCore.setState({ environmentSettled: true, environmentError: 'scan failed' })
    expect(boot.attrs.get('data-hidden')).toBe('')
    vi.advanceTimersByTime(300)
    expect(boot.removed).toBe(true)
  })

  it('does not wait for an environment scan on a core without that feature', () => {
    const { boot } = setupBoot()
    startStartupScreen()
    useCore.setState({ connection: 'connected', rpc: { features: [] } as never, environmentSettled: false })
    vi.advanceTimersByTime(MIN_STARTUP_SCREEN_MS)
    expect(boot.attrs.get('data-hidden')).toBe('')
    vi.advanceTimersByTime(300)
    expect(boot.removed).toBe(true)
  })

  it('keeps the boot timeout as an escape hatch while the environment scan is still pending', () => {
    const { boot } = setupBoot()
    startStartupScreen()
    useCore.setState({ connection: 'connected', rpc: { features: ['environment'] } as never, environment: {} as never, environmentSettled: false })
    vi.advanceTimersByTime(STARTUP_SCREEN_TIMEOUT_MS - 1)
    expect(boot.attrs.has('data-hidden')).toBe(false)

    vi.advanceTimersByTime(1)
    expect(boot.attrs.get('data-hidden')).toBe('')
    // The timeout reveals the app without pretending this connection's scan has answered.
    expect(useCore.getState().environmentSettled).toBe(false)
    vi.advanceTimersByTime(300)
    expect(boot.removed).toBe(true)
  })

  it('removes the skeleton immediately in utility windows', () => {
    const { boot, rootAttrs } = setupBoot()
    rootAttrs.add('data-boot-skip')
    removeStartupScreen()
    expect(boot.removed).toBe(true)
    expect(rootAttrs.has('data-booting')).toBe(false)
    expect(rootAttrs.has('data-boot-skip')).toBe(false)
  })
})
