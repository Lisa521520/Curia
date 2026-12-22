// Modified for Curia; see MODIFICATIONS.md.
import { t } from '../i18n'
import { accountsSupported, checkTaskHandoff, ChatPermissionMode, isHelper, providerEndpoint, type ChatImage, type ChatReference, type AgentKind, type ChatModel, type Conversation, type ModelProvider, type TaskLaunchOptions } from '@antumi/protocol'
import { resolveModel, useAgentCatalog } from '../agent-models'
import { providerFor } from '../model-provider-choice'
import { cancelHandoff, chooseHandoffMode, chooseHandoffModel, chooseHandoffProvider, proposeHandoff, useHandoffs, type PendingHandoff } from '../chat-handoff'
import { perform, setConversationAccount, useCore, useTaskHandoffSupported } from '../core-store'
import { accountsOf } from '../agent-accounts'
import { AccountSection } from './AccountPicker'
import { useInstalledAgents } from '../installed-agents'
import { agentLabel, reasonText } from '../labels'
import { confirmQuota, modelText } from './AgentQuota'
import { ChatModelPicker, ChatPicker, modelMeta } from './ChatPicker'
import { ModelBrandIcon } from './ModelBrandIcon'
import { ProviderPicker } from './ProviderPicker'
import { defaultStartMode, effortLabel, PermissionPicker, permissionOptions, modeTone, startModes, useAgentBackend } from './ChatOptionsBar'
import { startOptions } from './ConversationActions'
import { askConfirm } from '../confirm-dialog'

export type ComposerHandoff = {
  // The agent at work now: a task's, for a task's chat.
  from: AgentKind
  // Others installed here, to hand to; none, and the composer offers no switch.
  targets: readonly AgentKind[]
  // The agent the next send hands the chat to, with the mode, model and effort it starts in. modes
  // is empty where the mode is not the user's to pick: an older core, or a task still planned.
  target: {
    agent: AgentKind
    model: ChatModel | undefined
    modes: readonly ChatPermissionMode[]
    mode: ChatPermissionMode | null
    options: Pick<TaskLaunchOptions, 'permissionMode' | 'model' | 'effort'> & { modelProvider?: string | null }
  } | null
  // Why it cannot go now (a task's chat waits for its turn to end), or null.
  blocker: string | null
  // A free conversation's agent mid-turn is stopped for it, once the user agrees.
  stopsRunning: boolean
  // Hands the chat over with the note and attached images. Resolves to whether it went.
  send: (note: string, references?: ChatReference[]) => Promise<boolean>
}

// The mode an agent takes over in: the one picked for it, else the one the chat is in where it has
// that, else its own default. Shown before the handoff, so a mode it lacks never drops unseen.
export function handoffMode(agent: AgentKind, offered: readonly ChatPermissionMode[], picked: ChatPermissionMode | undefined, current: string | null | undefined): ChatPermissionMode {
  return offered.find((mode) => mode === picked) ?? offered.find((mode) => mode === current) ?? defaultStartMode(agent, offered)
}

// The provider the agent taking over runs on: the one picked for it, else the conversation's where
// that serves it. null: its own account.
export function handoffProviderId(providers: readonly ModelProvider[], conversationProvider: string | null | undefined, pending: PendingHandoff | null | undefined): string | null {
  if (!pending) return null
  // DeepSeek Harness runs on its own configuration; a handoff to it never inherits the
  // conversation's Curia provider (nor accepts one picked for another agent).
  if (pending.agent === 'dsh') return null
  if (pending.modelProvider !== undefined) return pending.modelProvider
  if (!conversationProvider) return null
  const inherited = providers.find((provider) => provider.id === conversationProvider)
  // A different runner can use its local account; a known compatible but unavailable route
  // still needs an explicit choice rather than silently changing billing.
  return inherited && providerEndpoint(inherited, pending.agent) === null ? null : conversationProvider
}

export function handoffProvider(providers: readonly ModelProvider[], conversationProvider: string | null | undefined, pending: PendingHandoff | null | undefined): ModelProvider | null {
  return providerFor(providers, handoffProviderId(providers, conversationProvider, pending), pending?.agent ?? null)
}

