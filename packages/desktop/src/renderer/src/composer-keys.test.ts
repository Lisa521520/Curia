import { describe, expect, it } from 'vitest'
import { isComposingKey } from './composer-keys'

describe('input-method composition guard', () => {
  it('treats either the composing flag or the legacy 229 key code as the input method’s key', () => {
    expect(isComposingKey({ isComposing: true })).toBe(true)
    expect(isComposingKey({ isComposing: true, keyCode: 13 })).toBe(true)
    expect(isComposingKey({ keyCode: 229 })).toBe(true)
    expect(isComposingKey({ isComposing: false, keyCode: 229 })).toBe(true)
    expect(isComposingKey({ isComposing: false, keyCode: 13 })).toBe(false)
    expect(isComposingKey({})).toBe(false)
  })
})
