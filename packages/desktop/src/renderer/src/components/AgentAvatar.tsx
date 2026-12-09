import { createAvatar } from '@dicebear/core'
import * as avataaars from '@dicebear/avataaars'
import type { AgentKind } from '@antumi/protocol'
import { useCore } from '../core-store'
import { AgentIcon } from './icons'
import { ModelBrandIcon } from './ModelBrandIcon'
import { discussionModelBrand } from '../discussion-model-identity'

// The soft grounds a face is drawn on, one picked by its seed. They are part of the drawing, as the
// robot's own colours are, baked into its SVG; the interface's tokens cannot reach inside an image.
const TINTS = ['fde8e0', 'fdf1d6', 'e3f1e4', 'dfeefb', 'ece6fb', 'f6e3ef']
const drawn = new Map<string, string>()

// A saved agent's face: DiceBear's avataaars cartoon seeded by the profile's id, so a rename keeps it
// and nothing is stored for it.
export function avatarUri(id: string): string {
  let uri = drawn.get(id)
  if (!uri) {
    uri = createAvatar(avataaars, { seed: id, backgroundColor: TINTS, backgroundType: ['solid'] }).toDataUri()
    drawn.set(id, uri)
  }
  return uri
}

// An <img>, so one face's SVG ids never meet another's in the page.
export function AgentAvatar({ id }: { id: string }) {
  return <img className="agent-avatar" src={avatarUri(id)} alt="" draggable={false} />
}

// The face of an agent the user saved; a direct call runs as a stand-in profile with a fresh id
// each time, which has no face of its own, so it keeps its agent's logo.
export function ProfileAvatar({ profile, reportedModel }: { profile: { id: string; agent: AgentKind; model?: string | null }; reportedModel?: string | null }) {
  const saved = useCore((s) => Boolean(s.agentProfiles[profile.id]))
  const model = reportedModel ?? profile.model
  if (discussionModelBrand(profile.agent, model)) return <ModelBrandIcon agent={profile.agent} model={model} />
  return saved ? <AgentAvatar id={profile.id} /> : <AgentIcon agent={profile.agent} />
}
