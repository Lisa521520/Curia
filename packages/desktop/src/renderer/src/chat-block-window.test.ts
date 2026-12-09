import { describe, expect, it } from 'vitest'
import { BLOCK_ESTIMATE, blockOffsets, blockWindow } from './chat-block-window'

const heights = (values: number[]) => (index: number) => values[index]!

describe('chat block window', () => {
  it('builds cumulative offsets and a total that ignores non-positive heights', () => {
    const offsets = blockOffsets(3, heights([100, 0, 50]))
    expect(offsets).toEqual([0, 100, 101, 151])
  })

  it('draws the tail of the list before layout gives it a viewport', () => {
    const offsets = blockOffsets(100, () => BLOCK_ESTIMATE)
    expect(blockWindow(offsets, 0, 0, 100)).toEqual({ start: 80, end: 100 })
  })

  it('draws only what the viewport and overscan cover', () => {
    const offsets = blockOffsets(1000, () => BLOCK_ESTIMATE)
    const window = blockWindow(offsets, 0, 800, 1000)
    expect(window.start).toBe(0)
    // 800px viewport plus overscan on both sides, at 140px per block.
    expect(window.end).toBeGreaterThanOrEqual(7)
    expect(window.end).toBeLessThanOrEqual(16)
    const far = blockWindow(offsets, 140 * 500, 800, 1000)
    expect(far.start).toBeGreaterThan(480)
    expect(far.end).toBeLessThan(540)
    expect(far.end).toBeGreaterThan(far.start)
  })

  it('always returns at least one block inside the list', () => {
    const offsets = blockOffsets(10, () => BLOCK_ESTIMATE)
    const atEnd = blockWindow(offsets, 140 * 9, 800, 10)
    expect(atEnd.end).toBe(10)
    expect(atEnd.start).toBeLessThanOrEqual(9)
    expect(blockWindow(offsets, 0, 0, 0)).toEqual({ start: 0, end: 0 })
  })
})