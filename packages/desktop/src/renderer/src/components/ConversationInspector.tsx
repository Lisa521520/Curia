// Modified for Curia; see MODIFICATIONS.md.
import { AgentCalls } from './AgentCalls'
import { useAgentCalls, useAgentCallsSupported } from '../agent-calls'
import { t } from '../i18n'
import { HelperPanel } from './HelperPanel'
import { useHelper, useHelperSupported } from '../helper-conversations'
import { GitInspector } from './GitInspector'
import { useEffect, useState, type ReactNode } from 'react'
import type { AgentCall, Conversation, FolderChanges } from '@antumi/protocol'
import { pathShortener, usePlans, type PlanItem } from '../chat-state'
import { clearInspectorFile, setConversationInspectorOpen, setConversationInspectorTab, showConversationPlan, showInspectorFile, useCore } from '../core-store'
import { ProjectGroups, ProjectRow, loadErrorText, useProjectHeadsState } from './BranchStatus'
import { ChatPlanView } from './ChatPlan'
import { ChangedFiles, CommitList, FileDiffView, GIT_TABS, InspectorPanel, inspectorFileCount, useFocusCount, type InspectorTab } from './Inspector'
import { TodoPanel } from './TodoPanel'
import { todoTabCount, useConversationTodosState, useTodosShown } from '../conversation-todos'
import { projectName } from './ProjectPicker'
import { WireLogView } from './WireLogView'
import { DiffCommentConversation } from './DiffComments'
import { DEFAULT_SIDE_PANEL_RATIO } from './side-panel-size'

// Read again whenever the conversation changes (every agent turn and exit), the window regains
// focus, or the user refreshes. An older core without the method has nothing to show; nor does
// no conversation (null). A failed read keeps its reason so the panel does not claim the
// project is not in Git or that there are no changes.
export function useFolderChangesState(id: string | null, updatedAt: number, refreshCount: number): { changes: FolderChanges[] | null; error: string | null } {
  const gitRevision = useCore((state) => state.gitRevision)
  const rpc = useCore((state) => state.rpc)
  const focusCount = useFocusCount()
  const [state, setState] = useState<{ id: string; changes: FolderChanges[] | null; error: string | null } | null>(null)
  useEffect(() => {
    if (!rpc || id === null) return
    let current = true
    void rpc.call('conversations.changes', { id }).then(
      (found) => {
        if (current) setState({ id, changes: found, error: null })
      },
      (failure: unknown) => {
        if (current) setState({ id, changes: null, error: loadErrorText(failure) })
      }
    )
    return () => {
      current = false
    }
  }, [rpc, id, updatedAt, focusCount, refreshCount, gitRevision])
  return state?.id === id ? { changes: state.changes, error: state.error } : { changes: null, error: null }
}

export function useFolderChanges(id: string | null, updatedAt: number, refreshCount: number): FolderChanges[] | null {
  return useFolderChangesState(id, updatedAt, refreshCount).changes
}

function ChangeList({ changes, error, onRetry, onOpen }: { changes: FolderChanges[] | null; error: string | null; onRetry: () => void; onOpen: (project: string, file: string) => void }) {
  if (error) {
    return (
      <div className="inspector-empty" role="alert">
        <p>{error}</p>
        <button type="button" className="button" onClick={onRetry}>{t('Common.retry')}</button>
      </div>
    )
  }
  if (changes === null) return <p className="inspector-empty muted">{t('ConversationInspector.loadingChanges')}</p>
  const repos = changes.filter((folder) => folder.head !== null || folder.files.length > 0)
  if (repos.length === 0) return <p className="inspector-empty muted">{t('ConversationInspector.thisConversationSProjectIsNotInA')}</p>
  return (
    <div className="branch-status inspector-repos">
      <ProjectGroups items={repos}>
        {(folder, primary) => (
          <section key={folder.path} className="branch-status-project inspector-repo" data-primary={primary || undefined} aria-label={projectName(folder.path)}>
            <ProjectRow path={folder.path} branch={folder.branch} />
            {folder.commits === null
              ? <p className="inspector-row-empty">{t('ConversationInspector.noStartingCommitWasRecordedForThisConversation')}</p>
              : <CommitList commits={folder.commits} label={t('ConversationInspector.commitsInThisConversation')} />}
            <ChangedFiles label={t('ConversationInspector.uncommittedChanges')} files={folder.files} empty={t('ConversationInspector.noUncommittedChanges')} onOpen={(file) => onOpen(folder.path, file)} />
          </section>
        )}
      </ProjectGroups>
      <p className="branch-status-note">{t('ConversationInspector.youShareTheProjectDirectoryUncommittedChangesMay')}</p>
    </div>
  )
}

// Tabs the conversation itself decides (git, to-dos, the raw log) show at once. The helper and
// plan tabs depend on reads that start with the chat: while the record list is still out they wait
// for it, so the strip settles once instead of growing tab by tab.
export function conversationInspectorTabs(input: {
  helper: boolean
  calls: readonly AgentCall[] | null
  callsError: string | null
  delegationSupported: boolean
  inspectable: boolean
  plans: readonly PlanItem[]
  todosShown: boolean
  wire: boolean
  // A tab the user or a card already asked for does not wait for the record list: the helper or
  // plan is there to be read now.
  wanted?: InspectorTab
}): InspectorTab[] {
  const recordsPending = input.delegationSupported && input.calls === null && input.callsError === null
  return [
    ...(input.helper && (!recordsPending || input.wanted === 'helper') ? ['helper' as const] : []),
    ...(input.calls?.length ? ['delegation' as const] : []),
    ...(input.inspectable ? GIT_TABS : []),
    ...(input.plans.length > 0 && (!recordsPending || input.wanted === 'plan') ? ['plan' as const] : []),
    ...(input.todosShown ? ['todos' as const] : []),
    ...(input.wire ? ['wire' as const] : [])
  ]
}

