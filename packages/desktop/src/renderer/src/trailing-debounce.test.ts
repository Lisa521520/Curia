import { afterEach, expect, it, vi } from 'vitest'
import { trailingDebounce } from './trailing-debounce'

afterEach(() => { vi.useRealTimers() })

it('runs only the last scheduled value once the pause reaches the delay', () => {
  vi.useFakeTimers()
  const seen: string[] = []
  const debounce = trailingDebounce(200, (value: string) => seen.push(value))
  debounce.schedule('f')
  vi.advanceTimersByTime(80)
  debounce.schedule('fi')
  vi.advanceTimersByTime(80)
  debounce.schedule('fix')
  vi.advanceTimersByTime(199)
  expect(seen).toEqual([])
  vi.advanceTimersByTime(1)
  expect(seen).toEqual(['fix'])
})

it('drops a pending call when cancelled', () => {
  vi.useFakeTimers()
  const seen: string[] = []
  const debounce = trailingDebounce(200, (value: string) => seen.push(value))
  debounce.schedule('pending')
  debounce.cancel()
  vi.advanceTimersByTime(500)
  expect(seen).toEqual([])
  debounce.schedule('later')
  vi.advanceTimersByTime(200)
  expect(seen).toEqual(['later'])
})
