import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { menuShortcutSenderAllowed, type MenuShortcutSenderOwner } from './menu-shortcut-sender'

const mainContents = { id: 'main' }
const browserWindowContents = { id: 'browser-panel' }
const terminalWindowContents = { id: 'terminal-panel' }
const popupContents = { id: 'request-popup' }

const panels = (...owned: readonly unknown[]): MenuShortcutSenderOwner => ({
  owns: (contents) => owned.includes(contents) ? 'terminal' : null
})

const index = readFileSync(new URL('./index.ts', import.meta.url), 'utf8')
const handler = index.slice(index.indexOf("ipcMain.handle('antumi:set-menu-shortcuts-ignored'"), index.indexOf('// Chrome\'s words'))

describe('who may hold the application menu shortcuts off', () => {
  it('allows the main window renderer', () => {
    expect(menuShortcutSenderAllowed(mainContents, mainContents, panels())).toBe(true)
  })

  it('allows an open panel window renderer whatever panel it holds', () => {
    expect(menuShortcutSenderAllowed(browserWindowContents, mainContents, panels(browserWindowContents))).toBe(true)
    expect(menuShortcutSenderAllowed(terminalWindowContents, mainContents, panels(terminalWindowContents))).toBe(true)
  })

  it('allows a panel window renderer even while no main window is open', () => {
    expect(menuShortcutSenderAllowed(terminalWindowContents, undefined, panels(terminalWindowContents))).toBe(true)
    expect(menuShortcutSenderAllowed(terminalWindowContents, null, panels(terminalWindowContents))).toBe(true)
  })

  it('refuses the request popup and any other sender', () => {
    expect(menuShortcutSenderAllowed(popupContents, mainContents, panels(browserWindowContents))).toBe(false)
    expect(menuShortcutSenderAllowed({ id: 'other' }, mainContents, panels())).toBe(false)
    expect(menuShortcutSenderAllowed(popupContents, null, panels())).toBe(false)
  })

  it('refuses a closed or never-owned panel window', () => {
    expect(menuShortcutSenderAllowed(browserWindowContents, mainContents, panels())).toBe(false)
  })

  it('does not accept an absent sender merely because no main window is open', () => {
    expect(menuShortcutSenderAllowed(undefined, undefined, panels())).toBe(false)
    expect(menuShortcutSenderAllowed(null, null, panels())).toBe(false)
  })
})

describe('the main handler for holding menu shortcuts off', () => {
  it('points at the sender rule before touching the menu', () => {
    expect(handler).toContain('menuShortcutSenderAllowed(event.sender, mainWindow?.webContents, panelWindows)')
    expect(handler).toContain("typeof ignored !== 'boolean'")
    expect(handler).toContain('event.sender.setIgnoreMenuShortcuts(ignored)')
    expect(handler).toContain('return false')
    expect(handler).toContain('return true')
    expect(handler).not.toContain('fromMain')
  })

  it('leaves the reload/crash reset in place', () => {
    expect(index).toContain('win.webContents.setIgnoreMenuShortcuts(false)')
  })
})
