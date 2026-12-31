// Modified for Curia; see MODIFICATIONS.md.
import { SlidingSegments } from './SlidingSegments'
import { localized, t, tr } from '../i18n'
import { useContext, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { RpcError, type ChangedFile, type Commit, type FileDiff } from '@antumi/protocol'
import { revealChatEdit, useCore } from '../core-store'
import type { ChatEdit } from '../inspector-file'
import { changedFileTree, type ChangedFileNode } from '../changed-file-tree'
import { setPreference, usePreferences, type Preferences } from '../preferences'
import { useSplitDiff } from '../diff-layout'
import type { BranchTarget } from './BranchStatus'
import { CommentableDiff, DiffCommentConversation } from './DiffComments'
import { DiffLines } from './DiffLines'
import { ArrowLeftIcon, BranchIcon, CheckIcon, ChevronRightIcon, CloseIcon, CodeIcon, DocumentIcon, FileChangesIcon, HandoffIcon, InboxIcon, ListIcon, MergeIcon, RefreshIcon, SparkIcon, SquadIcon, TreeIcon } from './icons'
import { InspectorMotionPane } from './InspectorMotionPane'

// The pieces both inspectors are built from: a task's, beside its terminal, and a conversation's.

const KIND: Record<ChangedFile['kind'], { mark: string; text: string }> = localized(() => ({
  added: { mark: 'A', text: t('Inspector.added') },
  modified: { mark: 'M', text: t('Inspector.modified') },
  deleted: { mark: 'D', text: t('Common.delete') },
  renamed: { mark: 'R', text: t('ConversationActions.rename') },
  untracked: { mark: 'U', text: t('Inspector.newFileNotYetTrackedByGit') }
}))

// Bumps whenever the window regains focus: the user may have changed files meanwhile.
export function useFocusCount(): number {
  const [count, setCount] = useState(0)
  useEffect(() => {
    // Switching windows back and forth fires focus in bursts; read again once they settle.
    let timer: ReturnType<typeof setTimeout> | undefined
    const onFocus = () => { clearTimeout(timer); timer = setTimeout(() => setCount((current) => current + 1), 250) }
    window.addEventListener('focus', onFocus)
    return () => { clearTimeout(timer); window.removeEventListener('focus', onFocus) }
  }, [])
  return count
}

// The files a task's worktrees or a conversation's projects have changed, whichever the target is;
// read again as updatedAt and refresh move, and when the window regains focus.
export function useChangedFiles(target: BranchTarget | null, updatedAt: number, refresh: number): ChangedFile[] | null {
  const gitRevision = useCore((state) => state.gitRevision)
  const rpc = useCore((state) => state.rpc)
  const focusCount = useFocusCount()
  const key = target ? `${target.kind}:${target.id}` : null
  const [files, setFiles] = useState<{ key: string; files: ChangedFile[] } | null>(null)
  useEffect(() => {
    if (!rpc || !target || !key) return
    let current = true
    const read = target.kind === 'task'
      ? rpc.call('tasks.changes', { id: target.id }).then((repos) => repos.flatMap((repo) => repo.files))
      : rpc.call('conversations.changes', { id: target.id }).then((folders) => folders.flatMap((folder) => folder.files))
    void read.catch(() => []).then((found) => {
      if (current) setFiles({ key, files: found })
    })
    return () => {
      current = false
    }
  }, [rpc, key, updatedAt, focusCount, refresh, gitRevision])
  return files?.key === key ? files.files : null
}

export type InspectorTab = 'changes' | 'branch' | 'pullRequest' | 'source' | 'plan' | 'todos' | 'wire' | 'squad' | 'helper' | 'delegation'

const TAB_LABEL: Record<InspectorTab, string> = localized(() => ({ changes: t('Inspector.changes'), branch: t('GitInspector.branches_1030'), pullRequest: t('PullRequest.tab'), source: t('SourceUpdates.tab'), plan: t('chatTools.plan'), todos: t('chatTools.toDos'), wire: t('Inspector.rawData'), squad: t('ChatPlan.squad'), helper: t('HelperPanel.helper'), delegation: t('AgentProfiles.calls') }))
const TAB_ICON: Record<InspectorTab, () => ReactNode> = { changes: FileChangesIcon, branch: BranchIcon, pullRequest: MergeIcon, source: InboxIcon, plan: DocumentIcon, todos: CheckIcon, wire: CodeIcon, squad: SquadIcon, helper: SparkIcon, delegation: HandoffIcon }
export const GIT_TABS: readonly InspectorTab[] = ['changes', 'branch']

// A tab's count is unknown while its read is out (null/undefined): keep its place at a digit's
// width instead of claiming zero, so the tab neither grows when the answer lands nor flashes a 0.
export function InspectorTabCount({ value }: { value: number | null | undefined }) {
  if (value === null || value === undefined) {
    return <span className="count" data-loading="" style={{ minWidth: '2ch' }} aria-hidden="true" />
  }
  return <span className="count" data-empty={value === 0 || undefined} aria-hidden={value === 0 || undefined} style={value > 0 ? { minWidth: '2ch' } : undefined}>{value > 0 ? value : ''}</span>
}

// The number of changed files read so far; null while the first read is out, and 0 once it failed
// (a failed read has nothing to count, and the body says why).
export function inspectorFileCount(changes: readonly { files: readonly unknown[] }[] | null, error: string | null): number | null {
  if (changes === null) return error === null ? null : 0
  return changes.reduce((sum, folder) => sum + folder.files.length, 0)
}

export function InspectorPanel({ label, ratio, onRatioChange, onReset, minChatWidth, tabs = GIT_TABS, tab, onTab, fileCount, todoCount = null, sourceCount = 0, sourceUnread = 0, helperAwaiting = false, onRefresh, onClose, shown = true, maximized = false, owner, headerTitle, children }: {
  shown?: boolean
  maximized?: boolean
  // Above the tabs, whose it is where that is not plain: a split's column.
  owner?: ReactNode
  headerTitle?: string
  label: string
  ratio: number
  onRatioChange: (ratio: number) => void
  // A double click on the divider puts the inspector back at its default share.
  onReset?: () => void
  minChatWidth?: number
  tabs?: readonly InspectorTab[]
  tab: InspectorTab
  onTab: (tab: InspectorTab) => void
  // Unknown while the read is out: the tab holds a count's width rather than showing zero.
  fileCount: number | null
  // To-dos not done yet, counted on their tab.
  helperAwaiting?: boolean
  // Unknown until the to-dos are loaded; null keeps the zero off the tab.
  todoCount?: number | null
  sourceCount?: number | null
  sourceUnread?: number
  onRefresh: () => void
  onClose: () => void
  children: ReactNode
}) {
  const tabsRef = useRef<HTMLDivElement>(null)
  const baseId = useId()
  const panelId = `${baseId}-panel`
  // Programmatic switches (plan, source, todos…) may pick a tab scrolled out of the strip.
  useEffect(() => {
    tabsRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [tab, tabs.length, shown])
  const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key) || tabs.length === 0) return
    const index = tabs.indexOf(tab)
    if (index < 0) return
    event.preventDefault()
    const next = event.key === 'Home' ? tabs[0]
      : event.key === 'End' ? tabs[tabs.length - 1]
        : tabs[(index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length]
    if (!next) return
    onTab(next)
    requestAnimationFrame(() => tabsRef.current?.querySelector<HTMLElement>(`[data-inspector-tab="${CSS.escape(next)}"]`)?.focus())
  }
  const closeInspector = () => {
    onClose()
    // Closing removes the focused collapse button; keep the keyboard on the toolbar toggle that
    // reopens this inspector (the active pane's, when split) instead of on the page body.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (window.document.activeElement !== window.document.body) return
      const toggles = [...window.document.querySelectorAll<HTMLElement>('[data-pane-inspector]')].filter((element) => element.getClientRects().length > 0)
      ;(toggles.find((element) => element.closest('[data-pane-active]')) ?? toggles[0])?.focus()
    }))
  }
  return (
    <InspectorMotionPane shown={shown} maximized={maximized} ratio={ratio} onRatioChange={onRatioChange} onReset={onReset} label={t('ConversationView.inspector')} minChatWidth={minChatWidth}>
      <aside
        className="side-panel inspector-panel"
        data-maximized={maximized || undefined}
        aria-label={label}
      >
        {owner && <div className="inspector-owner">{owner}</div>}
        <header className="inspector-header">
          <div className="inspector-tabs" ref={tabsRef} onKeyDown={onTabKey}>
            <SlidingSegments className="inspector-tab-list" selection={tab} role="tablist" aria-label={t('ConversationView.inspector')}>
            {tabs.map((each) => {
              const Icon = TAB_ICON[each]
              return (
                <button key={each} type="button" role="tab" aria-label={TAB_LABEL[each]} id={`${baseId}-tab-${each}`} data-inspector-tab={each} data-tooltip={TAB_LABEL[each]} aria-selected={tab === each} aria-controls={panelId} tabIndex={tab === each ? 0 : -1} onClick={() => onTab(each)}>
                  <Icon />
                  <span className="inspector-tab-label">{TAB_LABEL[each]}</span>
                  {each === 'helper' && helperAwaiting && <span className="helper-attention-dot" role="img" aria-label={t('ConversationView.helperNeedsYourResponse')} />}{each === 'changes' && <InspectorTabCount value={fileCount} />}
                  {each === 'todos' && <InspectorTabCount value={todoCount} />}
                  {each === 'source' && <InspectorTabCount value={sourceCount} />}
                  {each === 'source' && sourceUnread > 0 && <span className="source-updates-unread" role="img" aria-label={t('SourceUpdates.newComments', { count: sourceUnread })} />}
                </button>
              )
              })}
            </SlidingSegments>
          </div>
          {headerTitle && <span className="inspector-inline-title" title={headerTitle}>{headerTitle}</span>}
          {tab !== 'helper' && tab !== 'delegation' && tab !== 'plan' && tab !== 'wire' && tab !== 'todos' && tab !== 'source' && (
            <button type="button" className="tool-button inspector-refresh" aria-label={t('BrowserPanel.reload')} data-tooltip={t('BrowserPanel.reload')} onClick={onRefresh}>
              <RefreshIcon />
            </button>
          )}
          <button type="button" className="tool-button" aria-label={t('ConversationView.collapseInspector')} data-tooltip={t('ChatPlan.collapse')} onClick={closeInspector}>
            <CloseIcon />
          </button>
        </header>
        <div className="inspector-body" role="tabpanel" id={panelId} aria-labelledby={`${baseId}-tab-${tab}`}>
          {children}
        </div>
      </aside>
    </InspectorMotionPane>
  )
}

