// Modified for Curia; see MODIFICATIONS.md.
import { useEffect } from 'react'
import type { PanelShortcutAction } from '../../shared/panel-shortcuts'
import { ShortcutAction, SHORTCUTS, type ShortcutInput } from '../../shared/keyboard-shortcuts'
import { closePanelWindow, focusPanelWindow, forwardPanelShortcut, onBrowserShortcut, sendPanelCommand, syncPanelShortcuts } from './desktop-bridge'
import type { PanelKind } from '../../shared/panel-window'
import { focusSplitPane, openConversationDraft, openDiscussionDraft, openSearch, setNewTaskOpen, toggleSplit, toggleBrowserPanel, toggleFilesPanel, toggleGitPanel, toggleTerminalPanel, setSettingsOpen, useCore } from './core-store'
import { runBrowserShortcut, type BrowserShortcut } from './browser-state'
import { usePreferences } from './preferences'
import { chooseSearchFolder } from './search-folder'
import { isShortcut, recordingShortcut, useShortcutLabel } from './keyboard-shortcuts'
import { useMenuShortcutFocusYield } from './menu-shortcuts'

export { SHORTCUT_PLATFORM } from './keyboard-shortcuts'

export function usePanelShortcut(action: PanelShortcutAction): string {
  return useShortcutLabel(action)
}

export function recordingPanelShortcut(): boolean {
  return recordingShortcut()
}

// As ⌘L does in a browser: the panel opens on its address bar, and closes only from there.
function addressBarFocused(): boolean {
  return document.activeElement instanceof HTMLInputElement && document.activeElement.classList.contains('browser-url')
}

function browserKey(addressFocused?: boolean): void {
  if (useCore.getState().panelWindows.includes('browser')) {
    if (addressFocused) closePanelWindow('browser')
    else {
      focusPanelWindow('browser')
      sendPanelCommand('browser', { type: 'focus-address' })
    }
    return
  }
  const address = document.querySelector<HTMLInputElement>('.browser-url')
  const open = useCore.getState().browserPanelOpen
  const focused = addressFocused ?? addressBarFocused()
  if (open && (!address || address.disabled || focused)) { toggleBrowserPanel(); return }
  if (!open) toggleBrowserPanel()
  // The bar shows once the panel has its tabs, which may take a moment: look for it a few times,
  // by timer rather than by frame, which a window in the background never draws.
  const focus = (tries: number) => {
    const bar = document.querySelector<HTMLInputElement>('.browser-url')
    if (bar) bar.focus()
    else if (tries > 0) setTimeout(() => focus(tries - 1), 50)
  }
  setTimeout(() => focus(20), 0)
}

// The browser's own keys, live only while its panel is up: in a window of its own the panel gets
// them as commands, since its selection and URL live there.
const BROWSER_KEYS: Partial<Record<ShortcutAction, BrowserShortcut>> = {
  'browser-new-tab': 'new-tab',
  'browser-close-tab': 'close-tab',
  'browser-reopen-tab': 'reopen-tab',
  'browser-next-tab': 'next-tab',
  'browser-previous-tab': 'previous-tab',
  'browser-reload': 'reload'
}

// A browser key typed in this window counts only while the keyboard is in the browser panel; in the
// chat or another tool Ctrl+T and Ctrl+W are nobody's shortcut.
function inBrowserPanel(action: ShortcutAction): boolean {
  if (!(action in BROWSER_KEYS)) return true
  return document.activeElement instanceof Element && document.activeElement.closest('.browser-panel, .browser-side-panel') !== null
}

