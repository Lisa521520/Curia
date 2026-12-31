// Modified for Curia; see MODIFICATIONS.md.
import { useEffect } from 'react'
import { RpcError, agentSupportsReadOnly, forChannels, resolveLinkedSquadMember, type AgentKind, type ChatPermissionMode, type AgentProfile, type RpcConnection, type RpcParams, type Squad, type SquadFields, type SquadMember, type SquadReadOnlyIssue, type SquadRun } from '@antumi/protocol'
import { rpcErrorMessage, selectSquad, useCore } from './core-store'
import { setPreference, usePreferences } from './preferences'
import { replaySummaryChanges } from './attention-summaries'
import { t } from './i18n'
import { agentLabel } from './labels'

// Resolve the current profile for a linked member; independent slots and historical runs stay unchanged.
export function resolveSquadMembers(members: readonly SquadMember[], profiles: Readonly<Record<string, AgentProfile>>): SquadMember[] {
  return members.map((member) => {
    const profile = member.profileId ? profiles[member.profileId] : undefined
    if (!profile || profile.archivedAt !== null || forChannels(profile)) return member
    return resolveLinkedSquadMember(member, profile)
  })
}

export function resolveSquadRoster(squad: Pick<Squad, 'members' | 'leaderId'>, profiles: Readonly<Record<string, AgentProfile>>): SquadMember[] {
  return resolveSquadMembers(squad.members, profiles)
}

// The linked profile must still be available to use in a team.
export type SquadProfileIssue = { memberId: string; memberName: string; reason: 'missing' | 'archived' | 'channels' }

export function squadProfileIssues(squad: Pick<Squad, 'members'>, profiles: Readonly<Record<string, AgentProfile>>): SquadProfileIssue[] {
  return squad.members.flatMap((member) => {
    if (!member.profileId) return []
    const profile = profiles[member.profileId]
    const reason = !profile ? 'missing' : profile.archivedAt !== null ? 'archived' : forChannels(profile) ? 'channels' : null
    return reason ? [{ memberId: member.id, memberName: member.name, reason }] : []
  })
}

export function squadProfileIssueText(issue: SquadProfileIssue): string {
  const key = { missing: 'Squads.profileMissing', archived: 'Squads.profileArchived', channels: 'Squads.profileChannelOnly' } as const
  return t(key[issue.reason], { name: issue.memberName })
}

// Profile edits can make a valid saved roster violate the team-level constraints. Check the
// effective roster before launching or saving, rather than silently accepting stale seat fields.
export function squadRosterIssueText(squad: Pick<Squad, 'members' | 'leaderId'>): string | null {
  const { members, leaderId } = squad
  if (!members.some((member) => member.id === leaderId)) return t('squad.leaderReadOnly')
  if (members.length < 2) return t('Squads.checkSquadConfiguration')
  if (!members.some((member) => member.capability === 'develop')) return t('squad.developerRequired')
  if (new Set(members.map((member) => member.id)).size !== members.length ||
      new Set(members.map((member) => member.name.trim().toLowerCase())).size !== members.length) return t('squad.memberDuplicate')
  return null
}

// Generated names must not collide after a seat is removed or renamed.
export function nextSquadMemberName(members: readonly Pick<SquadMember, 'name'>[]): string {
  const used = new Set(members.map((member) => member.name.trim().toLowerCase()))
  for (let n = members.length + 1; ; n++) {
    const name = t('Squads.member', { value1: n })
    if (!used.has(name.toLowerCase())) return name
  }
}

export function defaultSquadMembers(installed: readonly AgentKind[], providerFor: (agent: AgentKind) => string | null, labels: {
  leader: string; leaderRole: string; developer: string; developerRole: string; reviewer: string; reviewerRole: string
}, createId: () => string = () => crypto.randomUUID()): SquadMember[] {
  const [leader = 'claude', reviewer = leader] = installed.filter(agentSupportsReadOnly)
  const developer = installed[0] ?? 'claude'
  return [
    { id: createId(), name: labels.leader, agent: leader, modelProvider: providerFor(leader), model: null, effort: null, role: labels.leaderRole, capability: 'readOnly' },
    { id: createId(), name: labels.developer, agent: developer, modelProvider: providerFor(developer), model: null, effort: null, role: labels.developerRole, capability: 'develop' },
    { id: createId(), name: labels.reviewer, agent: reviewer, modelProvider: providerFor(reviewer), model: null, effort: null, role: labels.reviewerRole, capability: 'readOnly' }
  ]
}

export function defaultAddedMember(installed: readonly AgentKind[], providerFor: (agent: AgentKind) => string | null, name: string, createId: () => string = () => crypto.randomUUID()): SquadMember {
  const reader = installed.find(agentSupportsReadOnly)
  const agent = reader ?? installed[0] ?? 'claude'
  return { id: createId(), name, agent, modelProvider: providerFor(agent), model: null, effort: null, role: '', capability: reader ? 'readOnly' : 'develop' }
}