// A row of the inspector: what it counts, the count as a pill, and anything else to say.
export function InspectorRow({ label, count, children }: { label: string; count?: string | number; children?: ReactNode }) {
  return (
    <div className="inspector-row">
      <span className="inspector-row-label">{label}</span>
      {count !== undefined && <span className="inspector-pill">{count}</span>}
      {children}
    </div>
  )
}

// The commits, folded behind a row with their count; at most 50 are read.
export function CommitList({ commits, label }: { commits: readonly Commit[]; label: string }) {
  const count = commits.length >= 50 ? '50+' : commits.length
  if (commits.length === 0) return <InspectorRow label={label} count={0} />
  return (
    <details className="inspector-fold inspector-commits">
      <summary className="inspector-row">
        <span className="chat-tool-chevron" aria-hidden="true"><ChevronRightIcon /></span>
        <span className="inspector-row-label">{label}</span>
        <span className="inspector-pill">{count}</span>
      </summary>
      <ul>
        {commits.map((commit) => (
          <li key={commit.sha}>
            <span className="mono">{commit.sha}</span> {commit.subject}
          </li>
        ))}
      </ul>
    </details>
  )
}

// The files changed, open under a row with how many and how much, which folds them away; `empty`
// reads when there are none.
export function ChangedFiles({ label, files, empty, onOpen }: { label: string; files: readonly ChangedFile[]; empty: string; onOpen: (file: string) => void }) {
  const view = usePreferences((p) => p.changedFilesView)
  if (files.length === 0) {
    return (
      <>
        <InspectorRow label={label} count={0} />
        <p className="inspector-row-empty">{empty}</p>
      </>
    )
  }
  const toggle = view === 'tree' ? t('Inspector.showAsList') : t('Inspector.showAsTree')
  return (
    <details className="inspector-fold" open>
      <summary className="inspector-row">
        <span className="chat-tool-chevron" aria-hidden="true"><ChevronRightIcon /></span>
        <span className="inspector-row-label">{label}</span>
        <span className="inspector-pill">{tr('Inspector.files', { value1: files.length })}</span>
        <LineCounts className="inspector-row-counts" {...changeLineTotals(files)} />
        <button
          type="button"
          className="tool-button inspector-row-action"
          aria-label={toggle}
          data-tooltip={toggle}
          onClick={(event) => {
            // Inside the summary: switch the view without folding the list.
            event.preventDefault()
            setPreference('changedFilesView', view === 'tree' ? 'list' : 'tree')
          }}
        >
          {view === 'tree' ? <ListIcon /> : <TreeIcon />}
        </button>
      </summary>
      {view === 'tree' ? <FileTree nodes={changedFileTree(files)} onOpen={onOpen} /> : <FileList files={files} onOpen={onOpen} />}
    </details>
  )
}

