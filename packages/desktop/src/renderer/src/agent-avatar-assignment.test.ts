import { describe, expect, it } from 'vitest'
import { assignAvatarIds, automaticAvatarPreview, automaticTeamAvatarPreview, avatarForProfile, avatarForTeam, preferredAvatarId, profileAvatarAssignments, teamAvatarAssignments, teamAvatarKey } from './agent-avatar-assignment'

describe('saved agent icon assignment', () => {
  it('assigns all 100 profiles a unique icon, including collisions in the id hash', () => {
    const profiles = Array.from({ length: 100 }, (_, i) => ({ id: `p-${i}`, createdAt: i }))
    expect(new Set(assignAvatarIds(profiles).values()).size).toBe(100)
    expect(assignAvatarIds([...profiles].reverse())).toEqual(assignAvatarIds(profiles))
  })
  it('reserves explicit choices before allocating old profiles', () => {
    const old = { id: 'old', createdAt: 0 }
    const chosen = preferredAvatarId(old.id)
    const current = { id: 'new', createdAt: 1, avatarId: chosen }
    const assigned = assignAvatarIds([old, current])
    expect(assigned.get(current.id)).toBe(chosen)
    expect(assigned.get(old.id)).not.toBe(chosen)
  })
  it('uses the same automatic preview as the saved record after resetting', () => {
    const profiles = {
      a: { id: 'a', createdAt: 0, avatarId: 42 },
      b: { id: 'b', createdAt: 1, avatarId: 10 }
    }
    expect(automaticAvatarPreview(profiles, 'a')).toBe(avatarForProfile({ ...profiles, a: { ...profiles.a, avatarId: null } }, 'a'))
  })
  it('remains valid if there are more profiles than icons', () => {
    const profiles = Array.from({ length: 105 }, (_, i) => ({ id: `p-${i}`, createdAt: i }))
    expect([...assignAvatarIds(profiles).values()].every((id) => id >= 1 && id <= 100)).toBe(true)
  })
  it('allocates independently in the agent and team artwork collections', () => {
    const profiles = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`agent-${i}`, { id: `agent-${i}`, createdAt: i }]))
    const teams = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`team-${i}`, { id: `team-${i}`, createdAt: i }]))
    expect(new Set(profileAvatarAssignments(profiles).values()).size).toBe(30)
    expect(new Set(teamAvatarAssignments(teams).values()).size).toBe(20)
  })
  it('prefers literal multi-member team motifs for the first 30 automatic team avatars', () => {
    const teams = Object.fromEntries(Array.from({ length: 31 }, (_, i) => ['team-' + i, { id: 'team-' + i, createdAt: i }]))
    const ids = [...teamAvatarAssignments(teams).values()]
    expect(new Set(ids).size).toBe(31)
    expect(new Set(ids.slice(0, 3))).toEqual(new Set([1, 2, 3]))
    expect(ids.slice(0, 30).every(id => (id - 1) % 10 < 3)).toBe(true)
    expect((ids[30]! - 1) % 10).toBeGreaterThanOrEqual(3)
  })
  it('keeps the namespaces independent even when a selected index matches', () => {
    const profiles = { same: { id: 'same', createdAt: 1, avatarId: 42 } }
    const teams = { same: { id: 'same', createdAt: 1, avatarId: 42 } }
    expect(avatarForProfile(profiles, 'same')).toBe(42)
    expect(avatarForTeam(teams, 'same')).toBe(42)
    expect(teamAvatarAssignments(teams).has(teamAvatarKey('same'))).toBe(true)
  })
  it('reserves a team selection and previews its reset as the saved badge', () => {
    const teams = { squad: { id: 'squad', createdAt: 0, avatarId: 42 }, other: { id: 'other', createdAt: 1 } }
    expect(avatarForTeam(teams, 'squad')).toBe(42)
    expect(avatarForTeam(teams, 'other')).not.toBe(42)
    expect(automaticTeamAvatarPreview(teams, 'squad')).toBe(avatarForTeam({ ...teams, squad: { ...teams.squad, avatarId: null } }, 'squad'))
  })
})
