// Modified for Curia; see MODIFICATIONS.md.
import { getLocale, localized, t } from '../i18n'
import { agentDescriptor, agentModeText, discussionMemberMode, helperAllowsMode, isHelper, startModes, type AgentKind, type ChatItem, type ChatModel, type ChatOption, type Conversation } from '@antumi/protocol'
import { perform, useCore } from '../core-store'
import { askConfirm } from '../confirm-dialog'
import { useAgentCatalog } from '../agent-models'
import { providerFor } from '../model-provider-choice'
import { beginPermissionSwitch, endPermissionSwitch, usePermissionSwitching } from '../permission-switching'
import { ChatModelPicker, ChatPicker, modelMeta, type PickerOption } from './ChatPicker'
import { ProviderPicker } from './ProviderPicker'

type StateItem = Extract<ChatItem, { kind: 'state' }>

export function modeLabel(agent: AgentKind, mode: string): string {
  return agentModeText(agent, mode, getLocale())?.label ?? mode
}

// The modes as the picker lists them; one the agent offers but cannot be picked now stays greyed.
export function modeOptions(agent: AgentKind, modes: readonly string[], offered: readonly string[] = modes): PickerOption[] {
  return modes.map((mode) => ({
    value: mode,
    label: modeLabel(agent, mode),
    description: agentModeText(agent, mode, getLocale())?.description ?? null,
    disabled: !offered.includes(mode)
  }))
}

// Every surface takes the permission names from the agent descriptors, so switching agents never
// renames the same approval setting. The menu is deliberately terse: just the mode names.
export function permissionOptions(agent: AgentKind, modes: readonly string[], offered: readonly string[] = modes): PickerOption[] {
  return modeOptions(agent, modes, offered).map((option) => ({ ...option, tone: modeTone(option.value), compact: true, description: null }))
}

export function permissionLabel(agent: AgentKind, mode: string): string {
  return permissionOptions(agent, [mode])[0]?.label ?? mode
}

export function PermissionPicker({ options, value, onChange, disabled, title, tone, hoverHint }: {
  options: readonly PickerOption[]; value: string | null; onChange(value: string): void; disabled?: boolean; title?: string; tone?: string; hoverHint?: boolean
}) {
  // Read-only stays valid for old and managed conversations, but is not an extra selectable
  // mode in the ordinary approval menu. Keep a read-only-only control renderable.
  const selectable = options.filter((option) => option.value !== 'readOnly')
  const order = ['plan', 'ask', 'acceptEdits', 'auto', 'bypass']
  const visible = [...(selectable.length ? selectable : options)].sort((a, b) => {
    const rank = (mode: string) => order.includes(mode) ? order.indexOf(mode) : order.length
    return rank(a.value) - rank(b.value)
  }).map((option) => ({ ...option, tone: modeTone(option.value) }))
  const label = t('ChatHandoff.permissionMode')
  // Existing read-only sessions keep their actual current mode until the user changes it.
  const current = options.find((option) => option.value === value)?.label ?? label
  return <ChatPicker label={label} hideHeading value={value} placeholder={current} options={visible}
    disabled={disabled} title={title} tone={tone} hoverHint={hoverHint} onChange={onChange} />
}

// Only the modes worth a second look stand out: planning, and running with nothing asked.
export function modeTone(mode: string | null): string | undefined {
  return mode === 'plan' || mode === 'bypass' ? mode : undefined
}

// Shared with core, which starts runs nobody watches in them (unattendedPermission), and the phone.
export { defaultStartMode, startModes } from '@antumi/protocol'

export function useAgentBackend(agent: AgentKind | null): string | null {
  return useCore((s) => (agent ? s.environment?.checks.find((check) => check.tool === agent)?.runtime?.active ?? null : null))
}

// What a stopped conversation can start in next: keeps its last stage's modes (existing stages
// stay on their own backend), or follows the active backend's modes when no stage has run yet.
export function nextStartModes(agent: AgentKind, stateModes: readonly string[], model: ChatModel | undefined, backend: string | null, planOnly: boolean): string[] {
  if (planOnly) return ['plan']
  const backendModes = backend ? agentDescriptor(agent).backendModes?.[backend] : undefined
  // Auto is the model's to take unless the agent or one of its backends offers it itself: a
  // stopped conversation keeps its last stage's modes, without auto once the model picked lacks it.
  const agentAuto = startModes(agent, undefined, backend).includes('auto') || Object.values(agentDescriptor(agent).backendModes ?? {}).some((modes) => modes.includes('auto'))
  const modelAuto = startModes(agent, model, backend).includes('auto')
  const base = stateModes.length > 0 ? stateModes.filter((mode) => mode !== 'auto' || agentAuto || modelAuto) : startModes(agent, model, backend)
  const canBypass = stateModes.length === 0 && backendModes
    ? backendModes.includes('bypass')
    : agentDescriptor(agent).capabilities.bypass
  return [...base.filter((mode) => mode !== 'bypass'), ...(canBypass ? ['bypass'] : [])]
}