// Lines added and removed, in the colours the chat's change summary uses.
function LineCounts({ className, added, removed }: { className: string; added: number; removed: number }) {
  return (
    <span className={`${className} mono`}>
      <span className="chat-diff-added">+{added}</span> <span className="chat-diff-removed">−{removed}</span>
    </span>
  )
}

export function changeLineTotals(files: readonly ChangedFile[]): { added: number; removed: number } {
  const added = files.reduce((sum, file) => sum + (file.additions ?? 0), 0)
  const removed = files.reduce((sum, file) => sum + (file.deletions ?? 0), 0)
  return { added, removed }
}

export function FileList({ files, onOpen }: { files: readonly ChangedFile[]; onOpen: (file: string) => void }) {
  return (
    <ul className="changed-files">
      {files.map((file) => <li key={file.path}><FileRow file={file} withFolder onOpen={onOpen} /></li>)}
    </ul>
  )
}

// The files under folders that fold, each named alone since its folder is above it.
function FileTree({ nodes, onOpen }: { nodes: readonly ChangedFileNode[]; onOpen: (file: string) => void }) {
  return (
    <ul className="changed-files">
      {nodes.map((node) => node.kind === 'file'
        ? <li key={node.file.path}><FileRow file={node.file} withFolder={false} onOpen={onOpen} /></li>
        : (
          <li key={node.path}>
            <details className="changed-folder" open>
              <summary title={node.path}>
                <span className="chat-tool-chevron" aria-hidden="true"><ChevronRightIcon /></span>
                <span className="changed-folder-name">{node.name}</span>
              </summary>
              <FileTree nodes={node.children} onOpen={onOpen} />
            </details>
          </li>
        ))}
    </ul>
  )
}

