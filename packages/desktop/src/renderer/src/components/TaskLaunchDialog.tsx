// Modified for Curia; see MODIFICATIONS.md.
import { usePreferences } from '../preferences'
import { SupportActions } from './ContactAuthor'
import { getLocale, t } from '../i18n'
import { useEffect, useRef, useState } from 'react'
import { agentDescriptor, agentModeText, ChatPermissionMode, checkStart, checkStartMode, type AgentKind, type RpcParams, type Task } from '@antumi/protocol'
import { resolveModel, useAgentCatalog, type ModelChoice } from '../agent-models'
import { dismissError, loadConversation, openChatWhileStarting, perform, refreshEnvironment, updateTask, useCore } from '../core-store'
import { useAgentChoices } from '../installed-agents'
import { agentLabel, reasonText } from '../labels'
import { useOccludesBrowser } from '../browser-occlusion'
import { AgentQuotaHint, confirmQuota, modelText, useRecommendation } from './AgentQuota'
import { AgentModelPicker } from './AgentModelPicker'
import { permissionOptions, modeTone, startModes, useAgentBackend } from './ChatOptionsBar'
import { ChatPicker } from './ChatPicker'
import { AgentIcon, CloseIcon } from './icons'
import { SquadLaunchDialog } from './SquadLaunchDialog'
import { useEditsInPlace } from './TaskLaunch'
import { OtherProjectsHint } from './OtherProjectsHint'
import { providerFor, servingProviders } from '../model-provider-choice'
import './task-setup.css'
import { ProviderPicker } from './ProviderPicker'
import { taskLaunchProvider } from '../task-launch-provider'


function closeTaskLaunch() {
  dismissError()
  useCore.setState({ taskLaunchId: null, taskLaunchDirect: false, squadLaunch: false, squadPlan: null })
}

// What the launch dialog offers: the task's own agent stays even when it is not here, while an
// unconfirmed scan does not yet call it missing.
export function launchAgentOptions(agents: readonly AgentKind[], installed: readonly AgentKind[], recommended: AgentKind | null, unconfirmed: boolean) {
  return agents.map((kind) => ({ value: kind, label: agentLabel(kind), icon: <AgentIcon agent={kind} />, description: installed.includes(kind) ? (kind === recommended ? t('AgentPicker.recommended') : null) : unconfirmed ? null : t('AgentPicker.notInstalled') }))
}

// A task assigned to a team keeps the team's launch; using a single agent starts from planning
// again, as core also drops the team's launch when the squad is cleared.
export function singleAgentLaunch(task: Task): Task['launch'] {
  return task.squadId ? {} : task.launch
}

export function launchFormModes(launch: Task['launch'], agent: AgentKind | null): Partial<Record<AgentKind, ChatPermissionMode>> {
  return agent && launch.permissionMode ? { [agent]: launch.permissionMode } : {}
}

// What a single-agent start sends first: a task still assigned to a team leaves it, and the
// team's launch goes with it.
export function singleAgentStartUpdate(task: Task, agent: AgentKind): Omit<RpcParams<'tasks.update'>, 'id'> {
  return { agent, ...(task.squadId ? { squadId: null, launch: {} } : {}) }
}

export function TaskLaunchDialog({ taskId }: { taskId: string }) {
  const task = useCore((s) => s.tasks[taskId])
  const plan = useCore((state) => state.squadPlan)
  const [squad, setSquad] = useState(Boolean(task?.squadId || plan || useCore.getState().squadLaunch))
  useEffect(() => { if (!task) closeTaskLaunch() }, [task])
  return task ? squad ? <SquadLaunchDialog task={task} onSingle={() => setSquad(false)} /> : <LaunchForm task={task} onSquad={() => setSquad(true)} /> : null
}