function runAppShortcut(action: ShortcutAction, addressFocused?: boolean): boolean {
  const state = useCore.getState()
  if (action === 'open-settings') { setSettingsOpen(!state.settingsOpen); return true }
  if (state.settingsOpen) return false
  const tabKey = BROWSER_KEYS[action]
  if (tabKey) {
    const detached = state.panelWindows.includes('browser')
    if (!state.browserPanelOpen && !detached) return false
    if (detached) sendPanelCommand('browser', { type: 'browser-key', command: tabKey })
    else runBrowserShortcut(tabKey)
    return true
  }
  if (action === 'toggle-files') toggleFilesPanel()
  else if (action === 'toggle-terminal') void toggleTerminalPanel()
  else if (action === 'toggle-browser') browserKey(addressFocused)
  else if (action === 'toggle-git') { if (state.rpc?.features.includes('git-projects')) toggleGitPanel(); else return false }
  else if (action === 'new-chat') openConversationDraft()
  else if (action === 'open-folder') return chooseSearchFolder()
  else if (action === 'new-task') setNewTaskOpen(true)
  else if (action === 'search') openSearch()
  else if (action === 'focus-left' || action === 'focus-right') return focusSplitPane(action === 'focus-left' ? 0 : 1)
  else if (action === 'toggle-split' && state.section === 'conversations') toggleSplit()
  else return false
  return true
}

// A panel window hands over the draft pages it cannot show itself; group chat is not a key of its
// own in the shortcut settings, only this hand-over.
export type ForwardedShortcutAction = ShortcutAction | 'new-group-chat'

export function runForwardedShortcut(action: ForwardedShortcutAction, addressFocused: boolean): void {
  if (action === 'new-group-chat') { openDiscussionDraft(); return }
  runAppShortcut(action, addressFocused)
}

// A dialog or menu on screen takes the keys: no app shortcut runs under it.
function overlayOpen(): boolean {
  return typeof document !== 'undefined' && [...document.querySelectorAll('dialog[open], [role="dialog"], [role="menu"]')].some((element) => element.getClientRects().length > 0)
}

// A chord pressed where the window cannot hear it, inside a plugin page's frame: the app shortcut it
// matches runs as if pressed here. False when it matches none.
export function runShortcutChord(input: ShortcutInput): boolean {
  if (recordingShortcut() || overlayOpen()) return false
  const action = ShortcutAction.options.find((candidate) => SHORTCUTS[candidate].scope === 'app' && isShortcut(candidate, input))
  return action ? runAppShortcut(action) : false
}

export function usePanelWindowShortcuts(kind: PanelKind): void {
  useMenuShortcutFocusYield()
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (recordingShortcut()) return
      if (overlayOpen()) return
      const action = ShortcutAction.options.find((candidate) => SHORTCUTS[candidate].scope === 'app' && isShortcut(candidate, event))
      if (!action || event.repeat) return
      if (!inBrowserPanel(action) && kind !== 'browser') return
      const terminal = event.target instanceof Element && event.target.closest('.xterm') !== null
      if (terminal && event.ctrlKey && !event.metaKey && !event.shiftKey && /^[a-z]$/i.test(event.key)) return
      event.preventDefault()
      event.stopPropagation()
      if (kind === 'files' && action === 'search') {
        openSearch('files')
        return
      }
      forwardPanelShortcut({ action, addressFocused: addressBarFocused() })
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [kind])
}

export function usePanelShortcuts(): void {
  useMenuShortcutFocusYield()
  const settings = usePreferences((state) => state.panelShortcuts)
  useEffect(() => { syncPanelShortcuts(settings) }, [settings])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (recordingShortcut()) return
      if (overlayOpen()) return
      const action = ShortcutAction.options.find((candidate) => SHORTCUTS[candidate].scope === 'app' && isShortcut(candidate, event))
      if (!action || !inBrowserPanel(action)) return
      const terminal = event.target instanceof Element && event.target.closest('.xterm') !== null
      if (terminal && event.ctrlKey && !event.metaKey && !event.shiftKey && /^[a-z]$/i.test(event.key)) return
      if (!event.repeat && !runAppShortcut(action)) return
      event.preventDefault()
      event.stopPropagation()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])
  useEffect(() => onBrowserShortcut((kind) => {
    if (!recordingShortcut()) runAppShortcut(kind === 'settings' ? 'open-settings' : kind)
  }), [])
}
