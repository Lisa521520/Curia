// Modified for Curia; see MODIFICATIONS.md.
import { forgetComposerDraft } from './composer-drafts'
import { readBootCache, writeBootCache } from './boot-cache'
import { onCacheScopeChange } from './backend-cache'
import { resolveBackendCacheScope } from './backend-location-state'
import type { AgentProfile, AutoInvestigationRun, CoreEndpoint, WorkFailureNotice } from '@antumi/protocol'
import type { SearchCategory } from './search-palette'
import { mergeCliStatuses } from './agent-cli-state'
import { getLocale, t } from './i18n'
import { AGENT_KINDS, accountsSupported, activeAccount, forChannels, isHelper, usageAccount, type AccountKey, type AgentAccounts } from '@antumi/protocol'
import { useMemo } from 'react'
import { create } from 'zustand'
import {
  RpcError,
  conversationFinished,
  USAGE_WINDOW_KINDS,
  connectRpc,
  coreUrl,
  type ChatImage,
  type AgentCliStatus,
  type AgentKind,
  type AgentProxyStatus,
  type AgentProxyTestResult,
  type AgentUsage,
  type ResetCreditOutcome,
  type LoginNotice,
  type LoginPrompt,
  type RpcConnection,
  type RpcNotificationName,
  type RpcNotificationParams,
  type Routine,
  type RpcParams,
  type RpcResult,
  type SourceDescriptor,
  type SourceInbox,
  type SourceUpdateSummary,
  type SourceWriteback,
  type SourceUpdateTarget,
  type SourceProblem,
  type SourceTaskDraft,
  type TaskSource,
  type Task,
  type Terminal,
  type TerminalCommand,
  type Bookmark,
  type BookmarkFields,
  type BookmarkImport,
  type SavedChatCommand,
  type SkillRepo,
  type McpServer,
  type ModelProvider,
  type Conversation,
  type ConversationConfiguration,
  type ComputerAwakeStatus,
  type ChatSettings,
  type Environment,
  type ScheduledRun,
  type Discussion,
  type DiscussionFormat,
  type Squad,
  type SquadRun,
  type SquadPlanRef,
  type PullRequestLink,
  type PluginInfo
} from '@antumi/protocol'
import { findPluginPage, type PluginPageRef } from './plugin-pages'
import { forgetPluginPageFiles } from './plugin-page-files'
import { receiveChatDelta, receiveChatItems } from './chat-state'
import { forgetDiscussionPosts, receiveDiscussionPosts } from './discussions'
import { fileScopeKey, forgetFileTabs, type FileScope } from './file-tabs'
import { usePreferences } from './preferences'
import { canSplit, closePane, existingPanes, panesAfterSelect, panesBeside, restorePanes, shownPanes, splitPanesOf, type SplitPanes } from './conversation-split'
import type { BrowserStatus } from '@antumi/protocol'
import { focusBrowserConversation, focusBrowserTab, receiveBrowserTabs } from './browser-state'
import type { InspectorTab } from './components/Inspector'
import type { ChatEdit, InspectorFile } from './inspector-file'
import { resolveCoreEndpoint } from './core-endpoint'
import { agentLabel, humanizeRpcError, reasonText } from './labels'
import { accountName } from './agent-accounts'
import { askProjectTrust } from './project-trust'
import { receiveTodoOverview, receiveTodos } from './conversation-todos'
import { openUtilityPanel, visibleUtilityPanelOrder, type UtilityPanelKind, type UtilityPanelsOpen } from './utility-panel-order'
import { closePanelWindow, focusPanelWindow, sendPanelCommand } from './desktop-bridge'
import type { PanelKind } from '../../shared/panel-window'
import { exclusivePanels } from './side-panels'
import { actionableItems, type ActionableItem } from './attention'
import { attentionSummaryMode, fetchAttentionSummaries, replaySummaryChanges, type AttentionSummaryMode } from './attention-summaries'
import { invalidateChatCatalog } from './agent-models'

export type ConnectionState = 'waiting-for-core' | 'connecting' | 'connected'

// What the right-hand pane shows for the selected task.
// terminal: a task's agent in a terminal · chat: a task started in the chat view, in its chat
export type TaskView = 'detail' | 'chat'
// plugin: a page a plugin ships (pluginPage), full size in the main pane.
export type Section = 'tasks' | 'conversations' | 'discussions' | 'squads' | 'plugin'

// A sign-in this window started. The flow lives in core and ends if the connection drops.
export type LoginState = {
  provider: string
  instance: string
  name: string
  flowId: string
  prompt: { promptId: string; prompt: LoginPrompt } | null
  notices: LoginNotice[]
  // Set once core reports the flow finished.
  result: { account: string | null; problem: SourceProblem | null } | null
}

export type CoreState = {
  connection: ConnectionState
  rpc: RpcConnection | null
  workFailure: WorkFailureNotice | null
  // The latest automatic run core stopped because its issue changed, or whose question on the
  // issue went unanswered, to tell the user of.
  sourceRunStopped: AutoInvestigationRun | null
  tasks: Record<string, Task>
  conversations: Record<string, Conversation>
  // Conversations whose turn finished while the user was elsewhere, until they look.
  unseen: Readonly<Record<string, true>>
  section: Section
  selectedConversationId: string | null
  // The page a new conversation starts from while chats are the default (see ConversationDraft), and
  // whether it starts one agent or a group chat.
  conversationDraft: boolean
  conversationDraftMode: DraftMode
  // What the page carries over when it switches between one agent and a group: what was written,
  // the projects, and the agent picked. A new object each time, so each switch applies.
  conversationDraftCarry: DraftCarry | null
  // The group draft the open new-conversation page is editing, so browser capture can append to
  // its topic; null while the page is on the single-chat draft.
  conversationDraftDiscussionKey: string | null
  // Group chats as core keeps them; empty on a core without them.
  agentProfiles: Record<string, AgentProfile>
  // What each saved agent remembers, as core last listed it: asked for by whatever shows it (see
  // watchAgentMemories), so an agent nothing has shown yet has no entry here.
  agentMemories: Record<string, AgentMemoryList>
  // Why core's latest listing of an agent's memory failed, for where it is shown to say and to ask
  // again; gone once one is asked for.
  agentMemoryProblems: Record<string, string>
  agentProfilesTab: 'profiles' | 'squads'
  draftProfileId: string | null
  squads: Record<string, Squad>
  squadRuns: Record<string, SquadRun>
  selectedSquadId: string | null
  squadDraft: boolean
  squadLaunch: boolean
  squadPlan: SquadPlanRef | null
  discussions: Record<string, Discussion>
  selectedDiscussionId: string | null
  // The plugin page the plugin section shows.
  pluginPage: PluginPageRef | null
  // The plugins core runs, as it last said; null until it does, or on a core without them.
  plugins: PluginInfo[] | null
  // The group a new group chat copies, if any: a new object each time, so the page starts over.
  discussionDraftFrom: { discussion: Discussion } | null
  // The projects the new-conversation page was last asked to start with; a new object each time, so
  // asking again applies again.
  conversationDraftProjects: { paths: readonly string[] } | null
  // The inbox issue the new conversation is to look into; null for an ordinary one.
  conversationDraftIssue: DraftIssue | null
  // A fresh settings snapshot; its key also keeps this composer's input separate from other drafts.
  conversationDraftFrom: { key: string; title: string; configuration: ConversationConfiguration } | null
  taskMemberConversationId: string | null
  selectedId: string | null
  view: TaskView
  // The inspector beside a task's terminal or chat, kept open from one task to the next, on the
  // tab last shown; a chat task's plan tab shows taskInspectorPlan (an item key; null: the newest).
  inspectorOpen: boolean
  taskInspectorTab: InspectorTab
  taskInspectorPlan: string | null
  // A conversation's, which the user opens, or a plan the agent proposes; on the tab last shown.
  conversationInspectorOpen: boolean
  conversationInspectorTab: InspectorTab
  // The delegation a card's 详情 named, picked out on the inspector's 委派 page; null for none.
  agentCallFocus: string | null
  // One explicit detail navigation; the inspector consumes it when that record is mounted.
  agentCallReveal: { id: string } | null
  // The plan its plan tab shows, by item key; null for the newest.
  conversationPlan: string | null
  gitRevision: number
  inspectorFile: InspectorFile | null
  // A turn's edit a chat should bring into view; seq tells a repeat of the same one apart.
  chatReveal: (ChatEdit & { seq: number }) | null
  // The hosted browser as core last reported it; null until core says, or on a core without one.
  browser: BrowserStatus | null
  awake: ComputerAwakeStatus | null
  // Whether this connection's awake status has answered (or failed). The button hides rather than
  // holding its slot forever when a core that lists keep-awake cannot report its status.
  awakeSettled: boolean
  // How chats run, as core keeps them; null until core says, or on a core without them.
  chatSettings: (ChatSettings & { historyAccessUpgraded?: true }) | null
  // What core found of git and the agent CLIs; null until it says, or on a core that does not look.
  agentCli: Partial<Record<AgentKind, AgentCliStatus>>
  environment: Environment | null
  // Whether this connection's own scan has answered (or failed). A cached environment can paint
  // the page earlier, but the startup skeleton waits for this so the first screen is not stale.
  environmentSettled: boolean
  environmentError: string | null
  newTaskOpen: boolean
  // What the new task dialog starts from when it opens on a task already begun, as the board's quick add hands over.
  newTaskDraft: NewTaskDraft | null
  taskLaunchId: string | null
  taskLaunchDirect: boolean
  // Tasks whose start this window is waiting on: their chat shows that it is coming.
  startingTasks: readonly string[]
  settingsOpen: boolean
  // Which settings section to show when settings open; null keeps the first.
  settingsSection: string | null
  // The inbox tab last shown, as an inboxKey; the tabs appear once two sources are signed in.
  inboxTab: string | null
  // Git keeps its selected checkout while the user navigates.
  gitPanelOpen: boolean
  gitMaximized: boolean
  gitLocation: { project: string; workspace: string } | null
  // Worktrees open as a page over the current content.
  worktreesOpen: boolean
  // The routines as core keeps them, each with how many of its runs the user has yet to look at;
  // empty on a core without them.
  routines: Routine[]
  // The getting-started guide stands in the overview's place until anything else is opened.
  guideOpen: boolean
  attentionSummaryMode: AttentionSummaryMode | null
  attentionSummaryLoading: boolean
  attentionSummaryError: string | null
  // What is scheduled to start later, open ones first in the order they go; empty from a core without.
  schedules: ScheduledRun[]
  error: string | null
  // null until core answers usage.list; an older core without it leaves it null. Each agent's
  // active account's reading; accountUsage holds every account's.
  usage: Partial<Record<AgentKind, AgentUsage>> | null
  accountUsage: AgentUsage[]
  // The agents' accounts (Settings → 账号), on a core that keeps them.
  accounts: AgentAccounts | null
  // The agent whose usage card to open, asked from outside the status bar (a quota notification);
  // the status bar clears it once open.
  usageCardAgent: AgentKind | null
  // null until core answers sources.list.
  sources: SourceDescriptor[] | null
  sourceUpdates: Record<string, SourceUpdateSummary>
  // Writing back to a task's or conversation's issue, by target, as last loaded or told.
  sourceWriteback: Record<string, SourceWriteback>
  // Each task's pull requests (feature pull-requests), every repo's, as core last told.
  pullRequests: Record<string, PullRequestLink[]>
  inboxes: Record<string, SourceInbox>
  // Shells in the app's terminal panel, oldest first. The panel only hides them; they keep running.
  terminals: Terminal[]
  // terminals.open calls still in flight, so the panel shows opening instead of the empty state.
  openingTerminals: number
  terminalPanelOpen: boolean
  terminalMaximized: boolean
  portsPanelOpen: boolean
  portsMaximized: boolean
  filesPanelOpen: boolean
  filesMaximized: boolean
  // Folders the user picked in the files panel over what they look at, while they still look at it
  // (the context it was picked in); null to follow it.
  filesFolders: { scope: FileScope; context: string } | null
  // The go-to-file box over the files panel's folders (⌘P).
  // The ⌘K search, open on this category; null while closed.
  search: SearchCategory | null
  // The browser panel in the shared utility dock: every tab there is, the user's own included.
  browserPanelOpen: boolean
  browserMaximized: boolean
  // Panels showing in a window of their own, so the dock leaves them out.
  panelWindows: PanelKind[]
  // Top to bottom among the utility panels that are open; reopening one moves it to the end.
  utilityPanelOrder: UtilityPanelKind[]
  activeTerminalId: string | null
  // Commands kept for the terminal panel, oldest first; empty from a core that keeps none.
  terminalCommands: TerminalCommand[]
  // Pages kept for the built-in browser, oldest first; empty from a core that keeps none.
  bookmarks: Bookmark[]
  // Bumped when core says the browser history changed, so what shows it asks again.
  browserHistoryVersion: number
  // The user's own chat commands, oldest first; empty from a core that keeps none.
  chatCommands: SavedChatCommand[]
  // The skills repositories core installed; empty from a core without a library.
  skillRepos: SkillRepo[]
  // The user's MCP servers (Settings → MCP), on a core that keeps them.
  mcpServers: McpServer[]
  // The user's model providers (Settings → 服务商), on a core that keeps them.
  modelProviders: ModelProvider[]
  login: LoginState | null
}