export function LaunchForm({ task, onSquad }: { task: Task; onSquad(): void }) {
  useOccludesBrowser()
  const dialog = useRef<HTMLDialogElement>(null)
  const { agents: installed, scanning, failed, scansAgents } = useAgentChoices()
  const recommended = useRecommendation(installed)?.agent ?? null
  const [agent, setAgent] = useState<AgentKind | null>(task.agent)
  const agents = agent && !installed.includes(agent) ? [...installed, agent] : installed
  // While the scan has not confirmed the list, the task's own agent stays visible but is not
  // labelled as missing; once it has, only scanned agents are offered.
  const unconfirmed = scanning || failed
  const rpc = useCore((s) => s.rpc)
  const squadsSupported = rpc?.features.includes('squads') ?? false
  const supported = rpc?.features.includes('task-launch-options') ?? false
  const error = useCore((s) => s.error)
  const tasks = useCore((s) => s.tasks)
  const dependencies = task.dependsOn.flatMap((id) => tasks[id] ? [tasks[id]] : [])
  const [busy, setBusy] = useState(false)
  const inPlace = useEditsInPlace(task)
  const kept = singleAgentLaunch(task)
  const conversation = useCore((s) => s.conversations[task.conversationId ?? ''])
  const providers = useCore((s) => s.modelProviders)
  const providersSupported = rpc?.features.includes('model-providers') ?? false
  useEffect(() => { if (task.conversationId && !conversation) void loadConversation(task.conversationId) }, [task.conversationId, conversation])
  const defaultProvider = (kind: AgentKind | null) => kind ? providerFor(providers, usePreferences.getState().defaultProviders[kind], kind)?.id ?? null : null
  const [pickedProvider, setProviderId] = useState<string | null>(() => kept.modelProvider !== undefined ? kept.modelProvider : task.conversationId ? null : defaultProvider(agent))
  const { providerId, providerFixed, routeReady, onProvider } = taskLaunchProvider(task, conversation, providers, agent, pickedProvider)
  const provider = providerFor(providers, providerId, agent)
  const missingProvider = !providerFixed && providerId !== null && !onProvider
  const hasProviderChoice = providersSupported && agent !== 'dsh' && agent && agentDescriptor(agent).capabilities.modelProviders.length > 0
    && (Boolean(providerId) || servingProviders(providers, agent).length > 0)
  const catalog = useAgentCatalog(agent, supported, provider, providerId)
  // What the task keeps (a core with Task.launch), else what its chat last ran in.
  const [choices, setChoices] = useState<Partial<Record<AgentKind, ModelChoice>>>(() => {
    if (!task.agent) return {}
    const chat = conversation?.agent === task.agent ? conversation.chatOptions : null
    return { [task.agent]: {
      model: kept.model ?? chat?.model ?? undefined,
      effort: kept.effort ?? chat?.effort ?? undefined
    } }
  })
  // Unpicked, each agent starts the task planning.
  const [modes, setModes] = useState<Partial<Record<AgentKind, ChatPermissionMode>>>(() =>
    launchFormModes(kept, task.agent))

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    dismissError()
    return () => element?.close()
  }, [])

  const activeBackend = useAgentBackend(agent)
  const choice = agent ? choices[agent] ?? {} : {}
  const { model, modelId, effort } = resolveModel(catalog, choice)
  const offered = agent ? startModes(agent, model, activeBackend) : []
  const requestedMode = (agent ? modes[agent] : undefined) ?? 'plan'
  const mode = supported && offered.includes(requestedMode) && !checkStartMode(dependencies, requestedMode) ? requestedMode : 'plan'
  const options = agent ? permissionOptions(agent, ['plan', ...offered.filter((each) => each !== 'plan')]) : []
  // The permission menu stays terse; the description under it and the placeholder name the mode
  // the agent descriptor describes, not the empty option description.
  const modeText = agent ? agentModeText(agent, mode, getLocale()) : undefined
  const selectedModeLabel = modeText?.label ?? (agent ? mode : t('PermissionPicker.plan'))
  const selectedModeDescription = modeText?.description ?? (mode === 'plan' ? t('TaskLaunchDialog.planFirstThenExecuteAfterApproval') : selectedModeLabel)
  const blocker = checkStart({ ...task, agent }, dependencies)
  const label = mode === 'plan' ? t('SquadLaunchDialog.startPlanning') : mode === 'readOnly' ? t('TaskActions.startAnalysis') : t('TaskActions.startExecution')
  const choose = (next: ModelChoice) => {
    if (agent) setChoices((known) => ({ ...known, [agent]: next }))
  }
  // Once the agent is settled, the dialog closes and the chat opens while the task starts; an error
  // from then on is the app's, not the closed dialog's.
  const submit = async () => {
    // On a provider it spends the provider's plan, not the agent's own quota.
    if (!agent || busy || blocker || !routeReady || missingProvider || (!onProvider && !await confirmQuota(agent, modelText(model)))) return
    setBusy(true)
    dismissError()
    if ((agent !== task.agent || task.squadId) && !await updateTask(task.id, singleAgentStartUpdate(task, agent))) {
      setBusy(false)
      return
    }
    const params = {
      id: task.id,
      ...(rpc?.features.includes('chat-options') ? { allowBypass: true } : {}),
      ...(supported ? { permissionMode: mode, model: modelId ?? null, effort: effort ?? null } : {}),
      ...(providersSupported && !providerFixed ? { modelProvider: providerId } : {})
    }
    closeTaskLaunch()
    await openChatWhileStarting(task.id, () => perform((connection) => connection.call('tasks.start', params)))
  }

  return (
    <dialog ref={dialog} className="modal task-launch-dialog" aria-labelledby="task-launch-title"
      onCancel={(event) => { event.preventDefault(); if (!busy) closeTaskLaunch() }}
      onClick={(event) => { if (event.target === event.currentTarget && !busy) closeTaskLaunch() }}>
      <form className="modal-body" onSubmit={(event) => { event.preventDefault(); void submit() }}>
        <header className="modal-header">
          <h2 id="task-launch-title">{t('TaskLaunchDialog.startTask')}</h2>
          <button type="button" className="icon-button modal-close" aria-label={t('Common.close')} disabled={busy} onClick={closeTaskLaunch}><CloseIcon /></button>
        </header>
        <div className="task-launch-content">
          <div className="task-launch-summary">
            <p className="task-launch-name">{task.title}</p>
            {squadsSupported && <button type="button" className="link-button" disabled={busy} onClick={onSquad}>{t('SquadLaunchDialog.assignToDevelopmentSquad')}</button>}
          </div>
          <fieldset className="task-launch-fields" disabled={busy}>
            <div className="task-launch-field"><span>{t('NewTaskDialog.assignee')}</span>
              <div>
                <ChatPicker
                  label={t('NewTaskDialog.assignee')}
                  hideHeading
                  value={agent ?? ''}
                  placeholder={t('AgentPicker.chooseAgent')}
                  size="field"
                  placement="below"
                  disabled={busy || unconfirmed || agents.length === 0}
                  options={launchAgentOptions(agents, installed, recommended, unconfirmed)}
                  onChange={(value) => {
                    const next = agents.find((each) => each === value)
                    if (next) { setAgent(next); setProviderId(conversation?.agent === next ? conversation.modelProvider ?? null : defaultProvider(next)); setChoices({}) }
                  }}
                />
                {scanning && <p className="task-launch-description muted" role="status">{t('ConversationDraft.scanningAgents')}</p>}
                {failed && <p className="task-launch-description muted" role="alert">{t('ConversationDraft.agentsScanFailed')}<button type="button" className="link-button" onClick={() => void refreshEnvironment()}>{t('Common.retry')}</button></p>}
                {!scanning && !failed && scansAgents && installed.length === 0 && <p className="task-launch-description muted" role="status">{t('ConversationDraft.noAgentsFound')}</p>}
              </div>
            </div>
            {hasProviderChoice && agent && (
              <div className="task-launch-field"><span>{t('ProviderPicker.provider')}</span>
                <ProviderPicker agent={agent} value={providerId} size="field" placement="below" disabled={providerFixed || !routeReady} onManage={closeTaskLaunch}
                  onChange={(next) => { setProviderId(next); setChoices({}) }} />
              </div>
            )}
            {supported && <>
              <div className="task-launch-field"><span>{t('AgentModelPicker.model')}</span>
                <AgentModelPicker catalog={catalog} choice={choice} size="field" onChange={choose} />
              </div>
              <div className="task-launch-field"><span>{t('TaskLaunchDialog.mode')}</span>
                <ChatPicker
                  label={t('TaskLaunchDialog.mode')}
                  hideHeading
                  tone={modeTone(mode)}
                  value={mode}
                  placeholder={selectedModeLabel}
                  size="field"
                  placement="below"
                  options={options.map((each) => ({ ...each, disabled: each.disabled || checkStartMode(dependencies, each.value) !== null }))}
                  onChange={(value) => {
                    const selected = ChatPermissionMode.safeParse(value)
                    if (agent && selected.success) setModes((known) => ({ ...known, [agent]: selected.data }))
                  }}
                />
              </div>
            </>}
          </fieldset>
          <p className="task-launch-description muted">
            {checkStartMode(dependencies, 'ask') ? t('TaskLaunchDialog.dependenciesAreUnfinishedOnlyPlanningIsAvailableNow') : selectedModeDescription}
          </p>
          {inPlace && mode !== 'plan' && mode !== 'readOnly' && <p className="task-launch-description muted">{t('SquadLaunchDialog.thisProjectIsNotAGitRepositoryChanges')}</p>}
          <OtherProjectsHint agent={agent} projectCount={task.repos.length} />
          {agent && routeReady && !onProvider && !missingProvider && <AgentQuotaHint agent={agent} model={modelText(model)} />}
          {blocker && <p className="modal-error">{reasonText(blocker, blocker)}</p>}
          {error && <p className="modal-error" role="alert">{error}<SupportActions error={error} /></p>}
        </div>
        <footer className="modal-footer">
          <button type="button" className="button ghost" disabled={busy} onClick={closeTaskLaunch}>{t('Common.cancel')}</button>
          <button type="submit" className="button primary" disabled={busy || !agent || blocker !== null || !routeReady || missingProvider}>{busy ? t('DiscussionDraft.starting') : label}</button>
        </footer>
      </form>
    </dialog>
  )
}
