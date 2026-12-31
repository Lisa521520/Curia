// Modified for Curia; see MODIFICATIONS.md.
import './task-secondary.css'
import { useAgentCallsSupported } from '../agent-calls'
import { getLocale, t } from '../i18n'
import { useHelperSupported } from '../helper-conversations'
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { checkChatResume, type AgentKind, type Conversation, type Squad, type Task } from '@antumi/protocol'
import { usePlans, type PlanItem } from '../chat-state'
import { loadConversation, perform, setTaskStarting, showBrowserPanel, showInspectorFile, showTaskChanges, showTaskPlan, useChatOptionsSupported, useCore, useWireLogShown } from '../core-store'
import { insideProjects, locateInspectorFile } from '../inspector-file'
import { agentLabel, reasonText, STATUS_LABEL } from '../labels'
import { waitingOn } from '../task-waiting'
import { confirmQuota } from './AgentQuota'
import type { ChatSurface } from './chat-surface'
import { ConversationChat } from './ConversationChat'
import { DEFAULT_SIDE_PANEL_RATIO } from './side-panel-size'
import { SourceLink } from './SourceLink'
import { StatusIcon } from './StatusIcon'
import { showSquadRun, useSquadRuns } from '../squads'
import { TaskInspector } from './TaskInspector'
import { useInspectorPresence } from './InspectorMotionPane'
import { useInspectorConversationListRoom } from './ConversationListToggle'
import { TaskAlerts } from './TaskAlerts'
import { TaskToolbar } from './TaskActions'
import { Spinner } from './Spinner'
import { useTaskHandoff } from './TaskHandoff'
import { useTodosShown } from '../conversation-todos'
import { WorkingSummary } from './WorkingSummary'
import { useTaskActivity } from '../work-activity'

// What the task kept of a plan in its chat: saved for when it can run. An approved one reads as its
// answer already does, so it needs no word.
function planNote(task: Task, item: PlanItem): string | null {
  const { plan } = task
  const kept = plan && plan.stageId === item.stageId && plan.requestId === item.requestId
  return kept ? plan.approved && task.squadId ? t('TaskChat.assignedToDevelopmentSquad') : !plan.approved ? t('TaskChat.savedExecuteAfterDependenciesFinish') : null : null
}

// A message to a task's chat goes through the task first unless its agent is at work: the task checks
// what it may do, lays its worktrees out and goes back to running. A planning agent is checked every
// time, as the task's projects may change while it plans and it should follow them.
function taskSurface(task: Task, dependencies: readonly Task[], planOnly: boolean, bypassable: boolean, handoff: ((agent?: AgentKind) => void) | null, squad: Squad | null): ChatSurface {
  const blocker = checkChatResume(task, dependencies)
  return {
    inspector: 'task',
    sourceUpdates: task.source ? { kind: 'task', id: task.id } : undefined,
    showPlan: showTaskPlan,
    showChanges: showTaskChanges,
    showFileChange: (path, edit) => {
      const conversation = task.conversationId ? useCore.getState().conversations[task.conversationId] : undefined
      if (!conversation) return
      const projects = task.repos.flatMap((repo) => repo.worktreePath ? [{ project: repo.path, folder: repo.worktreePath }] : [])
      const found = locateInspectorFile(path, conversation.workspacePath, projects)
      if (found) showInspectorFile('task', task.id, found.project, found.file, edit)
    },
    inProject: (path) => {
      const conversation = task.conversationId ? useCore.getState().conversations[task.conversationId] : undefined
      const folders = task.repos.flatMap((repo) => repo.worktreePath ? [repo.worktreePath] : [])
      return conversation ? insideProjects(path, conversation.workspacePath, folders) : false
    },
    showBrowser: () => showBrowserPanel(task.conversationId),
    changes: task.repos.some((repo) => repo.worktreePath !== null) ? { kind: 'task', id: task.id } : null,
    changesHint: t('TaskChat.uncommittedTaskWorktreeChangesClickToViewIn'),
    prepareSend: async (stopped) => {
      if (!stopped && task.status === 'running') return true
      if (stopped && task.agent && !await confirmQuota(task.agent)) return false
      const allowBypass = bypassable ? { allowBypass: true } : {}
      return Boolean(await perform((rpc) => rpc.call('tasks.resumeChat', { id: task.id, ...allowBypass })))
    },
    sendBlocker: blocker && reasonText(blocker, blocker),
    handoffPlan: !task.squadId && useCore.getState().rpc?.features.includes('squads') ? (item) => useCore.setState({ taskLaunchId: task.id, taskLaunchDirect: false, squadPlan: { stageId: item.stageId, requestId: item.requestId } }) : undefined,
    // The squad's own leader planned it: approving starts the squad on the plan, in the mode picked
    // when planning began, the leader going on from there.
    squadStart: squad && task.status === 'pending' && planOnly && dependencies.every((dependency) => dependency.status === 'done')
      ? {
          name: squad.name,
          start: async (item) => {
            if (useCore.getState().startingTasks.includes(task.id)) return
            setTaskStarting(task.id, true)
            try {
              const started = await perform((rpc) => rpc.call('squads.start', {
                id: task.id, squadId: squad.id, permissionMode: task.launch.permissionMode ?? 'ask', allowBypass: true,
                plan: { stageId: item.stageId, requestId: item.requestId }
              }))
              if (started) showSquadRun(task.id)
            } finally {
              setTaskStarting(task.id, false)
            }
          }
        }
      : undefined,
    savePlan: planOnly
      ? async (item) => {
          await perform((rpc) => rpc.call('tasks.savePlan', { id: task.id, stageId: item.stageId, requestId: item.requestId }))
        }
      : null,
    planNote: (item) => planNote(task, item),
    handoff,
    fork: null
  }
}