export function squadModeLabel(mode: ChatPermissionMode): string {
  return mode === 'ask' ? t('ChatPlan.askEachTime') : mode === 'acceptEdits' ? t('ChatPlan.acceptEditsAutomatically') : mode === 'bypass' ? t('ChatPlan.allowEverything') : t('SquadLaunchDialog.automatic')
}

// Tracks explicit per-squad permission writes (including same-value writes) so a slow launch
// response cannot overwrite a newer choice switched from the live run panel during setup.
const squadModeWrites = new Map<string, number>()

export function squadModeVersion(squadId: string): number {
  return squadModeWrites.get(squadId) ?? 0
}

export function rememberSquadMode(squadId: string, mode: ChatPermissionMode): void {
  squadModeWrites.set(squadId, squadModeVersion(squadId) + 1)
  setPreference('squadModes', { ...usePreferences.getState().squadModes, [squadId]: mode })
}

// A squad that started shows its run beside the task's chat, if the user is still there; an open
// tool panel (terminal, browser…) is left in place, as the user may be watching setup in it.
export function showSquadRun(taskId: string): void {
  const state = useCore.getState()
  if (state.section !== 'tasks' || state.selectedId !== taskId || state.view !== 'chat') return
  const toolOpen = state.browserPanelOpen || state.terminalPanelOpen || state.portsPanelOpen || state.filesPanelOpen || state.gitPanelOpen
  useCore.setState({ taskInspectorTab: 'squad', ...(toolOpen ? {} : { inspectorOpen: true }) })
}

export function squadReadOnlyIssueText(issue: SquadReadOnlyIssue): string {
  return t(issue.leader ? 'SquadLaunchDialog.leaderReadOnlyUnsupported' : 'SquadLaunchDialog.memberReadOnlyUnsupported', {
    name: issue.memberName, agent: agentLabel(issue.agent)
  })
}

export type SquadSaveOutcome =
  | { status: 'saved'; squad: Squad }
  | { status: 'conflict'; latest: Squad | null }
  | { status: 'failed' }

// A save carries the revision it started from only when core can enforce it. An older core gets the
// same request as before and keeps saving; the editor still watches updatedAt locally.
export function squadUpdateParams(fields: SquadFields, id: string, baseUpdatedAt: number | undefined, revisions: boolean): RpcParams<'squads.update'> {
  return { id, ...fields, ...(revisions && baseUpdatedAt !== undefined ? { baseUpdatedAt } : {}) }
}

// Fetches the saved teams after a revision was refused, so an editor whose save lost the race can
// show the conflict and reload the newer copy. A failed fetch leaves the conflict blocking the save.
async function latestSquad(rpc: RpcConnection, id: string): Promise<Squad | null> {
  try {
    const list = await rpc.call('squads.list', {})
    useCore.setState((state) => ({ squads: { ...state.squads, ...Object.fromEntries(list.map((squad) => [squad.id, squad])) } }))
    return list.find((squad) => squad.id === id) ?? null
  } catch {
    return null
  }
}

export async function saveSquad(fields: SquadFields, id?: string, baseUpdatedAt?: number): Promise<SquadSaveOutcome> {
  const rpc = useCore.getState().rpc
  if (!rpc) {
    useCore.setState({ error: t('coreStore.notConnectedToAntumiCore') })
    return { status: 'failed' }
  }
  let squad: Squad
  try {
    squad = id
      ? await rpc.call('squads.update', squadUpdateParams(fields, id, baseUpdatedAt, rpc.features.includes('squad-revisions')))
      : await rpc.call('squads.create', fields)
  } catch (error) {
    // A newer revision from another writer is a conflict to reload, not a failed save to report.
    if (id && error instanceof RpcError && error.reason === 'squad-changed') return { status: 'conflict', latest: await latestSquad(rpc, id) }
    useCore.setState({ error: rpcErrorMessage(error) })
    return { status: 'failed' }
  }
  useCore.setState((state) => ({ squads: { ...state.squads, [squad.id]: squad } }))
  selectSquad(squad.id)
  return { status: 'saved', squad }
}

export function useSquadRuns(taskId: string): SquadRun[] {
  const rpc = useCore((state) => state.rpc)
  const runs = useCore((state) => state.squadRuns)
  useEffect(() => {
    if (!rpc?.features.includes('squads')) return
    let current = true
    const changes = new Map<string, SquadRun | null>()
    const off = rpc.on('squads.runChanged', ({ run }) => { if (run.taskId === taskId) changes.set(run.id, run) })
    void rpc.call('squads.runs', { id: taskId }).then((list) => {
      if (!current) return
      useCore.setState((state) => ({ squadRuns: { ...state.squadRuns, ...replaySummaryChanges(list, changes) } }))
    }, (error: unknown) => {
      if (current) useCore.setState({ error: error instanceof Error ? error.message : String(error) })
    }).finally(off)
    return () => { current = false; off() }
  }, [rpc, taskId])
  return Object.values(runs).filter((run) => run.taskId === taskId).sort((a, b) => b.createdAt - a.createdAt)
}
