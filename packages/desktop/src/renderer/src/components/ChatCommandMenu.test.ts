import { describe, expect, it } from 'vitest'
import { commandMenuKeyAction } from './ChatCommandMenu'

const key = (value: string, extra: Record<string, unknown> = {}) => ({ key: value, ...extra })
const list = (hasEntry: boolean, hasChoices = hasEntry) => ({ open: true, hasEntry, hasChoices })

describe('command menu key handling', () => {
  it('lets Enter send and Tab move focus while the list is still loading', () => {
    expect(commandMenuKeyAction(key('Enter'), list(false, false))).toBe('pass')
    expect(commandMenuKeyAction(key('Tab'), list(false, false))).toBe('dismissPass')
    expect(commandMenuKeyAction(key('ArrowDown'), list(false, false))).toBe('pass')
    expect(commandMenuKeyAction({ key: 'Enter', isComposing: true }, list(true))).toBe('pass')
  })

  it('picks, completes, moves and dismisses when there is a choice', () => {
    expect(commandMenuKeyAction(key('Enter'), list(true))).toBe('pick')
    expect(commandMenuKeyAction(key('Tab'), list(true))).toBe('complete')
    expect(commandMenuKeyAction(key('ArrowUp'), list(true))).toBe('move')
    expect(commandMenuKeyAction(key('Escape'), list(true))).toBe('dismiss')
    expect(commandMenuKeyAction(key('Enter', { shiftKey: true }), list(true))).toBe('pass')
    expect(commandMenuKeyAction(key('Tab', { shiftKey: true }), list(true))).toBe('pass')
    expect(commandMenuKeyAction(key('Enter', { ctrlKey: true }), list(true))).toBe('pass')
    expect(commandMenuKeyAction(key('Enter'), { open: false, hasEntry: true, hasChoices: true })).toBe('pass')
  })
})