function FileRow({ file, withFolder, onOpen }: { file: ChangedFile; withFolder: boolean; onOpen: (file: string) => void }) {
  const slash = file.path.lastIndexOf('/')
  return (
    <button
      type="button"
      className="changed-file"
      data-kind={file.kind}
      title={file.oldPath ? `${file.oldPath} → ${file.path}` : file.path}
      onClick={() => onOpen(file.path)}
    >
      <span className="change-kind" data-kind={file.kind} aria-label={KIND[file.kind].text}>{KIND[file.kind].mark}</span>
      <span className="changed-file-name">
        {file.path.slice(slash + 1)}
        {withFolder && slash > 0 && <span className="muted"> {file.path.slice(0, slash)}</span>}
      </span>
      {file.additions === null || file.deletions === null
        ? <span className="changed-file-counts">{file.kind === 'untracked' ? t('Inspector.newFile') : t('Inspector.binary')}</span>
        : <LineCounts className="changed-file-counts" added={file.additions} removed={file.deletions} />}
    </button>
  )
}

const DIFF_LAYOUTS: readonly Preferences['diffLayout'][] = ['auto', 'unified', 'split']
const DIFF_LAYOUT_LABEL: Record<Preferences['diffLayout'], string> = localized(() => ({ auto: t('Inspector.diffLayoutAuto'), unified: t('Inspector.diffLayoutUnified'), split: t('Inspector.diffLayoutSplit') }))