const EFFORT_LABEL: Record<string, string> = localized(() => ({
  // DSH lists an empty value as the provider's default, and 'off' next to the scaled levels.
  '': t('ChatOptionsBar.providerDefault'),
  off: t('ChatOptionsBar.off'),
  none: t('ChatOptionsBar.none'),
  minimal: t('ChatOptionsBar.minimal'),
  low: t('ChatOptionsBar.low'),
  medium: t('ChatOptionsBar.medium'),
  high: t('ChatOptionsBar.high'),
  xhigh: t('ChatOptionsBar.extraHigh'),
  max: t('ChatOptionsBar.maximum'),
  ultra: t('ChatOptionsBar.ultra')
}))

export function effortLabel(effort: string): string {
  return EFFORT_LABEL[effort] ?? effort
}

// A choice the stage reports but does not list (a mode Curia has no name for) still shows.
function withCurrent(values: readonly string[], current: string | null): string[] {
  return current && !values.includes(current) ? [current, ...values] : [...values]
}

// Whether the toolbar lets the provider be switched. DSH runs on its own configuration, and a
// conversation that inherits its route from a profile, squad, discussion or parent shows the
// composer's route badge instead.
export function switchesProvider(conversation: Pick<Conversation, 'agent' | 'squadRunId' | 'parentConversationId' | 'workspaceReadOnly' | 'profile' | 'discussionId' | 'helperOf'>, features: readonly string[]): boolean {
  const inherits = Boolean(conversation.squadRunId || conversation.parentConversationId || conversation.workspaceReadOnly || conversation.profile || conversation.discussionId) || isHelper(conversation)
  return features.includes('provider-selection-v2') && conversation.agent !== 'dsh' && agentDescriptor(conversation.agent).capabilities.modelProviders.length > 0 && !inherits
}