export const useCore = create<CoreState>()(() => {
  const cached = readBootCache()
  return {
  connection: 'connecting',
  rpc: null,
  workFailure: null,
  sourceRunStopped: null,
  tasks: cached.tasks ?? {},
  conversations: cached.conversations ?? {},
  unseen: {},
  section: 'conversations',
  selectedConversationId: null,
  conversationDraft: false,
  conversationDraftProjects: null,
  conversationDraftIssue: null,
  conversationDraftFrom: null,
  agentProfiles: {},
  agentMemories: {},
  agentMemoryProblems: {},
  agentProfilesTab: 'profiles',
  draftProfileId: null,
  squads: {},
  squadRuns: {},
  selectedSquadId: null,
  squadDraft: false,
  squadLaunch: false,
  squadPlan: null,
  discussions: {},
  selectedDiscussionId: null,
  pluginPage: null,
  plugins: null,
  discussionDraftFrom: null,
  conversationDraftMode: 'single',
  conversationDraftCarry: null,
  conversationDraftDiscussionKey: null,
  taskMemberConversationId: null,
  selectedId: null,
  view: 'detail',
  inspectorOpen: false,
  taskInspectorTab: 'changes',
  taskInspectorPlan: null,
  conversationInspectorOpen: false,
  conversationInspectorTab: 'changes',
  agentCallFocus: null,
  agentCallReveal: null,
  conversationPlan: null,
  gitRevision: 0,
  inspectorFile: null,
  chatReveal: null,
  browser: null,
  awake: null,
  awakeSettled: false,
  chatSettings: null,
  agentCli: {},
  environment: cached.environment ?? null,
  environmentSettled: false,
  environmentError: null,
  newTaskOpen: false,
  newTaskDraft: null,
  taskLaunchId: null,
  taskLaunchDirect: false,
  startingTasks: [],
  settingsOpen: false,
  settingsSection: null,
  inboxTab: null,
  gitPanelOpen: false,
  gitMaximized: false,
  gitLocation: null,
  worktreesOpen: false,
  guideOpen: false,
  attentionSummaryMode: null,
  attentionSummaryLoading: true,
  attentionSummaryError: null,
  schedules: [],
  routines: [],
  error: null,
  usage: null,
  accountUsage: [],
  accounts: null,
  usageCardAgent: null,
  sources: null,
  sourceUpdates: {},
  sourceWriteback: {},
  pullRequests: {},
  inboxes: {},
  terminals: [],
  openingTerminals: 0,
  terminalPanelOpen: false,
  terminalMaximized: false,
  portsPanelOpen: false,
  portsMaximized: false,
  filesPanelOpen: false,
  filesMaximized: false,
  filesFolders: null,
  search: null,
  browserPanelOpen: false,
  browserMaximized: false,
  panelWindows: [],
  utilityPanelOrder: [],
  activeTerminalId: null,
  terminalCommands: [],
  bookmarks: [],
  browserHistoryVersion: 0,
  chatCommands: [],
  skillRepos: [],
  mcpServers: [],
  modelProviders: cached.modelProviders ?? [],
  login: null
  }
})

// Keep the sidebar's summaries and readiness fresh in the background; next launch paints the whole
// window from them before core answers. A request popup asks for no providers, so its writes keep
// the ones the app cached rather than replacing them with an empty list.
let bootCacheWritesProviders = true
function writeCurrentBootCache(): void {
  const now = useCore.getState()
  writeBootCache({ conversations: now.conversations, tasks: now.tasks, ...(now.environment ? { environment: now.environment } : {}), ...(bootCacheWritesProviders ? { modelProviders: now.modelProviders } : {}) })
}
let bootCacheTimer: ReturnType<typeof setTimeout> | null = null
useCore.subscribe((state, previous) => {
  if (state.conversations === previous.conversations && state.tasks === previous.tasks &&
    state.environment === previous.environment && state.modelProviders === previous.modelProviders) return
  if (bootCacheTimer) clearTimeout(bootCacheTimer)
  bootCacheTimer = setTimeout(() => {
    bootCacheTimer = null
    writeCurrentBootCache()
  }, 400)
})

// A chosen backend that did not start ran here instead; paint this machine's caches, not the ones
// staged for the backend it chose. A connected window's lists are already the running backend's;
// its own environment scan replaces any readiness cached for the backend it left. Caches were held
// back until this scope was known, so a connected window writes what it has loaded now.
onCacheScopeChange(() => {
  const current = useCore.getState()
  if (current.rpc || current.connection === 'connected') {
    writeCurrentBootCache()
    return
  }
  const cached = readBootCache()
  useCore.setState({
    tasks: cached.tasks ?? {},
    conversations: cached.conversations ?? {},
    environment: cached.environment ?? null,
    environmentSettled: false,
    environmentError: null,
    modelProviders: cached.modelProviders ?? []
  })
})

// A page replacing the chat should get the whole workspace. Tools can still be opened there
// explicitly, for example the terminal while installing an agent from settings.
function nonChatPage(s: CoreState, includeSettings = true): string | null {
  if (includeSettings && s.settingsOpen) return 'settings'
  if (s.worktreesOpen) return 'worktrees'
  if (s.section === 'squads') return 'agents'
  if (s.section === 'plugin') return 'plugin'
  if (s.section === 'discussions') return s.selectedDiscussionId ? null : 'discussions'
  if (s.section === 'conversations') return s.selectedConversationId || s.conversationDraft ? null : 'conversations'
  return s.selectedId && s.view === 'chat' ? null : s.selectedId ? 'task-detail' : 'tasks'
}

// A real dispatch announces its new queued record before any subsequent state transitions. The
// inspector is shown only for the chat the user is looking at, never for a list reply or a later
// status notification. Opening history is intentionally not a detail-navigation request.
export function watchNewDelegations(rpc: Pick<RpcConnection, 'on'>, ready: () => boolean = () => true): () => void {
  const seen = new Set<string>()
  const announce = (kind: string, call: { id: string; parentId: string; state: string; createdAt: number; updatedAt: number }, firstAttempt: boolean) => {
    const key = `${kind}:${call.id}`
    if (seen.has(key)) return
    seen.add(key)
    // Both dispatch services save and emit an initial queued record with the same creation and
    // update timestamp (attempt/version zero). Resuming an older call is not a new dispatch.
    if (!ready() || !firstAttempt || call.state !== 'queued' || call.createdAt !== call.updatedAt) return
    const s = useCore.getState()
    if (nonChatPage(s) !== null) return
    if (s.section === 'conversations' && !s.conversationDraft && s.selectedConversationId === call.parentId) {
      if (s.conversationInspectorOpen && s.conversationInspectorTab === 'delegation') return
      useCore.setState({ conversationInspectorOpen: true, conversationInspectorTab: 'delegation', agentCallFocus: null, agentCallReveal: null })
    } else if (s.section === 'tasks' && s.view === 'chat' && !s.taskMemberConversationId && s.selectedId &&
      s.tasks[s.selectedId]?.conversationId === call.parentId) {
      if (s.inspectorOpen && s.taskInspectorTab === 'delegation') return
      useCore.setState({ inspectorOpen: true, taskInspectorTab: 'delegation', agentCallFocus: null, agentCallReveal: null })
    }
  }
  const offAgent = rpc.on('agentCalls.changed', ({ call }) => announce('agent', call, call.attempt === 0))
  const offTeam = rpc.on('squadCalls.changed', ({ call }) => announce('team', call, call.version === 0))
  return () => { offAgent(); offTeam() }
}

// One side of the room beside the content at a time: the terminal, ports or files panel, or an inspector.
useCore.subscribe((next, previous) => {
  // Settings temporarily cover the underlying page. Navigation within or out of settings
  // only closes tools if the underlying workspace has really moved.
  const page = nonChatPage(next, false)
  if (page !== null && page !== nonChatPage(previous, false)) {
    useCore.setState({ ...utilityPanels(next, [], false), inspectorOpen: false, conversationInspectorOpen: false })
    return
  }
  const patch = exclusivePanels(next, previous)
  if (patch) useCore.setState(patch)
})

// A started task opens on its chat until it is closed: that is where the work happens. One under
// review opens with the inspector showing what the agent changed.
export function selectTask(id: string | null, view?: TaskView): void {
  const s = useCore.getState()
  const task = id ? s.tasks[id] : undefined
  const origin = task?.sourceInvestigationConversationId
  if (view !== 'detail' && task?.sourceInvestigationOnly && origin && !s.conversations[origin]?.taskId) {
    selectConversation(origin)
    return
  }
  useCore.setState((s) => {
    const task = id ? s.tasks[id] : undefined
    const review = task?.status === 'review'
    const chat = view ? view === 'chat' && Boolean(task?.conversationId) : task?.conversationId && task.status !== 'done' && task.status !== 'abandoned'
    return {
      selectedId: id,
      // Opening its chat is looking at the reply its row marked as new.
      ...(chat && task?.conversationId ? { unseen: withoutUnseen(s.unseen, task.conversationId) } : {}),
      taskMemberConversationId: null,
      inspectorFile: s.section === 'tasks' && s.selectedId === id ? s.inspectorFile : null,
      section: 'tasks',
      worktreesOpen: false,
      settingsOpen: false,
      view: chat ? 'chat' : 'detail',
      inspectorOpen: review || s.inspectorOpen
    }
  })
}

export function setTaskInspectorTab(tab: InspectorTab): void {
  // A file diff belongs to 变更; leaving that tab drops it, so coming back shows the changes list
  // instead of silently reopening the old diff.
  useCore.setState((s) => ({ taskInspectorTab: tab, inspectorFile: s.taskInspectorTab === tab ? s.inspectorFile : null }))
}

export function showTaskChanges(): void {
  useCore.setState({ inspectorOpen: true, taskInspectorTab: 'changes', inspectorFile: null })
}

export function showInspectorFile(kind: InspectorFile['kind'], id: string, project: string, file: string, edit: ChatEdit | null = null): void {
  useCore.setState((s) => ({
    inspectorFile: { kind, id, project, file, revision: (s.inspectorFile?.revision ?? 0) + 1, edit },
    ...(kind === 'task'
      ? { inspectorOpen: true, taskInspectorTab: 'changes' as const }
      : { conversationInspectorOpen: true, conversationInspectorTab: 'changes' as const })
  }))
}

export function revealChatEdit(edit: ChatEdit): void {
  useCore.setState((s) => ({ chatReveal: { ...edit, seq: (s.chatReveal?.seq ?? 0) + 1 } }))
}

export function clearInspectorFile(): void {
  useCore.setState({ inspectorFile: null })
}

// One of a chat task's plans by item key, or null for its newest.
export function showTaskPlan(key: string | null): void {
  useCore.setState({ inspectorOpen: true, taskInspectorTab: 'plan', taskInspectorPlan: key })
}

// Older cores list only free conversations, so a task's view may still need its summary. Reports
// whether the conversation is now in the store, so a panel showing it can offer a retry.
export async function loadConversation(id: string): Promise<boolean> {
  const conversation = await perform((rpc) => rpc.call('conversations.get', { id }))
  if (conversation === null) return false
  useCore.setState((s) => ({ conversations: { ...s.conversations, [conversation.id]: conversation } }))
  return true
}

export function setInspectorOpen(open: boolean): void {
  useCore.setState({ inspectorOpen: open })
}

export function setConversationInspectorOpen(open: boolean): void {
  useCore.setState({ conversationInspectorOpen: open })
}

export function setConversationInspectorTab(tab: InspectorTab): void {
  useCore.setState((s) => ({ conversationInspectorTab: tab, inspectorFile: s.conversationInspectorTab === tab ? s.inspectorFile : null }))
}

export function showConversationChanges(): void {
  useCore.setState({ conversationInspectorOpen: true, conversationInspectorTab: 'changes', inspectorFile: null })
}

// One of the conversation's plans by item key, or null for its newest.
export function showConversationPlan(key: string | null): void {
  useCore.setState({ conversationInspectorOpen: true, conversationInspectorTab: 'plan', conversationPlan: key })
}

