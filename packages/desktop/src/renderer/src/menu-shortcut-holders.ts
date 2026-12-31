// The application menu takes its accelerators before the page sees the key. A holder keeps it off
// while something in the page owns those keys: recording a binding, or the keyboard being in the
// browser panel or a terminal. Main takes a single boolean, so holders merge here: false goes out
// only when the last one lets go, and only when the answer changes.
export type MenuShortcutHolder = 'recording' | 'browser' | 'terminal'
export type MenuShortcutFocusHolder = 'browser' | 'terminal'
export type MenuShortcutPublisher = (ignored: boolean) => void

const held = new Set<MenuShortcutHolder>()
let publish: MenuShortcutPublisher = () => {}
// null until a publisher is attached, so the first sync states the resting value.
let published: boolean | null = null

// The renderer's bridge (or a test) is the one place the merged boolean leaves for main.
export function publishMenuShortcutsIgnored(publisher: MenuShortcutPublisher): void {
  publish = publisher
  published = null
  sync()
}

export function setMenuShortcutHolder(holder: MenuShortcutHolder, active: boolean): void {
  if (active) held.add(holder)
  else held.delete(holder)
  sync()
}

// Focus moves between the browser panel and a terminal as one change; the menu must not flash back
// on in between. Recording is a different holder and stays untouched.
export function setMenuShortcutFocus(holder: MenuShortcutFocusHolder | null): void {
  if (holder === 'browser') {
    held.add('browser')
    held.delete('terminal')
  } else if (holder === 'terminal') {
    held.add('terminal')
    held.delete('browser')
  } else {
    held.delete('browser')
    held.delete('terminal')
  }
  sync()
}

export function menuShortcutsHeld(): boolean {
  return held.size > 0
}

export function menuShortcutHolders(): readonly MenuShortcutHolder[] {
  return [...held]
}

function sync(): void {
  const ignored = held.size > 0
  if (ignored === published) return
  published = ignored
  publish(ignored)
}
