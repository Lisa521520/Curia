// Keyboard navigation shared by SlidingSegments' radio groups and tab lists.

export function segmentItemRole(role: unknown): 'radio' | 'tab' | null {
  return role === 'radiogroup' ? 'radio' : role === 'tablist' ? 'tab' : null
}

// The item a navigation key moves to, wrapping at both ends; null leaves the key to the caller or
// the browser. `at` is the focused item's position among the enabled items.
export function segmentKeyTarget(key: string, at: number, count: number): number | null {
  if (at < 0 || at >= count) return null
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown': return (at + 1) % count
    case 'ArrowLeft':
    case 'ArrowUp': return (at - 1 + count) % count
    case 'Home': return 0
    case 'End': return count - 1
    default: return null
  }
}

// A horizontal tab list moves only along its strip; ArrowUp/Down stay with the surrounding card or
// panel (a question card uses them for its option rows).
export function tabKeyTarget(key: string, at: number, count: number): number | null {
  if (key === 'ArrowUp' || key === 'ArrowDown') return null
  return segmentKeyTarget(key, at, count)
}

// The tab that is the list's single Tab stop: the selected one, or the first enabled one when none is
// selected (or the selected one is disabled). Disabled tabs never take the stop.
export function rovingTabIndexes(tabs: readonly { selected: boolean; disabled?: boolean }[]): number[] {
  const enabled = (tab: { disabled?: boolean }) => !tab.disabled
  const selected = tabs.findIndex((tab) => tab.selected && enabled(tab))
  const stop = selected >= 0 ? selected : tabs.findIndex(enabled)
  return tabs.map((tab, at) => (at === stop && enabled(tab) ? 0 : -1))
}
