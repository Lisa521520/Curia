import type { Squad } from '@antumi/protocol'

// What the editor changes. A draft also remembers the server snapshot and revision it started
// from, so an external edit can never be silently replaced by stale local values.
export type SquadEditFields = Pick<Squad, 'name' | 'description' | 'instructions' | 'members' | 'leaderId' | 'avatarId'>
export type SquadEditDraft = SquadEditFields & { base: SquadEditFields; baseUpdatedAt: number }
export type SquadDraftSync = 'current' | 'adopt-server' | 'conflict'

const squadDrafts = new Map<string, SquadEditDraft>()

export function squadEditFields(squad: SquadEditFields): SquadEditFields {
  return {
    name: squad.name,
    description: squad.description,
    instructions: squad.instructions,
    members: squad.members,
    leaderId: squad.leaderId,
    avatarId: squad.avatarId
  }
}

export function emptySquadEditFields(): SquadEditFields {
  return { name: '', description: '', instructions: '', members: [], leaderId: '', avatarId: undefined }
}

function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || a === null || typeof b !== 'object' || b === null) return false
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((value, index) => sameValue(value, b[index]))
  }
  const left = Object.entries(a).filter(([, value]) => value !== undefined)
  const right = new Map(Object.entries(b).filter(([, value]) => value !== undefined))
  return left.length === right.size && left.every(([key, value]) => right.has(key) && sameValue(value, right.get(key)))
}

export function sameSquadEditFields(a: SquadEditFields, b: SquadEditFields): boolean {
  return sameValue(a, b)
}

// A draft only belongs to the revision it started from. Returning after an external edit drops it
// instead of reopening stale values under the newer revision.
export function readSquadDraft(key: string, updatedAt: number): SquadEditDraft | undefined {
  const draft = squadDrafts.get(key)
  if (!draft) return undefined
  if (draft.baseUpdatedAt !== updatedAt) {
    squadDrafts.delete(key)
    return undefined
  }
  return draft
}

// The editor's autosave path. It never records local values under a revision they did not start
// from, and never moves an existing draft to another base: adopting server values clears the old
// draft first (adoptSquadFields), and a dirty draft stays at its old base for conflict handling.
export function recordSquadDraft(key: string, draft: SquadEditDraft, serverUpdatedAt: number): boolean {
  if (draft.baseUpdatedAt !== serverUpdatedAt) return false
  const existing = squadDrafts.get(key)
  if (existing && existing.baseUpdatedAt !== draft.baseUpdatedAt) return false
  squadDrafts.set(key, draft)
  return true
}

export function clearSquadDraft(key: string): void {
  squadDrafts.delete(key)
}

// A failed save keeps the draft so the same edit can be retried; a confirmed save clears it.
export function finishSquadSave(key: string, saved: boolean): void {
  if (saved) clearSquadDraft(key)
}

// The single decision on a server revision change: no local edits adopt the server values; local
// edits report a conflict and leave them at the old base for an explicit reload or discard.
export function squadDraftSync(squad: Pick<Squad, 'updatedAt'> | null, baseUpdatedAt: number, dirty: boolean): SquadDraftSync {
  if (!squad || squad.updatedAt === baseUpdatedAt) return 'current'
  return dirty ? 'conflict' : 'adopt-server'
}

// Replaces the editor's base with server values only after discarding the old draft.
export function adoptSquadFields(key: string, squad: SquadEditFields): SquadEditFields {
  clearSquadDraft(key)
  return squadEditFields(squad)
}