// The composer's toolbar, inside its box after the ＋: how freely the agent may act on the left; on
// the right, the model and effort it runs beside how full its context is. A click switches each;
// the model and effort change between turns, the mode at any time; DSH also takes model/effort
// changes from its next model step. With no agent running, the
// choices are for the next start, from what the last stage offered: as chosen since, or as that
// stage left them. Imported histories get their choices from the agent until first resumed.
export function ChatOptionsBar({ conversation, state }: { conversation: Conversation; state: StateItem | null; compact?: boolean }) {
  const { id, agent, chatOptions: next } = conversation
  const groupMode = useCore((s) => conversation.discussionId ? s.discussions[conversation.discussionId]?.permissionMode : undefined)
  const memberMode = groupMode ? discussionMemberMode(agent, groupMode) : undefined
  const managed = Boolean(conversation.squadRunId || conversation.parentConversationId || conversation.workspaceReadOnly)
  const running = conversation.sessionId !== null
  const switchingPermission = usePermissionSwitching(id) !== null
  const providers = useCore((s) => s.modelProviders)
  const features = useCore((s) => s.rpc?.features ?? [])
  const providerSwitchable = switchesProvider(conversation, features)
  const activeBackend = useAgentBackend(agent)
  // DeepSeek Harness runs on its own configuration (its providers live in the user's DSH home):
  // its model menu lists every model DSH itself offers, whatever provider an older Curia setting
  // recorded for the conversation. Other agents keep their provider route.
  const nativeHarness = agent === 'dsh'
  // DSH takes model/effort pickers mid-turn (from the next model step) and its permission presets
  // can be switched mid-turn; other agents keep their capability's rule (mode at any time only where
  // optionsWhileBusy is on, model/effort between turns).
  const optionsWhileBusy = agentDescriptor(agent).capabilities.optionsWhileBusy
  const modelWhileBusy = nativeHarness
  // DSH's own catalog is loaded even when an older stage left only a few models in state.models:
  // those came from a Curia provider DSH no longer uses. It also stays loaded while a turn runs so
  // the model menu is complete when the user changes it mid-turn.
  const catalog = useAgentCatalog(agent, nativeHarness || (!running && (!state?.models.length || Boolean(conversation.providerChangePending))),
    nativeHarness ? null : providerFor(providers, conversation.modelProvider, agent), nativeHarness ? null : conversation.modelProvider)
  const nativeModels = catalog?.models.length ? catalog.models : state?.models.length ? state.models : running ? [] : catalog?.models ?? []
  const availableModels = nativeHarness ? nativeModels : conversation.providerChangePending ? catalog?.models ?? [] : state?.models.length ? state.models : running ? [] : catalog?.models ?? []
  // An older core takes options only from a running agent.
  if (!running && !next && !memberMode) return null
  // Work the agent left in the background runs on between turns, which take a new model as well.
  const idle = !running || conversation.chat?.turn === 'idle' || Boolean(conversation.chat?.betweenTurns)
  const set = (option: ChatOption, value: string) => {
    if (option !== 'permissionMode') {
      void perform((rpc) => rpc.call('conversations.setOption', { id, option, value }))
      return
    }
    if (running) beginPermissionSwitch(id, value)
    void perform((rpc) => rpc.call('conversations.setOption', { id, option, value }))
      .finally(() => { if (running) endPermissionSwitch(id) })
  }
  // Switching the provider restarts an idle agent on the new route and keeps the chat history.
  const changeProvider = async (modelProvider: string | null) => {
    if ((conversation.modelProvider ?? null) === modelProvider) return
    if (!await askConfirm({ message: t('ProviderPicker.switchConfirm'), confirm: t('ProviderPicker.switch') })) return
    await perform((rpc) => rpc.call('conversations.setModelProvider', { id, modelProvider }))
  }
  const permissionMode = memberMode ?? ((running ? state?.permissionMode : next?.permissionMode ?? state?.permissionMode) ?? null)
  const rememberedModel = (conversation.providerChangePending ? next?.model : running ? state?.model : next?.model ?? state?.model) ?? null
  // Older DSH conversations saved a Curia-provider model id (["antumi-…","…"]); under DSH's own
  // configuration that id means nothing, so fall back to the native default until one is picked.
  const legacyDshModel = nativeHarness && rememberedModel !== null && rememberedModel.startsWith('["antumi-')
  const modelId = legacyDshModel ? (availableModels.find((each) => each.isDefault)?.id ?? availableModels[0]?.id ?? null) : rememberedModel
  // A model picked since takes its own default effort unless one was picked for it too.
  const effort = (nativeHarness && legacyDshModel ? null : (conversation.providerChangePending ? next?.effort : running ? state?.effort : next?.effort ?? (next?.model && next.model !== state?.model ? null : state?.effort))) ?? null
  // Running stages offer exactly what the runtime reported; stopped ones follow the active backend.
  const model = availableModels.find((each) => each.id === modelId)
  const offered = (running
    ? (state?.permissionModes ?? [])
    : nextStartModes(agent, state?.permissionModes ?? [], model, activeBackend, Boolean(conversation.planOnly))
  ).filter((mode) => !isHelper(conversation) || helperAllowsMode(mode))
  const modes = memberMode ? [memberMode] : withCurrent(offered, permissionMode)
  const models = model || !modelId
    ? availableModels
    : [{ id: modelId, label: modelId, description: null, efforts: [], isDefault: false }, ...availableModels]
  return (
    <>
      {providerSwitchable && (
        <ProviderPicker agent={agent} value={conversation.modelProvider ?? null} hideWhenLocalOnly remember={false} hoverHint={false} onChange={(modelProvider) => void changeProvider(modelProvider)} />
      )}
      {modes.length > 0 && (
        <PermissionPicker
          value={permissionMode}
          options={(conversation.workspaceReadOnly && !memberMode ? modeOptions(agent, modes, offered) : permissionOptions(agent, modes, offered)).map((option) => conversation.workspaceReadOnly && !memberMode ? { ...option, label: conversation.squadRunId || conversation.discussionId || conversation.profile ? t('ChatOptionsBar.readOnly') : t('ChatOptionsBar.readOnlyCoordination') } : option)}
          tone={modeTone(permissionMode)}
          disabled={Boolean(conversation.discussionId) || managed || switchingPermission || (!optionsWhileBusy && !idle)}
          // Only a locked control explains itself on hover; an enabled picker already shows its value.
          title={conversation.discussionId ? t('DiscussionPermission.groupSetting') : managed ? t(conversation.profile ? 'AgentProfiles.fixedConfig' : 'ChatOptionsBar.useThisSquadSConfiguration') : switchingPermission ? t('ChatOptionsBar.switchingPermission') : undefined}
          hoverHint={false}
          onChange={(mode) => { if (!conversation.discussionId) set('permissionMode', mode) }}
        />
      )}
      {switchingPermission && (
        <span className="chat-suggestion-hint" role="status">{t('ChatOptionsBar.switchingPermission')}</span>
      )}
      <span className="chat-dock-spacer" />
      {models.length > 0 && (
        <ChatModelPicker
          models={models.map((each) => ({ value: each.id, label: each.label, description: each.description, suffix: modelMeta(each), efforts: each.efforts.map((one) => ({ value: one, label: effortLabel(one) })) }))}
          model={modelId}
          effort={effort}
          disabled={managed || switchingPermission || (!modelWhileBusy && !idle)}
          title={managed ? t(conversation.profile ? 'AgentProfiles.fixedConfig' : 'ChatOptionsBar.useThisSquadSConfiguration') : (!modelWhileBusy && !idle ? t('ChatOptionsBar.changeModelAndReasoningEffortAfterThisTurn') : undefined)}
          hoverHint={false}
          onModel={(value) => set('model', value)}
          onEffort={(value) => set('effort', value)}
        />
      )}
    </>
  )
}
