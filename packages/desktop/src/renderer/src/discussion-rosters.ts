import { DiscussionMemberFields, MIN_DISCUSSION_MEMBERS, type AgentKind, type AgentProfile, type Squad, type ChatCatalog, type Discussion, type DiscussionMemberFields as Member, type ModelProvider } from '@antumi/protocol'
import { useEffect, useState } from 'react'
import { z } from 'zod'
import { providerFor } from './model-provider-choice'
import { resolveSquadRoster, squadProfileIssues } from './squads'

const STORAGE_KEY = 'antumi.discussion-rosters'
const CHANGED = 'antumi-discussion-rosters-changed'
const Roster = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1).max(60),
  members: z.array(DiscussionMemberFields).min(MIN_DISCUSSION_MEMBERS),
  chair: z.number().int().nonnegative()
}).refine((roster) => roster.chair < roster.members.length && new Set(roster.members.map((member) => member.name)).size === roster.members.length)
export type DiscussionRoster = z.infer<typeof Roster>
export type RosterMembers = Pick<DiscussionRoster, 'members' | 'chair'>

export function restoredRosters(text: string | null): DiscussionRoster[] {
  try {
    const records: unknown = JSON.parse(text ?? '[]')
    if (!Array.isArray(records)) return []
    return records.flatMap((record) => {
      const result = Roster.safeParse(record)
      return result.success ? [result.data] : []
    })
  } catch {
    return []
  }
}

export function readRosters(): DiscussionRoster[] {
  try { return restoredRosters(localStorage.getItem(STORAGE_KEY)) }
  catch { return [] }
}

export function useRosters(): DiscussionRoster[] {
  const [rosters, setRosters] = useState(readRosters)
  useEffect(() => {
    const update = () => setRosters(readRosters())
    const fromStorage = (event: StorageEvent) => { if (event.key === STORAGE_KEY) update() }
    window.addEventListener(CHANGED, update)
    window.addEventListener('storage', fromStorage)
    update()
    return () => {
      window.removeEventListener(CHANGED, update)
      window.removeEventListener('storage', fromStorage)
    }
  }, [])
  return rosters
}

export function matchingRoster(rosters: readonly DiscussionRoster[], name: string): DiscussionRoster | undefined {
  return rosters.find((roster) => roster.name.toLocaleLowerCase() === name.trim().toLocaleLowerCase())
}

// Renderer windows share one storage key. Chromium's lock serializes the read–modify–write
// across those windows, so saving a new roster cannot overwrite another window's save or delete.
async function updateRosters(change: (current: DiscussionRoster[]) => DiscussionRoster[]): Promise<void> {
  const update = () => {
    const current = restoredRosters(localStorage.getItem(STORAGE_KEY))
    localStorage.setItem(STORAGE_KEY, JSON.stringify(change(current)))
    window.dispatchEvent(new Event(CHANGED))
  }
  if (typeof navigator !== 'undefined' && navigator.locks) await navigator.locks.request(STORAGE_KEY, update)
  else update()
}

export async function saveRoster(id: string, name: string, roster: RosterMembers, overwrite = false): Promise<void> {
  const next = Roster.parse({ id, name, members: roster.members, chair: roster.chair })
  await updateRosters((rosters) => {
    const duplicate = matchingRoster(rosters, next.name)
    if (duplicate && (!overwrite || duplicate.id !== id)) throw new Error('duplicate roster')
    return duplicate ? rosters.map((item) => item.id === duplicate.id ? next : item) : [...rosters, next]
  })
}

// Renaming a template leaves its member configuration untouched.
export async function renameRoster(id: string, name: string): Promise<void> {
  await updateRosters((rosters) => {
    const current = rosters.find((item) => item.id === id)
    if (!current) throw new Error('missing roster')
    const next = Roster.parse({ ...current, name })
    const duplicate = matchingRoster(rosters, next.name)
    if (duplicate && duplicate.id !== id) throw new Error('duplicate roster')
    return rosters.map((item) => item.id === id ? next : item)
  })
}

export async function deleteRoster(id: string): Promise<void> {
  await updateRosters((rosters) => rosters.filter((item) => item.id !== id))
}

// A saved development team is a source of member settings, never a discussion record.
export function rosterFromSquad(squad: Squad, profiles: Readonly<Record<string, AgentProfile>>): DiscussionRoster | null {
  const members = resolveSquadRoster(squad, profiles)
  if (squad.archivedAt !== null || squadProfileIssues(squad, profiles).length > 0) return null
  const chair = members.findIndex((member) => member.id === squad.leaderId)
  if (members.length < MIN_DISCUSSION_MEMBERS || chair < 0 || new Set(members.map((member) => member.name.trim().toLowerCase())).size !== members.length) return null
  const fields = members.map(({ agent, model, effort, modelProvider, name, role }) => ({
    agent, ...(modelProvider ? { modelProvider } : {}), ...(model ? { model } : {}),
    ...(effort ? { effort } : {}), name, role
  }))
  return { id: squad.id, name: squad.name, members: fields, chair }
}

export function rosterFromDiscussion(discussion: Pick<Discussion, 'members' | 'chairId'>): RosterMembers {
  return {
    members: discussion.members.map(({ agent, model, effort, modelProvider, name, role }) => ({
      agent, ...(modelProvider ? { modelProvider } : {}), ...(model ? { model } : {}),
      ...(effort ? { effort } : {}), name, role
    })),
    chair: discussion.members.findIndex((member) => member.id === discussion.chairId)
  }
}

// Keep the actual selected team, not just a provider or a similarly named roster. Historical
// chats without provenance may reuse it only when the complete roster has a unique match.
export function discussionSquad(
  discussion: Pick<Discussion, 'sourceSquadId' | 'members' | 'chairId' | 'formerMembers'>,
  squads: Readonly<Record<string, Squad>>,
  profiles: Readonly<Record<string, AgentProfile>>
): Squad | null {
  if (discussion.formerMembers.length) return null
  const from = rosterFromDiscussion(discussion)
  const matches = (squad: Squad) => {
    const roster = rosterFromSquad(squad, profiles)
    if (!roster || roster.chair !== from.chair || roster.members.length !== from.members.length) return false
    return roster.members.every((member, index) => {
      const other = from.members[index]
      return other && member.name === other.name && member.role === other.role
        && member.agent === other.agent && member.modelProvider === other.modelProvider
        && member.model === other.model && member.effort === other.effort
    })
  }
  if (discussion.sourceSquadId) {
    const source = squads[discussion.sourceSquadId]
    return source && matches(source) ? source : null
  }
  const candidates = Object.values(squads).filter(matches)
  return candidates.length === 1 ? candidates[0]! : null
}

export type RouteIssue = 'agent' | 'provider' | 'model' | 'effort' | 'catalog' | null

export function checkRosterRoute(member: Pick<Member, 'agent' | 'modelProvider' | 'model' | 'effort'>, installed: readonly AgentKind[], providers: readonly ModelProvider[], providersSupported: boolean, catalog: ChatCatalog | null | undefined): RouteIssue {
  if (!installed.includes(member.agent)) return 'agent'
  if (member.modelProvider && (!providersSupported || !providerFor(providers, member.modelProvider, member.agent))) return 'provider'
  // An explicitly requested default is valid even for CLIs which do not list models.
  if (!member.model && !member.effort) return null
  if (catalog === undefined) return 'catalog'
  const model = catalog?.models.find((item) => member.model ? item.id === member.model : item.isDefault)
  if (!model) return 'model'
  if (member.effort && !model.efforts.includes(member.effort)) return 'effort'
  return null
}