export type ChatLoad = 'loading' | 'failed'
export type ChatLoads = Readonly<Record<string, ChatLoad>>
type ChatLoadAction = { kind: 'start'; id: string } | { kind: 'settled'; id: string; loaded: boolean }

// A missing chat starts loading once; a failure stays failed until someone asks again, so the page
// never loops on a request that keeps failing and never calls a chat loaded before the store has it.
export function chatLoads(state: ChatLoads, action: ChatLoadAction): ChatLoads {
  if (action.kind === 'start') return state[action.id] === 'loading' ? state : { ...state, [action.id]: 'loading' }
  if (action.loaded) {
    if (!(action.id in state)) return state
    const { [action.id]: _settled, ...rest } = state
    return rest
  }
  return state[action.id] === 'failed' ? state : { ...state, [action.id]: 'failed' }
}

// loadConversation reports failures through the shared toast and resolves either way; only a
// conversation now in the store makes the attempt a success.
export async function loadChatConversation(id: string, load: (id: string) => Promise<unknown> = loadConversation): Promise<boolean> {
  try {
    await load(id)
  } catch {
    // A read that failed after the conversation reached the store still counts as loaded.
  }
  return useCore.getState().conversations[id] !== undefined
}

export type TaskChatBody =
  | { kind: 'member'; conversation: Conversation }
  | { kind: 'member-loading' }
  | { kind: 'member-failed' }
  | { kind: 'conversation'; conversation: Conversation }
  | { kind: 'starting' }
  | { kind: 'loading' }
  | { kind: 'failed' }

// Which chat the task page shows: a member's when one is open, otherwise its own; a missing one
// is loading until its read fails, and the task's start keeps its own state until it finishes.
export function taskChatBody({ conversationId, conversation, memberChatId, memberConversation, starting, loads }: {
  conversationId: string | null
  conversation: Conversation | undefined
  memberChatId: string | null
  memberConversation: Conversation | undefined
  starting: boolean
  loads: ChatLoads
}): TaskChatBody {
  if (memberChatId) {
    if (memberConversation) return { kind: 'member', conversation: memberConversation }
    return { kind: loads[memberChatId] === 'failed' ? 'member-failed' : 'member-loading' }
  }
  if (conversation) return { kind: 'conversation', conversation }
  if (starting) return { kind: 'starting' }
  return { kind: conversationId && loads[conversationId] === 'failed' ? 'failed' : 'loading' }
}

