// Modified for Curia; see MODIFICATIONS.md.
import { maskedCredentialTitle } from '../credential-display'
import './conversation-workspace.css'
import { clearTransferredDiscussionDraft } from '../discussion-drafts'
import { appendComposerInsertion, useComposerInsertions } from '../composer-insertions'
import { mergeComposerImages } from '../browser-context'
import { useComposerPrediction } from '../composer-predictions'
import { useShortcutLabel } from '../keyboard-shortcuts'
import { getLocale, t, tr } from '../i18n'
import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { agentDescriptor, ChatPermissionMode, type AgentKind, type AgentProfile, type ChatCatalog, type ChatReference, type ConversationConfiguration } from '@antumi/protocol'
import { perform, refreshEnvironment, reusableAgentAccount, reusableAgentProfile, type DraftCarry, setSettingsOpen, useChatImagesSupported, useChatOptionsSupported, useConversationWorktreesSupported, useCore, useDiscussionModelProvidersSupported, useFileMentionsSupported, usePastedTextSupported, useStartBranchSupported } from '../core-store'
import { keepHeldPastes, lostPastes, releaseHeldPastes, useComposerFiles } from '../composer-files'
import { OtherProjectsHint } from './OtherProjectsHint'
import { defaultAgent } from '../default-agent'
import { useInstalledAgents, useScannedAgents } from '../installed-agents'
import { agentLabel, humanizeRpcError } from '../labels'
import { agentEntries, antumiEntries, commandExpansionLayout, commandQuery, type CommandEntry } from '../chat-commands'
import { useAgentCommands } from '../agent-command-catalog'
import { cachedChatCatalog, useChatCatalog } from '../agent-models'
import { confirmQuota, modelText, RecommendedMark, useRecommendation } from './AgentQuota'
import { setPreference, usePreferences } from '../preferences'
import { useChatTypeface } from '../chat-typeface'
import { openWithFirstMessage, startOptions } from './ConversationActions'
import { sendsMessage } from './ChatComposer'
import { ChatAddMenu, ChatImageStrip, useComposerImages } from './ChatImages'
import { useChatCommandMenu } from './ChatCommandMenu'
import { useChatMentionMenu } from './ChatMentionMenu'
import { MentionField, useMentionedText } from './ChatMentionField'
import { expandedMentionedText, isHeldPaste, messageReferences, pathTarget, placeTargets, writeMentionedText, type MentionedText } from '../chat-mentions'
import { defaultStartMode, effortLabel, PermissionPicker, permissionOptions, modeTone, startModes, useAgentBackend } from './ChatOptionsBar'
import { ChatModelPicker, ChatPicker, modelMeta } from './ChatPicker'
import { AgentIcon, SendIcon } from './icons'
import { ProjectPicker } from './ProjectPicker'
import { DraftBranchPicker, useNonGitProjects, useProjectBranches } from './DraftBranchPicker'
import { beginComposerWork, composerDraft, composerPending, EMPTY_DRAFT, finishComposerWork, saveComposerDraft, useComposerPending } from '../composer-drafts'
import { draftModeKey, rememberedPick, type DraftChoice } from '../draft-choices'
import { catalogKey, providerFor } from '../model-provider-choice'
import { ModelsUnavailableNote } from './ModelsUnavailableNote'
import { DraftModeSwitch } from './DraftModeSwitch'
import { AgentAvatar } from './AgentAvatar'
import { DraftHistorySessions, environmentScanState } from './ResumableSessions'

type DraftPicks = Record<string, { model?: string; effort?: string }>

// A new-chat draft may start only an agent the scan found; before it answers nothing is available, and
// a core without environment scanning keeps the old all-agents behavior.
export function draftAgentAvailable(agent: AgentKind | null, installed: readonly AgentKind[], scansAgents: boolean): boolean {
  return agent !== null && (!scansAgents || installed.includes(agent))
}

// The input says which agent the first message goes to, once one is ready to take it.
export function draftPlaceholder(available: boolean, agent: AgentKind | null): string {
  return !available || !agent ? t('ConversationDraft.chooseAnAgentAboveFirst') : t('ConversationDraft.messagePlaceholder', { name: agentLabel(agent) })
}