export function showSourceUpdates(target: SourceUpdateTarget): void {
  useCore.setState(target.kind === 'task'
    ? { inspectorOpen: true, taskInspectorTab: 'source' }
    : { conversationInspectorOpen: true, conversationInspectorTab: 'source' })
}

type UtilityPanelState = Pick<CoreState, 'utilityPanelOrder' | 'browserPanelOpen' | 'terminalPanelOpen' | 'portsPanelOpen' | 'filesPanelOpen' | 'browserMaximized' | 'terminalMaximized' | 'portsMaximized' | 'filesMaximized' | 'gitPanelOpen' | 'gitMaximized'>

// The browser, terminal and ports panels as the dock's order says, which is what decides: those in
// it are open, and a maximized one stays so only while it is, and only if asked to.
function utilityPanels(s: CoreState, order: UtilityPanelKind[], keepMaximized: boolean): UtilityPanelState {
  const open = (panel: UtilityPanelKind) => order.includes(panel)
  return {
    utilityPanelOrder: order,
    browserPanelOpen: open('browser'),
    terminalPanelOpen: open('terminal'),
    portsPanelOpen: open('ports'),
    filesPanelOpen: open('files'),
    gitPanelOpen: open('git'),
    browserMaximized: keepMaximized && s.browserMaximized && open('browser'),
    terminalMaximized: keepMaximized && s.terminalMaximized && open('terminal'),
    portsMaximized: keepMaximized && s.portsMaximized && open('ports'),
    filesMaximized: keepMaximized && s.filesMaximized && open('files'),
    gitMaximized: keepMaximized && s.gitMaximized && open('git')
  }
}

function openPanels(s: CoreState): UtilityPanelsOpen {
  return { browser: s.browserPanelOpen, terminal: s.terminalPanelOpen, ports: s.portsPanelOpen, files: s.filesPanelOpen, git: s.gitPanelOpen }
}

// The tool the dock is showing full-window; the same priority the window uses to pick one.
function maximizedUtilityPanel(s: CoreState): UtilityPanelKind | null {
  if (s.browserPanelOpen && s.browserMaximized) return 'browser'
  if (s.terminalPanelOpen && s.terminalMaximized) return 'terminal'
  if (s.portsPanelOpen && s.portsMaximized) return 'ports'
  if (s.filesPanelOpen && s.filesMaximized) return 'files'
  if (s.gitPanelOpen && s.gitMaximized) return 'git'
  return null
}

// Open in the dock and not hidden behind another tool maximized over it.
function utilityPanelInView(s: CoreState, panel: UtilityPanelKind): boolean {
  if (!openPanels(s)[panel]) return false
  const front = maximizedUtilityPanel(s)
  return front === null || front === panel
}

// One panel brought up: below what is open, the top one going past two, and no other left
// maximized over it. A tool already up stays put unless another is maximized over it, which
// clearing the front tool's maximize brings back into view beside it.
export function shownUtilityPanel(s: CoreState, panel: UtilityPanelKind): Partial<UtilityPanelState> {
  if (openPanels(s)[panel]) {
    if (utilityPanelInView(s, panel)) return {}
    return utilityPanels(s, visibleUtilityPanelOrder(s.utilityPanelOrder, openPanels(s)), false)
  }
  return utilityPanels(s, openUtilityPanel(s.utilityPanelOrder, openPanels(s), panel), false)
}

// An explicit tool action while settings cover the workspace reveals that tool. A tool that
// was already stacked under another maximized tool must become visible as well.
function revealUtilityPanel(s: CoreState, panel: UtilityPanelKind): Partial<CoreState> {
  if (!s.settingsOpen) return shownUtilityPanel(s, panel)
  const order = openUtilityPanel(s.utilityPanelOrder, openPanels(s), panel)
  const keepMaximized = panel === 'browser' ? s.browserMaximized
    : panel === 'terminal' ? s.terminalMaximized
    : panel === 'git' ? s.gitMaximized
    : panel === 'files' ? s.filesMaximized : s.portsMaximized
  return { settingsOpen: false, ...utilityPanels(s, order, keepMaximized) }
}

export function hiddenUtilityPanel(s: CoreState, panel: UtilityPanelKind): UtilityPanelState {
  return utilityPanels(s, visibleUtilityPanelOrder(s.utilityPanelOrder, openPanels(s)).filter((each) => each !== panel), true)
}

// Dragging the utility divider past a side's minimum hides that side instead of leaving a sliver:
// the dock closes (its browser tabs keep running), or the tool in front takes the workspace as its
// maximize state, hiding the chat until the user restores it.
export function maximizeUtilityPanel(panel: UtilityPanelKind): void {
  useCore.setState({
    browserMaximized: panel === 'browser',
    terminalMaximized: panel === 'terminal',
    portsMaximized: panel === 'ports',
    filesMaximized: panel === 'files',
    gitMaximized: panel === 'git'
  })
}

export function hideUtilityPanels(): void {
  useCore.setState((s) => utilityPanels(s, [], false))
}

// Dismissing one tool leaves the other open and lets it take the whole dock.
export function hideUtilityPanel(panel: UtilityPanelKind): void {
  useCore.setState((s) => hiddenUtilityPanel(s, panel))
}

// A pull-down on a maximized tool returns it beside the chat; it no longer covers the workspace.
export function restoreUtilityPanels(): void {
  useCore.setState({
    browserMaximized: false,
    terminalMaximized: false,
    portsMaximized: false,
    filesMaximized: false,
    gitMaximized: false
  })
}

export function panelIsOut(kind: PanelKind): boolean {
  return useCore.getState().panelWindows.includes(kind)
}

// Opens the browser panel on a conversation's tab: the one it has, or the one about to appear.
export function showBrowserPanel(conversationId: string | null): void {
  if (panelIsOut('browser')) {
    focusPanelWindow('browser')
    if (conversationId) sendPanelCommand('browser', { type: 'focus-conversation', conversationId })
    return
  }
  useCore.setState((s) => revealUtilityPanel(s, 'browser'))
  if (conversationId) focusBrowserConversation(conversationId)
}

// Opens the browser panel on one tab, from the page's card in the chat.
export function showBrowserTab(tabId: string): void {
  if (panelIsOut('browser')) {
    focusPanelWindow('browser')
    sendPanelCommand('browser', { type: 'focus-tab', tabId })
    return
  }
  useCore.setState((s) => revealUtilityPanel(s, 'browser'))
  focusBrowserTab(tabId)
}

// A new terminal starts in the folder of whatever the user is looking at: a task's worktree, a
// conversation's project. Core falls back to home.
function contextFolder(s: CoreState): string | undefined {
  if (s.section === 'plugin') return undefined
  if (s.section === 'discussions') return (s.selectedDiscussionId ? s.discussions[s.selectedDiscussionId] : undefined)?.projectPaths[0]
  if (s.section === 'conversations') {
    const conversation = s.selectedConversationId ? s.conversations[s.selectedConversationId] : undefined
    return conversation && !conversation.managedWorkspace ? conversation.workspacePath : undefined
  }
  const repo = (s.selectedId ? s.tasks[s.selectedId] : undefined)?.repos[0]
  return repo ? repo.worktreePath ?? repo.path : undefined
}

// Keeps the tab the user was on while it exists, else the newest one.
function activeAmong(id: string | null, terminals: readonly Terminal[]): string | null {
  return terminals.some((terminal) => terminal.id === id) ? id : terminals.at(-1)?.id ?? null
}

export async function openTerminal(cwd = contextFolder(useCore.getState())): Promise<Terminal | null> {
  const colorPrompt = useCore.getState().rpc?.features.includes('terminal-color-prompt') ? { colorPrompt: usePreferences.getState().colorPrompt } : {}
  // Without a connection perform() reports it at once, so there is no open to wait for.
  const counted = useCore.getState().rpc !== null
  if (counted) useCore.setState((s) => ({ openingTerminals: s.openingTerminals + 1 }))
  try {
    const terminal = await perform((rpc) => rpc.call('terminals.open', { cwd, ...colorPrompt }))
    if (terminal) showTerminalOf(terminal)
    return terminal
  } finally {
    if (counted) useCore.setState((s) => ({ openingTerminals: Math.max(0, s.openingTerminals - 1) }))
  }
}

export async function refreshAgentCli(agent?: AgentKind, refresh = false): Promise<void> {
  const statuses = await perform((rpc) => rpc.call('system.agentCliStatus', { agent, refresh }))
  if (statuses) useCore.setState((s) => ({ agentCli: mergeCliStatuses(s.agentCli, statuses) }))
}

export async function upgradeAgentCli(agent: AgentKind): Promise<void> {
  const result = await perform((rpc) => rpc.call('system.upgradeAgentCli', { agent }))
  if (!result) return
  useCore.setState((s) => ({ agentCli: mergeCliStatuses(s.agentCli, [result.status]) }))
  if (result.terminal) {
    const terminal = result.terminal
    useCore.setState((s) => ({ terminals: s.terminals.some((each) => each.id === terminal.id) ? s.terminals : [...s.terminals, terminal] }))
    showTerminal(terminal.id)
  }
}

export async function cancelAgentCliUpgrade(agent: AgentKind): Promise<void> {
  const status = await perform((rpc) => rpc.call('system.cancelAgentCliUpgrade', { agent }))
  if (status) useCore.setState((s) => ({ agentCli: mergeCliStatuses(s.agentCli, [status]) }))
}

export async function installAgentCli(agent: AgentKind): Promise<Terminal | null> {
  const terminal = await perform((rpc) => rpc.call('system.installAgentCli', { agent }))
  if (terminal) showTerminalOf(terminal)
  return terminal
}

// Before an update on Windows, which needs every agent process gone: the idle ones go now, as they
// would after their idle wait. A core without it leaves them, and the install names them.
export async function releaseIdleChats(): Promise<void> {
  if (!useCore.getState().rpc?.features.includes('release-idle-chats')) return
  await perform((rpc) => rpc.call('conversations.releaseIdle', {}))
}

// The list updates when core says so, through terminals.changed.
export function closeTerminal(id: string): void {
  void perform((rpc) => rpc.call('terminals.close', { id }))
}

export function selectTerminal(id: string): void {
  useCore.setState({ activeTerminalId: id })
}

// Brings up the panel on one terminal, as an agent's tool card does for the command it started.
export function showTerminal(id: string): void {
  if (panelIsOut('terminal')) {
    focusPanelWindow('terminal')
    sendPanelCommand('terminal', { type: 'select-terminal', id })
    return
  }
  useCore.setState((s) => ({ activeTerminalId: id, ...revealUtilityPanel(s, 'terminal') }))
}

// Opening the panel with nothing in it starts a shell right away; a panel in its own window is
// closed instead, and the shell keeps running. A shell already opening is not started twice.
export async function toggleTerminalPanel(): Promise<void> {
  if (panelIsOut('terminal')) {
    closePanelWindow('terminal')
    return
  }
  const state = useCore.getState()
  const { terminalPanelOpen, terminals, settingsOpen, openingTerminals } = state
  // A tool stacked behind a maximized one comes forward instead of being dismissed unseen.
  const open = settingsOpen || !terminalPanelOpen || !utilityPanelInView(state, 'terminal')
  useCore.setState((s) => (open ? revealUtilityPanel(s, 'terminal') : hiddenUtilityPanel(s, 'terminal')))
  if (open && terminals.length === 0 && openingTerminals === 0) await openTerminal()
}

export function togglePortsPanel(): void {
  useCore.setState((s) => (s.portsPanelOpen && !s.settingsOpen && utilityPanelInView(s, 'ports') ? hiddenUtilityPanel(s, 'ports') : revealUtilityPanel(s, 'ports')))
}

export function setPortsMaximized(maximized: boolean): void {
  useCore.setState({ portsMaximized: maximized, ...(maximized ? { gitMaximized: false, terminalMaximized: false, browserMaximized: false, filesMaximized: false } : {}) })
}

// The list updates when core says so, through terminalCommands.changed.
export function saveTerminalCommand(params: RpcParams<'terminalCommands.save'>): Promise<TerminalCommand | null> {
  return perform((rpc) => rpc.call('terminalCommands.save', params))
}

export function deleteTerminalCommand(id: string): void {
  void perform((rpc) => rpc.call('terminalCommands.delete', { id }))
}

// The list updates when core says so, through bookmarks.changed.
export function addBookmark(fields: BookmarkFields): void {
  void perform((rpc) => rpc.call('bookmarks.add', fields))
}

export function deleteBookmark(id: string): void {
  void perform((rpc) => rpc.call('bookmarks.delete', { id }))
}

