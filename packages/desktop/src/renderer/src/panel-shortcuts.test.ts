import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useCore } from './core-store'
import { recordingShortcut } from './keyboard-shortcuts'
import { runShortcutChord, SHORTCUT_PLATFORM } from './panel-shortcuts'

const primary = (key: string, code: string) => ({ key, code, metaKey: SHORTCUT_PLATFORM === 'darwin', ctrlKey: SHORTCUT_PLATFORM !== 'darwin', altKey: false, shiftKey: false })

beforeEach(() => useCore.setState(useCore.getInitialState(), true))

describe('a chord pressed outside the window', () => {
  it('runs the app shortcut it matches', () => {
    expect(runShortcutChord(primary('k', 'KeyK'))).toBe(true)
    expect(useCore.getState().search).toBe('all')
    expect(runShortcutChord(primary(',', 'Comma'))).toBe(true)
    expect(useCore.getState().settingsOpen).toBe(true)
  })

  it('keeps task creation on Ctrl+N and uses Ctrl+Shift+N for a chat', () => {
    expect(runShortcutChord({ ...primary('N', 'KeyN'), shiftKey: true })).toBe(true)
    expect(useCore.getState().conversationDraft).toBe(true)
    expect(runShortcutChord(primary('n', 'KeyN'))).toBe(true)
    expect(useCore.getState().newTaskOpen).toBe(true)
  })

  it('does nothing for a chord that matches none', () => {
    const before = useCore.getState()
    expect(runShortcutChord({ key: 'q', code: 'KeyQ', metaKey: false, ctrlKey: false, altKey: true, shiftKey: true })).toBe(false)
    expect(runShortcutChord({ key: 'k', code: 'KeyK', metaKey: false, ctrlKey: false, altKey: false, shiftKey: false })).toBe(false)
    expect(useCore.getState()).toBe(before)
  })
})

describe('a shortcut recorder in a settings category', () => {
  afterEach(() => vi.unstubAllGlobals())

  const withRecorder = (closest: () => unknown) => vi.stubGlobal('document', {
    querySelector: () => ({ closest })
  })

  it('holds keys while its category is on show', () => {
    withRecorder(() => null)
    expect(recordingShortcut()).toBe(true)
  })

  it('does not hold keys once its category is hidden or inert', () => {
    withRecorder(() => ({}))
    expect(recordingShortcut()).toBe(false)
  })

  it('is not recording without a recorder in the page', () => {
    vi.stubGlobal('document', { querySelector: () => null })
    expect(recordingShortcut()).toBe(false)
  })
})
