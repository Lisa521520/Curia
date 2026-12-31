import { beforeEach, describe, expect, it, vi } from 'vitest'
import type * as Holders from './menu-shortcut-holders'

let holders: typeof Holders
let sent: boolean[]

beforeEach(async () => {
  vi.resetModules()
  sent = []
  holders = await import('./menu-shortcut-holders')
  holders.publishMenuShortcutsIgnored((ignored) => { sent.push(ignored) })
})

describe('the native menu shortcut holders', () => {
  it('rests with the menu active and says so once when the bridge connects', () => {
    expect(holders.menuShortcutsHeld()).toBe(false)
    expect(holders.menuShortcutHolders()).toEqual([])
    expect(sent).toEqual([false])
  })

  it('keeps the menu ignored while the recorder holds it and ignores repeated holds', () => {
    holders.setMenuShortcutHolder('recording', true)
    holders.setMenuShortcutHolder('recording', true)
    expect(sent).toEqual([false, true])
    holders.setMenuShortcutHolder('recording', false)
    holders.setMenuShortcutHolder('recording', false)
    expect(sent).toEqual([false, true, false])
    expect(holders.menuShortcutsHeld()).toBe(false)
  })

  it('keeps the menu ignored when the browser panel takes over from the recorder', () => {
    holders.setMenuShortcutHolder('browser', true)
    holders.setMenuShortcutHolder('recording', true)
    expect(sent).toEqual([false, true])
    holders.setMenuShortcutHolder('recording', false)
    expect(holders.menuShortcutsHeld()).toBe(true)
    expect(sent).toEqual([false, true])
    holders.setMenuShortcutHolder('browser', false)
    expect(sent).toEqual([false, true, false])
  })

  it('releases in any order and publishes only when the merged boolean changes', () => {
    holders.setMenuShortcutHolder('recording', true)
    holders.setMenuShortcutHolder('browser', true)
    holders.setMenuShortcutHolder('terminal', true)
    expect(sent).toEqual([false, true])
    holders.setMenuShortcutHolder('browser', false)
    expect(sent).toEqual([false, true])
    holders.setMenuShortcutHolder('recording', false)
    expect(sent).toEqual([false, true])
    holders.setMenuShortcutHolder('terminal', false)
    expect(sent).toEqual([false, true, false])
    expect(holders.menuShortcutHolders()).toEqual([])
  })

  it('moves focus between the browser panel and a terminal without letting the menu back in', () => {
    holders.setMenuShortcutFocus('browser')
    holders.setMenuShortcutFocus('terminal')
    expect(holders.menuShortcutHolders()).toEqual(['terminal'])
    expect(sent).toEqual([false, true])
    holders.setMenuShortcutFocus(null)
    expect(sent).toEqual([false, true, false])
  })

  it('keeps the recorder held while focus leaves the browser panel and returns', () => {
    holders.setMenuShortcutHolder('recording', true)
    holders.setMenuShortcutFocus('browser')
    holders.setMenuShortcutFocus(null)
    expect(holders.menuShortcutHolders()).toEqual(['recording'])
    expect(sent).toEqual([false, true])
    holders.setMenuShortcutFocus('browser')
    expect(sent).toEqual([false, true])
    holders.setMenuShortcutHolder('recording', false)
    expect(sent).toEqual([false, true])
    holders.setMenuShortcutFocus(null)
    expect(sent).toEqual([false, true, false])
  })

  it('holds the menu again after every holder has let go', () => {
    holders.setMenuShortcutFocus('terminal')
    holders.setMenuShortcutFocus(null)
    holders.setMenuShortcutFocus('terminal')
    expect(sent).toEqual([false, true, false, true])
  })
})
