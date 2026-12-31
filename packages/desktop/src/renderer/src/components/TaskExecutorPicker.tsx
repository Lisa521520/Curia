// Modified for Curia; see MODIFICATIONS.md.
import { t } from '../i18n'
import type { AgentKind, RpcParams, Squad, Task } from '@antumi/protocol'
import { refreshEnvironment, updateTask, useCore } from '../core-store'
import { useAgentChoices } from '../installed-agents'
import { agentLabel } from '../labels'
import { useRecommendation } from './AgentQuota'
import { ChatPicker, type PickerOption, type PickerSize } from './ChatPicker'
import { AgentIcon } from './icons'
import { TeamAvatar } from './AgentAvatar'

// Who can carry a task out, as a picker lists them: later, one agent, or a squad (value squad:<id>),
// an archived squad only when it is the one picked.
// `recommended`: the agent best spent now, by its quota (useRecommendation).
export function executorOptions(agents: readonly AgentKind[], squads: Readonly<Record<string, Squad>>, squadId: string | null, recommended: AgentKind | null = null): PickerOption[] {
  const listed = Object.values(squads).filter((each) => each.archivedAt === null || each.id === squadId)
  return [
    { value: '', label: t('TaskExecutorPicker.chooseLater'), icon: <AgentIcon agent={null} /> },
    ...agents.map((agent) => ({ value: agent, label: agentLabel(agent), description: agent === recommended ? t('TaskExecutorPicker.recommendedSingleAgent') : t('TaskExecutorPicker.singleAgent'), icon: <AgentIcon agent={agent} /> })),
    ...listed.map((each) => ({
      value: `squad:${each.id}`,
      label: each.name,
      description: t('TaskExecutorPicker.developmentSquadMembers', { value1: each.members.length - 1, value2: each.archivedAt !== null ? t('TaskExecutorPicker.archived') : '' }),
      icon: <TeamAvatar id={each.id} />
    }))
  ]
}

// What picking an executor sends. Back from a squad as one agent, the squad's mode goes too, so
// the launch dialog starts from planning again, even when the leader is the agent picked.
export function executorUpdate(squadId: string | null | undefined, picked: string, agents: readonly AgentKind[]): Omit<RpcParams<'tasks.update'>, 'id'> {
  if (picked.startsWith('squad:')) return { squadId: picked.slice(6) }
  const agent = agents.find((each) => each === picked) ?? null
  return squadId ? { squadId: null, agent, launch: {} } : { squadId: null, agent }
}

// Who carries a pending task out: one agent, or a squad, picked as the app's other pickers pick.
export function TaskExecutorPicker({ task, size }: { task: Task; size?: PickerSize }) {
  const squads = useCore((state) => state.squads)
  const { agents: installed, scanning, failed, scansAgents } = useAgentChoices()
  const recommended = useRecommendation(installed)?.agent ?? null
  const value = task.squadId ? `squad:${task.squadId}` : task.agent ?? ''
  // While the scan cannot confirm the list, the pending task's own agent stays visible.
  const agents = (scanning || failed) && !task.squadId && task.agent && !installed.includes(task.agent) ? [task.agent, ...installed] : installed
  return (
    <span className="task-executor-picker">
      <span className="muted">{t('NewTaskDialog.assignee')}</span>
      <ChatPicker
        label={t('TaskExecutorPicker.taskAssignee')}
        value={value}
        placeholder={task.squadId ? t('NewTaskDialog.developmentSquad') : t('TaskExecutorPicker.chooseLater')}
        options={executorOptions(agents, squads, task.squadId ?? null, recommended)}
        size={size}
        placement="below"
        align="end"
        disabled={task.status !== 'pending'}
        onChange={(picked) => void updateTask(task.id, executorUpdate(task.squadId, picked, agents))}
      />
      {scanning && <span className="muted" role="status">{t('ConversationDraft.scanningAgents')}</span>}
      {failed && <span className="muted" role="alert">{t('ConversationDraft.agentsScanFailed')}<button type="button" className="link-button" onClick={() => void refreshEnvironment()}>{t('Common.retry')}</button></span>}
      {!scanning && !failed && scansAgents && installed.length === 0 && <span className="muted" role="status">{t('ConversationDraft.noAgentsFound')}</span>}
    </span>
  )
}
