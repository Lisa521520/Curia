import { afterEach, describe, expect, it, vi } from 'vitest'
import { hasKeyboardOverlay, registerKeyboardOverlay, topKeyboardOverlay } from './overlay-keyboard'

const element = () => ({ isConnected: true }) as HTMLElement
const escape = () => Object.assign(new Event('keydown', { cancelable: true }), { key: 'Escape', isComposing: false })
const cleanup: (() => void)[] = []
afterEach(() => {
  for (const release of cleanup.splice(0).reverse()) release()
  vi.unstubAllGlobals()
})

describe('overlay keyboard order', () => {
  it('closes only the last opened layer and then returns Escape to the previous layer', () => {
    const document = new EventTarget()
    vi.stubGlobal('document', document)
    const outer = element()
    const inner = element()
    const closeOuter = vi.fn()
    const closeInner = vi.fn()
    const releaseOuter = registerKeyboardOverlay(outer, closeOuter)
    const releaseInner = registerKeyboardOverlay(inner, closeInner)
    cleanup.push(releaseOuter, releaseInner)
    expect(topKeyboardOverlay()).toBe(inner)
    const first = escape()
    document.dispatchEvent(first)
    expect(first.defaultPrevented).toBe(true)
    expect(closeInner).toHaveBeenCalledOnce()
    expect(closeOuter).not.toHaveBeenCalled()
    releaseInner()
    document.dispatchEvent(escape())
    expect(closeOuter).toHaveBeenCalledOnce()
    releaseOuter()
    expect(hasKeyboardOverlay()).toBe(false)
    const remaining = escape()
    document.dispatchEvent(remaining)
    expect(remaining.defaultPrevented).toBe(false)
  })

  it('does not consume a composing or already handled Escape', () => {
    const document = new EventTarget()
    vi.stubGlobal('document', document)
    const close = vi.fn()
    cleanup.push(registerKeyboardOverlay(element(), close))
    const composing = Object.assign(escape(), { isComposing: true })
    document.dispatchEvent(composing)
    const handled = escape()
    handled.preventDefault()
    document.dispatchEvent(handled)
    expect(composing.defaultPrevented).toBe(false)
    expect(close).not.toHaveBeenCalled()
  })
})
