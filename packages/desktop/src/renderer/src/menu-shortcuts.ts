import { useEffect } from 'react'
import { setMenuShortcutsIgnored } from './desktop-bridge'
import { publishMenuShortcutsIgnored, setMenuShortcutFocus, type MenuShortcutFocusHolder } from './menu-shortcut-holders'

export { setMenuShortcutHolder } from './menu-shortcut-holders'

// The application menu's accelerators are handled in main before the page gets the key. Where the
// page owns a chord — the browser's tabs and address bar, the shell in a terminal — the menu has to
// stand down, so the panel or shell handles it exactly as it did when the renderer saw it first.
const BROWSER_SELECTOR = '.browser-panel, .browser-side-panel, .browser-tab-strip, .browser-url'
const TERMINAL_SELECTOR = '.xterm, .terminal-panel'
// An open modal, menu or popover owns the keyboard; focus inside it is not the panel taking keys.
const OVERLAY_SELECTOR = 'dialog[open], [role="dialog"], [role="menu"]'

// The part of an element this needs, so the rule can be tested without a DOM.
export interface MenuShortcutFocus {
  closest(selectors: string): unknown
}

export function menuShortcutsYieldTo(target: MenuShortcutFocus | null | undefined): MenuShortcutFocusHolder | null {
  if (!target) return null
  if (target.closest(OVERLAY_SELECTOR)) return null
  if (target.closest(TERMINAL_SELECTOR)) return 'terminal'
  if (target.closest(BROWSER_SELECTOR)) return 'browser'
  return null
}

function focusTarget(target: EventTarget | null): MenuShortcutFocus | null {
  return typeof Element !== 'undefined' && target instanceof Element ? target : null
}

// Holds the menu off while the keyboard is in the browser panel or a terminal, until focus leaves.
// The recorder holds the same set of holders, so neither can release the other's hold.
export function useMenuShortcutFocusYield(): void {
  useEffect(() => {
    const apply = (target: MenuShortcutFocus | null) => { setMenuShortcutFocus(menuShortcutsYieldTo(target)) }
    const onFocus = (event: FocusEvent) => apply(focusTarget(event.target))
    // focusout names the element being left; where focus landed is relatedTarget, or nothing when
    // it left the page for a native browser view or another window.
    const onBlur = (event: FocusEvent) => apply(focusTarget(event.relatedTarget))
    const syncActive = () => apply(focusTarget(document.activeElement))
    // A control removed while focused (a closed tab, a hidden panel) can leave focus on body with
    // no focusout; the next pointer or key release puts the holders back in step.
    let queued: ReturnType<typeof setTimeout> | null = null
    const queueSync = () => {
      if (queued !== null) return
      queued = setTimeout(() => { queued = null; syncActive() }, 0)
    }
    const onWindowBlur = () => apply(null)
    const onWindowFocus = () => syncActive()
    syncActive()
    document.addEventListener('focusin', onFocus, true)
    document.addEventListener('focusout', onBlur, true)
    document.addEventListener('pointerdown', queueSync, true)
    document.addEventListener('keyup', queueSync, true)
    window.addEventListener('blur', onWindowBlur)
    window.addEventListener('focus', onWindowFocus)
    return () => {
      document.removeEventListener('focusin', onFocus, true)
      document.removeEventListener('focusout', onBlur, true)
      document.removeEventListener('pointerdown', queueSync, true)
      document.removeEventListener('keyup', queueSync, true)
      window.removeEventListener('blur', onWindowBlur)
      window.removeEventListener('focus', onWindowFocus)
      if (queued !== null) clearTimeout(queued)
      setMenuShortcutFocus(null)
    }
  }, [])
}

// A plain browser page without the bridge still merges holders; nothing leaves for main.
if (typeof window !== 'undefined') publishMenuShortcutsIgnored(setMenuShortcutsIgnored)