// `load` is asked again whenever `loadKey` changes; a stale answer never replaces a newer one.
// commentKey names the diff for comments on its lines, where the inspector has a chat to send them
// to; it outlasts a reload, as loadKey does not.
// edit is the turn that changed the file, offered once git no longer has it changed.
export function FileDiffView({ file, loadKey, commentKey, load, onBack, edit }: {
  file: string
  loadKey: string
  commentKey?: string
  load: () => Promise<FileDiff>
  onBack: () => void
  edit?: ChatEdit | null
}) {
  const conversationId = useContext(DiffCommentConversation)
  const [result, setResult] = useState<{ key: string; diff: FileDiff | null; gone: boolean } | null>(null)
  useEffect(() => {
    let current = true
    void load().then(
      (diff) => current && setResult({ key: loadKey, diff, gone: false }),
      (error: unknown) => current && setResult({ key: loadKey, diff: null, gone: error instanceof RpcError && error.reason === 'file-not-changed' })
    )
    return () => {
      current = false
    }
  }, [loadKey])
  const shown = result?.key === loadKey ? result : null
  const box = useRef<HTMLDivElement>(null)
  const split = useSplitDiff(box)
  const layout = usePreferences((p) => p.diffLayout)
  return (
    <div className="file-diff" ref={box}>
      <div className="file-diff-header">
        <button type="button" className="tool-button" aria-label={t('Inspector.backToFileList')} data-tooltip={t('Inspector.backToFileList')} onClick={onBack}>
          <ArrowLeftIcon />
        </button>
        <span className="mono file-diff-path" title={file}>{file}</span>
        <SlidingSegments className="segmented diff-layout-toggle" selection={layout} role="radiogroup" aria-label={t('Inspector.diffLayout')}>
          {DIFF_LAYOUTS.map((value) => (
            <button key={value} type="button" role="radio" aria-checked={layout === value} title={value === 'auto' ? t('Inspector.diffLayoutAutoHint') : undefined} onClick={() => setPreference('diffLayout', value)}>
              {DIFF_LAYOUT_LABEL[value]}
            </button>
          ))}
        </SlidingSegments>
      </div>
      {!shown ? (
        <p className="inspector-empty muted">{t('Inspector.loadingDiff')}</p>
      ) : !shown.diff ? (
        <div className="inspector-empty muted">
          <p>{shown.gone ? t('Inspector.thisFileIsNoLongerChangedItMay') : t('Inspector.failedToReadDiff')}</p>
          {shown.gone && edit && <button type="button" className="button" onClick={() => revealChatEdit(edit)}>{t('Inspector.viewThisTurnSEdits')}</button>}
        </div>
      ) : (
        <>
          {conversationId && commentKey
            ? <CommentableDiff patch={shown.diff.diff} path={file} conversationId={conversationId} diffKey={commentKey} split={split} />
            : <DiffLines patch={shown.diff.diff} path={file} split={split} />}
          {shown.diff.truncated && <p className="inspector-empty muted">{t('Inspector.diffTruncatedToTheFirst256kb')}</p>}
        </>
      )}
    </div>
  )
}
