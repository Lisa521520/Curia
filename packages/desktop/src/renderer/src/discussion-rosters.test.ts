import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AgentProfile, Squad, type ChatCatalog, type Discussion, type ModelProvider } from '@antumi/protocol'
import { checkRosterRoute, deleteRoster, matchingRoster, readRosters, renameRoster, restoredRosters, rosterFromDiscussion, rosterFromSquad, saveRoster, type RosterMembers } from './discussion-rosters'

const values = new Map<string, string>()
const names = ['A', 'B']
const first = 'a0000000-0000-4000-8000-000000000001'
const second = 'a0000000-0000-4000-8000-000000000002'
const roster: RosterMembers = {
  members: [
    { agent: 'dsh', modelProvider: 'custom-af317f', model: '["antumi-custom-af317f","kimi-k3.1-pro"]', effort: 'high', name: names[0]!, role: '独立复核' },
    { agent: 'codex', model: 'gpt-6.2-sol', effort: 'medium', name: names[1]!, role: '汇总' }
  ],
  chair: 1
}
beforeEach(() => {
  values.clear()
  vi.stubGlobal('localStorage', { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value) })
  vi.stubGlobal('window', { dispatchEvent: () => true })
  // Isolate the renderer's fallback from the Node test host. Node 24 exposes
  // experimental navigator.locks, where a throwing callback can retain its lock.
  // The explicit Web Locks test below supplies a browser-semantics stub instead.
  vi.stubGlobal('navigator', {})
})
afterEach(() => vi.unstubAllGlobals())

