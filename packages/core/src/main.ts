import { renameWhenFree } from './patient-rename'
import { runCoreShutdown } from './main-shutdown'
// Modified for Curia; see MODIFICATIONS.md.
import { AgentProxyService, setActiveAgentProxy } from './agent-proxy'
import { MobileStore } from './mobile-store'
import { MobileService } from './mobile-service'
import { harmonyPushSender, readHarmonyPushAccount } from './harmony-push'
import { WechatRemoteService } from './wechat-remote'
import { WechatRemoteStore } from './wechat-remote-store'
import { coreUrl, type WorkFailureNotice } from '@antumi/protocol'
import { SquadCallService } from './squad-call-service'
import { SquadCallStore } from './squad-call-store'
import { DelegationDeliveryService } from './delegation-delivery-service'
import { AgentProfileStore } from './agent-profile-store'
import { AgentProfileService, readyAgents } from './agent-profile-service'
import { AgentMemoryStore } from './agent-memory-store'
import { AgentMemoryService } from './agent-memory-service'
import { AgentMemoryNotes } from './agent-memory-note'
import { AgentCliMaintenance } from './agent-cli-maintenance'
import { randomBytes } from 'node:crypto'
import { mkdir, rm, stat } from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { AGENT_KINDS, backendChoice, agentDescriptor, agentResultCallIds, PROTOCOL_VERSION, quotaVerdict, processOwner, usageAccount, usageReadable, type AgentAuthentication, type AgentKind, type AgentUsage, type ChatItem, type ChatSettings } from '@antumi/protocol'
import packageJson from '../package.json' with { type: 'json' }
import { removeCoreEndpoint, antumiPaths, writeCoreEndpoint } from '@antumi/protocol/node'
import { adapterOf } from './agents'
import { EnvironmentService } from './environment-check'
import { AgentRunStore } from './agent-run-store'
import { ChatTurnStore } from './chat-turn-store'
import { SmallModelStore } from './small-model-store'
import { AttachmentStore } from './attachment-store'
import { AttachmentUploads } from './attachment-uploads'
import { watchBrowserHostFile } from './browser-host-file'
import { BrowserService, WATCH_ALL } from './browser-service'
import { CredentialStore } from './credential-store'
import { DaemonClient } from './daemon-client'
import { PullRequestStore } from './pull-request-store'
import type { PullRequestService } from './pull-request-service'
import { createRpcHandlers } from './rpc-handlers'
import { HistoryConsent } from './history-consent'
import { listHistory, readHistory } from './history-reader'
import { SessionImports } from './session-imports'
import { SquadService } from './squad-service'
import { SquadStore } from './squad-store'
import { TodoStore } from './todo-store'
import { DiscussionService } from './discussion-service'
import { startRpcServer, type RpcServer } from './rpc-server'
import { TaskService } from './task-service'
import { ProjectRegistry } from './project-registry'
import { GitFavoriteStore } from './git-favorite-store'
import { TaskStore } from './task-store'
import { UsageLimitResumes } from './usage-limit-resume'
import { ScheduleService } from './schedule-service'
import { UsageService } from './usage-service'
import { UsageAnalytics } from './usage-analytics'
import type { ScanRoot } from './usage-scan'
import { UsageAutomation } from './usage-automation'
import { cursorHistoryReader } from './cursor-usage-history'
import { warmAccount } from './quota-warmup'
import type { ResetCreditUse, UsageSource } from './usage-source'
import { antumiChatMcpServer, userMcpServer } from './antumi-mcp-server'
import { ConversationStore } from './conversation-store'
import { ConversationService } from './conversation-service'
import { TerminalCommandStore } from './terminal-commands'
import { BookmarkStore } from './bookmarks'
import { BrowserHistoryStore } from './browser-history'
import { BrowserSiteStore } from './browser-sites'
import { ChatCommandStore } from './chat-commands'
import { ShellPrompt } from './shell-prompt'
import { TerminalService } from './terminal-service'
import { ProjectConfigStore } from './project-config'
import { WorktreeSetup } from './worktree-setup'
import { WorktreeService } from './worktree-service'
import { WorktreeRoots } from './worktree-roots'
import { AwakeConfigStore } from './awake-config'
import { ComputerAwakeService } from './computer-awake-service'
import { ChatSettingsStore } from './chat-settings'
import { WorktreeAutoClean } from './worktree-auto-clean'
import { ConversationAutoArchive } from './conversation-auto-archive'
import { ResetAnnouncements } from './reset-announcements'
import { SkillsLibrary } from './skills-library'
import { McpServerStore } from './mcp-servers'
import { ModelProviderStore } from './model-providers'
import { AgentAccountStore } from './agent-accounts'
import { knowledgeBaseSkills } from './skills-recommended'
import { WireLog } from './wire-log'
import { timestampConsole } from './log-timestamps'
import { useSystemProxy } from './system-proxy'
import { AttachmentSweeper } from './attachment-sweep'

timestampConsole()
await useSystemProxy()
const paths = antumiPaths()
await mkdir(paths.home, { recursive: true, mode: 0o700 })
await mkdir(paths.worktrees, { recursive: true })
// Read once chat settings are loaded (worktreeRoots.load below), which say which root is current.
const worktreeRoots = new WorktreeRoots(paths.worktrees, { picked: () => chatSettings.current().worktreeRoot, file: paths.worktreeRoots, home: paths.home })
await mkdir(paths.attachments, { recursive: true, mode: 0o700 })
await mkdir(paths.sessions, { recursive: true, mode: 0o700 })
await mkdir(paths.browser, { recursive: true, mode: 0o700 })
await mkdir(paths.skills, { recursive: true, mode: 0o700 })