// Beside the transcript, opened by the user or by a plan the agent proposes. A conversation in
// Curia's own folder has no changes of the user's to show, only its plans. With wire set, the
// raw traffic with its agent too (settings → 调试).
export function ConversationInspector({ conversation, widthRatio, onWidthRatioChange, wire = false, owner, shown = true, minChatWidth }: {
  shown?: boolean
  conversation: Conversation
  owner?: ReactNode
  widthRatio: number
  onWidthRatioChange: (ratio: number) => void
  wire?: boolean
  minChatWidth?: number
}) {
  const delegationSupported = useAgentCallsSupported(conversation)
  const { calls, error: callsError } = useAgentCalls(delegationSupported ? conversation.id : null)
  const helperSupported = useHelperSupported(conversation)
  const helper = useHelper(helperSupported ? conversation.id : null)
  const conversationId = conversation.id
  const gitRevision = useCore((state) => state.gitRevision)
  const rpc = useCore((state) => state.rpc)
  const wanted = useCore((state) => state.conversationInspectorTab)
  const selectedPlan = useCore((state) => state.conversationPlan)
  const plans = usePlans(conversation.id)
  const todosShown = useTodosShown()
  const todos = useConversationTodosState(todosShown ? conversation.id : null)
  const tabs = conversationInspectorTabs({ helper: helper !== null, calls, callsError, delegationSupported, inspectable: conversation.projectPaths.length > 0, plans, todosShown, wire, wanted })
  const tab = tabs.includes(wanted) ? wanted : (tabs[0] ?? 'changes')
  const [refreshCount, setRefreshCount] = useState(0)
  const [gitMaximized, setGitMaximized] = useState(false)
  useEffect(() => { setGitMaximized(false) }, [wanted, conversation.id])

  const selected = useCore((state) => state.inspectorFile?.kind === 'conversation' && state.inspectorFile.id === conversation.id ? state.inspectorFile : null)
  const { changes, error: changesError } = useFolderChangesState(conversation.id, conversation.updatedAt, refreshCount)
  const { heads, error: headsError, loading: headsLoading } = useProjectHeadsState({ kind: 'conversation', id: conversation.id }, conversation.updatedAt, refreshCount)
  const fileCount = inspectorFileCount(changes, changesError)
  const retry = () => setRefreshCount((count) => count + 1)
  return (
    <InspectorPanel
      shown={shown}
      label={t('ConversationInspector.conversationInspector')}
      owner={owner}
      maximized={tab === 'branch' && gitMaximized}
      ratio={widthRatio}
      onRatioChange={onWidthRatioChange}
      onReset={() => onWidthRatioChange(DEFAULT_SIDE_PANEL_RATIO)}
      minChatWidth={minChatWidth}
      tabs={tabs}
      tab={tab}
      onTab={setConversationInspectorTab}
      helperAwaiting={helper?.chat?.turn === 'awaiting'}
      fileCount={fileCount}
      todoCount={todoTabCount(todos)}
      onRefresh={retry}
      onClose={() => setConversationInspectorOpen(false)}
    >
      <DiffCommentConversation.Provider value={conversation.id}>
        {tab === 'helper' ? (
          <HelperPanel key={conversation.id} parent={conversation} />
        ) : tab === 'delegation' && conversation ? (
          <AgentCalls key={conversation.id} conversation={conversation} historyInHeader />
        ) : tab === 'todos' ? (
          <TodoPanel conversationId={conversation.id} />
        ) : tab === 'wire' ? (
          <WireLogView conversationId={conversation.id} />
        ) : tab === 'plan' ? (
          <ChatPlanView conversationId={conversation.id} plans={plans} selected={selectedPlan} onSelect={showConversationPlan} />
        ) : tab === 'branch' ? (
          <GitInspector target={{ kind: 'conversation', id: conversation.id }} heads={heads} error={headsError} loading={headsLoading} onRetry={retry} updatedAt={conversation.updatedAt} refresh={refreshCount} maximized={gitMaximized} onMaximize={() => setGitMaximized((value) => !value)} />
        ) : selected && rpc ? (
          <FileDiffView
            file={pathShortener([selected.project])(selected.file)}
            loadKey={`${conversation.id}\0${selected.project}\0${selected.file}\0${selected.revision}\0${refreshCount}`}
            commentKey={`conversation:${conversation.id}\0${selected.project}\0${selected.file}`}
            load={() => rpc.call('conversations.diff', { id: conversation.id, project: selected.project, file: selected.file })}
            onBack={clearInspectorFile}
            edit={selected.edit}
          />
        ) : (
          <ChangeList changes={changes} error={changesError} onRetry={retry} onOpen={(project, file) => showInspectorFile('conversation', conversation.id, project, file)} />
        )}
      </DiffCommentConversation.Provider>
    </InspectorPanel>
  )
}