// In slices, so a browser's thousands of bookmarks stay well under a message's size.
const IMPORT_SLICE = 500
export async function importBookmarks(bookmarks: readonly BookmarkFields[]): Promise<BookmarkImport | null> {
  const total: BookmarkImport = { added: 0, skipped: 0 }
  for (let at = 0; at < bookmarks.length; at += IMPORT_SLICE) {
    const slice = bookmarks.slice(at, at + IMPORT_SLICE)
    const result = await perform((rpc) => rpc.call('bookmarks.import', { bookmarks: slice }))
    if (!result) return null
    total.added += result.added
    total.skipped += result.skipped
  }
  return total
}

// The list updates when core says so, through chatCommands.changed.
export function saveChatCommand(params: RpcParams<'chatCommands.save'>): Promise<SavedChatCommand | null> {
  return perform((rpc) => rpc.call('chatCommands.save', params))
}

export function pinChatCommand(id: string, pinned: boolean): void {
  void perform((rpc) => rpc.call('chatCommands.pin', { id, pinned }))
}

export function deleteChatCommand(id: string): void {
  void perform((rpc) => rpc.call('chatCommands.delete', { id }))
}

export function setTerminalMaximized(maximized: boolean): void {
  useCore.setState({ terminalMaximized: maximized, ...(maximized ? { gitMaximized: false, browserMaximized: false, portsMaximized: false, filesMaximized: false } : {}) })
}

export function toggleBrowserPanel(): void {
  if (panelIsOut('browser')) {
    closePanelWindow('browser')
    return
  }
  useCore.setState((s) => (s.browserPanelOpen && !s.settingsOpen && utilityPanelInView(s, 'browser') ? hiddenUtilityPanel(s, 'browser') : revealUtilityPanel(s, 'browser')))
}

export function setBrowserMaximized(maximized: boolean): void {
  useCore.setState({ browserMaximized: maximized, ...(maximized ? { gitMaximized: false, terminalMaximized: false, portsMaximized: false, filesMaximized: false } : {}) })
}

export function setFilesMaximized(maximized: boolean): void {
  useCore.setState({ filesMaximized: maximized, ...(maximized ? { gitMaximized: false, terminalMaximized: false, portsMaximized: false, browserMaximized: false } : {}) })
}

export function toggleFilesPanel(): void {
  if (panelIsOut('files')) {
    closePanelWindow('files')
    return
  }
  useCore.setState((s) => (s.filesPanelOpen && !s.settingsOpen && utilityPanelInView(s, 'files') ? hiddenUtilityPanel(s, 'files') : revealUtilityPanel(s, 'files')))
}

// What the user is looking at, which the files panel follows: a key that changes when they look
// elsewhere, and the folders it has, null where it has none (a page, or nothing selected).
export function filesContext(s: CoreState): { key: string; scope: FileScope | null } {
  if (s.settingsOpen || s.worktreesOpen || s.section === 'plugin') return { key: 'page', scope: null }
  if (s.section === 'discussions') {
    const discussion = s.selectedDiscussionId ? s.discussions[s.selectedDiscussionId] : undefined
    return { key: `discussion:${s.selectedDiscussionId ?? ''}`, scope: discussion?.projectPaths.length ? { conversationId: null, roots: discussion.projectPaths } : null }
  }
  // Core resolves a project-less chat's files against its managed workspace, so the panel follows
  // that folder too: a file opened from such a chat has a tree, siblings, search and writable tabs.
  const folders = (conversation: Conversation): string[] => conversation.projectPaths.length ? conversation.projectPaths : conversation.workspacePath ? [conversation.workspacePath] : []
  if (s.section === 'conversations') {
    const conversation = s.selectedConversationId ? s.conversations[s.selectedConversationId] : undefined
    return { key: `conversation:${s.selectedConversationId ?? ''}`, scope: conversation ? { conversationId: conversation.id, roots: folders(conversation) } : null }
  }
  const task = s.selectedId ? s.tasks[s.selectedId] : undefined
  const conversation = task?.conversationId ? s.conversations[task.conversationId] : undefined
  const scope: FileScope | null = conversation ? { conversationId: conversation.id, roots: folders(conversation) }
    : task?.repos.length ? { conversationId: null, roots: task.repos.map((repo) => repo.worktreePath ?? repo.path) } : null
  return { key: `task:${s.selectedId ?? ''}`, scope }
}

// The folders the files panel shows: the ones the user picked while they look at the same thing,
// else those of what they look at.
export function filesScope(s: CoreState): FileScope | null {
  const context = filesContext(s)
  return s.filesFolders?.context === context.key ? s.filesFolders.scope : context.scope
}

// A scope as two plain values, so components re-render only when it changes.
function useScope(select: (s: CoreState) => FileScope | null): FileScope | null {
  const conversationId = useCore((s) => select(s)?.conversationId ?? null)
  const roots = useCore((s) => select(s)?.roots.join('\0') ?? null)
  return useMemo(() => roots === null ? null : { conversationId, roots: roots ? roots.split('\0') : [] }, [conversationId, roots])
}

export function useFilesScope(): FileScope | null {
  return useScope(filesScope)
}

export function useFilesContextScope(): FileScope | null {
  return useScope((s) => filesContext(s).scope)
}

export function openSearch(category: SearchCategory = 'all'): void {
  useCore.setState({ search: category })
}

export function closeSearch(): void {
  useCore.setState({ search: null })
}

// Opens the files panel, on `scope` when given (null: follow what the user looks at).
export function showFilesPanel(scope?: FileScope | null): void {
  if (panelIsOut('files')) {
    focusPanelWindow('files')
    sendPanelCommand('files', scope === undefined ? { type: 'show-files' } : { type: 'show-files', scope: scope && { conversationId: scope.conversationId, roots: [...scope.roots] } })
    return
  }
  useCore.setState((s) => {
    const context = filesContext(s.settingsOpen ? { ...s, settingsOpen: false } : s)
    const follows = scope === undefined ? {} : {
      filesFolders: scope && (!context.scope || fileScopeKey(scope) !== fileScopeKey(context.scope)) ? { scope, context: context.key } : null
    }
    return { ...follows, ...revealUtilityPanel(s, 'files') }
  })
}

export function selectConversation(id: string | null): void {
  const s = useCore.getState()
  const conversation = id ? s.conversations[id] : undefined
  if (conversation?.taskId && s.tasks[conversation.taskId]?.sourceInvestigationConversationId === id) {
    selectTask(conversation.taskId, 'chat')
    return
  }
  const current = s.section === 'conversations' ? s.selectedConversationId : null
  // An archived chat (reached through search) or another conversation that cannot stand in a
  // split must not replace a column of the pair; keep the pair hidden for when one of its own
  // conversations comes back.
  const splittable = id !== null && conversation !== undefined && canSplit(conversation)
  setSplitPanes(panesAfterSelect(savedPanes(), current, splittable ? id : null))
  useCore.setState((s) => {
    const { [id ?? '']: _seen, ...unseen } = s.unseen
    return { selectedConversationId: id, section: 'conversations', inspectorFile: s.section === 'conversations' && s.selectedConversationId === id ? s.inspectorFile : null, settingsOpen: false, worktreesOpen: false, conversationDraft: false, unseen }
  })
  if (id) markRoutineRunSeen(id)
}

function savedPanes(): SplitPanes | null {
  return splitPanesOf(usePreferences.getState().splitPanes)
}

function setSplitPanes(panes: SplitPanes | null): void {
  const saved = usePreferences.getState().splitPanes
  if (panes ? saved[0] !== panes[0] || saved[1] !== panes[1] : saved.length > 0) usePreferences.setState({ splitPanes: panes ? [...panes] : [] })
}

// The two conversations side by side while one of them is in front; otherwise null.
export function useSplitPanes(): SplitPanes | null {
  const saved = usePreferences((p) => p.splitPanes)
  const current = useCore((s) => (s.section === 'conversations' ? s.selectedConversationId : null))
  const exists = useCore((s) => saved.every((id) => { const each = s.conversations[id]; return each !== undefined && canSplit(each) }))
  const panes = useMemo(() => splitPanesOf(saved), [saved, getLocale()])
  return exists ? shownPanes(panes, current) : null
}

function visiblePanes(s: CoreState): SplitPanes | null {
  if (s.section !== 'conversations') return null
  const panes = shownPanes(savedPanes(), s.selectedConversationId)
  // A pane whose conversation disappeared must not be shown or become the selected blank view.
  return existingPanes(panes, (id) => { const each = s.conversations[id]; return each !== undefined && canSplit(each) })
}

// Opens a conversation beside the one in front, which stays where it is; the new one comes forward.
export function openBeside(id: string): void {
  const s = useCore.getState()
  const current = s.section === 'conversations' ? s.selectedConversationId : null
  const target = s.conversations[id]
  if (!target || !canSplit(target)) return
  // Only a conversation that can stand in the split may open another beside it; archived chats
  // (reached through search) and delegated children do not.
  if (current !== null && (s.conversations[current] === undefined || !canSplit(s.conversations[current]))) return
  const panes = panesBeside(savedPanes(), current, id)
  if (!panes) return
  setSplitPanes(panes)
  selectConversation(id)
}

// Closing one column leaves the other on its own, remembered for ⌘\ to bring the pair back.
export function closeSplitPane(id: string): void {
  const panes = visiblePanes(useCore.getState())
  if (!panes) return
  usePreferences.setState({ splitPanes: [], splitLast: [...panes] })
  selectConversation(closePane(panes, id))
}

// ⌘\: two side by side become the one in front; one becomes a pair again with its last partner.
export function toggleSplit(): void {
  const s = useCore.getState()
  const panes = visiblePanes(s)
  const current = s.section === 'conversations' ? s.selectedConversationId : null
  if (panes && current) {
    closeSplitPane(panes[0] === current ? panes[1] : panes[0])
    return
  }
  if (!current) return
  const currentConversation = s.conversations[current]
  if (!currentConversation || !canSplit(currentConversation)) return
  const restored = restorePanes(current, usePreferences.getState().splitLast, s.conversations)
  if (restored) setSplitPanes(restored)
}

// ⌘1 / ⌘2: the column to bring to the front, its input taking the keyboard.
export function focusSplitPane(index: 0 | 1): boolean {
  const panes = visiblePanes(useCore.getState())
  if (!panes) return false
  selectConversation(panes[index])
  focusPaneInput(index)
  return true
}

