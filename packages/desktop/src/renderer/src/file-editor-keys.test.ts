import { describe, expect, it } from 'vitest'
import { fileEditorShortcut } from './file-editor-keys'

const shortcut = (patch: Partial<Parameters<typeof fileEditorShortcut>[0]> = {}) => fileEditorShortcut({
  defaultPrevented: false, saveKey: false, findKey: false, preview: false, ...patch
})

describe('file editor container shortcuts', () => {
  it('leaves a save key CodeMirror already prevented to CodeMirror, so one press saves once', () => {
    // CodeMirror's handler prevented the native keydown; the event still bubbles to the container.
    expect(shortcut({ saveKey: true, defaultPrevented: true })).toBeNull()
    expect(shortcut({ saveKey: true, preview: true, defaultPrevented: true })).toBeNull()
  })

  it('handles the save key pressed outside CodeMirror', () => {
    expect(shortcut({ saveKey: true })).toBe('save')
    expect(shortcut({ saveKey: true, preview: true })).toBe('save')
  })

  it('only turns find-content into search from the preview, and never for an already handled key', () => {
    expect(shortcut({ findKey: true, preview: true })).toBe('find')
    expect(shortcut({ findKey: true, preview: false })).toBeNull()
    expect(shortcut({ findKey: true, preview: true, defaultPrevented: true })).toBeNull()
  })

  it('prefers save when a configuration maps both shortcuts to one key', () => {
    expect(shortcut({ saveKey: true, findKey: true, preview: true })).toBe('save')
    expect(shortcut({ saveKey: true, findKey: true, preview: true, defaultPrevented: true })).toBeNull()
  })

  it('follows the truth table for every combination of handled key, shortcut and preview', () => {
    for (const defaultPrevented of [false, true]) {
      for (const saveKey of [false, true]) {
        for (const findKey of [false, true]) {
          for (const preview of [false, true]) {
            const expected = defaultPrevented ? null : saveKey ? 'save' : preview && findKey ? 'find' : null
            const input = { defaultPrevented, saveKey, findKey, preview }
            expect(fileEditorShortcut(input), JSON.stringify(input)).toBe(expected)
          }
        }
      }
    }
  })
})
