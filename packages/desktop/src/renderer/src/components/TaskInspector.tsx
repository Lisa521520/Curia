// Modified for Curia; see MODIFICATIONS.md.
import { AgentCalls } from './AgentCalls'
import { useAgentCalls, useAgentCallsSupported } from '../agent-calls'
import { t, tr } from '../i18n'
import { HelperPanel } from './HelperPanel'
import { useHelper, useHelperSupported } from '../helper-conversations'
import { SquadWorkPanel } from './SquadWorkPanel'
import { GitInspector } from './GitInspector'
import { useEffect, useState } from 'react'
import type { AgentCall, RepoChanges, SquadRun, Task } from '@antumi/protocol'
import { pathShortener, type PlanItem } from '../chat-state'
import { clearInspectorFile, setInspectorOpen, setTaskInspectorTab, showInspectorFile, showTaskPlan, useCore } from '../core-store'
import { ProjectGroups, ProjectRow, loadErrorText, useProjectHeadsState } from './BranchStatus'
import { ChatPlanView } from './ChatPlan'
import { ChangedFiles, CommitList, FileDiffView, GIT_TABS, InspectorPanel, inspectorFileCount, useFocusCount, type InspectorTab } from './Inspector'
import { TodoPanel } from './TodoPanel'
import { PullRequestPanel } from './PullRequestPanel'
import { usePullRequests } from '../pull-requests'
import { todoTabCount, useConversationTodosState, useTodosShown } from '../conversation-todos'
import { projectName } from './ProjectPicker'
import { WireLogView } from './WireLogView'
import { DiffCommentConversation } from './DiffComments'
import { DEFAULT_SIDE_PANEL_RATIO } from './side-panel-size'

// Read again whenever the task changes (every agent turn and exit), the window regains focus,
// or the user refreshes. An older core without the method has nothing to show; a failed read
// keeps its reason so the panel does not claim there is no worktree or no change.
function useTaskChanges(taskId: string, updatedAt: number, refreshCount: number): { changes: RepoChanges[] | null; error: string | null } {
  const gitRevision = useCore((state) => state.gitRevision)
  const rpc = useCore((state) => state.rpc)
  const focusCount = useFocusCount()
  const [state, setState] = useState<{ taskId: string; changes: RepoChanges[] | null; error: string | null } | null>(null)
  useEffect(() => {
    if (!rpc) return
    let current = true
    void rpc.call('tasks.changes', { id: taskId }).then(
      (found) => {
        if (current) setState({ taskId, changes: found, error: null })
      },
      (failure: unknown) => {
        if (current) setState({ taskId, changes: null, error: loadErrorText(failure) })
      }
    )
    return () => {
      current = false
    }
  }, [rpc, taskId, updatedAt, focusCount, refreshCount, gitRevision])
  return state?.taskId === taskId ? { changes: state.changes, error: state.error } : { changes: null, error: null }
}

function ChangeList({ changes, error, onRetry, onOpen }: { changes: RepoChanges[] | null; error: string | null; onRetry: () => void; onOpen: (repo: string, file: string) => void }) {
  if (error) {
    return (
      <div className="inspector-empty" role="alert">
        <p>{error}</p>
        <button type="button" className="button" onClick={onRetry}>{t('Common.retry')}</button>
      </div>
    )
  }
  if (changes === null) return <p className="inspector-empty muted">{t('ConversationInspector.loadingChanges')}</p>
  const compared = changes.filter((repo) => repo.base)
  if (compared.length === 0) return <p className="inspector-empty muted">{t('TaskInspector.thisTaskHasNoWorktreeYetAgentChanges')}</p>
  return (
    <div className="branch-status inspector-repos">
      <ProjectGroups items={compared}>
        {(repo, primary) => (
          <section key={repo.path} className="branch-status-project inspector-repo" data-primary={primary || undefined} aria-label={projectName(repo.path)}>
            <ProjectRow path={repo.path} branch={repo.branch}>
              <span className="inspector-row-since">{tr('TaskInspector.since', { value1: <span className="mono">{repo.base}</span> })}</span>
            </ProjectRow>
            <CommitList commits={repo.commits} label={t('GitInspector.commit')} />
            <ChangedFiles label={t('TaskInspector.changes')} files={repo.files} empty={t('TaskInspector.noChangesFromStartingPoint')} onOpen={(file) => onOpen(repo.path, file)} />
          </section>
        )}
      </ProjectGroups>
    </div>
  )
}


// Beside the terminal: what the agent changed since its branch started, to judge a result under
// review before accepting it.
// A chat task's inspector also shows the plans its agent proposed, and has no git to show while the
// task only plans.
// The helper and plan tabs depend on reads that start with the task's chat: while the record list
// is still out they wait for it, so the strip settles once instead of growing tab by tab.
export function taskInspectorTabs(input: {
  helper: boolean
  calls: readonly AgentCall[] | null
  callsError: string | null
  delegationSupported: boolean
  squadRuns: number
  worktree: boolean
  pullRequests: number
  plans: number
  todosShown: boolean
  wire: boolean
  conversationId: string | null
  // A tab the user or a card already asked for does not wait for the record list.
  wanted?: InspectorTab
}): InspectorTab[] {
  const recordsPending = input.delegationSupported && input.calls === null && input.callsError === null
  return [
    ...(input.helper && (!recordsPending || input.wanted === 'helper') ? ['helper' as const] : []),
    ...(input.calls?.length ? ['delegation' as const] : []),
    ...(input.squadRuns > 0 ? ['squad' as const] : []),
    ...(input.worktree ? GIT_TABS : []),
    ...(input.pullRequests > 0 ? ['pullRequest' as const] : []),
    ...(input.plans > 0 && (!recordsPending || input.wanted === 'plan') ? ['plan' as const] : []),
    ...(input.todosShown ? ['todos' as const] : []),
    ...(input.wire && input.conversationId ? ['wire' as const] : [])
  ]
}