export function focusPaneInput(index: 0 | 1): void {
  requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-split-pane="${index + 1}"] .chat-dock-composer .chat-input`)?.focus())
}

// Opening a routine's conversation is looking at its run, whose id the conversation shares; core
// keeps that, so every window and the dock count agree. Harmless on any other conversation.
export function markRoutineRunSeen(conversationId: string): void {
  const { conversations, rpc } = useCore.getState()
  if (!conversations[conversationId]?.routineId || !rpc?.features.includes('routines')) return
  void rpc.call('routines.markSeen', { runId: conversationId }).catch(() => {})
}

// A turn that was going and is now over, in a conversation the user is not looking at. A
// routine's conversation is left out: core keeps whether its run was looked at.
function finishedUnseen(s: CoreState, previous: Conversation | undefined, next: Conversation): boolean {
  if (next.delegation?.open || isHelper(next) || next.routineId || next.discussionId || next.squadRunId || next.parentConversationId) return false
  // Both columns of a split are in view: neither one finishing is news. Nor is a task's chat open.
  const looking = s.section === 'conversations' && (s.selectedConversationId === next.id || Boolean(visiblePanes(s)?.includes(next.id)))
    || s.section === 'tasks' && s.view === 'chat' && s.selectedId !== null && s.tasks[s.selectedId]?.conversationId === next.id
  return previous !== undefined && conversationFinished(previous, next) && !looking
}

// An issue as the new-conversation page shows it: which inbox it is in, and what to call it.
export type DraftIssue = { provider: string; instance: string; key: string; title: string; url: string; source: string }

// `projects`: what the page starts with, as from a project's group; without, it starts with none.
// `issue`: the inbox issue the conversation is opened to look into.
export function openConversationDraft(projects?: readonly string[], issue: DraftIssue | null = null, from: CoreState['conversationDraftFrom'] = null, profileId: string | null = null): void {
  useCore.setState((s) => ({ selectedConversationId: null, section: 'conversations', settingsOpen: false, worktreesOpen: false, conversationDraft: true, conversationDraftMode: 'single', conversationDraftCarry: null, conversationDraftProjects: projects ? { paths: [...projects] } : null, conversationDraftIssue: issue, conversationDraftFrom: from, discussionDraftFrom: null, draftProfileId: reusableAgentProfile(s.agentProfiles, profileId ?? from?.configuration.profileId, from?.configuration.agent)?.id ?? null }))
}

export function reusableAgentProfile(profiles: Readonly<Record<string, AgentProfile>>, profileId: string | null | undefined, agent?: AgentKind): AgentProfile | null {
  const profile = profileId ? profiles[profileId] : null
  return profile && profile.archivedAt === null && !forChannels(profile) && (!agent || profile.agent === agent) ? profile : null
}

export function reusableAgentAccount(accounts: AgentAccounts | null, agent: AgentKind, account: string | null | undefined, modelProvider: string | null | undefined): string | null {
  if (!account || modelProvider) return null
  if (accounts && !accounts.accounts.some((each) => each.agent === agent && each.id === account)) return null
  return account
}

export function conversationDraftKey(draftProfileId: string | null, from: CoreState['conversationDraftFrom']): string {
  return from ? `${from.key}:${draftProfileId ?? ''}` : draftProfileId ?? 'blank'
}

export type DraftMode = 'single' | 'group'
// format: the group chat format the page is to start set to, where one is asked for.
export type DraftCarry = { text: string; projects: readonly string[]; agent: AgentKind | null; modelProvider?: string | null; model: string | null; format?: DiscussionFormat; squadId?: string; images?: readonly ChatImage[]; files?: readonly string[]; sourceDraftId?: string | null; sourceDiscussionDraftKey?: string }

// The new page switching between one agent and a group chat, taking along what was written.
export function switchDraftMode(mode: DraftMode, carry: DraftCarry): void {
  useCore.setState((state) => ({
    // The new-chat home also offers this switch before it owns an explicit draft.
    ...(!state.conversationDraft ? {
      conversationDraftProjects: null,
      conversationDraftIssue: null,
      conversationDraftFrom: null,
      draftProfileId: null
    } : {}),
    conversationDraft: true,
    conversationDraftMode: mode,
    conversationDraftCarry: { ...carry, projects: [...carry.projects] },
    discussionDraftFrom: null
  }))
}

export function useSourceInvestigateSupported(): boolean {
  return useCore((state) => state.rpc?.features.includes('source-investigate') ?? false)
}

export function closeConversationDraft(): void {
  openOverview()
}

const PAGES_CLOSED = { settingsOpen: false, worktreesOpen: false } as const

export function selectSquad(id: string | null, draft = false): void {
  useCore.setState({ section: 'squads', agentProfilesTab: 'squads', selectedSquadId: id, squadDraft: draft, ...PAGES_CLOSED })
}

// A plugin's page, full size in the main pane. Whatever else is selected stays so, for leaving it.
export function openPluginPage(plugin: string, page: string): void {
  useCore.setState({ section: 'plugin', pluginPage: { plugin, page }, ...PAGES_CLOSED })
}

// Back to the conversations, as they were before the page opened.
export function leavePluginPage(): void {
  useCore.setState((s) => s.section === 'plugin' ? { section: 'conversations', pluginPage: null } : { pluginPage: null })
}

// The plugins as core says they are now; a page whose plugin was disabled or removed, or no longer
// ships it, closes.
export function receivePlugins(plugins: PluginInfo[]): void {
  forgetPluginPageFiles()
  useCore.setState({ plugins })
  const { pluginPage } = useCore.getState()
  if (pluginPage && !findPluginPage(plugins, pluginPage)) leavePluginPage()
}

export function usePluginPagesSupported(): boolean {
  return useCore((state) => state.rpc?.features.includes('plugin-pages') ?? false)
}

export function useSquadsSupported(): boolean {
  return useCore((state) => state.rpc?.features.includes('squads') ?? false)
}

export function selectDiscussion(id: string | null): void {
  useCore.setState({ selectedDiscussionId: id, section: 'discussions', conversationDraft: false, ...PAGES_CLOSED })
}

// The new page set to a group chat on `text`, with the members and projects of `from`, in `format`
// where one is asked for: going on from what a group chat produced.
export function openDiscussionDraftWith(from: Discussion, text: string, format?: DiscussionFormat): void {
  openDiscussionDraft(from)
  useCore.setState({ conversationDraftCarry: { text, projects: [...from.projectPaths], agent: null, model: null, ...(format ? { format } : {}) } })
}

// The new page, set to a group chat. from: a group whose members, projects and options it starts with.
export function openDiscussionDraft(from?: Discussion): void {
  useCore.setState({ selectedConversationId: null, selectedDiscussionId: null, section: 'conversations', conversationDraft: true, conversationDraftMode: 'group', conversationDraftCarry: null, conversationDraftIssue: null, conversationDraftFrom: null, discussionDraftFrom: from ? { discussion: from } : null, draftProfileId: null, ...PAGES_CLOSED })
}

// Whether core runs group chats (discussions.*).
export function useDiscussionsSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('discussions') ?? false)
}

// Whether core runs group chats as other than a round table: a review (Discussion.format).
export function useDiscussionFormatsSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('discussion-formats') ?? false)
}

// A core that lets members join and leave a group chat midway, and one that changes its projects.
export function useDiscussionMembersSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('discussion-members') ?? false)
}

export function useDiscussionProjectsSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('discussion-projects') ?? false)
}

export function useDiscussionRequirementsSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('discussion-requirements') ?? false)
}

export function useDiscussionAttachmentsSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('discussion-attachments') ?? false)
}

export function useDiscussionModelProvidersSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('discussion-model-providers') ?? false)
}

// Whether core writes a commit message with the target's agent (git.commitMessage).
export function useCommitMessageSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('commit-message') ?? false)
}

// Whether core translates a reply with the conversation's agent (conversations.translate).
export function useTranslateSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('translate') ?? false)
}

// Whether core puts conversations and group chats away (conversations.setArchived, discussions.setArchived).
export function useConversationArchiveSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('conversation-archive') ?? false)
}

export function useDiscussionArchiveSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('discussion-archive') ?? false)
}

// Whether core cancels and reopens tasks (tasks.cancel, tasks.reopen).
export function useTaskCancelSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('task-cancel') ?? false)
}

// Whether a redo keeps the task, starting it over in place, rather than making a new one.
export function useTaskRedoInPlace(): boolean {
  return useCore((s) => s.rpc?.features.includes('task-redo-in-place') ?? false)
}

// Whether core moves a group chat on to a new topic (discussions.newTopic).
export function useDiscussionTopicsSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('discussion-topics') ?? false)
}

export function setInboxTab(key: string): void {
  useCore.setState({ inboxTab: key })
}

export function showView(view: TaskView): void {
  useCore.setState((s) => {
    const conversationId = view === 'chat' && s.selectedId ? s.tasks[s.selectedId]?.conversationId : null
    return { view, ...(conversationId ? { unseen: withoutUnseen(s.unseen, conversationId) } : {}) }
  })
}

function withoutUnseen(unseen: CoreState['unseen'], id: string): CoreState['unseen'] {
  const { [id]: _seen, ...rest } = unseen
  return rest
}

export function setTaskStarting(id: string, starting: boolean): void {
  useCore.setState((s) => ({ startingTasks: starting ? [...s.startingTasks.filter((each) => each !== id), id] : s.startingTasks.filter((each) => each !== id) }))
}

// A task's start opens its chat at once: core fetches, lays out a checkout and starts the agent
// before its first message goes, which takes a while. A start that fails, its error shown, goes back
// to the details while the user is still on the task, unless the task already has a chat to show.
export async function openChatWhileStarting(taskId: string, start: () => Promise<unknown>): Promise<boolean> {
  selectTask(taskId)
  useCore.setState({ view: 'chat' })
  setTaskStarting(taskId, true)
  let ok = false
  try {
    ok = Boolean(await start())
    return ok
  } finally {
    setTaskStarting(taskId, false)
    if (!ok) {
      const state = useCore.getState()
      if (state.selectedId === taskId && !state.tasks[taskId]?.conversationId) {
        useCore.setState({ view: 'detail' })
      }
    }
  }
}

export type NewTaskDraft = { title: string; details?: string; repos: readonly string[]; agent: AgentKind | null; squadId?: string | null; sourceDraft?: { conversationId: string; source: TaskSource; draft: SourceTaskDraft } }

export function setNewTaskOpen(open: boolean, draft: NewTaskDraft | null = null): void {
  useCore.setState({ newTaskOpen: open, newTaskDraft: open ? draft : null })
}

export function setSettingsOpen(open: boolean, section: string | null = null): void {
  useCore.setState((state) => ({ settingsOpen: open, settingsSection: section ?? state.settingsSection ?? 'appearance' }))
}

export function openGit(workspace?: string): void {
  if (workspace) setGitLocation(workspace, workspace)
  if (panelIsOut('git')) {
    if (workspace) sendPanelCommand('git', { type: 'show-git', location: { project: workspace, workspace } })
    focusPanelWindow('git')
    return
  }
  useCore.setState((s) => revealUtilityPanel(s, 'git'))
}

export function toggleGitPanel(): void {
  if (panelIsOut('git')) {
    closePanelWindow('git')
    return
  }
  useCore.setState((s) => s.gitPanelOpen && !s.settingsOpen && utilityPanelInView(s, 'git') ? hiddenUtilityPanel(s, 'git') : revealUtilityPanel(s, 'git'))
}

export function setGitMaximized(maximized: boolean): void {
  useCore.setState({ gitMaximized: maximized, ...(maximized ? { terminalMaximized: false, portsMaximized: false, browserMaximized: false, filesMaximized: false } : {}) })
}

export function setGitLocation(project: string, workspace: string): void {
  useCore.setState({ gitLocation: { project, workspace } })
}

export function setWorktreesOpen(open: boolean): void {
  useCore.setState(open ? { worktreesOpen: true, settingsOpen: false } : OVERVIEW)
}

export function openUsageCard(agent: AgentKind | null): void {
  useCore.setState({ usageCardAgent: agent })
}

// What every other page leaves behind when it closes; a task goes back to the task board instead.
const OVERVIEW = {
  guideOpen: false, section: 'conversations', selectedId: null, selectedConversationId: null, conversationDraft: false,
  squadDraft: false, worktreesOpen: false, settingsOpen: false
} as const

export function openOverview(): void {
  useCore.setState(OVERVIEW)
}

export function openGuide(): void {
  openOverview()
}

export function useActionableItems(): ActionableItem[] {
  const tasks = useCore((s) => s.tasks)
  const conversations = useCore((s) => s.conversations)
  const mode = useCore((s) => s.attentionSummaryMode)
  const schedules = useCore((s) => s.schedules)
  const squadRuns = useCore((state) => state.squadRuns)
  return useMemo(() => actionableItems({ tasks, conversations, schedules, squadRuns }, mode === 'complete'), [tasks, conversations, schedules, squadRuns, mode, getLocale()])
}

// Open a team member in its task, a group member in the group, and a delegated agent in its caller.
export function openConversationTarget(id: string): void {
  const { conversations, discussions, squadRuns, tasks } = useCore.getState()
  const conversation = conversations[id]
  const taskId = conversation?.squadRunId ? squadRuns[conversation.squadRunId]?.taskId : undefined
  if (taskId && tasks[taskId]?.conversationId) {
    openTaskMember(taskId, id)
    return
  }
  if (conversation?.discussionId && discussions[conversation.discussionId]) selectDiscussion(conversation.discussionId)
  else if (conversation?.parentConversationId && conversations[conversation.parentConversationId]) selectConversation(conversation.parentConversationId)
  else selectConversation(id)
}

function openTaskMember(taskId: string, conversationId: string): void {
  selectTask(taskId, 'chat')
  useCore.setState({ taskMemberConversationId: conversationId, inspectorOpen: true, taskInspectorTab: 'squad' })
}

export function openAttentionItem(item: ActionableItem): void {
  if (item.target.kind === 'conversation') {
    if (useCore.getState().conversations[item.target.id]) openConversationTarget(item.target.id)
  } else {
    const task = useCore.getState().tasks[item.target.id]
    if (!task || task.status === 'done' || task.status === 'abandoned') return
    const member = item.conversationId ? useCore.getState().conversations[item.conversationId] : null
    if (member?.squadRunId) openTaskMember(task.id, member.id)
    else selectTask(task.id)
    if (task.status === 'review' && task.conversationId) showTaskChanges()
  }
}

export async function refreshAttentionSummaries(): Promise<void> {
  const { rpc, attentionSummaryLoading } = useCore.getState()
  if (!rpc || attentionSummaryLoading) return
  useCore.setState({ attentionSummaryLoading: true, attentionSummaryError: null, agentCli: {} })
  try {
    const conversations = await fetchAttentionSummaries(rpc)
    if (useCore.getState().rpc !== rpc) return
    useCore.setState((s) => ({
      conversations: attentionSummaryMode(rpc) === 'complete' ? conversations : {
        ...Object.fromEntries(Object.values(s.conversations).filter((c) => c.taskId).map((c) => [c.id, c])),
        ...conversations
      },
      attentionSummaryMode: attentionSummaryMode(rpc), attentionSummaryLoading: false, attentionSummaryError: null
    }))
  } catch (error) {
    if (useCore.getState().rpc === rpc) useCore.setState({ attentionSummaryLoading: false, attentionSummaryError: error instanceof Error ? error.message : String(error) })
  }
}

// Each agent's reading as what runs next spends it: its active account's.
function byAgent(usage: AgentUsage[], accounts: AgentAccounts | null): Partial<Record<AgentKind, AgentUsage>> {
  return Object.fromEntries(usage.filter((entry) => usageAccount(entry) === activeAccount(accounts, entry.agent)).map((entry) => [entry.agent, entry]))
}

function withUsage(list: AgentUsage[], accounts: AgentAccounts | null): Pick<CoreState, 'usage' | 'accountUsage'> {
  return { accountUsage: list, usage: byAgent(list, accounts) }
}

export async function refreshUsage(): Promise<void> {
  const usage = await perform((rpc) => rpc.call('usage.refresh', { windowKinds: [...USAGE_WINDOW_KINDS] }))
  if (usage) {
    useCore.setState((s) => withUsage(usage, s.accounts))
  }
}

// Signs in to a new account in the terminal panel, which opens on it.
// With a key, signed in with it at once; without, in the terminal panel, which opens on it.
export async function addAccount(agent: AgentKind, label: string | null, key?: AccountKey, site?: string): Promise<{ id: string; signingIn: boolean } | null> {
  const added = await perform((rpc) => rpc.call('accounts.add', { agent, label, ...(key ? { key } : {}), ...(site ? { site } : {}) }))
  if (added?.terminal) showTerminalOf(added.terminal)
  return added ? { id: added.account.id, signingIn: Boolean(added.terminal) } : null
}

// Whether core says the address an account's sign-in printed (accounts.signInLink).
export function useSignInLinkSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('account-sign-in-link') ?? false)
}

// The address an account's running sign-in printed for the user to open, or null before it has printed one
// or once it is over. Asked quietly: a failure is not an error to show, the next ask tries again.
export async function signInLink(agent: AgentKind, id: string): Promise<string | null> {
  const { rpc } = useCore.getState()
  if (!rpc) return null
  try {
    return (await rpc.call('accounts.signInLink', { agent, id })).url
  } catch {
    return null
  }
}

export async function setAccountKey(agent: AgentKind, id: string, key: AccountKey): Promise<boolean> {
  return await perform((rpc) => rpc.call('accounts.setKey', { agent, id, key })) !== null
}

export async function setConversationAccount(id: string, account: string | null): Promise<void> {
  await perform((rpc) => rpc.call('conversations.setAccount', { id, account }))
}

// Whether core adds accounts that sign in with an API key (accounts.add's key).
export function useAccountKeysSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('account-keys') ?? false)
}

export async function signInAccount(agent: AgentKind, id: string): Promise<void> {
  const terminal = await perform((rpc) => rpc.call('accounts.login', { agent, id }))
  if (terminal) showTerminalOf(terminal)
}

export async function renameAccount(agent: AgentKind, id: string, label: string | null): Promise<boolean> {
  return await perform((rpc) => rpc.call('accounts.rename', { agent, id, label })) !== null
}

export async function removeAccount(agent: AgentKind, id: string): Promise<void> {
  await perform((rpc) => rpc.call('accounts.remove', { agent, id }))
}

export async function activateAccount(agent: AgentKind, id: string): Promise<void> {
  const accounts = await perform((rpc) => rpc.call('accounts.activate', { agent, id }))
  if (accounts) {
    useCore.setState((s) => ({ accounts, ...withUsage(s.accountUsage, accounts) }))
    // Core drops its own catalog for the agent; the models a new account offers must not stay cached here.
    invalidateChatCatalog(agent)
  }
}

export async function setAccountAutoSwitch(autoSwitch: boolean): Promise<void> {
  const accounts = await perform((rpc) => rpc.call('accounts.setAutoSwitch', { autoSwitch }))
  if (accounts) useCore.setState((s) => ({ accounts, ...withUsage(s.accountUsage, accounts) }))
}

function showTerminalOf(terminal: Terminal): void {
  const out = panelIsOut('terminal')
  useCore.setState((s) => ({
    terminals: s.terminals.some((each) => each.id === terminal.id) ? s.terminals : [...s.terminals, terminal],
    activeTerminalId: terminal.id,
    ...(out ? {} : revealUtilityPanel(s, 'terminal'))
  }))
  if (out) {
    sendPanelCommand('terminal', { type: 'select-terminal', id: terminal.id })
    focusPanelWindow('terminal')
  }
}

// Fails with core's own words, for the usage card to show beside the button pressed; the usage it
// reads again afterwards comes in as usage.changed.
export async function spendResetCredit(agent: AgentKind, requestId: string, creditId?: string, account?: string): Promise<ResetCreditOutcome> {
  const { rpc } = useCore.getState()
  if (!rpc) {
    throw new Error(t('coreStore.notConnectedToAntumiCore'))
  }
  return (await rpc.call('usage.useResetCredit', { agent, requestId, creditId, ...(account ? { account } : {}) })).outcome
}

function patchLogin(flowId: string, patch: (login: LoginState) => Partial<LoginState>): void {
  useCore.setState((s) => (s.login && s.login.flowId === flowId ? { login: { ...s.login, ...patch(s.login) } } : {}))
}

// The flow id is chosen here: its first prompt can arrive before the reply to sources.login.
export async function startLogin(provider: string, instance: string, name: string): Promise<void> {
  const flowId = crypto.randomUUID()
  useCore.setState({ login: { provider, instance, name, flowId, prompt: null, notices: [], result: null } })
  const started = await perform((rpc) => rpc.call('sources.login', { provider, instance, flowId }))
  if (!started) {
    useCore.setState((s) => (s.login?.flowId === flowId ? { login: null } : {}))
  }
}

export async function answerLogin(value: string): Promise<void> {
  const { login } = useCore.getState()
  if (!login?.prompt) {
    return
  }
  const { flowId } = login
  const { promptId } = login.prompt
  patchLogin(flowId, () => ({ prompt: null }))
  await perform((rpc) => rpc.call('sources.answer', { flowId, promptId, value }))
}

// Cancels a flow still running; after it finished this only closes the dialog.
export function closeLogin(): void {
  const { login } = useCore.getState()
  useCore.setState({ login: null })
  if (login && !login.result) {
    const { flowId } = login
    void perform((rpc) => rpc.call('sources.cancelLogin', { flowId }))
  }
}

// Whether the core this window talks to can switch a chat stage's permission mode, model and effort.
export function useChatOptionsSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('chat-options') ?? false)
}

// Whether a chat message can carry images.
export function useChatImagesSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('chat-images') ?? false)
}

// Whether core can look a file up by name in the projects (projects.findFile).
export function useFindFileSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('find-file') ?? false)
}

// Whether core can search the projects for the composer's @ menu (projects.searchFiles).
// A core that sends a scheduled message's pictures with it.
export function useScheduleImagesSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('schedule-images') ?? false)
}

// A core that carries a plan out in any permission mode the stage offers, not only ask or edits.
export function usePlanModesSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('plan-modes') ?? false)
}

// A core that lets a developing profile name the mode it works in when delegated to.
export function useProfileDelegationModeSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('agent-profile-delegation-mode') ?? false)
}

// A core that keeps a memory for each saved agent (agentMemories.*).
export function useAgentMemorySupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('agent-memory') ?? false)
}

export type AgentMemoryList = RpcResult<'agentMemories.list'>

// The agents whose memory was asked for over each connection, with the latest asking of each.
const memoryListings = new WeakMap<RpcConnection, Map<string, number>>()

// Lists an agent's memory again. core only says that it changed, so two listings may be on their
// way at once: the reply to an earlier asking is the older of the two and is dropped.
export async function loadAgentMemories(rpc: RpcConnection, profileId: string): Promise<void> {
  const asked = memoryListings.get(rpc) ?? new Map<string, number>()
  memoryListings.set(rpc, asked)
  const asking = (asked.get(profileId) ?? 0) + 1
  asked.set(profileId, asking)
  if (useCore.getState().agentMemoryProblems[profileId] !== undefined) useCore.setState((s) => ({ agentMemoryProblems: without(s.agentMemoryProblems, profileId) }))
  try {
    const list = await rpc.call('agentMemories.list', { profileId })
    if (asked.get(profileId) === asking) useCore.setState((s) => ({ agentMemories: { ...s.agentMemories, [profileId]: list } }))
  } catch (error) {
    if (asked.get(profileId) !== asking) return
    // Whatever shows it next asks again; what shows it now says why, rather than wait for good.
    asked.delete(profileId)
    const problem = error instanceof RpcError && error.reason ? reasonText(error.reason, error.message) : error instanceof Error ? error.message : String(error)
    useCore.setState((s) => ({ agentMemoryProblems: { ...s.agentMemoryProblems, [profileId]: problem } }))
  }
}

function without<T>(record: Record<string, T>, key: string): Record<string, T> {
  const { [key]: _gone, ...rest } = record
  return rest
}

// Asked for once per connection, by the first thing to show it; agentMemories.changed keeps it
// current from then on.
export function watchAgentMemories(rpc: RpcConnection, profileId: string): void {
  if (!memoryListings.get(rpc)?.has(profileId)) void loadAgentMemories(rpc, profileId)
}

// What an action here just did to an agent's memory, shown at once: core's listing after it says the
// same. Nothing to change where it has not been listed.
export function changeAgentMemories(profileId: string, change: (list: AgentMemoryList) => AgentMemoryList): void {
  useCore.setState((s) => {
    const list = s.agentMemories[profileId]
    return list ? { agentMemories: { ...s.agentMemories, [profileId]: change(list) } } : {}
  })
}

// A core that keeps the mode, model and effort a task starts in (Task.launch).
export function useTaskLaunchSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('task-launch') ?? false)
}

export function useFileMentionsSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('file-mentions') ?? false)
}

// A core that keeps a long paste as a file the conversation's agent reads (attachments.commitText).
export function usePastedTextSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('pasted-text') ?? false)
}

// The task board stands where a task would: the tasks section with none open and no page over it.
export function useTaskBoardOpen(): boolean {
  return useCore((s) => s.section === 'tasks' && s.selectedId === null && !s.worktreesOpen && !s.settingsOpen)
}

// Whether a task's chat can go to another agent (tasks.handoff).
export function useTaskHandoffSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('task-handoff') ?? false)
}

// Whether a new conversation can work in worktrees of its projects rather than in them.
export function useConversationWorktreesSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('conversation-worktrees') ?? false)
}

export function useStartBranchSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('conversation-start-branch') ?? false)
}

// Whether core keeps conversations pinned to the top of the list.
export function useConversationPinSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('conversation-pin') ?? false)
}

// A core that pins a task's chat and searches it: what its row in the list needs beyond the summary.
export function useTaskRowsSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('task-conversation-rows') ?? false)
}

export function useWorktreesSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('worktrees') ?? false)
}

// An older core keeps no starts, and would drop a picked one without a word.
// Whether core hosts a browser for chat agents.
// Core can record the raw traffic with chat agents (settings → 调试) and serves it to the inspector.
export function useWireLogSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('wire-log') ?? false)
}

// Whether the inspectors offer 原始数据: core keeps a wire log and the user has it on.
export function useWireLogShown(): boolean {
  const supported = useWireLogSupported()
  return useCore((s) => supported && (s.chatSettings?.wireLog ?? false))
}

export function useBrowserSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('browser') ?? false)
}

export function useKnowledgeBaseSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('knowledge-base') ?? false)
}

export function useProjectConfigEditSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('project-config-edit') ?? false)
}

export function useSkillsSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('skills-library') ?? false)
}

export function useAccountsSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('agent-accounts') ?? false)
}

export function useAgentProxySupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('agent-proxy') ?? false)
}

export function fetchAgentProxyStatus(refresh = false): Promise<AgentProxyStatus | null> {
  return perform((rpc) => rpc.call('system.agentProxyStatus', refresh ? { refresh: true } : {}))
}

export function testAgentProxy(params: RpcParams<'system.testAgentProxy'> = {}): Promise<AgentProxyTestResult | null> {
  return perform((rpc) => rpc.call('system.testAgentProxy', params))
}

export function useModelProvidersSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('model-providers') ?? false)
}

export function useSessionImportSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('session-import') ?? false)
}

export function useMcpServersSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('mcp-servers') ?? false)
}

export function useUsageLimitSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('usage-limit') ?? false)
}

export function useDashboardSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('dashboard') ?? false)
}

let pendingChatSettings: Promise<unknown> = Promise.resolve()

export function setChatSettings(patch: Partial<ChatSettings>): Promise<boolean> {
  const targetRpc = useCore.getState().rpc
  const save = pendingChatSettings.then(async () => {
    if (useCore.getState().rpc !== targetRpc) {
      showError(t('coreStore.notConnectedToAntumiCore'))
      return false
    }
    const settings = await perform((rpc) => rpc.call('system.setChatSettings', patch))
    if (!settings || useCore.getState().rpc !== targetRpc) return false
    useCore.setState({ chatSettings: settings })
    return true
  })
  pendingChatSettings = save.catch(() => {})
  return save
}

export function useEnvironmentSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('environment') ?? false)
}

// The readable message perform() shows; the environment state keeps the same words so a retry
// notice and a failed scan name the failure the same way.
export function rpcErrorMessage(error: unknown): string {
  return error instanceof RpcError && error.reason
    ? reasonText(error.reason, error.message)
    : error instanceof Error
      ? error.message
      : String(error)
}

// Only the newest environment request may settle the store. A slow reply from an earlier scan, or
// from an earlier connection, must not overwrite what a later scan already reported.
let environmentScanSeq = 0

// Looks at the machine again, for the user who has just installed something.
export async function refreshEnvironment(): Promise<void> {
  const targetRpc = useCore.getState().rpc
  const scan = ++environmentScanSeq
  // A refresh cannot settle without a connection; say so instead of leaving the scan pending.
  if (!targetRpc) {
    const message = t('coreStore.notConnectedToAntumiCore')
    useCore.setState({ error: message, environmentSettled: true, environmentError: message })
    return
  }
  try {
    const environment = await targetRpc.call('system.environment', { refresh: true })
    if (useCore.getState().rpc !== targetRpc || scan !== environmentScanSeq) return
    useCore.setState({ environment, environmentSettled: true, environmentError: null })
  } catch (error) {
    if (useCore.getState().rpc !== targetRpc || scan !== environmentScanSeq) return
    const message = rpcErrorMessage(error)
    useCore.setState({ error: message, environmentSettled: true, environmentError: message })
  }
}

export function useAwakeSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('keep-awake') ?? false)
}

export async function setAwakeMode(mode: ComputerAwakeStatus['mode']): Promise<void> {
  const status = await perform((rpc) => rpc.call('system.setAwakeMode', { mode }))
  if (status) useCore.setState({ awake: status, awakeSettled: true })
}

export function useBookmarksSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('bookmarks') ?? false)
}

export function useBrowserHistorySupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('browser-history') ?? false)
}

export function useTerminalCommandsSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('terminal-commands') ?? false)
}

export function useChatCommandsSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('chat-commands') ?? false)
}

// Whether core starts tasks and conversations later on their own (schedules.*).
export function useSchedulesSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('schedules') ?? false)
}

// Whether core runs routines, rules that open a conversation on a schedule (routines.*).
export function useRoutinesSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('routines') ?? false)
}

export function useTaskStartSupported(): boolean {
  return useCore((s) => s.rpc?.features.includes('task-start') ?? false)
}

export function showError(message: string): void {
  useCore.setState({ error: humanizeRpcError(message) })
}

export function dismissError(): void {
  useCore.setState({ error: null })
}

// Runs an RPC action and turns a rejection into a visible, localized message.
export async function perform<T>(action: (rpc: RpcConnection) => Promise<T>): Promise<T | null> {
  const { rpc } = useCore.getState()
  if (!rpc) {
    useCore.setState({ error: t('coreStore.notConnectedToAntumiCore') })
    return null
  }
  try {
    return await withProjectTrust(rpc, action)
  } catch (error) {
    if (error === DECLINED) return null
    useCore.setState({ error: rpcErrorMessage(error) })
    return null
  }
}

export const DECLINED = Symbol('declined')

// A start or submit refused until the user allows a project's setup and check is asked about and
// tried again; each project is asked at most once. Declining ends it without an error (DECLINED).
export async function withProjectTrust<T>(rpc: RpcConnection, action: (rpc: RpcConnection) => Promise<T>, skip?: () => Promise<T>): Promise<T> {
  const asked = new Set<string>()
  for (;;) {
    try {
      return await action(rpc)
    } catch (error) {
      if (!(error instanceof RpcError) || error.reason !== 'project-config-untrusted' || asked.has(error.message)) throw error
      asked.add(error.message)
      const info = await rpc.call('projects.config', { path: error.message })
      if (!info) throw error
      if (!info.trusted) {
        const answer = await askProjectTrust(info, Boolean(skip))
        if (answer === 'skip' && skip) return skip()
        if (answer !== true) throw DECLINED
        await rpc.call('projects.trustConfig', { path: info.path, hash: info.hash })
      }
    }
  }
}

export function updateTask(id: string, patch: Omit<RpcParams<'tasks.update'>, 'id'>): Promise<Task | null> {
  return perform((rpc) => rpc.call('tasks.update', { id, ...patch }))
}

// Quick polls while a cold backend comes up, so the window connects as soon as the core answers.
const RETRY_MS = 250

// A small timeline for verification: window.__boot lists [mark, performance.now()].
function bootMark(label: string): void {
  try {
    const w = window as unknown as { __boot?: [string, number][] }
    ;(w.__boot ??= []).push([label, Math.round(performance.now())])
  } catch { /* outside the window */ }
}

let stopActiveConnection: (() => void) | null = null

// The endpoint file read can sit behind main's IPC while the connection is stopped or replaced.
// Stop waiting at once; a late answer must not start a connection for the old loop.
function readEndpointUnlessStopped(signal: AbortSignal): Promise<CoreEndpoint | null> {
  if (signal.aborted) return Promise.resolve(null)
  return new Promise((resolve) => {
    let settled = false
    const settle = (endpoint: CoreEndpoint | null) => {
      if (settled) return
      settled = true
      signal.removeEventListener('abort', abort)
      resolve(endpoint)
    }
    const abort = () => settle(null)
    signal.addEventListener('abort', abort, { once: true })
    void resolveCoreEndpoint().then((endpoint) => settle(endpoint), () => settle(null))
  })
}

// One loop for the app's lifetime; survives core restarts (new port and token). The card of
// waiting requests needs only tasks and chats: it asks for nothing else, and starts nothing (the
// browser host) that the main window already does. Starting again stops the previous loop, so a
// retry or hot reload never leaves a second socket and its listeners behind.
export function startCoreConnection(scope: 'app' | 'requests' = 'app'): () => void {
  stopActiveConnection?.()
  const full = scope === 'app'
  bootCacheWritesProviders = full
  // Every window asks which backend actually runs, so a fallback launch and a request popup or
  // panel cannot paint or fill caches under a scope from the previous launch.
  void resolveBackendCacheScope()
  let active = true
  let activeRpc: RpcConnection | null = null
  let attemptAbort: AbortController | null = null
  let retryTimer: ReturnType<typeof setTimeout> | null = null
  let wakeRetry: (() => void) | null = null
  const stop = () => {
    if (!active) return
    active = false
    if (retryTimer !== null) {
      clearTimeout(retryTimer)
      retryTimer = null
    }
    attemptAbort?.abort()
    attemptAbort = null
    wakeRetry?.()
    wakeRetry = null
    const rpc = activeRpc
    activeRpc = null
    rpc?.close()
        if (rpc && useCore.getState().rpc === rpc) useCore.setState({ rpc: null, connection: 'connecting', login: null, environmentSettled: false, environmentError: null, awake: null, awakeSettled: false })
    if (stopActiveConnection === stop) stopActiveConnection = null
  }
  const waitRetry = () => new Promise<void>((resolve) => {
    if (!active) {
      resolve()
      return
    }
    wakeRetry = resolve
    retryTimer = setTimeout(() => {
      retryTimer = null
      wakeRetry = null
      resolve()
    }, RETRY_MS)
  })
  stopActiveConnection = stop
  void (async () => {
    bootMark('start')
    for (;;) {
      if (!active) return
      const attempt = new AbortController()
      attemptAbort = attempt
      const endpoint = await readEndpointUnlessStopped(attempt.signal)
      if (!active || attempt.signal.aborted) return
      bootMark(endpoint ? 'endpoint' : 'endpoint:none')
      if (!endpoint) {
        useCore.setState({ connection: 'waiting-for-core', rpc: null })
        await waitRetry()
        continue
      }
      let connection: RpcConnection | null = null
      const listeners: (() => void)[] = []
      try {
        useCore.setState({ connection: 'connecting' })
        const rpc = await connectRpc(coreUrl(endpoint), undefined, { ...(full ? { historyDesktop: true } : {}), signal: attempt.signal })
        if (!active || attempt.signal.aborted) {
          rpc.close()
          return
        }
        if (attemptAbort === attempt) attemptAbort = null
        connection = rpc
        activeRpc = rpc
        const listen = <N extends RpcNotificationName>(name: N, listener: (params: RpcNotificationParams<N>) => void): (() => void) => {
          const off = rpc.on(name, (params) => {
            // A stopped or superseded loop must not let a late notification touch the store.
            if (!active || activeRpc !== rpc) return
            listener(params)
          })
          listeners.push(off)
          return off
        }
        bootMark('rpc')
        let initialized = false
        const taskChanges = new Map<string, Task | null>()
        const conversationChanges = new Map<string, Conversation | null>()
        let changedSchedules: ScheduledRun[] | null = null
        let changedRoutines: Routine[] | null = null
        const runChanges = new Map<string, SquadRun | null>()
        const squadChanges = new Map<string, Squad | null>()
        const profileChanges = new Map<string, AgentProfile | null>()
        listen('agentProfiles.changed', ({ profile }) => {
          if (!initialized) profileChanges.set(profile.id, profile)
          useCore.setState((state) => ({ agentProfiles: { ...state.agentProfiles, [profile.id]: profile } }))
        })
        // Only that it changed: listed again where something has shown that agent's memory.
        listen('agentMemories.changed', ({ profileId }) => {
          if (memoryListings.get(rpc)?.has(profileId)) void loadAgentMemories(rpc, profileId)
        })
        const discussionChanges = new Map<string, Discussion | null>()
        useCore.setState({
          attentionSummaryLoading: true,
          attentionSummaryError: null,
          agentCli: {},
          environmentSettled: !rpc.features.includes('environment'),
          environmentError: null,
          awake: null,
          awakeSettled: !(full && rpc.features.includes('keep-awake'))
        })
        listen('squads.changed', ({ squad }) => {
          if (!initialized) squadChanges.set(squad.id, squad)
          useCore.setState((state) => ({ squads: { ...state.squads, [squad.id]: squad } }))
        })
        listen('squads.runChanged', ({ run }) => {
          if (!initialized) runChanges.set(run.id, run)
          useCore.setState((state) => ({ squadRuns: { ...state.squadRuns, [run.id]: run } }))
        })
        if (full) listeners.push(watchNewDelegations(rpc, () => initialized))
        listen('git.changed', () => useCore.setState((s) => ({ gitRevision: s.gitRevision + 1 })))
        listen('tasks.changed', ({ task }) => {
          if (!initialized) taskChanges.set(task.id, task)
          useCore.setState((s) => ({ tasks: { ...s.tasks, [task.id]: task } }))
        })
        listen('tasks.deleted', ({ id }) => {
          if (!initialized) taskChanges.set(id, null)
          useCore.setState((s) => {
            const { [id]: _removed, ...tasks } = s.tasks
            return { tasks, squadRuns: Object.fromEntries(Object.entries(s.squadRuns).filter(([, run]) => run.taskId !== id)), selectedId: s.selectedId === id ? null : s.selectedId }
          })
        })
        listen('conversations.changed', ({ conversation }) => {
          if (!initialized) conversationChanges.set(conversation.id, conversation)
          useCore.setState((s) => ({
            conversations: { ...s.conversations, [conversation.id]: conversation },
            ...(finishedUnseen(s, s.conversations[conversation.id], conversation) ? { unseen: { ...s.unseen, [conversation.id]: true } } : {})
          }))
          const state = useCore.getState()
          if (initialized && conversation.taskId && state.tasks[conversation.taskId]?.sourceInvestigationConversationId === conversation.id) {
            if (savedPanes()?.includes(conversation.id)) setSplitPanes(null)
            if (state.section === 'conversations' && state.selectedConversationId === conversation.id) selectTask(conversation.taskId, 'chat')
          }
        })
        listen('conversations.deleted', ({ id }) => {
          forgetComposerDraft(id)
          forgetFileTabs(fileScopeKey({ conversationId: id, roots: [] }))
          // A column whose conversation went leaves the other on its own, in front where it was.
          const panes = savedPanes()
          const other = panes?.includes(id) ? closePane(panes, id) : null
          if (panes?.includes(id)) usePreferences.setState({ splitPanes: [], splitLast: [] })
          if (!initialized) conversationChanges.set(id, null)
          useCore.setState((s) => {
            const { [id]: _removed, ...conversations } = s.conversations
            return { conversations, selectedConversationId: s.selectedConversationId === id ? other : s.selectedConversationId }
          })
        })
        if (full) listen('conversations.workFailed', (workFailure) => useCore.setState({ workFailure }))
        listen('conversations.chatItems', ({ conversationId, items, replaceStage }) => receiveChatItems(conversationId, items, replaceStage))
        listen('conversations.chatDelta', ({ conversationId, stageId, itemId, append }) => receiveChatDelta(conversationId, stageId, itemId, append))
        listen('browser.changed', ({ status }) => useCore.setState({ browser: status }))
        listen('browser.showTab', ({ tabId }) => showBrowserTab(tabId))
        listen('system.awakeChanged', ({ status }) => useCore.setState({ awake: status, awakeSettled: true }))
        listen('system.chatSettingsChanged', ({ settings }) => {
          const previous = useCore.getState().chatSettings
          useCore.setState({ chatSettings: settings })
          if (!previous) return
          // Agent proxies and backends change what core lists; drop the matching catalogs with core.
          if (JSON.stringify(previous.agentProxy) !== JSON.stringify(settings.agentProxy)) invalidateChatCatalog()
          for (const agent of AGENT_KINDS) {
            if ((previous.agentBackends?.[agent] ?? null) !== (settings.agentBackends?.[agent] ?? null)) invalidateChatCatalog(agent)
          }
        })
        listen('system.agentCliChanged', ({ status }) => {
          useCore.setState((s) => ({ agentCli: mergeCliStatuses(s.agentCli, [status]) }))
          invalidateChatCatalog(status.agent)
        })
        listen('system.environmentChanged', ({ environment }) => {
          useCore.setState({ environment })
          // Installs, sign-ins and account changes reach the client as a changed environment.
          invalidateChatCatalog()
        })
        listen('browser.tabsChanged', ({ conversationId, tabs, all }) => receiveBrowserTabs(conversationId, tabs, all))
        listen('usage.changed', ({ usage }) =>
          useCore.setState((s) => withUsage([...s.accountUsage.filter((entry) => entry.agent !== usage.agent || usageAccount(entry) !== usageAccount(usage)), usage], s.accounts))
        )
        listen('accounts.changed', ({ accounts }) => {
          useCore.setState((s) => ({
            accounts,
            // A reading of an account removed goes with it.
            ...withUsage(s.accountUsage.filter((entry) => !accountsSupported(entry.agent) || accounts.accounts.some((each) => each.agent === entry.agent && each.id === usageAccount(entry))), accounts)
          }))
          // The account a catalog was probed under can have changed or gone.
          invalidateChatCatalog()
        })
        // A sign-in meant to add an account signed in as one already there and was dropped: say why, by the
        // other account's name, since the new one is gone from the list before anyone could read a mark on it.
        listen('accounts.notice', ({ agent, same }) => {
          const other = useCore.getState().accounts?.accounts.find((each) => each.agent === agent && each.id === same)
          showError(t('AgentAccounts.duplicate', { value1: other ? accountName(other) : same, value2: agentLabel(agent) }))
        })
        // The last shell exiting puts the panel away, as closing the last tab would.
        listen('terminals.changed', ({ terminals }) =>
          useCore.setState((s) => ({
            terminals,
            activeTerminalId: activeAmong(s.activeTerminalId, terminals),
            ...(terminals.length === 0 && s.terminalPanelOpen ? hiddenUtilityPanel(s, 'terminal') : {})
          }))
        )
        listen('terminalCommands.changed', ({ commands }) => useCore.setState({ terminalCommands: commands }))
        listen('bookmarks.changed', ({ bookmarks }) => useCore.setState({ bookmarks }))
        listen('browserHistory.changed', () => useCore.setState((s) => ({ browserHistoryVersion: s.browserHistoryVersion + 1 })))
        listen('chatCommands.changed', ({ commands }) => useCore.setState({ chatCommands: commands }))
        listen('skills.changed', ({ repos }) => useCore.setState({ skillRepos: repos }))
        listen('mcpServers.changed', ({ servers }) => useCore.setState({ mcpServers: servers }))
        listen('modelProviders.changed', ({ providers }) => useCore.setState({ modelProviders: providers }))
        let pluginsChanged = false
        listen('plugins.changed', ({ plugins }) => { pluginsChanged = true; receivePlugins(plugins) })
        listen('schedules.changed', ({ runs }) => {
          if (!initialized) changedSchedules = runs
          useCore.setState({ schedules: runs })
        })
        listen('routines.changed', ({ routines }) => {
          if (!initialized) changedRoutines = routines
          useCore.setState({ routines })
        })
        listen('discussions.changed', ({ discussion }) => {
          if (!initialized) discussionChanges.set(discussion.id, discussion)
          useCore.setState((s) => ({ discussions: { ...s.discussions, [discussion.id]: discussion } }))
        })
        listen('discussions.deleted', ({ id }) => {
          if (!initialized) discussionChanges.set(id, null)
          forgetDiscussionPosts(id)
          useCore.setState((s) => {
            const { [id]: _removed, ...discussions } = s.discussions
            return { discussions, selectedDiscussionId: s.selectedDiscussionId === id ? null : s.selectedDiscussionId }
          })
        })
        listen('discussions.posts', ({ discussionId, posts }) => receiveDiscussionPosts(discussionId, posts))
        listen('todos.changed', ({ conversationId, groups }) => receiveTodos(conversationId, groups))
        listen('pullRequests.changed', ({ taskId, links }) => useCore.setState((s) => ({ pullRequests: { ...s.pullRequests, [taskId]: links } })))
        const tasks = await rpc.call('tasks.list', {})
        bootMark('tasks')
        let conversations: Record<string, Conversation> | null = null
        let summaryError: string | null = null
        try {
          conversations = await fetchAttentionSummaries(rpc)
        } catch (error) {
          summaryError = error instanceof Error ? error.message : String(error)
        }
        bootMark('conversations')
        const usage = full ? await rpc.call('usage.list', { windowKinds: [...USAGE_WINDOW_KINDS] }).catch(() => null) : null
        // Only the app asks for providers; the request popup leaves them as they are, cached or not.
        const modelProviders = full ? (rpc.features.includes('model-providers') ? await rpc.call('modelProviders.list', {}) : []) : undefined
        const pullRequestLinks = full && rpc.features.includes('pull-requests') ? await rpc.call('pullRequests.listAll', {}).catch(() => []) : []
        const pullRequests: Record<string, PullRequestLink[]> = {}
        for (const link of pullRequestLinks) (pullRequests[link.taskId] ??= []).push(link)
        const terminals = full ? await rpc.call('terminals.list', {}).catch(() => []) : []
        const terminalCommands = full && rpc.features.includes('terminal-commands') ? await rpc.call('terminalCommands.list', {}).catch(() => []) : []
        // Asked only of a core that has one, and never waited for: it starts the host when it is down.
        if (full && rpc.features.includes('browser')) void rpc.call('browser.status', {}).then((status) => { if (active) useCore.setState({ browser: status }) }).catch(() => {})
        if (full && rpc.features.includes('bookmarks')) void rpc.call('bookmarks.list', {}).then((bookmarks) => { if (active) useCore.setState({ bookmarks }) }).catch(() => {})
        if (full && rpc.features.includes('keep-awake')) {
          void rpc.call('system.awakeStatus', {}).then(
            (awake) => { if (active && activeRpc === rpc) useCore.setState({ awake, awakeSettled: true }) },
            () => { if (active && activeRpc === rpc) useCore.setState({ awake: null, awakeSettled: true }) }
          )
        }
        // What is left to do everywhere, for the overview; todos.changed keeps it current.
        if (full && rpc.features.includes('todo-overview')) void rpc.call('todos.open', {}).then((open) => { if (active && activeRpc === rpc) receiveTodoOverview(open) }).catch(() => {})
        if (full && rpc.features.includes('prompt-suggestions')) void rpc.call('system.chatSettings', {}).then((chatSettings) => { if (active) useCore.setState({ chatSettings }) }).catch(() => {})
        const schedules = full && rpc.features.includes('schedules') ? await rpc.call('schedules.list', {}).catch(() => []) : []
        const routines = full && rpc.features.includes('routines') ? await rpc.call('routines.list', {}).catch(() => []) : []
        const activeSquadRuns = full && rpc.features.includes('squads') ? await rpc.call('squads.activeRuns', {}) : []
        const agentProfiles = full && rpc.features.includes('agent-profiles') ? await rpc.call('agentProfiles.list', {}) : []
        const squads = full && rpc.features.includes('squads') ? await rpc.call('squads.list', {}) : []
        const discussions = full && rpc.features.includes('discussions') ? await rpc.call('discussions.list', {}).catch(() => []) : []
        if (full && rpc.features.includes('chat-commands')) void rpc.call('chatCommands.list', {}).then((chatCommands) => { if (active) useCore.setState({ chatCommands }) }).catch(() => {})
        if (full && rpc.features.includes('skills-library')) void rpc.call('skills.list', {}).then((skillRepos) => { if (active) useCore.setState({ skillRepos }) }).catch(() => {})
        if (full && rpc.features.includes('mcp-servers')) void rpc.call('mcpServers.list', {}).then((mcpServers) => { if (active) useCore.setState({ mcpServers }) }).catch(() => {})
        // A list that answers after a change was announced would be the older of the two.
        if (full && rpc.features.includes('plugins')) void rpc.call('plugins.list', {}).then((plugins) => { if (active && !pluginsChanged) receivePlugins(plugins) }).catch(() => {})
        const accounts = full && rpc.features.includes('agent-accounts') ? await rpc.call('accounts.list', {}).catch(() => null) : null
        if (full && rpc.features.includes('environment')) {
          const scan = ++environmentScanSeq
          bootMark('env:start')
          void rpc.call('system.environment', {}).then((environment) => {
            if (!active || activeRpc !== rpc || scan !== environmentScanSeq) return
            bootMark('env:end')
            useCore.setState({ environment, environmentSettled: true, environmentError: null })
          }).catch((error) => {
            if (!active || activeRpc !== rpc || scan !== environmentScanSeq) return
            bootMark('env:failed')
            useCore.setState({ environmentSettled: true, environmentError: rpcErrorMessage(error) })
          })
        }
        // A stop while the lists were loading must not publish a dead connection as connected.
        if (!active || attempt.signal.aborted) return
        bootMark('loaded')
        useCore.setState((s) => ({
          rpc,
          connection: 'connected',
          tasks: replaySummaryChanges(tasks, taskChanges),
          conversations: replaySummaryChanges(Object.values(conversations ?? s.conversations), conversationChanges),
          schedules: changedSchedules ?? schedules,
          routines: changedRoutines ?? routines,
          agentProfiles: replaySummaryChanges(agentProfiles, profileChanges),
          squads: replaySummaryChanges(squads, squadChanges),
          squadRuns: replaySummaryChanges(activeSquadRuns, runChanges),
          discussions: replaySummaryChanges(discussions, discussionChanges),
          attentionSummaryMode: attentionSummaryMode(rpc),
          attentionSummaryLoading: false,
          attentionSummaryError: summaryError,
          accounts,
          ...(usage ? withUsage(usage, accounts) : { usage: null, accountUsage: [] }),
          sources: [],
          pullRequests,
          ...(modelProviders !== undefined ? { modelProviders } : {}),
          sourceUpdates: {},
          inboxes: {},
          terminals,
          activeTerminalId: activeAmong(s.activeTerminalId, terminals),
          terminalCommands,
          ...(rpc.features.includes('plugins') ? {} : { plugins: null }),
          // A core without pages (an older one, after a restart) has none to show.
          ...(s.section === 'plugin' && !rpc.features.includes('plugin-pages') ? { section: 'conversations' as const, pluginPage: null } : {})
        }))
        bootMark('rendered')
        initialized = true
        taskChanges.clear()
        conversationChanges.clear()
        await rpc.closed
      } catch {
        // A failed start or a dropped core; cleanup below closes it before the next attempt.
      } finally {
        if (attemptAbort === attempt) attemptAbort = null
        for (const off of listeners.splice(0)) off()
        if (connection) {
          if (activeRpc === connection) activeRpc = null
          connection.close()
          connection = null
        }
      }
      if (!active) return
      // A sign-in belongs to the connection that started it; core has dropped it. The scanned
      // environment stays: it is still this backend's, and cached history keeps rendering until
      // the next scan replaces it.
      useCore.setState({ rpc: null, connection: 'connecting', login: null, environmentSettled: false, environmentError: null })
      await waitRetry()
    }
  })()
  return stop
}
