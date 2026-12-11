// Modified for Curia; see MODIFICATIONS.md.
import type { AgentKind } from '@antumi/protocol'
import { useCore } from '../core-store'
import { avatarForProfile, avatarForTeam, isAvatarId, preferredAvatarId } from '../agent-avatar-assignment'
import { avatarAssetUri } from '../agent-avatar-library'
import { teamAvatarAssetUri } from '../team-avatar-library'
import './agent-avatar.css'
import { AgentIcon } from './icons'
import { ModelBrandIcon } from './ModelBrandIcon'
import { discussionModelBrand } from '../discussion-model-identity'

export function avatarIconUri(index: number): string {
  return avatarAssetUri(isAvatarId(index) ? index : 1)
}

// Stable preview for an id without saved profile context.
export function avatarUri(id: string, selection?: number | null): string {
  return avatarIconUri(isAvatarId(selection) ? selection : preferredAvatarId(id))
}

// A bundled local image; avatars never require a network request.
export function AvatarGlyph({ index }: { index: number }) {
  return <img className="agent-avatar" src={avatarIconUri(index)} alt="" draggable={false} />
}

export function AgentAvatar({ id }: { id: string }) {
  const index = useCore((s) => avatarForProfile(s.agentProfiles, id))
  return <AvatarGlyph index={index} />
}

// Team badges are a separate artwork collection, with a clear multi-member motif.
export function TeamAvatarGlyph({ index }: { index: number }) {
  return <img className="agent-avatar team-avatar" src={teamAvatarAssetUri(isAvatarId(index) ? index : 1)} alt="" draggable={false} />
}
export function TeamAvatar({ id }: { id: string }) {
  const index = useCore((s) => avatarForTeam(s.squads, id))
  return <TeamAvatarGlyph index={index} />
}

// A saved agent has its own identity; an ad-hoc direct call keeps its engine/model mark.
export function ProfileAvatar({ profile, reportedModel }: { profile: { id: string; agent: AgentKind; model?: string | null }; reportedModel?: string | null }) {
  const saved = useCore((s) => Boolean(s.agentProfiles[profile.id]))
  if (saved) return <AgentAvatar id={profile.id} />
  const model = reportedModel ?? profile.model
  if (discussionModelBrand(profile.agent, model)) return <ModelBrandIcon agent={profile.agent} model={model} />
  return <AgentIcon agent={profile.agent} />
}