export function TaskInspector({ task, widthRatio, onWidthRatioChange, plans = [], planNote, wire = false, squadRuns = [], onMemberConversation, shown = true }: {
  shown?: boolean
  task: Task
  squadRuns?: readonly SquadRun[]
  onMemberConversation?: (id: string) => void
  widthRatio: number
  onWidthRatioChange: (ratio: number) => void
  plans?: readonly PlanItem[]
  planNote?: (item: PlanItem) => string | null
  // The raw traffic with the task's chat agent (settings → 调试).
  wire?: boolean
}) {
  const conversationId = task.conversationId ?? ''
  const parent = useCore((state) => state.conversations[conversationId])
  const delegationSupported = useAgentCallsSupported(parent)
  const { calls, error: callsError } = useAgentCalls(delegationSupported ? conversationId : null)
  const helperSupported = useHelperSupported(parent)
  const helper = useHelper(helperSupported ? conversationId : null)
  const gitRevision = useCore((state) => state.gitRevision)
  const rpc = useCore((state) => state.rpc)
  const wanted = useCore((state) => state.taskInspectorTab)
  const selectedPlan = useCore((state) => state.taskInspectorPlan)
  const worktree = task.repos.some((repo) => repo.worktreePath !== null)
  const todosShown = useTodosShown() && task.conversationId !== null
  const todos = useConversationTodosState(todosShown ? task.conversationId : null)
  const pullRequests = usePullRequests(task.id)
  const tabs = taskInspectorTabs({ helper: helper !== null, calls, callsError, delegationSupported, squadRuns: squadRuns.length, worktree, pullRequests: pullRequests.length, plans: plans.length, todosShown, wire, conversationId: task.conversationId ?? null, wanted })
  const tab = tabs.includes(wanted) ? wanted : (tabs[0] ?? 'changes')
  const [refreshCount, setRefreshCount] = useState(0)
  const [gitMaximized, setGitMaximized] = useState(false)
  useEffect(() => { setGitMaximized(false) }, [wanted, task.id])

  const selected = useCore((state) => state.inspectorFile?.kind === 'task' && state.inspectorFile.id === task.id ? state.inspectorFile : null)
  const selectedFolder = task.repos.find((repo) => repo.path === selected?.project)?.worktreePath
  const { changes, error: changesError } = useTaskChanges(task.id, task.updatedAt, refreshCount)
  const { heads, error: headsError, loading: headsLoading } = useProjectHeadsState({ kind: 'task', id: task.id }, task.updatedAt, refreshCount)
  const fileCount = inspectorFileCount(changes, changesError)
  const retry = () => setRefreshCount((count) => count + 1)
  return (
    <InspectorPanel
      shown={shown}
      label={t('TaskInspector.taskInspector')}
      maximized={tab === 'branch' && gitMaximized}
      ratio={widthRatio}
      onRatioChange={onWidthRatioChange}
      onReset={() => onWidthRatioChange(DEFAULT_SIDE_PANEL_RATIO)}
      tabs={tabs}
      tab={tab}
      onTab={setTaskInspectorTab}
      helperAwaiting={helper?.chat?.turn === 'awaiting'}
      fileCount={fileCount}
      todoCount={todoTabCount(todos)}
      onRefresh={retry}
      onClose={() => setInspectorOpen(false)}
    >
      <DiffCommentConversation.Provider value={task.conversationId}>
        {tab === 'helper' && parent ? (
          <HelperPanel key={parent.id} parent={parent} />
        ) : tab === 'delegation' && parent ? (
          <AgentCalls key={parent.id} conversation={parent} />
        ) : tab === 'squad' ? (
          <SquadWorkPanel runs={squadRuns} onConversation={(id) => onMemberConversation?.(id)} />
        ) : tab === 'todos' && task.conversationId ? (
          <TodoPanel conversationId={task.conversationId} />
        ) : tab === 'wire' && task.conversationId ? (
          <WireLogView conversationId={task.conversationId} />
        ) : tab === 'pullRequest' ? (
          <PullRequestPanel task={task} />
        ) : tab === 'plan' ? (
          <ChatPlanView conversationId={task.conversationId ?? null} plans={plans} selected={selectedPlan} onSelect={showTaskPlan} note={planNote} />
        ) : tab === 'branch' ? (
          <GitInspector target={{ kind: 'task', id: task.id }} heads={heads} error={headsError} loading={headsLoading} onRetry={retry} updatedAt={task.updatedAt} refresh={refreshCount} maximized={gitMaximized} onMaximize={() => setGitMaximized((value) => !value)} />
        ) : selected && rpc ? (
          <FileDiffView
            file={selectedFolder ? pathShortener([selectedFolder])(selected.file) : selected.file}
            loadKey={`${task.id}\0${selected.project}\0${selected.file}\0${selected.revision}\0${refreshCount}`}
            commentKey={`task:${task.id}\0${selected.project}\0${selected.file}`}
            load={() => rpc.call('tasks.diff', { id: task.id, repo: selected.project, file: selected.file })}
            onBack={clearInspectorFile}
            edit={selected.edit}
          />
        ) : (
          <ChangeList changes={changes} error={changesError} onRetry={retry} onOpen={(repo, file) => showInspectorFile('task', task.id, repo, file)} />
        )}
      </DiffCommentConversation.Provider>
    </InspectorPanel>
  )
}