export function initialDraftPicks(initial: ConversationConfiguration | undefined, profile: AgentProfile | null, carry: DraftCarry | null, providerId: string | null): DraftPicks {
  return initial ? {
    [`${initial.agent}|${providerId ?? ''}`]: profile && (profile.modelProvider ?? null) !== (initial.modelProvider ?? null)
      ? { model: profile.model ?? undefined, effort: profile.effort ?? undefined }
      : { model: initial.model ?? profile?.model ?? undefined, effort: initial.effort ?? (initial.model == null ? profile?.effort ?? undefined : undefined) }
  } : profile ? { [`${profile.agent}|${providerId ?? ''}`]: { model: profile.model ?? undefined, effort: profile.effort ?? undefined } } : carry?.agent && carry.model ? { [`${carry.agent}|${providerId ?? ''}`]: { model: carry.model } } : {}
}

export function resolveDraftModel(picks: DraftPicks, agent: AgentKind | null, providerId: string | null, profile: AgentProfile | null, remembered: DraftChoice | undefined, catalog: ChatCatalog | null | undefined) {
  const pickKey = agent ? `${agent}|${providerId ?? ''}` : null
  const profilePick = profile ? { model: profile.model ?? undefined, effort: profile.effort ?? undefined } : undefined
  const pick = (pickKey ? picks[pickKey] : undefined) ?? profilePick ?? rememberedPick(remembered, catalog?.models)
  const selectedModel = pick.model && (!catalog || catalog.models.some((each) => each.id === pick.model)) ? pick.model : null
  const modelId = selectedModel ?? catalog?.models.find((each) => each.isDefault)?.id ?? null
  return { pick, selectedModel, modelId }
}

// File chips in a single-chat draft are real mention ranges, not the user's typed words. Group
// chat shows them separately, so strip those ranges without touching other text or references.
export function withoutFileMentions(value: MentionedText, keep: readonly string[] = []): MentionedText {
  let text = value.text
  let mentions = [...value.mentions]
  const removed = value.mentions.filter(({ target }) => target.kind === 'file' && !keep.includes(target.path)).sort((a, b) => b.start - a.start)
  for (const mention of removed) {
    let { start, end } = mention
    if (text[end] === ' ' && (start === 0 || text[start - 1] === ' ')) end++
    else if (end === text.length && start > 0 && text[start - 1] === ' ') start--
    text = text.slice(0, start) + text.slice(end)
    mentions = mentions.flatMap((other) => other.end <= start ? [other] : other.start >= end ? [{ ...other, start: other.start - (end - start), end: other.end - (end - start) }] : [])
  }
  return { text, mentions }
}

export function carryConversationDraft(saved: ReturnType<typeof composerDraft>, carry: DraftCarry | null): ReturnType<typeof composerDraft> {
  if (!carry) return saved
  // Coming back from group with the topic untouched: the saved single-chat draft still has the
  // original ranges for agent/conversation mentions and the files where they were written. When
  // the attachment set is unchanged, restore it as it was instead of clearing the mentions and
  // appending the files at the end.
  if (carry.files) {
    const stripped = withoutFileMentions(saved)
    if (carry.text === stripped.text) {
      const savedFiles = new Set(saved.mentions.flatMap(({ target }) => target.kind === 'file' ? [target.path] : []))
      const carriedFiles = new Set(carry.files)
      if (savedFiles.size === carriedFiles.size && [...savedFiles].every((path) => carriedFiles.has(path))) {
        return { ...saved, images: carry.images ?? saved.images }
      }
      const existing = new Set(stripped.mentions.flatMap(({ target }) => target.kind === 'file' ? [target.path] : []))
      const targets = carry.files.filter((path) => !existing.has(path)).map((path) => pathTarget(path, 'file', carry.projects[0] ?? null))
      const next = placeTargets(stripped, stripped.text.length, stripped.text.length, targets).value
      return { ...saved, ...next, images: carry.images ?? saved.images }
    }
  }
  const base = carry.text === saved.text ? saved : { ...saved, text: carry.text, mentions: [] }
  if (!carry.files) return { ...base, images: carry.images ?? saved.images }
  const remaining = withoutFileMentions(base, carry.files)
  const existing = new Set(remaining.mentions.flatMap(({ target }) => target.kind === 'file' ? [target.path] : []))
  const targets = carry.files.filter((path) => !existing.has(path)).map((path) => pathTarget(path, 'file', carry.projects[0] ?? null))
  const next = placeTargets(remaining, remaining.text.length, remaining.text.length, targets).value
  return { ...base, ...next, images: carry.images ?? saved.images }
}

