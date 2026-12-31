import { describe, expect, it } from 'vitest'
import { rovingTabIndexes, segmentItemRole, segmentKeyTarget, tabKeyTarget } from './segment-navigation'

describe('segment keyboard targets', () => {
  it('walks both ways and wraps at either end', () => {
    expect(segmentKeyTarget('ArrowRight', 0, 3)).toBe(1)
    expect(segmentKeyTarget('ArrowRight', 2, 3)).toBe(0)
    expect(segmentKeyTarget('ArrowLeft', 0, 3)).toBe(2)
    expect(segmentKeyTarget('ArrowDown', 1, 3)).toBe(2)
    expect(segmentKeyTarget('ArrowUp', 0, 3)).toBe(2)
  })

  it('jumps to the first and last item with Home and End', () => {
    expect(segmentKeyTarget('Home', 2, 8)).toBe(0)
    expect(segmentKeyTarget('End', 1, 8)).toBe(7)
  })

  it('leaves other keys and impossible positions to the caller', () => {
    for (const key of ['Escape', 'Enter', ' ', 'Tab', 'a']) {
      expect(segmentKeyTarget(key, 1, 3)).toBeNull()
    }
    expect(segmentKeyTarget('ArrowRight', -1, 3)).toBeNull()
    expect(segmentKeyTarget('ArrowRight', 3, 3)).toBeNull()
    expect(segmentKeyTarget('Home', 0, 0)).toBeNull()
  })

  it('treats one item as its own target', () => {
    expect(segmentKeyTarget('ArrowRight', 0, 1)).toBe(0)
    expect(segmentKeyTarget('Home', 0, 1)).toBe(0)
  })
})

describe('roving tab stops', () => {
  it('gives the selected tab the only Tab stop', () => {
    expect(rovingTabIndexes([{ selected: false }, { selected: true }, { selected: false }])).toEqual([-1, 0, -1])
  })

  it('falls back to the first enabled tab when none is selected', () => {
    expect(rovingTabIndexes([{ selected: false, disabled: true }, { selected: false }, { selected: false }])).toEqual([-1, 0, -1])
  })

  it('never lets a disabled tab hold the stop, even when it says it is selected', () => {
    expect(rovingTabIndexes([{ selected: true, disabled: true }, { selected: false }, { selected: false }])).toEqual([-1, 0, -1])
  })

  it('leaves every tab out of the order while all are disabled', () => {
    expect(rovingTabIndexes([{ selected: true, disabled: true }, { selected: false, disabled: true }])).toEqual([-1, -1])
  })

  it('handles a list with no tabs', () => {
    expect(rovingTabIndexes([])).toEqual([])
  })
})

describe('tab strip keyboard targets', () => {
  it('walks the strip both ways, wraps, and jumps to the ends', () => {
    expect(tabKeyTarget('ArrowRight', 0, 3)).toBe(1)
    expect(tabKeyTarget('ArrowRight', 2, 3)).toBe(0)
    expect(tabKeyTarget('ArrowLeft', 0, 3)).toBe(2)
    expect(tabKeyTarget('Home', 2, 8)).toBe(0)
    expect(tabKeyTarget('End', 1, 8)).toBe(7)
  })

  it('leaves ArrowUp/Down and unrelated keys to the surrounding card or browser', () => {
    for (const key of ['ArrowUp', 'ArrowDown', 'Escape', 'Enter', ' ', 'Tab']) {
      expect(tabKeyTarget(key, 1, 3)).toBeNull()
    }
  })
})

describe('segment item role', () => {
  it('maps only the two composite roles', () => {
    expect(segmentItemRole('radiogroup')).toBe('radio')
    expect(segmentItemRole('tablist')).toBe('tab')
    expect(segmentItemRole('group')).toBeNull()
    expect(segmentItemRole(undefined)).toBeNull()
  })
})
