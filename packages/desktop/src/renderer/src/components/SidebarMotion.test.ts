import { describe, expect, it } from 'vitest'
import { startsSidebarCollapse } from './sidebar-motion'

describe('sidebar collapse motion', () => {
  it('animates only when a visible expanded drawer is put away', () => {
    // The list was expanded and available, and the user hides it: slide the curtain.
    expect(startsSidebarCollapse(true, false, true, true, true)).toBe(true)
    // The list was already saved as hidden and the drawer was unavailable on the page just left
    // (tasks board, agents): returning to conversations must show the icon rail at once.
    expect(startsSidebarCollapse(true, false, true, false, true)).toBe(false)
    // Reduced motion or motion switched off: no tween.
    expect(startsSidebarCollapse(true, false, true, true, false)).toBe(false)
    // Expanding never plays the collapsing curtain.
    expect(startsSidebarCollapse(false, true, true, true, true)).toBe(false)
  })
})