// The input after the user's own command expands in a new conversation: the prompt's text with the
// arguments' mention labels kept where the prompt placed each copy. Null when no command expands.
export function expandDraftInput(written: { text: string; references: readonly ChatReference[] }, entries: readonly CommandEntry[], shown: MentionedText): MentionedText | null {
  const expansion = commandExpansionLayout(written.text, entries)
  return expansion === null ? null : expandedMentionedText(expansion.text, written, expansion, shown)
}

// A new conversation while chats are the default: the agent and projects are picked on the page,
// and the first message creates the conversation and starts the agent, so none is left empty.
export function ConversationDraft({ home = false }: { home?: boolean }) {
  const sendKey = useShortcutLabel('send-message')
  const sendLabel = [t('ChatComposer.send'), sendKey].filter(Boolean).join(' · ')
  // The list is what a scan actually found: before it answers, say so instead of showing every
  // agent Curia knows. A core without environment scanning keeps the old full list.
  const legacyInstalled = useInstalledAgents()
  const scanned = useScannedAgents()
  const environment = useCore((s) => s.environment)
  const environmentError = useCore((s) => s.environmentError)
  const environmentSettled = useCore((s) => s.environmentSettled)
  const coreRpc = useCore((s) => s.rpc)
  const scansAgents = coreRpc ? coreRpc.features.includes('environment') : true
  const scanState = environmentScanState(scansAgents, environment, environmentError, environmentSettled)
  const scanningAgents = scanState === 'pending'
  const installed = scanningAgents ? [] : (scansAgents ? scanned : legacyInstalled)
  const recommendation = useRecommendation(installed)
  // A failed scan keeps its error on screen while it is asked again: one request at a time.
  const [retryingEnvironment, setRetryingEnvironment] = useState(false)
  const retryEnvironment = async () => {
    if (retryingEnvironment) return
    setRetryingEnvironment(true)
    try { await refreshEnvironment() } catch { /* the store reports the failure */ } finally { setRetryingEnvironment(false) }
  }
  const from = useCore((s) => home ? null : s.conversationDraftFrom)
  const draftProfileId = useCore((state) => home ? null : state.draftProfileId)
  const profiles = useCore((state) => state.agentProfiles)
  const accounts = useCore((state) => state.accounts)
  const initial = from?.configuration
  const draftProfile = reusableAgentProfile(profiles, draftProfileId, initial?.agent)
  const composerId = from?.key ?? null
  // Back from a group chat draft: its topic, projects and first member come along.
  const [carry] = useState(() => home ? null : useCore.getState().conversationDraftCarry)
  // Unset when nothing settles it, for each start to pick.
  const [agent, setAgent] = useState<AgentKind | null>(() => draftProfile?.agent ?? initial?.agent ?? carry?.agent ?? defaultAgent(useCore.getState().tasks, useCore.getState().conversations))
  const available = draftAgentAvailable(agent, installed, scansAgents)
  // A profile whose agent is not available degrades to the ordinary draft picker, as archived or
  // changed profiles do; while scanning it appears once the scan confirms its agent.
  const profile = draftProfile?.agent === agent && available ? draftProfile : null
  // Asked for again while the page is open (another project's ＋), it takes the new ones.
  const requested = useCore((s) => home ? null : s.conversationDraftProjects)
  const [projectPaths, setProjectPaths] = useState<string[]>(() => [...(carry?.projects ?? requested?.paths ?? [])])
  useEffect(() => { if (requested) setProjectPaths([...requested.paths]) }, [requested])
  const [worktree, setWorktree] = useState(false)
  // Mentions stay only while the text they mark is unchanged.
  const [draft] = useState(() => carryConversationDraft(composerDraft(composerId), carry))
  // A mode handoff is an explicit new value; seed it once before the input is painted.
  useLayoutEffect(() => { if (carry) saveComposerDraft(composerId, draft) }, [composerId, carry, draft])
  const { value, setText, setValue } = useMentionedText(draft, composerId)
  const { text } = value
  const busy = useComposerPending(composerId).sending > 0
  // The model provider picked, for whichever agent it serves; null is the agent's own account.
  const [pickedProviderId, setProviderId] = useState<string | null>(() => profile ? profile.modelProvider ?? null : initial ? initial.modelProvider ?? null : carry?.modelProvider ?? (agent ? usePreferences.getState().defaultProviders[agent] : null) ?? null)
  const homeReady = useCore((s) => home && s.connection === 'connected' && Boolean(!s.rpc?.features.includes('environment') || s.environmentSettled))
  useLayoutEffect(() => {
    if (!homeReady || agent || text || value.mentions.length) return
    const state = useCore.getState()
    const preferred = defaultAgent(state.tasks, state.conversations)
    if (!preferred || !installed.includes(preferred)) return
    setAgent(preferred)
    setProviderId(usePreferences.getState().defaultProviders[preferred] ?? null)
  }, [homeReady, agent, installed, text, value.mentions.length])
  // A selection made before the scan (or carried in) cannot outlive it when that agent is not here.
  useEffect(() => {
    if (scanningAgents || installed.length === 0 || !agent || installed.includes(agent)) return
    const next = installed[0]
    if (!next) return
    setAgent(next)
    setProviderId(usePreferences.getState().defaultProviders[next] ?? null)
    setPicks({})
  }, [scanningAgents, installed, agent])
  // DeepSeek Harness drafts always use DSH's own configuration, never a Curia provider.
  const providerId = agent === 'dsh' ? null : profile ? profile.modelProvider ?? null : pickedProviderId
  const pickKey = agent ? `${agent}|${providerId ?? ''}` : null
  // Keep selections scoped to their runner and provider, including the initial reused configuration.
  const modeKey = agent ? draftModeKey(agent, providerId) : null
  const [modes, setModes] = useState<Record<string, ChatPermissionMode>>(() => {
    const mode = ChatPermissionMode.safeParse(initial?.permissionMode)
    // DSH drafts ignore the provider a reused older configuration recorded; key the mode the same way.
    const initialProvider = initial?.agent === 'dsh' ? null : initial?.modelProvider
    return initial && mode.success ? { [draftModeKey(initial.agent, initialProvider)]: mode.data } : {}
  })
  // A model or effort left unpicked is the agent's own default, which the start does not pass.
  const [picks, setPicks] = useState<DraftPicks>(() => initialDraftPicks(initial, profile, carry, providerId))
  const providers = useCore((s) => s.modelProviders)
  const providerOf = (kind: AgentKind | null) => providerFor(providers, providerId, kind)
  // The account picked for each agent, kept for the conversation; unpicked follows the active one.
  const [accountPicks] = useState<Partial<Record<AgentKind, string>>>(() => {
    const initialAccount = initial ? reusableAgentAccount(useCore.getState().accounts, initial.agent, initial.account, providerId) : null
    return initial && initialAccount ? { [initial.agent]: initialAccount } : {}
  })
  const pickedAccount = agent ? reusableAgentAccount(accounts, agent, accountPicks[agent], providerId) : null
  // Each agent's models (a provider's where it runs on one), shared across drafts and pickers.
  const rpc = useCore((s) => s.rpc)
  const deferStart = rpc?.features.includes('deferred-conversation-start') ?? false
  const optionsSupported = useChatOptionsSupported()
  const chatImagesSupported = useChatImagesSupported()
  const imagesSupported = chatImagesSupported
  const mentionsSupported = useFileMentionsSupported()
  const pastedTextSupported = usePastedTextSupported()
  // The primary project's branch: where its worktree starts, or what it is switched to; null keeps
  // the one checked out. Picked again for each primary.
  const startBranchSupported = useStartBranchSupported()
  // A worktree needs every project to be a git repo; core without projects.branches cannot say.
  const nonGit = useNonGitProjects(startBranchSupported ? projectPaths : [])
  const worktreesSupported = useConversationWorktreesSupported()
  const worktreeOffered = worktreesSupported && projectPaths.length > 0 && nonGit.size === 0
  const inWorktree = worktree && worktreeOffered
  const primary = startBranchSupported ? (projectPaths[0] ?? null) : null
  const branches = useProjectBranches(primary)
  const [branch, setBranch] = useState<string | null>(null)
  useEffect(() => setBranch(null), [primary])
  const startBranch = branches.options?.git ? branch : null
  const attached = useComposerImages(draft.images, composerId)
  useComposerInsertions(composerId, (insertion) => {
    setValue((current) => appendComposerInsertion(current, insertion))
    attached.setImages((current) => mergeComposerImages(current, insertion.images))
  })
  const width = usePreferences((s) => s.chatWidth)
  const typeface = useChatTypeface()
  const chatCommands = useCore((s) => s.chatCommands)
  const discoveredCommands = useAgentCommands(agent ? {
    agent, projectPaths, ...(profile ? { profileId: profile.id } : {}),
    ...(providerId ? { modelProvider: providerId } : {}),
    ...(pickedAccount ? { account: pickedAccount } : {})
  } : null, commandQuery(text) !== null)
  const commandEntries = useMemo(() => [...antumiEntries(chatCommands, projectPaths), ...agentEntries(discoveredCommands.commands ?? [])], [chatCommands, projectPaths, discoveredCommands.commands, getLocale()])

  const provider = providerOf(agent)
  const key = agent ? providerId ? `${agent}|${providerId}|${provider?.revision ?? 'missing'}` : agent : null
  // Not through perform: an older core without the method just offers no models.
  const catalog = useChatCatalog(rpc, optionsSupported ? key : null, agent, providerId)
  // A page starts where the agent was last started from it; a provider's models are its own.
  const draftChoices = usePreferences((s) => s.draftChoices)
  const remembered = agent && !providerId && !profile ? draftChoices[agent] : undefined
  const { pick, selectedModel, modelId } = resolveDraftModel(picks, agent, providerId, profile, remembered, catalog)
  const model = catalog?.models.find((each) => each.id === modelId)
  const efforts = model?.efforts ?? []
  // Every fresh draft asks for approval. Explicit picks stay scoped to this draft, and read-only profiles stay read-only.
  const activeBackend = useAgentBackend(agent)
  const offeredModes = agent ? startModes(agent, model, activeBackend) : []
  const chosenMode = modeKey ? modes[modeKey] : undefined
  const mode = profile?.capability === 'readOnly' && agent ? agentDescriptor(agent).readOnlyMode : agent ? (chosenMode && offeredModes.includes(chosenMode) ? chosenMode : offeredModes.includes('ask') ? 'ask' : defaultStartMode(agent, offeredModes)) : null
  const effort = pick.effort && (!catalog || efforts.includes(pick.effort)) ? pick.effort : null
  // The agent will work in the first project picked.
  const mentionMenu = useChatMentionMenu({ value, setText, setValue, roots: projectPaths, cwd: projectPaths[0] ?? null, agent, draft: { profileId: profile?.id, permissionMode: mode ?? undefined, ...startOptions() } })
  const commandMenu = useChatCommandMenu({ text, entries: commandEntries, agentLabel: agent ? agentLabel(agent) : '', input: mentionMenu.inputProps.input, completeOnly: true, loading: discoveredCommands.loading, sendCommand: () => {} })
  const files = useComposerFiles({
    conversationId: null, draftId: composerId, cwd: projectPaths[0] ?? null, input: mentionMenu.inputProps.input, setValue, addImages: attached.add,
    images: imagesSupported, mentions: mentionsSupported, pastes: pastedTextSupported, readOnly: busy
  })
  // Written out for the agent picked when it goes, which may not be the one picked before.
  const writtenMessage = agent ? writeMentionedText(value, agent, projectPaths[0] ?? null) : { text, references: [] }
  const written = writtenMessage.text

  const settingsLoading = Boolean(initial && agent && optionsSupported && catalog === undefined)
  const canSend = available && !busy && !settingsLoading && !lostPastes(value) && attached.uploading === 0 && files.pasting === 0 && (text.trim() !== '' || attached.images.length > 0)
  const prediction = useComposerPrediction({ route: agent ? { agent, modelProvider: providerId, account: pickedAccount, model: selectedModel } : null,
    draft: text, input: mentionMenu.inputProps.input,
    allowed: !profile && !busy && !settingsLoading && !value.mentions.length && !attached.images.length && !attached.uploading && !files.pasting })
  // The model a start would run, as quota windows name models; unknown until its catalog is in.
  const modelFor = (kind: AgentKind) => {
    const models = cachedChatCatalog(rpc, catalogKey(kind, providerOf(kind)))?.models ?? []
    const id = (kind === agent ? selectedModel : picks[`${kind}|${providerId ?? ''}`]?.model) ?? models.find((each) => each.isDefault)?.id
    return modelText(models.find((each) => each.id === id))
  }
  const remember = (choice: DraftChoice) => {
    if (agent && !providerId && !profile) setPreference('draftChoices', { ...draftChoices, [agent]: { ...draftChoices[agent], ...choice } })
  }
  const choose = (next: { model?: string; effort?: string }) => {
    if (!pickKey) return
    setPicks({ ...picks, [pickKey]: next })
    remember({ model: next.model ?? modelId ?? undefined, effort: next.effort })
  }
  const discussionProvidersSupported = useDiscussionModelProvidersSupported()
  const toGroup = () => ({
    text: withoutFileMentions(value).text, projects: projectPaths, agent,
    ...(providerId && discussionProvidersSupported ? { modelProvider: providerId } : {}),
    model: provider && !discussionProvidersSupported ? null : selectedModel,
    squadId: carry?.squadId, images: attached.images, sourceDraftId: composerId, sourceDiscussionDraftKey: carry?.sourceDiscussionDraftKey,
    files: [...new Set(value.mentions.flatMap(({ target }) => target.kind === 'file' && !isHeldPaste(target) ? [target.path] : []))]
  })
  const groupBlocked = profile ? t('DraftModeSwitch.profileBlocks') : value.mentions.some(({ target }) => isHeldPaste(target)) ? t('DiscussionAttachments.longPaste') : null

  const chosen = {
    ...(optionsSupported ? { permissionMode: mode ?? undefined, ...(selectedModel ? { model: selectedModel } : {}), ...(effort ? { effort } : {}) } : {}),
    ...(providerId ? { modelProvider: providerId } : {}),
    ...(pickedAccount ? { account: pickedAccount } : {}),
    ...(profile ? { profileId: profile.id } : {})
  }
  // A start on a provider spends its plan, not the agent's own quota.
  const quotaAllows = async (kind: AgentKind) => Boolean(providerId) || confirmQuota(kind, modelFor(kind))
  const where = { projectPaths, ...(inWorktree ? { worktree: true } : {}), ...(startBranch ? { branch: startBranch } : {}) }
  // The page is how a chat start begins, as settings choose; a terminal start has its dialog.
  const create = async () => {
    if (!agent || !draftAgentAvailable(agent, installed, scansAgents) || !await quotaAllows(agent)) return null
    return perform((rpc) => rpc.call('conversations.create', { agent, ...where, ...(deferStart ? { deferStart: true, ...(rpc.features.includes('deferred-workspace') ? { deferWorkspace: true } : {}) } : {}), ...startOptions(), ...chosen }))
  }
  // Open before launching; the first message keeps its own delivery and retry state.
  const send = async () => {
    if (composerPending(composerId).sending) return
    if (lostPastes(value)) {
      useCore.setState({ error: t('composerFiles.pasteLost') })
      return
    }
    const expanded = expandDraftInput(writtenMessage, commandEntries, value)
    if (expanded !== null) {
      setValue(expanded)
      return
    }
    if (!canSend || composerPending(composerId).uploading || composerPending(composerId).pasting) return
    const submitted = composerDraft(composerId)
    const work = beginComposerWork(composerId, 'sending', 1)
    try {
      const created = await create()
      if (!created) return
      // The long pastes go to the conversation now that there is one, their paths into the message.
      const resolved = await keepHeldPastes(created.id, value)
      if (!resolved) return
      const kept = agent ? writeMentionedText(resolved, agent, projectPaths[0] ?? null) : writtenMessage
      const message = kept.text.trim()
      if (await openWithFirstMessage(created, message, attached.images, deferStart, messageReferences(kept, message))) {
        if (composerDraft(composerId) === submitted && !composerPending(composerId).uploading && !composerPending(composerId).pasting) saveComposerDraft(composerId, EMPTY_DRAFT)
        releaseHeldPastes(value)
        if (carry?.sourceDiscussionDraftKey) clearTransferredDiscussionDraft(carry.sourceDiscussionDraftKey, carry)
      }
    } finally { finishComposerWork(work) }
  }
  const environmentRetryButton = (
    <button type="button" className="link-button" disabled={retryingEnvironment} onClick={() => void retryEnvironment()}>
      {t(retryingEnvironment ? 'InstalledAgentsSettings.scanning' : 'InstalledAgentsSettings.scanAgain')}
    </button>
  )
  return (
    <section className="detail terminal-view conversation-view conversation-draft-page" aria-label={t('ConversationDraft.newConversation')}>
      {!profile && (
        <header className="detail-header conversation-header chat-draft-heading">
          <h2 className="chat-draft-title">{t('ConversationDraft.newConversation')}</h2>
          <DraftModeSwitch mode="single" carry={toGroup} blocked={groupBlocked} disabled={busy || attached.uploading > 0 || files.pasting > 0} />
        </header>
      )}
      <div className="terminal-body">
        <div className="chat-view" data-width={width} {...typeface}>
          <div className="chat-list chat-draft">
            <div className="chat-draft-start">
              {profile ? (
                <div className="chat-draft-profile">
                  <AgentAvatar id={profile.id} />
                  <div className="chat-draft-profile-identity">
                    <h2 className="chat-draft-title">{profile.name}</h2>
                    {profile.description && <p className="chat-draft-profile-description muted">{profile.description}</p>}
                  </div>
                </div>
              ) : null}
              {!profile && <div className="chat-draft-selection">
                <h3 className="chat-draft-section-title">{t('AgentProfiles.engine')}</h3>
                {scanState === 'pending' ? <p className="chat-draft-agents-scanning muted" role="status">{t('ConversationDraft.scanningAgents')}</p>
                : scanState === 'failed' ? <div className="chat-draft-agents-empty" role="alert">
                  <span>{environmentError ? t('InstalledAgentsSettings.scanFailed', { reason: humanizeRpcError(environmentError) }) : t('ConversationDraft.agentsScanFailed')}</span>
                  {environmentRetryButton}
                </div>
                : installed.length === 0 ? <div className="chat-draft-agents-empty" role="status">
                  <span>{t('ConversationDraft.noAgentsFound')}</span>
                  <button type="button" className="link-button" onClick={() => setSettingsOpen(true, 'agents')}>{t('ConversationDraft.checkAgentsInSettings')}</button>
                </div>
                : <div className="chat-draft-agents" role="radiogroup" aria-label={t('AgentProfiles.engine')}>
                {installed.map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    role="radio"
                    aria-checked={agent === kind}
                    className="chat-draft-agent"
                    title={agentLabel(kind)}
                    disabled={busy}
                    onClick={() => { setAgent(kind); setProviderId(usePreferences.getState().defaultProviders[kind] ?? null); setPicks({}) }}
                  >
                    <AgentIcon agent={kind} />
                    <span>{agentLabel(kind)}</span>
                    {!providerOf(kind) && recommendation?.agent === kind && <RecommendedMark recommendation={recommendation} />}
                  </button>
                ))}
                </div>}
                {scanState === 'cached-failed' && <div className="chat-draft-agents-empty" role="status">
                  <span>{t('ConversationDraft.agentsRefreshFailed')}</span>
                  {environmentRetryButton}
                </div>}
              </div>}
              {!profile && <DraftHistorySessions />}
              {from && <p className="chat-draft-hint muted" title={t('ConversationDraft.usingTheConfigurationOfWithAFreshConversation', { value1: maskedCredentialTitle(from.title) })}>{t('ConversationDraft.reuseShort')}</p>}
              <OtherProjectsHint agent={agent} projectCount={projectPaths.length} />
            </div>
          </div>
          <div className="chat-dock">
            <div className="chat-dock-header chat-draft-projects">
              <ProjectPicker summary projects={projectPaths.map((path) => ({ path, worktreePath: null }))} onChange={setProjectPaths} locked={busy} />
              {branches.options?.git && (
                <DraftBranchPicker
                  options={branches.options}
                  picked={branch}
                  worktree={inWorktree}
                  locked={busy}
                  onOpen={branches.refresh}
                  onPick={setBranch}
                />
              )}
              {worktreeOffered && (
                <label
                  className="chat-draft-worktree"
                  data-tooltip-side="top"
                  data-tooltip={startBranchSupported
                    ? t('ConversationDraft.createABranchAndWorktreeForEachProject')
                    : t('ConversationDraft.createABranchAndWorktreeFromEachProject')}
                >{tr('ConversationDraft.newWorktree', { value1: <input type="checkbox" checked={worktree} disabled={busy} onChange={(event) => setWorktree(event.target.checked)} /> })}</label>
              )}
            </div>
            <div
              className="chat-input-card"
              data-working={busy || undefined}
              onDragOver={files.onDragOver}
              onDropCapture={files.onDropCapture}
            >
              {commandMenu.menu}
              {mentionMenu.menu}
              {imagesSupported && <ChatImageStrip images={attached.images} uploading={attached.uploading} onRemove={attached.remove} />}
              <MentionField
                value={value}
                setValue={setValue}
                {...commandMenu.inputProps}
                {...mentionMenu.inputProps}
                autoFocus
                readOnly={busy}
                prediction={prediction.current}
                aria-label={t('ConversationDraft.firstMessage')}
                placeholder={draftPlaceholder(available, agent)}
                onPasteCapture={(event) => {
                  if (imagesSupported && !busy) attached.handlers.onPaste(event)
                  files.onPasteCapture(event)
                }}
                onKeyDownCapture={(event) => {
                  if (commandMenu.onKeyDown(event) || mentionMenu.onKeyDown(event) || prediction.onKeyDown(event) || !sendsMessage(event)) return
                  event.preventDefault()
                  void send()
                }}
              />
              <div className="chat-options">
                {(imagesSupported || files.picksFiles) && <ChatAddMenu disabled={busy} onAdd={attached.add} onFiles={files.picksFiles ? files.addPicked : undefined} />}
                {agent && optionsSupported && (
                  <PermissionPicker
                    value={mode}
                    options={permissionOptions(agent, offeredModes)}
                    tone={modeTone(mode)}
                    disabled={busy || profile?.capability === 'readOnly'}
                    onChange={(value) => {
                      const picked = ChatPermissionMode.safeParse(value)
                      if (!picked.success || !modeKey) return
                      setModes({ ...modes, [modeKey]: picked.data })
                    }}
                  />
                )}
                {agent && optionsSupported && (
                  <>
                    <span className="chat-dock-spacer" />
                {catalog === undefined && <span className="chat-options-loading" role="status" aria-label={t('AgentModelPicker.loadingModels')}><span aria-hidden="true" /></span>}
                    {catalog === null && <ModelsUnavailableNote agent={agent} provider={providerId} />}
                    {catalog && (
                      <ChatModelPicker
                        models={catalog.models.map((each) => ({ value: each.id, label: each.label, description: each.description, suffix: modelMeta(each), efforts: each.efforts.map((one) => ({ value: one, label: effortLabel(one) })) }))}
                        model={modelId}
                        effort={effort}
                        disabled={busy}
                        onModel={(value) => {
                          const next = catalog.models.find((each) => each.id === value)
                          // An effort the new model does not take goes with the old one.
                          if (next) choose({ model: next.id, effort: pick.effort && next.efforts.includes(pick.effort) ? pick.effort : undefined })
                        }}
                        onEffort={(value) => choose({ ...pick, effort: value })}
                      />
                    )}
                  </>
                )}
                <button
                  type="button"
                  className="chat-input-button" data-tooltip-side="top-end"
                  aria-label={sendLabel}
                  data-tooltip={busy && agent ? (inWorktree ? t('ConversationDraft.creatingWorktreeAndStarting', { value1: agentLabel(agent) }) : t('ChatComposer.starting', { value1: agentLabel(agent) })) : sendLabel}
                  disabled={!canSend}
                  onClick={() => void send()}
                >
                  <SendIcon />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
