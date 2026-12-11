import { describe, expect, it } from 'vitest'
import { AVATAR_COUNT, avatarAssetUri, avatarCategory, avatarName } from './agent-avatar-library'

describe('Curia avatar library', () => {
  it('contains ten sets of ten distinct locally embedded WebP entities with bilingual names', () => {
    expect(AVATAR_COUNT).toBe(100)
    const uris = new Set<string>()
    const zhNames = new Set<string>()
    const enNames = new Set<string>()
    const counts = new Map<number, number>()
    for (let id = 1; id <= AVATAR_COUNT; id++) {
      const uri = avatarAssetUri(id)
      const encoded = uri.match(/^data:image\/webp;base64,(.+)$/)?.[1]
      expect(encoded).toBeTruthy()
      const data = Buffer.from(encoded!, 'base64')
      expect(data.subarray(0, 4).toString()).toBe('RIFF')
      expect(data.subarray(8, 12).toString()).toBe('WEBP')
      expect(data.length).toBeGreaterThan(200)
      uris.add(uri)
      zhNames.add(avatarName(id, 'zh'))
      enNames.add(avatarName(id, 'en'))
      const category = avatarCategory(id)
      counts.set(category, (counts.get(category) ?? 0) + 1)
    }
    expect(uris.size).toBe(100)
    expect(zhNames.size).toBe(100)
    expect(enNames.size).toBe(100)
    expect([...counts.values()]).toEqual(Array(10).fill(10))
  })

  it('accepts only the stable catalogue indices', () => {
    for (const invalid of [0, 101, -1, NaN, 1.5, Infinity]) {
      expect(() => avatarAssetUri(invalid)).toThrow(RangeError)
      expect(() => avatarName(invalid, 'zh')).toThrow(RangeError)
    }
    expect(avatarAssetUri(53)).toBe(avatarAssetUri(53))
    expect(avatarName(1, 'en')).toBe('Microscope')
  })
})
