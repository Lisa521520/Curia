import { afterEach, describe, expect, it, vi } from 'vitest'
import { instantMotion, motionMs, motionScrollBehavior, motionSettleMs } from './motion'

describe('motion timings', () => {
  afterEach(() => { vi.unstubAllGlobals() })

  it('falls back to the CSS defaults outside a window', () => {
    expect(motionMs('tint')).toBe(120)
    expect(motionMs('enter')).toBe(200)
    expect(motionMs('popover')).toBe(145)
    expect(motionMs('layout')).toBe(380)
    expect(motionMs('panel')).toBe(380)
    expect(motionSettleMs('panel')).toBe(440)
    expect(motionScrollBehavior()).toBe('auto')
  })

  it('reads the roles styles.css publishes', () => {
    const values: Record<string, string> = {
      '--motion-tint': '140ms', '--motion-enter': '200ms', '--motion-popover': '150ms',
      '--motion-layout': '360ms', '--motion-panel': '400ms'
    }
    vi.stubGlobal('window', {
      getComputedStyle: () => ({ getPropertyValue: (name: string) => values[name] ?? '' })
    })
    vi.stubGlobal('document', { documentElement: { dataset: { uiMotion: 'on' } } })
    expect(motionMs('tint')).toBe(140)
    expect(motionMs('enter')).toBe(200)
    expect(motionMs('popover')).toBe(150)
    expect(motionMs('layout')).toBe(360)
    expect(motionMs('panel')).toBe(400)
    expect(motionSettleMs('layout')).toBe(420)
    expect(motionScrollBehavior()).toBe('smooth')
  })

  it('accepts seconds, falls back when missing, and follows reduced motion for jumps', () => {
    const values: Record<string, string> = { '--motion-tint': '0.25s', '--motion-enter': '' }
    vi.stubGlobal('window', {
      getComputedStyle: () => ({ getPropertyValue: (name: string) => values[name] ?? '' })
    })
    vi.stubGlobal('document', { documentElement: { dataset: { uiMotion: 'off' } } })
    expect(motionMs('tint')).toBe(250)
    expect(motionMs('enter')).toBe(200)
    expect(motionScrollBehavior()).toBe('auto')
  })

  it('suppresses size tweens briefly for keyboard resizing and double-click resets', () => {
    vi.useFakeTimers()
    const root = { dataset: {} as Record<string, string> }
    vi.stubGlobal('document', { documentElement: root })
    vi.stubGlobal('window', { getComputedStyle: () => ({ getPropertyValue: () => '' }) })
    instantMotion()
    expect(root.dataset.motionInstant).toBe('')
    vi.advanceTimersByTime(439)
    expect(root.dataset.motionInstant).toBe('')
    vi.advanceTimersByTime(1)
    expect(root.dataset.motionInstant).toBeUndefined()
    vi.useRealTimers()
  })
})