// The composer's switch of agent: picking another agent readies a handoff, which the next send
// carries out; picking the agent at work again calls it off.
export function useComposerHandoff(conversation: Conversation, images: readonly ChatImage[] = []): ComposerHandoff {
  const { id } = conversation
  const task = useCore((s) => (conversation.taskId ? s.tasks[conversation.taskId] : undefined))
  const tasks = useCore((s) => s.tasks)
  const taskSupported = useTaskHandoffSupported()
  const modelsSupported = useCore((s) => s.rpc?.features.includes('handoff-model') ?? false)
  const modesSupported = useCore((s) => s.rpc?.features.includes('handoff-mode') ?? false)
  const imagesSupported = useCore((s) => s.rpc?.features.includes('handoff-images') ?? false)
  const providerSupported = useCore((s) => s.rpc?.features.includes('handoff-provider') ?? false)
  const installed = useInstalledAgents()
  const pending = useHandoffs((s) => s[id])
  const from = task?.agent ?? conversation.agent
  // Saved agents and group chat members keep the agent they were configured with.
  const targets = (!task || taskSupported) && !conversation.profile && !conversation.discussionId && !conversation.helperOf ? installed.filter((agent) => agent !== from) : []
  const picked = pending && targets.includes(pending.agent) ? pending : null
  // An agent the conversation's provider serves goes on on it, unless the user picks another;
  // another, on its own account.
  const providers = useCore((s) => s.modelProviders)
  const providerId = handoffProviderId(providers, conversation.modelProvider, picked)
  const targetProvider = handoffProvider(providers, conversation.modelProvider, picked)
  const catalog = useAgentCatalog(picked?.agent ?? null, modelsSupported, targetProvider, providerId)
  const { model, modelId, effort } = resolveModel(catalog, picked ?? {})
  const turn = conversation.sessionId ? (conversation.chat?.turn ?? null) : null
  const dependencies = task ? task.dependsOn.map((other) => tasks[other]).filter((dependency) => dependency !== undefined) : []
  const found = task ? checkTaskHandoff(task, dependencies, turn) : null
  const blocker = found ? reasonText(found, found) : providerSupported && providerId && !targetProvider ? t('ProviderPicker.unavailableHint') : images.length > 0 && !imagesSupported ? t('ChatHandoff.thisCoreCannotHandOffImagesYet') : null
  const stopsRunning = !task && conversation.sessionId !== null && turn !== 'idle'
  const targetBackend = useAgentBackend(picked?.agent ?? null)
  // A task still planned goes on planning, whoever takes it.
  const modes = picked && modesSupported && task?.status !== 'pending' ? startModes(picked.agent, model, targetBackend) : []
  const mode = picked && modes.length > 0 ? handoffMode(picked.agent, modes, picked.permissionMode, conversation.chatOptions?.permissionMode) : null
  const target = picked && {
    agent: picked.agent,
    model,
    modes,
    mode,
    options: {
      ...(mode ? { permissionMode: mode } : {}),
      ...(modelsSupported ? { model: modelId ?? null, effort: effort ?? null } : {}),
      ...(providerSupported ? { modelProvider: providerId } : {})
    }
  }
  const send = async (note: string, references?: ChatReference[]) => {
    if (!target || blocker) return false
    if (stopsRunning && !await askConfirm({ message: t('ChatHandoff.stopTheCurrentAndHandOffTo', { value1: agentLabel(from), value2: agentLabel(target.agent) }), confirm: t('ConfirmDialog.stopAndHandOff') })) return false
    if (!target.options.modelProvider && !targetProvider && !await confirmQuota(target.agent, modelText(target.model))) return false
    const attachments = images.length ? { images: images.map((image) => image.id) } : {}
    const result = task
      ? await perform((rpc) => rpc.call('tasks.handoff', { id: task.id, agent: target.agent, note, ...attachments, ...(rpc.features.includes('chat-references') ? { references } : {}), ...startOptions(), ...target.options }))
      : await perform((rpc) => rpc.call('conversations.handoff', { id, agent: target.agent, note, ...attachments, ...(rpc.features.includes('chat-references') ? { references } : {}), stopRunning: stopsRunning, ...startOptions(), ...target.options }))
    if (result) cancelHandoff(id)
    return result !== null
  }
  return { from, targets, target, blocker, stopsRunning, send }
}

