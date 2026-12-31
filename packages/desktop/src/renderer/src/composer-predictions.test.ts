import type { EditorView } from '@codemirror/view'
import { describe, expect, it, vi } from 'vitest'

vi.hoisted(() => {
  const localStorage = new Map<string, string>()
  vi.stubGlobal('window', {
    antumi: undefined,
    localStorage: { setItem: (key: string, value: string) => localStorage.set(key, value), getItem: (key: string) => localStorage.get(key) ?? null },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  })
  vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel' })
})

import { joinPrediction, predictionCaret, predictionKeyAction, schedulePredictionRequest, setPredictionsEnabled } from './composer-predictions'

describe('composer prediction rendering safeguards', () => {
  function view(text: string, from: number, to: number, hasFocus = true, readOnly = false): EditorView {
    return { hasFocus, state: { readOnly, doc: { toString: () => text }, selection: { main: { from, to } } } } as EditorView
  }

  it('only accepts the matching draft and collapsed caret in a writable focused input', () => {
    expect(predictionCaret(view('test', 4, 4), 'test')).toBe(true)
    expect(predictionCaret(view('test', 3, 3), 'test')).toBe(false)
    expect(predictionCaret(view('test', 1, 4), 'test')).toBe(false)
    expect(predictionCaret(view('updated', 7, 7), 'test')).toBe(false)
    expect(predictionCaret(view('test', 4, 4, false), 'test')).toBe(false)
    expect(predictionCaret(view('test', 4, 4, true, true), 'test')).toBe(false)
    expect(predictionCaret(null, 'test')).toBe(false)
  })
  it('appends English fragments with a boundary without adding spaces in Chinese', () => {
    expect(joinPrediction('check', 'prices')).toEqual(' prices')
    expect(joinPrediction('check ', 'prices')).toEqual('prices')
    expect(joinPrediction('核对', '价格')).toEqual('价格')
  })
  it('keeps the legacy user preference key', () => {
    setPredictionsEnabled(true)
    expect(window.localStorage.getItem('dsh-composer-predictions.enabled')).toBe('true')
    setPredictionsEnabled(false)
    expect(window.localStorage.getItem('dsh-composer-predictions.enabled')).toBe('false')
  })
})

describe('prediction keys during input-method composition', () => {
  it('leaves Escape, Alt+Arrow and Tab to the input method while composing', () => {
    for (const composing of [{ isComposing: true }, { keyCode: 229 }, { isComposing: true, keyCode: 229 }]) {
      expect(predictionKeyAction({ key: 'Escape', ...composing })).toBeNull()
      expect(predictionKeyAction({ key: 'ArrowDown', altKey: true, ...composing })).toBeNull()
      expect(predictionKeyAction({ key: 'ArrowUp', altKey: true, ...composing })).toBeNull()
      expect(predictionKeyAction({ key: 'Tab', ...composing })).toBeNull()
    }
  })

  it('keeps non-composing prediction keys as they were', () => {
    expect(predictionKeyAction({ key: 'Escape' })).toBe('dismiss')
    expect(predictionKeyAction({ key: 'ArrowDown', altKey: true })).toBe('cycle')
    expect(predictionKeyAction({ key: 'ArrowUp', altKey: true })).toBe('cycle')
    expect(predictionKeyAction({ key: 'Tab' })).toBe('accept')
    expect(predictionKeyAction({ key: 'Tab', shiftKey: true })).toBeNull()
    expect(predictionKeyAction({ key: 'Tab', repeat: true })).toBeNull()
    expect(predictionKeyAction({ key: 'ArrowDown' })).toBeNull()
    expect(predictionKeyAction({ key: 'Enter' })).toBeNull()
    expect(predictionKeyAction({ key: 'Tab', defaultPrevented: true })).toBeNull()
  })
})

describe('prediction retry follows only the latest focused draft', () => {
  it('retries explicit transient contention, but not an ordinary empty result', async () => {
    vi.useFakeTimers()
    try {
      const request = vi.fn<() => Promise<{ suggestions: string[]; retryAfterMs?: number }>>()
        .mockResolvedValueOnce({ suggestions: [], retryAfterMs: 4000 })
        .mockResolvedValueOnce({ suggestions: ['核对总价'] })
      const receive = vi.fn()
      const cancel = schedulePredictionRequest(request, () => true, receive)
      await vi.advanceTimersByTimeAsync(950)
      expect(request).toHaveBeenCalledTimes(1)
      expect(receive).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(3999)
      expect(request).toHaveBeenCalledTimes(1)
      await vi.advanceTimersByTimeAsync(1)
      expect(receive).toHaveBeenCalledWith(['核对总价'])
      expect(request).toHaveBeenCalledTimes(2)
      cancel()
      const plain = vi.fn(async () => ({ suggestions: [] }))
      const stop = schedulePredictionRequest(plain, () => true, receive)
      await vi.advanceTimersByTimeAsync(35_000)
      expect(plain).toHaveBeenCalledTimes(1)
      stop()
    } finally { vi.useRealTimers() }
  })

  it('bounds transient retries rather than polling indefinitely', async () => {
    vi.useFakeTimers()
    try {
      const busy = vi.fn(async () => ({ suggestions: [], retryAfterMs: 2000 }))
      const receive = vi.fn()
      const cancel = schedulePredictionRequest(busy, () => true, receive)
      await vi.advanceTimersByTimeAsync(60_000)
      expect(busy).toHaveBeenCalledTimes(9)
      expect(receive).toHaveBeenCalledExactlyOnceWith([])
      cancel()
    } finally { vi.useRealTimers() }
  })

  it('cancels a stale in-flight draft and stops retries when focus leaves', async () => {
    vi.useFakeTimers()
    try {
      let valid = true
      let resolve: (value: { suggestions: string[]; retryAfterMs?: number }) => void = () => {}
      const old = vi.fn(() => new Promise<{ suggestions: string[]; retryAfterMs?: number }>((done) => { resolve = done }))
      const receive = vi.fn()
      const cancel = schedulePredictionRequest(old, () => true, receive)
      await vi.advanceTimersByTimeAsync(950)
      cancel()
      resolve({ suggestions: ['旧结果'], retryAfterMs: 1000 })
      await vi.advanceTimersByTimeAsync(5000)
      expect(receive).not.toHaveBeenCalled()
      expect(old).toHaveBeenCalledTimes(1)
      const newer = vi.fn(async () => ({ suggestions: [], retryAfterMs: 2000 }))
      const stop = schedulePredictionRequest(newer, () => valid, receive)
      await vi.advanceTimersByTimeAsync(950)
      valid = false
      await vi.advanceTimersByTimeAsync(5000)
      expect(newer).toHaveBeenCalledTimes(1)
      expect(receive).not.toHaveBeenCalled()
      stop()
    } finally { vi.useRealTimers() }
  })
})