// Before anything opens it: no database yet means this home has never run Curia.
const freshInstall = (await stat(paths.database).catch(() => null)) === null
// TaskStore first: its migrations create every table the other stores read.
const store = new TaskStore(paths.database)
const projects = new ProjectRegistry(paths.database)
const gitFavorites = new GitFavoriteStore(paths.database)
const pullRequestStore = new PullRequestStore(paths.database)
const daemon = new DaemonClient(paths.daemonSocket)
const conversationsStore = new ConversationStore(paths.database)
const runs = new AgentRunStore(paths.database)
// Reads its turns from the conversations, which are built below; nothing is read until they run.
const turns = new ChatTurnStore(paths.database, {
  facts: (id, stageId) => conversations.stageFacts(id, stageId),
  stages: () => conversations.chatStageRefs(),
  items: (id, stageId) => conversations.stageChatItems(id, stageId)
})
const smallModels = new SmallModelStore(paths.database)
smallModels.recoverQuick()
const attachments = new AttachmentStore(paths.attachments)
let squadCalls: SquadCallService | undefined
let delegationDelivery: DelegationDeliveryService | undefined
const mobileStore = new MobileStore(paths.database)
let wechat: WechatRemoteService | undefined
let server: RpcServer | null = null
let historyConsent: HistoryConsent | undefined
// The user's own Huawei service account, for pushes to HarmonyOS phones; read once at start.
const harmonyAccount = readHarmonyPushAccount(path.join(paths.home, 'mobile', 'harmony-push.json'))
const mobile = new MobileService(mobileStore, {
  dir: path.join(paths.home, 'mobile'),
  connections: () => server?.connections ?? [],
  changed: (status) => server?.broadcast('mobile.changed', { status }),
  harmonyPush: harmonyAccount ? harmonyPushSender(harmonyAccount) : null,
  turnReply: (conversationId, turn) => conversations.turnReply(conversationId, turn)
})

let awake: ComputerAwakeService | null = null
// Built with the RPC handlers, which own the Git service it reads branches through.
const pullRequests: { current: PullRequestService | null } = { current: null }
const refreshAwake = () => awake?.refresh(conversations.workingCount(), schedules.openCount())

const notifyChatItems = (conversationId: string, items: ChatItem[], replaceStage?: string) =>
  [...(server?.connections ?? [])].filter((c) => c.watching.has(conversationId)).forEach((c) => c.notify('conversations.chatItems', { conversationId, items, ...(replaceStage ? { replaceStage } : {}) }))

const wire = new WireLog(paths.sessions, (conversationId, stageId, entries) =>
  [...(server?.connections ?? [])].filter((c) => c.wiring.has(conversationId)).forEach((c) => c.notify('debug.wireEntries', { conversationId, stageId, entries }))
)

// Each conversation's to-dos; they go with it.
const todos = new TodoStore(paths.database, (conversationId, groups) => server?.broadcast('todos.changed', { conversationId, groups }))
const memoryStore = new AgentMemoryStore(paths.database)

// Built before the task service, which runs its chat tasks in it; each hands the other its events.
const conversations = new ConversationService(
  conversationsStore, daemon, paths.sessions,
  (event) => {
    if (event.type === 'changed' || event.type === 'deleted' || event.type === 'chatItems') queueMicrotask(() => {
      try {
        if (event.type === 'changed') wechat?.conversationChanged(event.conversation.id)
        else if (event.type === 'deleted') wechat?.conversationChanged(event.id)
        else wechat?.observe(event.conversationId, event.items)
      } catch { console.error('[antumi-core] WeChat remote could not process a conversation event') }
    })
    const watchers = (id: string) => [...(server?.connections ?? [])].filter((c) => c.watching.has(id))
    // Historic channel conversations do not receive new automation in the desktop edition.
    if (event.type === 'changed' && event.conversation.channel) return
    if (event.type === 'changed') {
      const { conversation } = event
      const task = conversation.taskId ? store.get(conversation.taskId) : null
      const ordinaryTask = conversation.taskId ? Boolean(task && !task.squadId) : undefined
      server?.broadcast('conversations.changed', { conversation, ...(ordinaryTask === undefined ? {} : { ordinaryTask }) })
      historyConsent?.sweep()
      mobile.conversationChanged(conversation, () => Boolean(task?.squadId))
      // A task's conversation says whether its agent waits on the user.
      service.chatChanged(event.conversation)
      schedules.conversationChanged(event.conversation)
      discussions.conversationChanged(event.conversation)
      squads.conversationChanged(event.conversation)
      profiles.tick()
      squadCalls?.tick()
      delegationDelivery?.tick()
      refreshAwake()
    } else if (event.type === 'deleted') {
      historyConsent?.cancel(event.id)
      server?.broadcast('conversations.deleted', { id: event.id })
      smallModels.interruptConversation(event.id)
      // 统计行随会话删除级联清理，不留孤儿。
      smallModels.forgetConversation(event.id)
      turns.forgetConversation(event.id)
      schedules.conversationDeleted(event.id)
      mobile.conversationDeleted(event.id)
      todos.drop(event.id)
      memoryNotes.forget(event.id)
      memories.forgetConversation(event.id)
      void browser.closeForConversation(event.id)
      void profiles.forgetCalls(event.id).catch((error: unknown) => console.error('[antumi-core] forgetting agent calls failed', error))
    }
    else if (event.type === 'workFailed') notifyWorkFailure(event.notice)
    else if (event.type === 'prompt') {
      const helper = conversations.get(event.conversationId)
      if (helper.helperOf) smallModels.begin({
        id: `${event.stageId}/turn:${event.ref}`, kind: 'helper', agent: helper.agent,
        model: helper.chatOptions?.model ?? null, conversationId: helper.id,
        baseline: conversations.costBaseline(helper.helperOf),
        unpriced: Boolean(conversations.stages(helper.id).find((stage) => stage.id === event.stageId)?.route)
      })
    } else if (event.type === 'chatItems') {
      const conversation = conversationsStore.get(event.conversationId)
      if (!conversation?.channel && !conversation?.autoInvestigationId) limits.observe(event.conversationId, event.items)
      schedules.observe(event.conversationId, event.items)
      turns.observe(event.conversationId, event.items)
      smallModels.observe(event.items)
      for (const id of new Set(event.items.map((item) => item.stageId))) {
        const stage = conversationsStore.stage(id)
        if (stage) analytics.observe(stage, event.items.filter((item) => item.stageId === id))
      }
      discussions.observe(event.conversationId, event.items)
      squads.observe(event.conversationId, event.items)
      const ended = event.items.some((item) => item.kind === 'turn')
      if (ended) historyConsent?.sweep()
      if (ended) { profiles.tick(); squadCalls?.tick() }
      // A calling conversation switched to another mode takes its team along.
      else if (event.items.some((item) => item.kind === 'state')) squadCalls?.tick()
      if (ended || event.items.some((item) => item.kind === 'user' && item.delivery === 'submitted' && agentResultCallIds(item).length > 0)) delegationDelivery?.tick()
      notifyChatItems(event.conversationId, limits.decorate(smallModels.decorate(event.items)))
    } else if (event.type === 'importedItems') {
      // Historical turns update open views without counting as new work or triggering automation.
      notifyChatItems(event.conversationId, event.items, event.replaceStage)
    } else if (event.type === 'planApproved') {
      service.recordPlan(event.taskId, event.plan)
    } else if (event.type === 'usage') {
      usage.report(event.agent, event.account, event.report)
    } else if (event.type === 'forked') {
      // Outside content that reached the source is in the chat the fork goes on from.
      memories.forked(event.sourceId, event.id)
    } else {
      const { conversationId, stageId, itemId, append } = event
      watchers(conversationId).forEach((c) => c.notify('conversations.chatDelta', { conversationId, stageId, itemId, append }))
    }
  },
  projects,
  attachments,
  // Read at each agent start, so turning history or to-dos off holds from the next start.
  (id) => antumiChatMcpServer(paths.home, id, { history: chatSettings.current().historyAccess !== 'off', todos: chatSettings.current().userTodos }),
  worktreeRoots,
  wire
)
const sessionImports = new SessionImports(conversationsStore, conversations, paths.home, undefined, undefined, attachments)
conversations.setImportHooks({ before: (id, agent, nativeId) => sessionImports.beforeResume(id, agent, nativeId), after: (id) => sessionImports.afterResume(id) })


