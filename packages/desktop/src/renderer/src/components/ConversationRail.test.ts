import { describe, expect, it } from 'vitest'
import { railTabStop, railTickTarget } from './ConversationRail'

describe('chat rail keyboard navigation', () => {
  it('keeps one tab stop, starting at the first turn in view', () => {
    expect(railTabStop(null, new Set([2, 3, 4]), 6)).toBe(2)
    expect(railTabStop(null, new Set([5]), 6)).toBe(5)
    expect(railTabStop(null, new Set(), 6)).toBe(5)
    expect(railTabStop(null, new Set(), 0)).toBe(0)
  })

  it('keeps the last focused turn as the tab stop and clamps a shorter rail', () => {
    expect(railTabStop(3, new Set([0]), 6)).toBe(3)
    expect(railTabStop(9, new Set([0]), 6)).toBe(5)
    expect(railTabStop(3, new Set([0]), 0)).toBe(0)
  })

  it('moves between turns with arrow keys and reaches either end with Home or End', () => {
    expect(railTickTarget('ArrowDown', 2, 6)).toBe(3)
    expect(railTickTarget('ArrowUp', 2, 6)).toBe(1)
    expect(railTickTarget('ArrowDown', 5, 6)).toBe(5)
    expect(railTickTarget('ArrowUp', 0, 6)).toBe(0)
    expect(railTickTarget('Home', 4, 6)).toBe(0)
    expect(railTickTarget('End', 1, 6)).toBe(5)
    expect(railTickTarget('ArrowDown', 0, 0)).toBeNull()
  })

  it('leaves other keys to the browser', () => {
    for (const key of ['Enter', ' ', 'Tab', 'PageDown', 'Escape']) expect(railTickTarget(key, 2, 6)).toBeNull()
  })
})
