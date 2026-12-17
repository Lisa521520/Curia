// Modified for Curia; see MODIFICATIONS.md.
import { discussionPermissionModes, type AgentKind, type DiscussionPermissionMode } from '@antumi/protocol'
import { t } from '../i18n'
import type { PickerOption } from './ChatPicker'
import { modeTone, PermissionPicker } from './ChatOptionsBar'

const names = {
  ask: 'PermissionPicker.ask',
  plan: 'PermissionPicker.plan',
  acceptEdits: 'PermissionPicker.automatic',
  bypass: 'PermissionPicker.fullAccess'
} as const

export function DiscussionPermissionPicker({ agents, value, disabled, onChange }: {
  agents: readonly AgentKind[]
  value: DiscussionPermissionMode
  disabled: boolean
  onChange(mode: DiscussionPermissionMode): void
}) {
  const modes = discussionPermissionModes(agents)
  const options: PickerOption[] = modes.map((mode) => ({ value: mode, label: t(names[mode]), description: mode === 'bypass' ? t('PermissionPicker.fullAccessDescription')
    : mode === 'ask' && agents.includes('trae') ? t('DiscussionPermission.traePlan') : undefined }))
  // A saved value can outlive an agent's support for changing to it.
  if (!modes.includes(value)) options.push({ value, label: t(names[value]), description: undefined, disabled: true })
  return <PermissionPicker value={value} options={options} disabled={disabled || modes.length <= 1}
    title={value === 'ask' && agents.includes('trae') ? t('DiscussionPermission.traePlan') : undefined}
    tone={modeTone(value)} onChange={(picked) => {
      const mode = modes.find((option) => option === picked)
      if (mode && mode !== value) onChange(mode)
    }} />
}