const browserHistory = new BrowserHistoryStore(paths.database, () => server?.broadcast('browserHistory.changed', {}))
const browserSites = new BrowserSiteStore(paths.database)
const browser = new BrowserService(
  paths,
  attachments,
  (id, host, url) => conversations.askHost(id, host, url),
  (event) => {
    if (event.type === 'status') server?.broadcast('browser.changed', { status: event.status })
    else if (event.type === 'downloads') {
      for (const connection of server?.connections ?? []) if (connection.browsing.has(WATCH_ALL)) connection.notify('browser.downloadsChanged', { downloads: event.downloads })
    }
    else {
      const { conversationId, tabs } = event
      browserHistory.record(conversationId, tabs)
      ;[...(server?.connections ?? [])]
        .filter((c) => c.browsing.has(WATCH_ALL) || (conversationId !== null && c.browsing.has(conversationId)))
        .forEach((c) => c.notify('browser.tabsChanged', { conversationId, tabs, ...(c.browsing.has(WATCH_ALL) ? { all: browser.allTabs() } : {}) }))
    }
  }
)
browser.allowSitesFrom(browserSites)
// The desktop app runs the browser; core follows its host file to connect, and connects now in
// case the app is already up. Earlier versions kept a Chromium download and profile beside it.
watchBrowserHostFile(paths.browserHostFile, () => browser.hostFileChanged())
browser.hostFileChanged()
for (const stale of ['ms-playwright', 'profile']) {
  const dir = path.join(paths.browser, stale)
  void stat(dir).then(() => rm(dir, { recursive: true, force: true }).then(() => console.log(`[antumi-core] removed ${dir}: the browser now runs in the app`)), () => {})
}

const service = new TaskService(
  store,
  projects,
  worktreeRoots,
  (event) => {
    if (event.type === 'changed') {
      server?.broadcast('tasks.changed', { task: event.task })
      if (event.reviewNotice) {
        for (const connection of server?.connections ?? []) {
          if (connection.mobile) connection.notify('tasks.reviewReady', event.reviewNotice)
        }
        mobile.pushTaskReview(event.reviewNotice)
      }
      squadCalls?.tick()
      pullRequests.current?.taskChanged(event.task)
      if (!event.sourceOnly) schedules.taskChanged(event.task)
      refreshAwake()
    } else {
      server?.broadcast('tasks.deleted', { id: event.id })
      // 统计行随任务删除级联清理；保留会话的任务聊天回合也一并清掉。
      runs.forgetTask(event.id)
      turns.forgetTask(event.id)
      squadCalls?.tick()
    }
  },
  attachments,
  conversations,
  runs
)

// Lets stored images go that nothing refers to any more: after a deletion, or when the user sweeps.
const attachmentSweeper = new AttachmentSweeper({
  attachments: paths.attachments,
  sessions: paths.sessions,
  database: paths.database,
  conversations: () => conversationsStore.list().map((conversation) => conversation.id)
})
conversations.useAttachmentSweeper(attachmentSweeper)
service.useAttachmentSweeper(attachmentSweeper)

const credentials = new CredentialStore(paths.credentials)
await credentials.load()

