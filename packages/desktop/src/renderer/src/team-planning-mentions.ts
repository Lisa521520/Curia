import type { AgentKind, DelegationTarget, SquadCallTarget } from '@antumi/protocol'

// The development-team RPC stays unavailable in plan/read-only mode. A free conversation can
// instead consult its saved members through the existing, server-enforced read-only agent calls.
export function planningTeamAvailable(
  target: SquadCallTarget,
  members: readonly DelegationTarget[],
  readOnly: boolean,
  profileBound: boolean,
  teamMembersSupported: boolean,
  disabled: readonly AgentKind[]
): boolean {
  return readOnly && !profileBound && teamMembersSupported && members.some((member) =>
    member.teamMember?.squadId === target.squad.id && member.readOnly &&
    !disabled.includes(member.agent) && member.quota.state !== 'exhausted')
}
