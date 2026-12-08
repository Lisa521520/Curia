import { describe, expect, it } from 'vitest'
import { Squad, type DelegationTarget, type SquadCallTarget } from '@antumi/protocol'
import { planningTeamAvailable } from './team-planning-mentions'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const squad = Squad.parse({ id: id(1), name: 'Team', leaderId: id(2), members: [
  { id: id(2), name: 'Leader', agent: 'codex', capability: 'develop' },
  { id: id(3), name: 'Reviewer', agent: 'dsh', capability: 'readOnly' }
], createdAt: 1, updatedAt: 1, archivedAt: null })
const team: SquadCallTarget = { squad, reason: 'development blocked', permissionMode: null, quotas: [] }
const member: DelegationTarget = {
  profileId: null, name: 'Team/Reviewer', description: '', agent: 'dsh', capability: 'readOnly', readOnly: true,
  teamMember: { squadId: squad.id, memberId: id(3), teamName: squad.name, memberName: 'Reviewer', role: '' },
  quota: { state: 'provider', window: null, stale: false }, modelProvider: 'custom-example'
}
describe('read-only team mention', () => {
  it('permits a saved team reference without altering the development target', () => {
    expect(planningTeamAvailable(team, [member], true, false, true, [])).toBe(true)
    expect(team.permissionMode).toBeNull()
    expect(team.reason).toBe('development blocked')
  })
  it('will not infer availability from an unrelated member or a profile-bound caller', () => {
    expect(planningTeamAvailable(team, [{...member, teamMember: { ...member.teamMember!, squadId: id(4) }}], true, false, true, [])).toBe(false)
    expect(planningTeamAvailable(team, [member], true, true, true, [])).toBe(false)
    expect(planningTeamAvailable(team, [member], true, false, false, [])).toBe(false)
  })
  it('rejects exhausted, disabled or incompatible members', () => {
    expect(planningTeamAvailable(team, [{...member, quota: { ...member.quota, state: 'exhausted' }}], true, false, true, [])).toBe(false)
    expect(planningTeamAvailable(team, [{...member, readOnly: false}], true, false, true, [])).toBe(false)
    expect(planningTeamAvailable(team, [member], true, false, true, ['dsh'])).toBe(false)
    expect(planningTeamAvailable(team, [member], false, false, true, [])).toBe(false)
  })
})
