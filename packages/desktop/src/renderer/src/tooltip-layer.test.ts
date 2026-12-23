import { describe, expect, it } from 'vitest'
import { addTooltipDescription, removeTooltipDescription, tooltipPosition } from './tooltip-layer'

const viewport = { width: 800, height: 600 }
const tip = { width: 160, height: 32 }
const anchor = { left: 200, top: 100, right: 226, bottom: 126, width: 26, height: 26 }

describe('top-layer tooltip placement', () => {
  it('keeps the existing right-aligned and top placements', () => {
    expect(tooltipPosition(anchor, tip, viewport)).toEqual({ left: 66, top: 132 })
    expect(tooltipPosition(anchor, tip, viewport, 'top')).toEqual({ left: 200, top: 62 })
  })
  it('flips at the viewport edge and clamps long tips', () => {
    const bottom = { ...anchor, top: 560, bottom: 586 }
    expect(tooltipPosition(bottom, tip, viewport)).toEqual({ left: 66, top: 522 })
    expect(tooltipPosition({ ...anchor, left: 6, right: 32 }, tip, viewport).left).toBe(4)
  })
  it('opens a side tip to the left when the right edge has no space', () => {
    const right = { ...anchor, left: 760, right: 786 }
    expect(tooltipPosition(right, tip, viewport, 'right')).toEqual({ left: 592, top: 97 })
  })
})

describe('tooltip accessibility description', () => {
  function target(describedby: string | null = null) {
    const attributes = new Map<string, string>()
    if (describedby !== null) attributes.set('aria-describedby', describedby)
    return {
      getAttribute: (name: string) => attributes.get(name) ?? null,
      setAttribute: (name: string, value: string) => { attributes.set(name, value) },
      removeAttribute: (name: string) => { attributes.delete(name) },
      attributes
    }
  }

  it('adds the tooltip beside existing descriptions and removes only its own id', () => {
    const element = target('existing-description')
    addTooltipDescription('curia-global-tooltip', element)
    expect(element.getAttribute('aria-describedby')).toBe('existing-description curia-global-tooltip')
    removeTooltipDescription('curia-global-tooltip', element)
    expect(element.getAttribute('aria-describedby')).toBe('existing-description')
  })

  it('removes an empty description and is idempotent', () => {
    const element = target()
    addTooltipDescription('curia-global-tooltip', element)
    addTooltipDescription('curia-global-tooltip', element)
    expect(element.getAttribute('aria-describedby')).toBe('curia-global-tooltip')
    removeTooltipDescription('curia-global-tooltip', element)
    expect(element.getAttribute('aria-describedby')).toBeNull()
  })
})