// Who the chat is with, and the switch to another agent; the picked one stands out until it is sent.
export function HandoffAgentPicker({ conversationId, handoff, disabled }: { conversationId: string; handoff: ComposerHandoff; disabled: boolean }) {
  const { from, targets, target } = handoff
  const providers = useCore((s) => s.modelProviders)
  const chosen = useCore((s) => s.conversations[conversationId]?.modelProvider ?? null)
  const model = useCore((s) => s.conversations[conversationId]?.chatOptions?.model) ?? providerFor(providers, chosen, from)?.defaultModel
  const conversation = useCore((s) => s.conversations[conversationId])
  const accounts = useCore((s) => s.accounts)
  const accountsFeature = useCore((s) => s.rpc?.features.includes('conversation-accounts') ?? false)
  const account = conversation?.chatOptions?.account ?? null
  // Only where the account picker would show on its own: two or more signed-in accounts of this
  // agent, a local provider, and a conversation that is not a helper's.
  const showAccounts = Boolean(accountsFeature && accounts && conversation && !conversation.modelProvider && !isHelper(conversation)
    && accountsSupported(conversation.agent) && accountsOf(accounts, conversation.agent).filter((each) => each.signedIn || each.id === account).length >= 2)
  return (
    <ChatPicker
      label={t('AgentPicker.label')}
      hideHeading
      value={target?.agent ?? from}
      placeholder={agentLabel(from)}
      options={[
        { value: from, label: agentLabel(from), icon: <ModelBrandIcon agent={from} model={model} /> },
        ...targets.map((agent) => ({ value: agent, label: agentLabel(agent), icon: <ModelBrandIcon agent={agent} model={target?.agent === agent ? target.model?.id : undefined} /> }))
      ]}
      disabled={disabled}
      onChange={(value) => {
        const agent = targets.find((each) => each === value)
        if (agent) proposeHandoff(conversationId, agent)
        else cancelHandoff(conversationId)
      }}
      footer={showAccounts && conversation ? (close) => (
        <AccountSection agent={conversation.agent} value={account} close={close}
          onChange={(next) => { close(); void setConversationAccount(conversationId, next) }} />
      ) : undefined}
    />
  )
}

// The permission mode the agent taking over starts in, where core takes it.
export function HandoffModePicker({ conversationId, handoff }: { conversationId: string; handoff: ComposerHandoff }) {
  const { target } = handoff
  if (!target?.mode) return null
  return (
    <PermissionPicker
      value={target.mode}
      options={permissionOptions(target.agent, target.modes)}
      tone={modeTone(target.mode)}
      onChange={(value) => {
        const picked = ChatPermissionMode.safeParse(value)
        if (picked.success) chooseHandoffMode(conversationId, picked.data)
      }}
    />
  )
}

// The provider the agent taking over runs on, where core takes it.
export function HandoffProviderPicker({ conversationId, agent }: { conversationId: string; agent: AgentKind }) {
  const supported = useCore((s) => s.rpc?.features.includes('handoff-provider') ?? false)
  const providers = useCore((s) => s.modelProviders)
  const chosen = useCore((s) => s.conversations[conversationId]?.modelProvider)
  const pending = useHandoffs((s) => s[conversationId])
  if (!supported) return null
  return <ProviderPicker agent={agent} value={handoffProviderId(providers, chosen, pending)} hideWhenLocalOnly onChange={(value) => chooseHandoffProvider(conversationId, value)} />
}

// The model and effort the agent taking over starts in, where core takes them.
export function HandoffModelPicker({ conversationId, agent }: { conversationId: string; agent: AgentKind }) {
  const modelsSupported = useCore((s) => s.rpc?.features.includes('handoff-model') ?? false)
  const providers = useCore((s) => s.modelProviders)
  const chosen = useCore((s) => s.conversations[conversationId]?.modelProvider)
  const pending = useHandoffs((s) => s[conversationId])
  const catalog = useAgentCatalog(agent, modelsSupported, handoffProvider(providers, chosen, pending), handoffProviderId(providers, chosen, pending))
  const { modelId, defaultModel, effort } = resolveModel(catalog, pending ?? {})
  if (!catalog?.models.length) return null
  return (
    <ChatModelPicker
      models={catalog.models.map((each) => ({ value: each.id, label: each.label, description: each.description, suffix: modelMeta(each), efforts: each.efforts.map((one) => ({ value: one, label: effortLabel(one) })) }))}
      model={modelId ?? defaultModel?.id ?? null}
      effort={effort ?? null}
      onModel={(model) => {
        const efforts = catalog.models.find((each) => each.id === model)?.efforts ?? []
        chooseHandoffModel(conversationId, { model, ...(effort && efforts.includes(effort) ? { effort } : {}) })
      }}
      onEffort={(next) => chooseHandoffModel(conversationId, { model: modelId ?? defaultModel?.id, effort: next })}
    />
  )
}
