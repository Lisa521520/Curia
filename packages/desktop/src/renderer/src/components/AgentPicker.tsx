// Modified for Curia; see MODIFICATIONS.md.
import { t } from '../i18n'
import { quotaVerdict, type AgentKind } from '@antumi/protocol'
import { refreshEnvironment, setSettingsOpen, useCore, type CoreState } from '../core-store'
import { useAgentChoices } from '../installed-agents'
import { agentLabel } from '../labels'
import { usePreferences, type Preferences } from '../preferences'
import { useNow } from '../usage-format'
import { quotaText, useRecommendation } from './AgentQuota'
import { ChatPicker, type PickerOption, type PickerSize } from './ChatPicker'
import { AgentIcon } from './icons'

// The agents a task may be handed to: what the scan confirmed, the task's own agent even when the
// scan did not find it, and an unconfirmed scan does not yet call it missing.
export function agentPickerOptions(kinds: readonly AgentKind[], installed: readonly AgentKind[], recommended: AgentKind | null, unconfirmed: boolean, usage: CoreState['usage'], display: Preferences['usageDisplay'], now: number): PickerOption[] {
  return kinds.map((kind) => ({
    value: kind,
    label: agentLabel(kind),
    icon: <AgentIcon agent={kind} />,
    description: installed.includes(kind)
      ? [kind === recommended ? t('AgentPicker.recommended') : null, quotaText(quotaVerdict(usage?.[kind], now), display, now)].filter(Boolean).join(' · ') || null
      : unconfirmed ? null : t('AgentPicker.notInstalled')
  }))
}

// A task's agent, as the app's other pickers choose one: each with its mark and how much of its
// quota is left. Locked while running (the session already started with this agent) and once
// abandoned. `labelled` sits it in a row of labelled buttons, as tall as they are.
export function AgentPicker({
  agent,
  locked,
  onChange,
  labelled = false,
  size = labelled ? 'large' : undefined
}: {
  agent: AgentKind | null
  locked: boolean
  onChange: (agent: AgentKind | null) => void
  labelled?: boolean
  size?: PickerSize
}) {
  const { agents: installed, scanning, failed, scansAgents } = useAgentChoices()
  const usage = useCore((s) => s.usage)
  const display = usePreferences((s) => s.usageDisplay)
  const now = useNow(60_000)
  // The task's own agent stays in the list when it is not here, so what the task says is visible.
  const unconfirmed = scanning || failed
  const kinds = agent && !installed.includes(agent) ? [...installed, agent] : installed
  const recommended = useRecommendation(installed)?.agent ?? null
  // No agent to show yet on a scanning core: wait for the scan instead of opening an empty menu.
  const waiting = !agent && scansAgents && (scanning || failed || installed.length === 0)
  const waitText = scanning ? t('ConversationDraft.scanningAgents') : failed ? t('ConversationDraft.agentsScanFailed') : t('ConversationDraft.noAgentsFound')
  const options = [
    ...agentPickerOptions(kinds, installed, recommended, unconfirmed, usage, display, now),
    ...(agent ? [{ value: '', label: t('AgentPicker.unspecified'), icon: <AgentIcon agent={null} /> }] : [])
  ]
  const lockTitle = locked ? t('AgentPicker.agentCannotChangeNow', { value1: agent ? agentLabel(agent) : t('AgentPicker.notSelected') }) : undefined
  return (
    <span className="task-executor-picker">
      <ChatPicker
        label={t('AgentPicker.label')}
        hideHeading
        value={agent ?? ''}
        placeholder={waiting ? waitText : t('AgentPicker.chooseAgent')}
        options={options}
        size={size}
        placement="below"
        align="end"
        disabled={locked || waiting}
        title={lockTitle ?? (waiting ? waitText : undefined)}
        onChange={(value) => onChange(kinds.find((kind) => kind === value) ?? null)}
      />
      {waiting && failed && <button type="button" className="link-button" onClick={() => void refreshEnvironment()}>{t('Common.retry')}</button>}
      {waiting && !scanning && !failed && <button type="button" className="link-button" onClick={() => setSettingsOpen(true, 'agents')}>{t('ConversationDraft.checkAgentsInSettings')}</button>}
    </span>
  )
}