// The chat body while its conversation is being read or after that read failed. The task header
// and the inspector stay above and beside it either way.
export function TaskChatPendingNotice({ member, failed, onRetry }: { member: boolean; failed: boolean; onRetry: () => void }) {
  if (!failed) {
    return (
      <div className="task-chat-starting" role="status" aria-busy="true">
        <Spinner />
        <span>{t(member ? 'TaskChat.loadingMemberConversation' : 'TaskChat.loadingChatHistory')}</span>
      </div>
    )
  }
  return (
    <div className="task-chat-starting" role="alert">
      <span>{t(member ? 'TaskChat.memberConversationLoadFailed' : 'TaskChat.chatHistoryLoadFailed')}</span>
      <button type="button" className="button ghost" onClick={onRetry}>{t('Common.retry')}</button>
    </div>
  )
}

// A started task: its chat, the task's own header and toolbar above, and the task's inspector beside
// it with the plans its agent proposed.
export function TaskChat({ taskId }: { taskId: string }) {
  const task = useCore((s) => s.tasks[taskId])
  const tasks = useCore((s) => s.tasks)
  const runs = useSquadRuns(taskId)
  const activity = useTaskActivity(task)
  const memberChatId = useCore((state) => state.taskMemberConversationId)
  const setMemberChatId = (id: string | null) => useCore.setState({ taskMemberConversationId: id })
  const memberConversation = useCore((state) => memberChatId ? state.conversations[memberChatId] : undefined)
  const conversationId = task?.conversationId ?? null
  const conversation = useCore((s) => (conversationId ? s.conversations[conversationId] : undefined))
  const delegationSupported = useAgentCallsSupported(conversation)
  const helperSupported = useHelperSupported(conversation)
  const inspectorOpen = useCore((s) => s.inspectorOpen)
  const starting = useCore((s) => s.startingTasks.includes(taskId))
  const bypassable = useChatOptionsSupported()
  const [sidePanelRatio, setSidePanelRatio] = useState(DEFAULT_SIDE_PANEL_RATIO)
  const plans = usePlans(conversationId ?? '')
  const wire = useWireLogShown() && conversationId !== null
  const todosShown = useTodosShown() && conversationId !== null
  const handoff = useTaskHandoff(task)
  const { open: openHandoff } = handoff
  const handoffNow = handoff.available && handoff.blocker === null
  const [loads, dispatchLoad] = useReducer(chatLoads, {})
  const attempting = useRef(new Set<string>())
  const attemptChat = useCallback(async (id: string) => {
    if (attempting.current.has(id) || useCore.getState().conversations[id]) return
    attempting.current.add(id)
    dispatchLoad({ kind: 'start', id })
    try {
      dispatchLoad({ kind: 'settled', id, loaded: await loadChatConversation(id) })
    } catch {
      dispatchLoad({ kind: 'settled', id, loaded: false })
    } finally {
      attempting.current.delete(id)
    }
  }, [])

  useEffect(() => {
    if (memberChatId && !memberConversation && loads[memberChatId] === undefined) void attemptChat(memberChatId)
    if (conversationId && !conversation && loads[conversationId] === undefined) void attemptChat(conversationId)
  }, [conversationId, conversation, memberChatId, memberConversation, loads, attemptChat])

  // A chat that arrived from elsewhere (a push notification) leaves no failed or loading entry behind.
  useEffect(() => {
    for (const loaded of [conversation, memberConversation]) {
      if (loaded && loads[loaded.id] !== undefined) dispatchLoad({ kind: 'settled', id: loaded.id, loaded: true })
    }
  }, [conversation, memberConversation, loads])

  // Handed in for review, the task opens on what it changed.
  const status = task?.status
  useEffect(() => {
    if (status === 'review') showTaskChanges()
  }, [status])

  const dependencies = useMemo(
    () => (task ? task.dependsOn.map((id) => tasks[id]).filter((dependency) => dependency !== undefined) : []),
    [task, tasks, getLocale()]
  )
  const squad = useCore((s) => (task?.squadId ? s.squads[task.squadId] ?? null : null))
  const surface = useMemo(
    () => (task ? taskSurface(task, dependencies, conversation?.planOnly ?? false, bypassable, handoffNow ? (agent?: AgentKind) => openHandoff(agent) : null, squad) : null),
    [task, dependencies, conversation?.planOnly, bypassable, handoffNow, openHandoff, squad, getLocale()]
  )
  const worktree = task?.repos.some((repo) => repo.worktreePath !== null)
  const showInspector = Boolean(task && inspectorOpen && (delegationSupported || helperSupported || worktree || runs.length > 0 || plans.length > 0 || wire || todosShown))
  const inspectorPresent = useInspectorPresence(showInspector)
  const split = useRef<HTMLDivElement>(null)
  useInspectorConversationListRoom(showInspector, split)
  if (!task || !surface) {
    return null
  }
  const body = taskChatBody({ conversationId, conversation, memberChatId, memberConversation, starting, loads })
  const shownMember = body.kind === 'member' ? body.conversation : null
  const shownConversation = body.kind === 'conversation' ? body.conversation : null
  const pendingMember = body.kind === 'member-loading' || body.kind === 'member-failed'

  return (
    <div className="conversation-split" ref={split}>
      <div className="inspector-motion-primary">
        <section className="detail terminal-view task-chat-view conversation-view" aria-label={t('TaskChat.chat', { value1: task.title })}>
          <header className="detail-header conversation-header task-terminal-header">
            <div className="task-chat-identity">
              <div className="conversation-heading">
                <span className="chat-header-status"><StatusIcon status={task.status} waiting={waitingOn(task, tasks)} decorative /></span>
                <span className="terminal-view-title" title={task.title}>{task.title}</span>
              </div>
              <div className="task-chat-metadata">
                <span className="status-pill" data-status={task.status}>{STATUS_LABEL[task.status]}</span>
                <TaskAlerts task={task} />
                <SourceLink source={task.source} />
                {conversation?.planOnly && <span className="task-tag task-tag-refining">{task.squadId ? t('TaskChat.leaderIsPlanning') : t('TaskChat.readOnlyPlanning')}</span>}
              </div>
            </div>
            <div className="task-chat-controls">
              {task.squadId && activity && (
                <button type="button" className="working-chip" title={t('TaskChat.viewSquadInInspector')} onClick={() => useCore.setState({ inspectorOpen: true, taskInspectorTab: 'squad' })}>
                  <WorkingSummary activity={activity} detail={false} />
                </button>
              )}
              <TaskToolbar task={task} view="chat" />
            </div>
          </header>
          {memberChatId && <div className="squad-member-nav"><button type="button" className="button ghost" onClick={() => setMemberChatId(null)}>{t('TaskChat.backToLeader')}</button>{memberConversation && <span>{memberConversation.title}</span>}</div>}
          <div className="terminal-body">
            {shownMember ? (
              <ConversationChat conversation={shownMember} surface={{ ...surface, sourceUpdates: undefined, showBrowser: () => showBrowserPanel(shownMember.id), prepareSend: async () => false, sendBlocker: t('TaskChat.theLeaderCoordinatesMemberAssignmentsReturnToThe'), handoffPlan: undefined, savePlan: null, handoff: null }} />
            ) : pendingMember ? (
              <TaskChatPendingNotice member failed={body.kind === 'member-failed'} onRetry={() => { if (memberChatId) void attemptChat(memberChatId) }} />
            ) : shownConversation ? (
              <ConversationChat conversation={shownConversation} surface={surface} />
            ) : body.kind === 'starting' ? (
              // Before core has the chat: it is getting the code and the agent ready, which can take a while.
              <div className="task-chat-starting" role="status">
                <Spinner />
                <span title={task.agent ? agentLabel(task.agent) : undefined}>{t('TaskChat.startingSyncingCodeAndPreparingWorkspaceThisMay')}</span>
              </div>
            ) : (
              <TaskChatPendingNotice member={false} failed={body.kind === 'failed'} onRetry={() => { if (conversationId) void attemptChat(conversationId) }} />
            )}
          </div>
        </section>
      </div>
      {inspectorPresent && (
        <TaskInspector
          shown={showInspector}
          task={task}
          squadRuns={runs}
          onMemberConversation={setMemberChatId}
          widthRatio={sidePanelRatio}
          onWidthRatioChange={setSidePanelRatio}
          plans={plans}
          planNote={(item) => planNote(task, item)}
          wire={wire}
        />
      )}
    </div>
  )
}