const usageSources: Partial<Record<AgentKind, UsageSource>> = {}
const resetCreditUses: Partial<Record<AgentKind, ResetCreditUse>> = {}
const signedIn: Partial<Record<AgentKind, () => Promise<boolean | null>>> = {}
const authentication: Partial<Record<AgentKind, () => Promise<AgentAuthentication>>> = {}
for (const kind of AGENT_KINDS) {
  const adapter = adapterOf(kind)
  const source = adapter.usage
  if (source) usageSources[kind] = async (home) => {
    const account = accounts.homes().find((entry) => entry.agent === kind && entry.home === home)
    if (account) await accounts.refreshIdentity(kind, account.id)
    return source(home)
  }
  if (adapter.useResetCredit) resetCreditUses[kind] = adapter.useResetCredit
  const check = adapter.signedIn
  // The account its next process starts on.
  if (check) signedIn[kind] = () => check(accounts.home(kind, accounts.activeOf(kind)))
  const identify = adapter.authentication
  if (identify) authentication[kind] = () => identify(accounts.home(kind, accounts.activeOf(kind)))
}

const usage = new UsageService(usageSources, (entry) => {
  server?.connections.forEach((connection) => {
    if (usageReadable(connection.usageKinds, entry)) connection.notify('usage.changed', { usage: entry })
  })
  accounts.notePlan(entry.agent, usageAccount(entry), entry.plan)
  accounts.observeUsage(usage.list(), Date.now())
},
Date.now,
resetCreditUses,
() => accounts.homes()
)
const analytics = new UsageAnalytics(paths.database, {
  roots: () => accounts.homes().flatMap((account): ScanRoot[] => {
    const source = adapterOf(account.agent).usageTranscripts
    return source ? [{ agent: source.format, home: source.home(account.home) }] : []
  }),
  opencode: () => [process.env.OPENCODE_DB || path.join(process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share'), 'opencode', 'opencode.db')],
  accounts: () => accounts.list(), stages: (session) => conversationsStore.usageStages(session),
  changed: () => server?.broadcast('usage.analyticsChanged', {}), cursor: cursorHistoryReader()
})
usage.decorateWith((entry) => analytics.withRates(entry))
// Each agent's quota as what runs on it next sees it: its active account's, or, every account
// being spent, the one that lifts first, which it will move to then.
const standingUsage = {
  list: () => AGENT_KINDS.flatMap((agent) => {
    const readings = usage.list().filter((entry) => entry.agent === agent)
    const active = readings.find((entry) => usageAccount(entry) === accounts.activeOf(agent))
    if (!active || !accounts.autoSwitching() || quotaVerdict(active, Date.now()).state !== 'exhausted') return active ? [active] : []
    const lifts = (entry: AgentUsage) => quotaVerdict(entry, Date.now()).window?.resetsAt ?? Number.POSITIVE_INFINITY
    const signedIn = new Set(accounts.list().accounts.filter((account) => account.agent === agent && account.signedIn).map((account) => account.id))
    return [readings.filter((entry) => signedIn.has(usageAccount(entry))).reduce((first, entry) => (lifts(entry) < lifts(first) ? entry : first), active)]
  }),
  refresh: async () => { await usage.refresh(); return standingUsage.list() }
}

const schedules = new ScheduleService(paths.database, {
  beforeQuotaWait: async (agent) => {
    if (accounts.switchFrom(agent, accounts.activeOf(agent), usage.list(), Date.now())) schedules.quotaRestored(agent)
  },
  tasks: {
    get: (id) => store.get(id),
    scheduleBlocker: (id) => service.scheduleBlocker(id),
    start: (id, allowBypass, unattended) => service.start(id, allowBypass, unattended),
    resumeChat: (id, allowBypass) => service.resumeChat(id, allowBypass)
  },
  conversations,
  usage: standingUsage,
  mode: () => chatSettings.current().unattendedMode,
  emit: () => { refreshAwake() },
  limitChanged: (conversationId, limit) => limits.announce(conversationId, limit),
  resumeOnly: true
})
const automation = new UsageAutomation(paths.database, {
  accounts: () => accounts.list(), usage: () => usage.list(), refresh: (agent, account) => usage.readAccount(agent, account),
  switchAccount: (agent, account) => accounts.switchFrom(agent, account, usage.list(), Date.now()),
  consume: (agent, account, request, credit) => usage.useResetCredit(agent, request, credit, account),
  warmup: async (agent, account) => {
    const identity = accounts.list().accounts.find((entry) => entry.agent === agent && entry.id === account)?.email ?? null
    const startedAt = Date.now()
    await warmAccount(daemon, accounts, agent, account, (metering) => analytics.quick({ agent, account, identity, startedAt, metering, unpriced: false }, 'warmup'))
  },
  restored: (agent) => schedules.quotaRestored(agent)
})
// Speaks for the scheduler on the usage-limit cards; built after it, called only once runs change.
const limits = new UsageLimitResumes(schedules, conversations, standingUsage, notifyChatItems, Date.now, (agent, spent) => accounts.switchFrom(agent, spent, usage.list(), Date.now()))
// Group chats run their members as conversations; built after them, called only once one changes.
const discussions = new DiscussionService(paths.database, {
  terminalRunning: (id) => terminals.list().some((terminal) => terminal.conversationId === id && !terminal.exited),
  conversations, attachments,
  events: {
    changed: (discussion) => server?.broadcast('discussions.changed', { discussion }),
    deleted: (id) => server?.broadcast('discussions.deleted', { id }),
    posts: (discussionId, posts) => server?.broadcast('discussions.posts', { discussionId, posts })
  }
})
discussions.beginRecovery()

function notifyWorkFailure(notice: WorkFailureNotice): void {
  server?.broadcast('conversations.workFailed', notice)
  mobile.pushWorkFailure(notice)
}

const squads = new SquadService(new SquadStore(paths.database), service, conversations, {
  squad: (squad) => server?.broadcast('squads.changed', { squad }),
  run: (run) => { server?.broadcast('squads.runChanged', { run }); squadCalls?.tick() },
  workFailed: notifyWorkFailure
}, (id) => terminals.stopForConversation(id))
const profiles = new AgentProfileService(new AgentProfileStore(paths.database), conversations, {
  profile: (profile) => server?.broadcast('agentProfiles.changed', { profile }),
  call: (call) => {
    server?.broadcast('agentCalls.changed', { call })
    conversations.refreshDelegation(call.parentId)
    delegationDelivery?.tick()
  }
}, (id) => terminals.stopForConversation(id), (conversation) => !conversation.taskId || !service.get(conversation.taskId).squadId,
{
  ready: () => readyAgents(environment.current(), modelProviders.list(), chatSettings.current().disabledAgents),
  disabled: () => chatSettings.current().disabledAgents,
  usage: () => standingUsage.list(),
  reportedModel: (id, stageId, itemId) => turns.reportedModel(id, stageId, itemId)
})
// What each saved agent remembers. A write waits for the user where nobody watched, the work came
// from outside, or a page of the built-in browser reached the agent: served to it, to whoever it
// answers to, or to whoever reports back to it, as the browser says the moment it serves one.
const memories = new AgentMemoryService(memoryStore, {
  chats: conversations,
  profiles,
  taskFromOutside: (taskId) => {
    const task = store.get(taskId)
    return Boolean(task?.source || task?.channelSource)
  },
  squadRun: (id) => squads.runOf(id),
  teamCaller: (taskId) => squadCalls?.callerOf(taskId) ?? null,
  changed: (profileId) => server?.broadcast('agentMemories.changed', { profileId }),
  unreadable: (directory, reason) => console.error(`[antumi-core] agent memory: ${directory} is given no project entries: ${reason}`)
})
browser.onPageServed((conversationId) => memories.readOutside(conversationId))
const memoryNotes = new AgentMemoryNotes(memories)
conversations.setAgentMemory(memoryNotes)
service.setSquads(squads)
conversations.setSquadGuard((conversation, byUser, asResult) => { squads.guardMember(conversation); return profiles.guard(conversation, byUser, asResult) })
conversations.setSquadLeader((conversation) => squads.leads(conversation))
squads.setProfiles((id) => profiles.get(id))
profiles.setSquads(() => squads.list())
conversations.setProfiles((id) => profiles.saved(id))
conversations.setCallCleanup((id) => profiles.cancelForParent(id))
service.setDelegationBusy((id) => profiles.busy(id) || Boolean(squadCalls?.summary(id).open))
conversations.setDelegationStatus((id) => {
  const agents = profiles.summary(id)
  const teams = squadCalls?.summary(id)
  return !agents && !teams?.open ? undefined : { open: (agents?.open ?? 0) + (teams?.open ?? 0), awaiting: (agents?.awaiting ?? 0) + (teams?.awaiting ?? 0), writing: agents?.writing ?? false }
})
conversations.setDelegationAvailable((id) => profiles.delegates(id) || Boolean(squadCalls?.targets(id).length))

const terminals = new TerminalService(paths.database, daemon, (list) => server?.broadcast('terminals.changed', { terminals: list }), Date.now, new ShellPrompt(path.join(paths.home, 'shell')))
// Looked for where the daemon looks: it was started with the same PATH as core.
const environment = new EnvironmentService({
  pathEnv: process.env.PATH ?? '',
  platform: process.platform,
  signedIn,
  authentication,
  changed: (environment) => server?.broadcast('system.environmentChanged', { environment })
})

const cliMaintenance = new AgentCliMaintenance(paths.database, {
  environment, daemon, terminals,
  changed: (status) => server?.broadcast('system.agentCliChanged', { status }),
  invalidate: async (agent) => { conversations.invalidateCli(agent); await accounts.refresh(agent) }
})

terminals.onBeforeCloseUpgrade(() => cliMaintenance.reconcile())

const accounts = new AgentAccountStore(paths.agentAccounts, paths.agentAccountHomes, {
  signIn: (argv, env, title, agent, cwd, unsetEnv) => terminals.signIn(argv, env, title, agent, cwd, unsetEnv),
  waitForExit: (id) => terminals.waitForExit(id),
  inUse: (agent, id) => conversations.listAll().some((conversation) => {
    const stage = conversationsStore.activeStage(conversation.id)
    if (stage?.agent !== agent || stage.account !== id) return false
    if (!conversation.sessionId && !conversation.starting) return false
    return Boolean(conversation.starting) || !conversations.agentIdle(conversation.id)
  }),
  releaseIdle: async (agent, id) => {
    const idle = conversations.listAll().filter((conversation) => {
      if (!conversation.sessionId || conversation.starting) return false
      const stage = conversationsStore.activeStage(conversation.id)
      return stage?.agent === agent && stage.account === id && conversations.agentIdle(conversation.id)
    })
    for (const conversation of idle) await conversations.stop(conversation.id)
  },
  accountChanged: (agent, id, removed) => {
    conversations.invalidateCli(agent)
    if (removed) usage.forget(agent, id)
    else void usage.readAccount(agent, id)
    void environment.check(true).catch(() => {})
  },
  changed: (list) => server?.broadcast('accounts.changed', { accounts: list }),
  duplicate: (agent, same) => server?.broadcast('accounts.notice', { kind: 'duplicate', agent, same }),
  credentials
})
// The backend each agent with several runs new conversations on: told to its adapter at start and
// on every change, which then reaches its catalog, accounts, check and usage anew.
const backendChoices = new Map<AgentKind, string>()
function chooseBackends(settings: ChatSettings): void {
  let changed = false
  for (const agent of AGENT_KINDS) {
    const adapter = adapterOf(agent)
    const choice = backendChoice(settings, agent)
    if (!adapter.chooseBackend || choice === null || backendChoices.get(agent) === choice) continue
    const starting = !backendChoices.has(agent)
    backendChoices.set(agent, choice)
    adapter.chooseBackend(choice)
    if (starting) continue
    changed = true
    conversations.invalidateCli(agent)
    void accounts.refresh(agent).catch(() => {})
  }
  if (!changed) return
  void environment.check(true).catch(() => {})
  void usage.refresh()
}
const chatSettings = new ChatSettingsStore(paths.chatSettings, (settings) => {
  if (JSON.stringify(settings.agentProxy) !== agentProxySettingsKey) {
    agentProxySettingsKey = JSON.stringify(settings.agentProxy)
    void agentProxy.updateSettings(settings.agentProxy).then(() => { for (const agent of AGENT_KINDS) conversations.invalidateCli(agent) })
    for (const agent of AGENT_KINDS) conversations.invalidateCli(agent)
  }
  chooseBackends(settings)
  conversations.setPromptSuggestions(settings.promptSuggestions)
  conversations.setTitleNaming(settings.titleNaming ?? 'off')
  conversations.setUserBrowser(settings.userBrowser ?? true)
  conversations.setUserTodos(settings.userTodos ?? true)
  conversations.setKnowledgeBase(settings.knowledgeBase ?? null)
  conversations.setCapacity(settings, () => { void schedules.tick(); squads.tick(); profiles.tick(); squadCalls?.tick(); delegationDelivery?.tick(); discussions.tick() })
  wire.setEnabled(settings.wireLog ?? false)
  void autoArchive.sweep()
  void worktreeAutoClean.sweep()
  announcements.settingsChanged()
  historyConsent?.setMode(settings.historyAccess ?? 'off')
  server?.broadcast('system.chatSettingsChanged', { settings })
}, (root) => worktreeRoots.check(root))
const initialChatSettings = await chatSettings.load(freshInstall)
await worktreeRoots.load()
const agentProxy = new AgentProxyService(initialChatSettings.agentProxy)
let agentProxySettingsKey = JSON.stringify(initialChatSettings.agentProxy)
await agentProxy.start()
setActiveAgentProxy(agentProxy)
chooseBackends(initialChatSettings)
await accounts.load()
conversations.setAccounts(accounts)
const projectConfigs = new ProjectConfigStore(paths.projectTrust)
const worktreeSetup = new WorktreeSetup(projectConfigs, terminals)
service.setWorktreeSetup(worktreeSetup)
conversations.setWorktreeSetup(worktreeSetup)
// A command the agent left running (a dev server) keeps its worktree in use past the chat turn.
service.setRunningTerminals(() => terminals.runningConversations())
profiles.setWorkspaces({ root: worktreeRoots, setup: worktreeSetup })
squadCalls = new SquadCallService(new SquadCallStore(paths.database), service, squads, conversations, profiles, {
  changed: (call) => { server?.broadcast('squadCalls.changed', { call }); conversations.refreshDelegation(call.parentId); delegationDelivery?.tick() },
  disabled: () => chatSettings.current().disabledAgents ?? [],
  quota: (member) => member.profile?.modelProvider ? { state: 'provider', window: null, stale: false } : quotaVerdict(standingUsage.list().find((usage) => usage.agent === member.agent), Date.now(), member.model),
  trust: (projects) => worktreeSetup.requireTrusted(projects)
})
const teamCalls = squadCalls
service.setWorkspaceStarts((id) => teamCalls.starts(id))
squads.registerRunPolicy({ snapshot: (id) => teamCalls.snapshot(id), brief: (id) => teamCalls.brief(id), beforeStart: (id) => teamCalls.beforeStart(id), beforeFinish: (run) => teamCalls.beforeFinish(run), memberAllowed: (member) => teamCalls.memberAllowed(member) })
const delivery = new DelegationDeliveryService(paths.database, conversations, (id) => conversations.refreshDelegation(id))
delivery.register(profiles.deliverySource())
delivery.register(teamCalls.deliverySource())
conversations.setDelegationDelivery(delivery)
delegationDelivery = delivery

const terminalCommands = new TerminalCommandStore(paths.database, (commands) => server?.broadcast('terminalCommands.changed', { commands }))
const bookmarks = new BookmarkStore(paths.database, (list) => server?.broadcast('bookmarks.changed', { bookmarks: list }))
const chatCommands = new ChatCommandStore(paths.database, (commands) => server?.broadcast('chatCommands.changed', { commands }))
// Delegated members' conversations are listed too: their worktrees are theirs while the call is open.
const worktrees = new WorktreeService(worktreeRoots, service, () => server?.broadcast('worktrees.changed', {}), {
  list: () => conversations.list(false, false, true),
  callWorktrees: () => profiles.worktreeCalls(),
  confirmCallClosed: (callId) => profiles.confirmCallClosed(callId),
  worktreeRemoved: (callId) => profiles.worktreeRemoved(callId),
  all: () => conversations.listAll(),
  // Kept by each archived conversation that worked there, so whichever is taken out lays it out again.
  worktreeCleaned: (worktree) => {
    for (const conversation of conversations.listAll()) {
      if (conversation.archivedAt != null && conversation.projectPaths.includes(worktree.dir)) conversationsStore.addCleanedWorktree(conversation.id, worktree)
    }
  }
}, Date.now, (taskId) => pullRequestStore.list(taskId), {
  runningConversations: () => terminals.runningConversations(),
  runningIn: (dir) => terminals.runningIn(dir)
})
awake = new ComputerAwakeService(daemon, new AwakeConfigStore(paths.awakeConfig), (status) =>
  server?.broadcast('system.awakeChanged', { status })
)
const announcements = new ResetAnnouncements(
  () => chatSettings.current().resetAnnouncements,
  (agent, resets) => usage.setGlobalResets(agent, resets)
)
usage.onManualRefresh(() => void announcements.refresh())
const autoArchive = new ConversationAutoArchive(
  () => chatSettings.current().autoArchiveDays,
  (before) => conversationsStore.idleSince(before),
  (id) => conversations.setArchived(id, true)
)
const worktreeAutoClean = new WorktreeAutoClean(
  () => chatSettings.current().worktreeCleanDays,
  (before) => worktrees.idle(before),
  (paths) => worktrees.clean(paths)
)
// Before the daemon connects: a chat stage it still runs is taken back with these settings.
const skills = new SkillsLibrary(paths.skills, (repos) => server?.broadcast('skills.changed', { repos: [...repos] }), { legacySkills: () => knowledgeBaseSkills(chatSettings.current().knowledgeBase ?? null) })
await skills.load()
const mcpServers = new McpServerStore(paths.mcpServers, credentials, (servers) => server?.broadcast('mcpServers.changed', { servers: [...servers] }))
await mcpServers.load()
const modelProviders = new ModelProviderStore(paths.modelProviders, credentials, (providers) => server?.broadcast('modelProviders.changed', { providers }))
await modelProviders.load()
conversations.setModelProviders(modelProviders)
// Handed through Curia's launcher, so no secret is in an agent's command line or Curia's logs.
conversations.setUserMcpProvider((agent, readOnly, selected) => agentDescriptor(agent).capabilities.userMcp ? mcpServers.forAgent(agent).filter((server) => selected == null || selected.includes(server.name)).map((server) => userMcpServer(paths.home, server, readOnly)) : [])
// Explicit activation takes precedence over the legacy, knowledge-base-provided selection.
conversations.setSkillsProvider(async (agent, selected) => {
  if (!agentDescriptor(agent).capabilities.skills) return null
  const bundle = await (selected == null ? skills.bundleForAgent(agent) : skills.bundleFor(selected))
  return bundle ? { dir: bundle.dir } : null
})
conversations.setPromptSuggestions(initialChatSettings.promptSuggestions)
conversations.setTitleNaming(initialChatSettings.titleNaming)
conversations.setUserBrowser(initialChatSettings.userBrowser)
conversations.setUserTodos(initialChatSettings.userTodos)
conversations.setKnowledgeBase(initialChatSettings.knowledgeBase)
conversations.setCapacity(initialChatSettings, () => { void schedules.tick(); squads.tick(); profiles.tick(); squadCalls?.tick(); delegationDelivery?.tick(); discussions.tick() })
wire.setEnabled(initialChatSettings.wireLog)

daemon.onEvent((event) => {
  const { sessionId } = event
  const attached = [...(server?.connections ?? [])].filter((c) => c.attached.has(sessionId))
  if (event.event === 'data') {
    conversations.handleData(event)
    attached.forEach((c) => c.notify('sessions.data', { sessionId, data: event.data, offset: event.offset }))
  } else if (event.event === 'exit') {
    const installation = terminals.list().some((terminal) => terminal.sessionId === sessionId && !terminal.conversationId && terminal.command)
    attached.forEach((c) => c.notify('sessions.exit', { sessionId, exitCode: event.exitCode }))
    conversations.handleExit(sessionId, event.exitCode)
    terminals.handleExit(sessionId, event.exitCode)
    if (installation) void environment.check(true).then((detected) => cliMaintenance.refreshInstalled(detected))
      .catch((error: unknown) => console.error('[antumi-core] post-install detection failed', error))
    // An agent that ended is when the numbers most likely moved.
    void usage.refresh()
    refreshAwake()
  } else {
    conversations.handleStderr(sessionId, event.data)
  }
})

let discussionConnectionEpoch = 0
daemon.onConnect(() => {
  const discussionRecovery = discussions.beginRecovery()
  const connection = ++discussionConnectionEpoch
  awake?.reconnect()
  let ready = false
  let warned = false
  const reconcile = () => {
    if (connection !== discussionConnectionEpoch) return
    const listedAt = Date.now()
    daemon
      .request('list', {})
      .then(async ({ sessions }) => {
        if (connection !== discussionConnectionEpoch) return
        await cliMaintenance.reconcile(sessions)
        await conversations.reconcile(sessions, listedAt)
        if (connection !== discussionConnectionEpoch) return
        // Discussion queues depend only on attached conversation state, not on unrelated helpers.
        await discussions.reconcile(discussionRecovery)
        ready = true
        await smallModels.recoverHelpers({ stages: () => conversations.chatStageRefs(), items: (id, stageId) => conversations.stageChatItems(id, stageId) })
        terminals.reconcile(sessions)
        await squads.reconcile()
        await profiles.reconcile()
        await squadCalls?.reconcile()
        delegationDelivery?.tick()
        await conversations.tidyDelegates()
        await profiles.forgetCalls()
        void environment.check(true).catch((error: unknown) => console.error('[antumi-core] agent discovery failed', error))
        // What came due while core or the daemon was away goes now, not at the next tick.
        await schedules.tick()
      })
      .catch((error) => {
        if (!warned || ready) console.error('[antumi-core] reconcile failed', error)
        warned = true
        // A transient recovery failure must not permanently strand pending discussion requests.
        // A newer connection supersedes this retry; never launch while session state is uncertain.
        if (!ready && connection === discussionConnectionEpoch) setTimeout(reconcile, 5_000).unref()
      })
  }
  reconcile()
})

const wechatStore = new WechatRemoteStore(paths.database)
wechat = new WechatRemoteService(wechatStore, {
  credentials,
  get: (id) => conversations.get(id),
  items: (id) => conversations.chatPage(id).items,
  pendingRequest: (id, stage, request) => conversations.pendingRemoteRequest(id, stage, request),
  replyOf: (id, ref) => conversations.replyOf(id, ref),
  sentRef: (id, ref, since) => conversations.sentRef(id, ref, since),
  changed: (status) => server?.connections.forEach((connection) => {
    if (connection.watchingWechat) connection.notify('wechatRemote.changed', { status })
  })
})

const historySource = {
  conversations, tasks: service, discussions,
  noteRead: (id: string, read: { conversations?: string[]; tasks?: string[] }) => memories.readHistory(id, read)
}
historyConsent = new HistoryConsent({
  changed: () => {
    for (const connection of server?.connections ?? []) {
      if (connection.historyDesktop && !connection.mobile && !connection.channelTools) connection.notify('history.pendingChanged', {})
    }
  },
  desktopConnected: (candidate) => [...(server?.connections ?? [])].some((connection) =>
    (!candidate || connection === candidate) && connection.historyDesktop && !connection.mobile && !connection.channelTools),
  subject: (id) => conversations.historySubject(id, {
    squadLeader: (runId) => squads.runOf(runId)?.leaderConversationId ?? null,
    teamCaller: (taskId) => squadCalls?.callerOf(taskId) ?? null
  }),
  owns: async (subject, pid, signal) => (await daemon.request('processUnder', {
    pid, owner: processOwner({ kind: 'conversation', id: subject.conversationId, stageId: subject.stageId })
  }, signal)).under,
  record: (id) => store.historyRecord(id),
  list: (id, query) => listHistory(historySource, id, query, Date.now()),
  read: (id, record, query) => readHistory(historySource, id, record, query)
})
historyConsent.setMode(chatSettings.current().historyAccess)
conversations.setHistoryCanceller((id) => historyConsent?.cancel(id))

const token = randomBytes(32).toString('hex')
server = await startRpcServer({
  port: Number(process.env.ANTUMI_PORT ?? 0),
  token,
  handlers: createRpcHandlers(service, conversations, projects, gitFavorites, daemon, usage, undefined, {
    store: attachments,
    uploads: new AttachmentUploads(attachments),
    sweeper: attachmentSweeper
  }, terminals, worktrees, browser, awake, terminalCommands, limits, runs, turns, chatSettings, environment, schedules, chatCommands, undefined, discussions, wire, () => { server?.broadcast('git.changed', {}); profiles.tick() }, squads, todos, undefined, skills, mcpServers, smallModels, projectConfigs, modelProviders, sessionImports, accounts, cliMaintenance, analytics, automation, undefined, profiles, bookmarks, browserHistory, undefined,
    { store: pullRequestStore, changed: (taskId, links) => server?.broadcast('pullRequests.changed', { taskId, links }), ready: (service) => { pullRequests.current = service } }, browserSites, mobile, undefined, squadCalls, undefined, agentProxy, wechat, memories, historyConsent)
})
// Windows can briefly hold the previous endpoint open while the desktop polls for this core.
await writeCoreEndpoint({
  port: server.port, token, pid: process.pid, protocolVersion: PROTOCOL_VERSION, version: packageJson.version,
  ...(process.env.ANTUMI_BACKEND_BUILD ? { buildId: process.env.ANTUMI_BACKEND_BUILD } : {})
}, undefined, (from, to) => renameWhenFree(from, to, process.platform, 2_000))
mobile.seed(conversations.list(true, true, true))
await mobile.start(coreUrl({ port: server.port, token }))
wechat.start()
daemon.start()
await awake.start()
refreshAwake()
usage.start()
pullRequests.current?.start()
analytics.start()
announcements.start()
schedules.start()
autoArchive.start()
worktreeAutoClean.start()
environment.start()
refreshAwake()
// 历史孤儿一次性对账：引用已删会话/任务的统计行清掉，不再计入统计。
turns.forgetOrphans()
runs.forgetOrphans()
smallModels.forgetOrphans()
// Stages that ended before turns were kept, counted once in the background.
void turns.catchUp().catch((error: unknown) => console.error('[antumi-core] counting earlier chat turns failed:', error))
void analytics.catchUp((stage) => conversations.stageChatItems(stage.conversationId, stage.id), smallModels.endedSince(0))
  .catch((error: unknown) => console.error('[antumi-core] rebuilding usage history failed:', error))
// Idle chat agents are checked for once a minute, so one goes within a minute of its limit.
setInterval(() => void conversations.releaseIdle(), 60_000).unref()
// Wire logs are for looking at soon after: a week on, they go.
wire.prune()
setInterval(() => wire.prune(), 6 * 60 * 60_000).unref()
// How long it took is what tells a slow machine from a stuck one in a log sent from elsewhere.
console.log(`[antumi-core] listening on 127.0.0.1:${server.port} (home ${paths.home}) after ${process.uptime().toFixed(1)}s`)

let shutdownPromise: Promise<void> | null = null
function shutdown(): Promise<void> {
  return shutdownPromise ??= runCoreShutdown(async () => {
    announcements.stop()
    await schedules.stop()
    await automation.close()
    await usage.stop()
    setActiveAgentProxy(null)
    await agentProxy.close()
    await analytics.close()
    autoArchive.stop()
    worktreeAutoClean.stop()
    await delegationDelivery?.close()
    await squadCalls?.close()
    await profiles.close()
    await squads.close()
    discussions.close()
    pullRequests.current?.stop()
    awake?.stop()
    cliMaintenance.close()
    mobile.stop()
    wechat?.stop()
    daemon.stop()
    await server?.close()
    await removeCoreEndpoint(process.pid)
    store.close()
    conversationsStore.close()
    runs.close()
    turns.close()
    smallModels.close()
    projects.close()
    gitFavorites.close()
    pullRequestStore.close()
    bookmarks.close()
    browserHistory.close()
    memoryStore.close()
    browserSites.close()
    mobileStore.close()
    wechatStore.close()
  })
}
process.on('SIGINT', () => void shutdown())
process.on('SIGTERM', () => void shutdown())
