import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { menuShortcutsYieldTo, type MenuShortcutFocus } from './menu-shortcuts'

const source = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')

// The ancestors of a focused element, as `closest` would walk them. The rule only asks about
// classes and overlay roles, so a list stands in for the DOM.
function focusIn(...ancestors: string[]): MenuShortcutFocus {
  return {
    closest: (selectors) => selectors.split(',').map((selector) => selector.trim()).some((selector) => ancestors.includes(selector)) ? ancestors : null
  }
}

describe('where the application menu stands down for the page', () => {
  const cases: Array<[string, string[], 'browser' | 'terminal' | null]> = [
    ['the browser address bar', ['.browser-url', '.browser-panel'], 'browser'],
    ['the browser address bar without a panel around it', ['.browser-url'], 'browser'],
    ['a browser tab in the strip', ['.browser-tab-strip', '.browser-side-panel'], 'browser'],
    ['a button in the browser panel header', ['.browser-side-panel'], 'browser'],
    ['the browser panel in a window of its own', ['.browser-panel', '.browser-side-panel'], 'browser'],
    ['the xterm helper textarea', ['.xterm-helper-textarea', '.xterm', '.terminal-panel'], 'terminal'],
    ['a terminal tab button', ['.terminal-panel'], 'terminal'],
    ['the chat composer', [], null],
    ['a settings page field', [], null],
    ['the chat browser card', ['.chat-browser-tabs'], null],
    ['a popover opened in the browser panel', ['.browser-panel', '[role="dialog"]'], null],
    ['a menu opened in the terminal panel', ['.terminal-panel', '[role="menu"]'], null],
    ['a modal dialog over the browser panel', ['.browser-panel', 'dialog[open]'], null]
  ]

  it.each(cases)('%s', (_where, ancestors, expected) => {
    expect(menuShortcutsYieldTo(focusIn(...ancestors))).toBe(expected)
  })

  it('yields to nothing when focus is not on an element', () => {
    expect(menuShortcutsYieldTo(null)).toBeNull()
    expect(menuShortcutsYieldTo(undefined)).toBeNull()
  })
})

describe('how the renderer holds the menu off', () => {
  const holders = source('./menu-shortcut-holders.ts')
  const menu = source('./menu-shortcuts.ts')
  const panels = source('./panel-shortcuts.ts')
  const dialog = source('./components/ShortcutsDialog.tsx')

  it('merges every holder into the single boolean main accepts', () => {
    expect(holders).not.toContain('desktop-bridge')
    expect(holders).not.toContain('setMenuShortcutsIgnored')
    expect(holders).toContain('publishMenuShortcutsIgnored')
    expect(holders).toContain('setMenuShortcutFocus')
    // The bridge is wired once in the menu module; only holder changes publish.
    expect(menu).toContain('publishMenuShortcutsIgnored(setMenuShortcutsIgnored)')
    expect(menu).not.toContain('setMenuShortcutsIgnored(true)')
    expect(menu).not.toContain('setMenuShortcutsIgnored(false)')
  })

  it('has the recorder hold through the shared holders rather than the IPC directly', () => {
    expect(dialog).toContain("import { setMenuShortcutHolder } from '../menu-shortcuts'")
    expect(dialog).toContain("setMenuShortcutHolder('recording', true)")
    expect(dialog).toContain("setMenuShortcutHolder('recording', false)")
    expect(dialog).not.toContain('setMenuShortcutsIgnored')
  })

  it('mounts the focus context in the main window and in panel windows', () => {
    const panelWindow = panels.slice(panels.indexOf('export function usePanelWindowShortcuts'), panels.indexOf('export function usePanelShortcuts'))
    const appWindow = panels.slice(panels.indexOf('export function usePanelShortcuts'))
    expect(panelWindow).toContain('useMenuShortcutFocusYield()')
    expect(appWindow).toContain('useMenuShortcutFocusYield()')
    expect(panels).not.toContain('setMenuShortcutsIgnored')
    expect(menu).toContain("from './desktop-bridge'")
  })

  it('follows focus in and out and releases the focus holders on unmount', () => {
    expect(menu).toContain("document.addEventListener('focusin', onFocus, true)")
    expect(menu).toContain("document.addEventListener('focusout', onBlur, true)")
    expect(menu).toContain("window.addEventListener('blur', onWindowBlur)")
    expect(menu).toContain("window.addEventListener('focus', onWindowFocus)")
    expect(menu).toContain('setMenuShortcutFocus(menuShortcutsYieldTo(target))')
    expect(menu).toContain('setMenuShortcutFocus(null)')
  })
})