describe('development teams as discussion rosters', () => {
  it('resolves current linked profile fields and keeps order and leader without copying development permissions', () => {
    const profile = AgentProfile.parse({ id: first, name: 'Linked', description: 'New linked review responsibility', agent: 'dsh', modelProvider: 'custom-af317f', model: 'kimi', effort: 'high', archivedAt: null, createdAt: 1, updatedAt: 1 })
    const squad = Squad.parse({
      id: second, name: 'Team', archivedAt: null, createdAt: 1, updatedAt: 1, leaderId: first,
      members: [
        { id: second, name: 'Developer', agent: 'codex', role: 'implement', model: 'gpt', capability: 'develop' },
        { id: first, profileId: first, name: 'Chair', agent: 'codex', role: 'review', capability: 'readOnly' }
      ]
    })
    expect(rosterFromSquad(squad, { [first]: profile })).toEqual({
      id: second, name: 'Team', chair: 1,
      members: [
        { agent: 'codex', model: 'gpt', name: 'Developer', role: 'implement' },
        { agent: 'dsh', modelProvider: 'custom-af317f', model: 'kimi', effort: 'high', name: 'Linked', role: 'New linked review responsibility' }
      ]
    })
    // A profile downgrade can leave a team with all read-only members; discussions are read-only
    // anyway and can still use its complete effective roster.
    const readOnlyTeam = { ...squad, members: squad.members.map((member) => ({ ...member, capability: 'readOnly' as const })) }
    expect(rosterFromSquad(readOnlyTeam, { [first]: profile })?.members).toHaveLength(2)
    expect(rosterFromSquad(squad, { [first]: { ...profile, name: 'Developer' } })).toBeNull()
    expect(rosterFromSquad(squad, {})).toBeNull()
    expect(rosterFromSquad({ ...squad, members: Array(6).fill(squad.members[0]) }, { [first]: profile })).toBeNull()
    expect(rosterFromSquad({ ...squad, archivedAt: 2 }, { [first]: profile })).toBeNull()
  })
  it('uses larger development teams intact as group discussions without a member limit', async () => {
    const members = Array.from({ length: 8 }, (_, i) => ({
      id: `a0000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
      name: `Member ${i + 1}`, agent: 'codex' as const,
      capability: i === 0 ? 'develop' as const : 'readOnly' as const
    }))
    const team = Squad.parse({
      id: second, name: 'Large team', archivedAt: null, createdAt: 1, updatedAt: 1, leaderId: members[1]!.id, members
    })
    const result = rosterFromSquad(team, {})
    expect(result?.chair).toBe(1)
    expect(result?.members.map((member) => member.name)).toEqual(members.map((member) => member.name))
    expect(team.members.map((member) => member.name)).toEqual(members.map((member) => member.name))
    expect(rosterFromSquad({ ...team, members: team.members.slice(0, 5) }, {})?.members).toHaveLength(5)
    await saveRoster(first, 'Large', result!)
    expect(readRosters()[0]?.members).toHaveLength(8)
  })
})

describe('saved discussion members', () => {
  it('retains exact member order, names, models, roles, effort and chair in local storage', async () => {
    await saveRoster(first, 'Review', roster)
    expect(readRosters()).toEqual([{ id: first, name: 'Review', ...roster }])
    expect(restoredRosters([...values.values()][0] ?? null)).toEqual(readRosters())
  })

  it('rejects duplicate names unless the same saved record is explicitly overwritten', async () => {
    await saveRoster(first, 'Review', roster)
    expect(matchingRoster(readRosters(), ' review ')?.id).toBe(first)
    await expect(saveRoster(second, 'Review', roster)).rejects.toThrow()
    await expect(saveRoster(second, 'Review', roster, true)).rejects.toThrow()
    const edited = { ...roster, chair: 0 }
    await saveRoster(first, 'Review', edited, true)
    expect(readRosters()).toEqual([{ id: first, name: 'Review', ...edited }])
    await saveRoster(second, 'Other', roster)
    await deleteRoster(second)
    expect(readRosters().map((item) => item.id)).toEqual([first])
  })

  it('renames the selected template without changing its roster or duplicating it', async () => {
    await saveRoster(first, 'Review', roster)
    await saveRoster(second, 'Other', roster)
    await expect(renameRoster(first, 'Other')).rejects.toThrow()
    await renameRoster(first, 'New name')
    expect(readRosters()).toEqual([{ id: first, name: 'New name', ...roster }, { id: second, name: 'Other', ...roster }])
  })

  it('uses the same exclusive lock for concurrent saves and deletes, releasing it after rejection', async () => {
    let tail = Promise.resolve()
    let requested: string[] = []
    vi.stubGlobal('navigator', { locks: { request: (key: string, run: () => void) => {
      requested.push(key)
      const result = tail.then(run)
      tail = result.catch(() => {})
      return result
    } } })
    await Promise.all([saveRoster(first, 'First', roster), saveRoster(second, 'Second', roster)])
    expect(readRosters().map((item) => item.id)).toEqual([first, second])
    await expect(renameRoster(first, 'Second')).rejects.toThrow('duplicate roster')
    expect(readRosters().map((item) => item.id)).toEqual([first, second])
    await Promise.all([deleteRoster(first), saveRoster(second, 'Second', { ...roster, chair: 0 }, true)])
    expect(readRosters()).toEqual([{ id: second, name: 'Second', ...roster, chair: 0 }])
    expect(requested).toEqual(Array(5).fill('antumi.discussion-rosters'))
  })

  it('ignores malformed records without losing a valid roster', () => {
    const valid = { id: first, name: 'Review', ...roster }
    expect(restoredRosters(JSON.stringify([{ ...valid, chair: 7 }, { ...valid, members: [roster.members[1], roster.members[1]] }, valid]))).toEqual([valid])
  })

  it('copies only active discussion members and chair, without history or projects', () => {
    const members = roster.members.map((member, index) => ({ ...member, id: String(index), conversationId: 'private', status: 'idle', model: member.model ?? null, effort: member.effort ?? null })) as Discussion['members']
    const group = { members, chairId: '1', topic: 'secret', projectPaths: ['project'], formerMembers: [members[0]] }
    expect(rosterFromDiscussion(group)).toEqual(roster)
  })

  it('blocks unavailable providers, explicit models, efforts and disabled runners', () => {
    const provider = { id: 'custom-af317f', hasKey: true, agents: ['dsh'], openai: { chatUrl: 'https://example.invalid/' } } as unknown as ModelProvider
    const catalog: ChatCatalog = { models: [{ id: '["antumi-custom-af317f","kimi-k3.1-pro"]', label: 'Kimi', description: null, efforts: ['high'], isDefault: true }] }
    const member = roster.members[0]!
    expect(checkRosterRoute(member, ['dsh'], [provider], true, catalog)).toBeNull()
    expect(checkRosterRoute(member, ['codex'], [provider], true, catalog)).toBe('agent')
    expect(checkRosterRoute(member, ['dsh'], [], true, catalog)).toBe('provider')
    expect(checkRosterRoute(member, ['dsh'], [provider], false, catalog)).toBe('provider')
    expect(checkRosterRoute({ ...member, model: 'deleted' }, ['dsh'], [provider], true, catalog)).toBe('model')
    expect(checkRosterRoute({ ...member, effort: 'deleted' }, ['dsh'], [provider], true, catalog)).toBe('effort')
    expect(checkRosterRoute(member, ['dsh'], [provider], true, undefined)).toBe('catalog')
    // A runner intentionally left at its default does not need a published model catalog.
    const implicit = { agent: 'codex' as const }
    expect(checkRosterRoute(implicit, ['codex'], [], true, null)).toBeNull()
    expect(checkRosterRoute(implicit, ['codex'], [], true, { models: [] })).toBeNull()
    expect(checkRosterRoute({ ...implicit, effort: 'high' }, ['codex'], [], true, null)).toBe('model')
  })
})
