import type { ShortcutAction } from '../shared/keyboard-shortcuts'
import type { PanelCommand, PanelKind } from '../shared/panel-window'

// The renderer's forwarded shortcut: an app key pressed in a detached panel window, plus the
// file window palette's group-chat hand-over.
export type ForwardedPanelShortcut = { action: ShortcutAction | 'new-group-chat'; addressFocused: boolean }

export type BrowserTabCommand = 'new-tab' | 'close-tab' | 'reopen-tab' | 'next-tab' | 'previous-tab' | 'reload'

const BROWSER_TAB_KEYS: Partial<Record<ShortcutAction, BrowserTabCommand>> = {
  'browser-new-tab': 'new-tab',
  'browser-close-tab': 'close-tab',
  'browser-reopen-tab': 'reopen-tab',
  'browser-next-tab': 'next-tab',
  'browser-previous-tab': 'previous-tab',
  'browser-reload': 'reload'
}

const PANEL_TOGGLE: Partial<Record<ShortcutAction, PanelKind>> = {
  'toggle-files': 'files',
  'toggle-terminal': 'terminal',
  'toggle-browser': 'browser',
  'toggle-git': 'git'
}

// Where a forwarded shortcut acts. A detached panel's own key (closing it, or a browser tab key)
// belongs to that panel window; only actions that change the main window's own UI or state may
// bring main forward.
export type PanelShortcutTarget =
  | { type: 'main' }
  | { type: 'browser-key'; command: BrowserTabCommand }
  | { type: 'browser-toggle'; close: boolean }
  | { type: 'close-panel'; panel: PanelKind }

export function panelShortcutTarget(action: ForwardedPanelShortcut['action'], windowKind: PanelKind, detached: readonly PanelKind[], addressFocused: boolean): PanelShortcutTarget {
  if (action === 'new-group-chat') return { type: 'main' }
  const tabCommand = BROWSER_TAB_KEYS[action]
  if (tabCommand) {
    // Browser keys are only live in a browser panel; while it is out, its window owns them, even
    // when main is hidden or closed.
    return detached.includes('browser') || windowKind === 'browser'
      ? { type: 'browser-key', command: tabCommand }
      : { type: 'main' }
  }
  const toggle = PANEL_TOGGLE[action]
  if (toggle) {
    if (toggle === 'browser') {
      // In the browser window Ctrl/⌘+L closes it from the address bar or focuses the bar; elsewhere
      // it brings the detached browser window forward. Either way the main window is not the target.
      return detached.includes('browser') || windowKind === 'browser'
        ? { type: 'browser-toggle', close: addressFocused }
        : { type: 'main' }
    }
    // A detached panel's toggle puts that window away (the renderer's toggle does the same), so
    // the panel window, not main, is the target.
    return windowKind === toggle || detached.includes(toggle)
      ? { type: 'close-panel', panel: toggle }
      : { type: 'main' }
  }
  return { type: 'main' }
}

export function panelShortcutRevealsMain(action: ForwardedPanelShortcut['action'], windowKind: PanelKind, detached: readonly PanelKind[], addressFocused = false): boolean {
  return panelShortcutTarget(action, windowKind, detached, addressFocused).type === 'main'
}

export type PanelShortcutHost = {
  revealMain: () => void
  sendToMain: (shortcut: ForwardedPanelShortcut) => void
  sendToPanel: (kind: PanelKind, command: PanelCommand) => void
  focusPanel: (kind: PanelKind) => void
  closePanel: (kind: PanelKind) => void
}

// Main's half of a forwarded shortcut: reveal main before handing a main-window action over, and
// execute panel actions directly so they still work with no main renderer alive.
export function runPanelShortcut(shortcut: ForwardedPanelShortcut, windowKind: PanelKind, detached: readonly PanelKind[], host: PanelShortcutHost): void {
  const target = panelShortcutTarget(shortcut.action, windowKind, detached, shortcut.addressFocused)
  switch (target.type) {
    case 'main':
      host.revealMain()
      host.sendToMain(shortcut)
      return
    case 'browser-key':
      host.sendToPanel('browser', { type: 'browser-key', command: target.command })
      return
    case 'browser-toggle':
      if (target.close) {
        host.closePanel('browser')
        return
      }
      host.focusPanel('browser')
      host.sendToPanel('browser', { type: 'focus-address' })
      return
    case 'close-panel':
      host.closePanel(target.panel)
      return
  }
}
