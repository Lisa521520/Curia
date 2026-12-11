import { describe, expect, it } from 'vitest'
import { TEAM_AVATAR_COUNT, teamAvatarAssetUri, teamAvatarCategory, teamAvatarName } from './team-avatar-library'

describe('Curia team avatar library', () => {
  it('embeds a distinct local Fluent Color team avatar and bilingual identity for each of the 100 choices', () => {
    expect(TEAM_AVATAR_COUNT).toBe(100)
    const uris = new Set<string>()
    const names = { zh: new Set<string>(), en: new Set<string>() }
    const categories = new Map<number, number>()
    for (let id = 1; id <= TEAM_AVATAR_COUNT; id++) {
      const uri = teamAvatarAssetUri(id)
      const encoded = uri.match(/^data:image\/webp;base64,(.+)$/)?.[1]
      expect(encoded).toBeTruthy()
      const bytes = Buffer.from(encoded!, 'base64')
      expect(bytes.subarray(0, 4).toString()).toBe('RIFF')
      expect(bytes.subarray(8, 12).toString()).toBe('WEBP')
      expect(bytes.length).toBeGreaterThan(200)
      uris.add(uri)
      for (const locale of ['zh', 'en'] as const) {
        const name = teamAvatarName(id, locale)
        expect(name).toMatch(locale === 'zh' ? /团队$/ : / team$/)
        names[locale].add(name)
      }
      const group = teamAvatarCategory(id)
      categories.set(group, (categories.get(group) ?? 0) + 1)
    }
    expect(uris.size).toBe(100)
    expect(names.zh.size).toBe(100)
    expect(names.en.size).toBe(100)
    expect([...categories.values()]).toEqual(Array(10).fill(10))
  })

  it('rejects invalid catalogue IDs and resolves stable valid IDs', () => {
    for (const id of [0, 101, -1, NaN, Infinity, 1.5]) {
      expect(() => teamAvatarAssetUri(id)).toThrow(RangeError)
      expect(() => teamAvatarName(id, 'zh')).toThrow(RangeError)
    }
    expect(teamAvatarAssetUri(53)).toBe(teamAvatarAssetUri(53))
    expect(teamAvatarName(1, 'en')).toBe('Original people team')
  })
})
