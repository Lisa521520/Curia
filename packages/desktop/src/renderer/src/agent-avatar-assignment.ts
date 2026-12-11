// The library has a finite set of actual motifs. Reserve explicit selections first, then assign
// old profiles a stable unused one in creation order rather than generating nearly identical faces.
import { AVATAR_COUNT } from './agent-avatar-library'

export const AVATAR_LIMIT = AVATAR_COUNT

export type AvatarProfile = {
  id: string
  createdAt: number
  avatarId?: number | null
}

export function isAvatarId(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= AVATAR_LIMIT
}

export function preferredAvatarId(id: string): number {
  let hash = 2166136261
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619)
  return (hash >>> 0) % AVATAR_LIMIT + 1
}

function preferredOrder(id: string): number[] {
  const preferred = preferredAvatarId(id)
  return Array.from({ length: AVATAR_LIMIT }, (_, offset) => (preferred - 1 + offset) % AVATAR_LIMIT + 1)
}

// Prefer literal group/community/collaboration figures for automatic team identities;
// administrative and recruitment motifs are still available manually or when those are occupied.
function teamPreferredOrder(id: string): number[] {
  const pool = Array.from({ length: AVATAR_LIMIT }, (_, i) => i + 1)
  const originals = pool.filter(n => n <= 3)
  const primary = pool.filter(n => n > 10 && (n - 1) % 10 < 3)
  const secondary = pool.filter(n => (n - 1) % 10 >= 3)
  const seed = preferredAvatarId(id) - 1
  const rotate = (items: number[]) => [...items.slice(seed % items.length), ...items.slice(0, seed % items.length)]
  return [...rotate(originals), ...rotate(primary), ...rotate(secondary)]
}

export function assignAvatarIds(profiles: readonly AvatarProfile[], order = preferredOrder): ReadonlyMap<string, number> {
  const assigned = new Map<string, number>()
  const used = new Set<number>()
  for (const profile of profiles) {
    if (isAvatarId(profile.avatarId)) {
      assigned.set(profile.id, profile.avatarId)
      used.add(profile.avatarId)
    }
  }
  const automatic = profiles.filter((profile) => !assigned.has(profile.id))
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))
  for (const profile of automatic) {
    const candidates = order(profile.id)
    // Once every icon is occupied, fall back to the preferred icon rather than failing to render.
    const index = candidates.find(candidate => !used.has(candidate)) ?? candidates[0]!
    assigned.set(profile.id, index)
    used.add(index)
  }
  return assigned
}

type AvatarRecords = Readonly<Record<string, AvatarProfile>>

export function teamAvatarKey(id: string): string {
  return `team:${id}`
}
function teamRecords(teams: AvatarRecords): AvatarProfile[] {
  return Object.values(teams).map(team => ({ ...team, id: teamAvatarKey(team.id) }))
}

// Individual images and team badges are separate artwork collections. Each reserves its own
// explicit choices, so automatic allocation does not reshuffle the other collection.
const profileCache = new WeakMap<AvatarRecords, ReadonlyMap<string, number>>()
const teamCache = new WeakMap<AvatarRecords, ReadonlyMap<string, number>>()

export function profileAvatarAssignments(profiles: AvatarRecords): ReadonlyMap<string, number> {
  const cached = profileCache.get(profiles)
  if (cached) return cached
  const assigned = assignAvatarIds(Object.values(profiles))
  profileCache.set(profiles, assigned)
  return assigned
}
export function teamAvatarAssignments(teams: AvatarRecords): ReadonlyMap<string, number> {
  const cached = teamCache.get(teams)
  if (cached) return cached
  const assigned = assignAvatarIds(teamRecords(teams), teamPreferredOrder)
  teamCache.set(teams, assigned)
  return assigned
}

export function avatarForProfile(profiles: AvatarRecords, id: string): number {
  return profileAvatarAssignments(profiles).get(id) ?? preferredAvatarId(id)
}

export function avatarForTeam(teams: AvatarRecords, id: string): number {
  const key = teamAvatarKey(id)
  return teamAvatarAssignments(teams).get(key) ?? teamPreferredOrder(key)[0]!
}

// New records receive their permanent ID on save. A draft uses a stable preview seed until then.
export function automaticAvatarPreview(profiles: AvatarRecords, id: string): number {
  const current = profiles[id]
  if (current && !isAvatarId(current.avatarId)) return avatarForProfile(profiles, id)
  return assignAvatarIds([...Object.values(profiles).filter(profile => profile.id !== id),
    { id, createdAt: current?.createdAt ?? Number.MAX_SAFE_INTEGER, avatarId: null }]).get(id) ?? preferredAvatarId(id)
}

export function automaticTeamAvatarPreview(teams: AvatarRecords, id: string): number {
  const current = teams[id]
  if (current && !isAvatarId(current.avatarId)) return avatarForTeam(teams, id)
  const key = teamAvatarKey(id)
  return assignAvatarIds([...teamRecords(teams).filter(team => team.id !== key),
    { id: key, createdAt: current?.createdAt ?? Number.MAX_SAFE_INTEGER, avatarId: null }], teamPreferredOrder).get(key) ?? teamPreferredOrder(key)[0]!
}
