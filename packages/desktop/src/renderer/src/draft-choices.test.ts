// Modified for Curia; see MODIFICATIONS.md.
import { describe, expect, it } from 'vitest'
import { draftModeKey, rememberedPick } from './draft-choices'

const models = [{ id: 'opus', efforts: ['high', 'max'] }, { id: 'sonnet', efforts: [] }]

describe('rememberedPick', () => {
  it('starts on the model and effort picked last', () => {
    expect(rememberedPick({ model: 'opus', effort: 'max' }, models)).toEqual({ model: 'opus', effort: 'max' })
  })

  it('drops what the catalog no longer has', () => {
    expect(rememberedPick({ model: 'sonnet', effort: 'max' }, models)).toEqual({ model: 'sonnet' })
    expect(rememberedPick({ model: 'haiku', effort: 'high' }, models)).toEqual({})
  })

  it('waits for the catalog', () => {
    expect(rememberedPick({ model: 'opus' }, undefined)).toEqual({})
    expect(rememberedPick(undefined, models)).toEqual({})
  })
})


describe('draftModeKey', () => {
  it('keeps explicit choices in the current draft separate by runner and provider', () => {
    expect(draftModeKey('codex', null)).toBe(draftModeKey('codex', undefined))
    expect(new Set([
      draftModeKey('codex', null), draftModeKey('codex', 'provider-a'),
      draftModeKey('dsh', 'provider-a'), draftModeKey('dsh', 'provider-b')
    ]).size).toBe(4)
  })
})
