import { useEffect, useMemo, useState } from 'react'
import { MAX_DETAILS_LENGTH } from '@antumi/protocol'
import { useHasComposerDraft } from '../composer-drafts'
import { useAllTodos, useTodoOverviewShown, useTodoOverviewState, useTodosShown, refreshOpenTodos } from '../conversation-todos'
import { openAttentionItem, openConversationTarget, selectConversation, selectDiscussion, selectTask, setConversationInspectorOpen, setNewTaskOpen,
  setConversationInspectorTab, setInspectorOpen, setTaskInspectorTab, refreshAttentionSummaries, useActionableItems, useCore } from '../core-store'
import { getLocale, t } from '../i18n'
import { maskedCredentialTitle } from '../credential-display'
import { timeAgo } from '../conversation-state'
import { projectName } from '../project-names'
import { recentEntries } from '../search-palette'
import { closeActionDialog } from '../action-dialog'
import { WORK_FILTERS, workBrief, workLabel, workRows, narrowWork, type WorkFilter, type WorkRow } from '../work-queue'
import { BoardIcon, ChatIcon, GroupChatIcon, CheckIcon, RefreshIcon, ArrowLeftIcon, SearchIcon } from './icons'
import { CopyButton } from './CopyButton'
import { ChatPicker } from './ChatPicker'
import { SlidingSegments } from './SlidingSegments'

function useQueueTodos() {
  const overview = useTodoOverviewShown()
  const supported = useTodosShown()
  const known = useCore(s => !s.rpc?.features.includes('prompt-suggestions') || s.chatSettings !== null)
  return overview && supported && known
}

function useWorkRows() {
  const tasks = useCore(s => s.tasks)
  const conversations = useCore(s => s.conversations)
  const discussions = useCore(s => s.discussions)
  const unseen = useCore(s => s.unseen)
  const attention = useActionableItems()
  const hasDraft = useHasComposerDraft()
  const todos = useAllTodos()
  const shown = useQueueTodos()
  return useMemo(() => workRows({ tasks, conversations, discussions, unseen, attention, hasDraft, todos: shown ? todos : {} }),
    [tasks, conversations, discussions, unseen, attention, hasDraft, todos, shown])
}

function openRow({ target, attention, todo }: WorkRow) {
  closeActionDialog()
  if (attention) return openAttentionItem(attention)
  if (target.kind === 'discussion') return selectDiscussion(target.id)
  if (target.kind === 'task') {
    selectTask(target.id, 'chat')
    if (todo) { setTaskInspectorTab('todos'); setInspectorOpen(true) }
  } else {
    openConversationTarget(target.id)
    if (todo) { setConversationInspectorTab('todos'); setConversationInspectorOpen(true) }
  }
}

const name = (path: string) => maskedCredentialTitle(projectName(path))
const pageSize = 40

function Entry({ row, now }: { row: WorkRow; now: number }) {
  const Icon = row.todo ? CheckIcon : row.target.kind === 'task' ? BoardIcon : row.target.kind === 'discussion' ? GroupChatIcon : ChatIcon
  const meta = [row.todo && row.title, row.todo?.group, t(`WorkQueue.${row.target.kind}`), ...row.projects.map(name)]
  return <li>
    <button className="wb-row" onClick={() => openRow(row)}>
      <Icon />
      <span className="wb-summary">
        <strong>{row.todo?.text ?? row.title}</strong>
        <small>{meta.filter(Boolean).join(' · ')}</small>
      </span>
      <span className="wb-tags">
        <span data-state={row.tags[0]}>{workLabel(row)}</span>
        {row.tags.slice(1).map(tag => <span key={tag}>{t(`WorkQueue.${tag}`)}</span>)}
      </span>
      <time>{timeAgo(row.at, now)}</time>
    </button>
    {row.blockers && row.blockers.length > 0 && <div className="wb-deps">
      {t('WorkQueue.depends')}
      {row.blockers.map(item => <button key={item.id} className="link-button" onClick={() => { closeActionDialog(); selectTask(item.id) }}>{item.title}</button>)}
    </div>}
  </li>
}

function RecentWork({ now, rows }: { now: number; rows: readonly WorkRow[] }) {
  const conversations = useCore(s => s.conversations)
  const discussions = useCore(s => s.discussions)
  const tasks = useCore(s => s.tasks)
  const recent = useMemo(() => {
    const listed = new Set(rows.map(({ target }) => target.kind + ':' + target.id))
    return recentEntries(
      Object.values(conversations).filter(chat => !listed.has('conversation:' + chat.id)),
      Object.values(tasks).filter(task => !listed.has('task:' + task.id)),
      { conversation: c => c.projectPaths[0] ? name(c.projectPaths[0]) : null, task: task => task.repos[0] ? name(task.repos[0].path) : null },
      Object.values(discussions).filter(group => !listed.has('discussion:' + group.id))
    ).slice(0, 4)
  }, [conversations, tasks, discussions, rows])
  if (!recent.length) return null
  return <section className="wb-recent">
    <h3>{t('WorkQueue.resume')}</h3>
    {recent.map(entry => {
      const task = entry.kind === 'tasks'
      const Icon = task ? BoardIcon : entry.discussion ? GroupChatIcon : ChatIcon
      return <button key={entry.kind + (entry.discussion ? ':group:' : ':') + entry.id} className="wb-row" type="button" onClick={() => {
        closeActionDialog()
        if (task) selectTask(entry.id)
        else if (entry.discussion) selectDiscussion(entry.id)
        else selectConversation(entry.id)
      }}>
        <Icon /><span className="wb-summary"><strong>{maskedCredentialTitle(entry.title || t('Common.nameMissing'))}</strong></span>
        {entry.detail && <small>{entry.detail}</small>}<time>{timeAgo(entry.at, now)}</time>
      </button>
    })}
  </section>
}

export function FocusQueue({ initialFilter }: { initialFilter?: WorkFilter }) {
  const rows = useWorkRows()
  const [filter, setFilter] = useState<WorkFilter | 'all'>(initialFilter ?? 'all')
  const [project, setProject] = useState('')
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(pageSize)
  const [report, setReport] = useState<string | null>(null)
  const rpc = useCore(s => s.rpc)
  useEffect(() => { setReport(null); setQuery(''); setProject('') }, [rpc])
  const connected = useCore(s => s.connection === 'connected')
  const mode = useCore(s => s.attentionSummaryMode)
  const pending = useCore(s => s.attentionSummaryLoading)
  const error = useCore(s => s.attentionSummaryError)
  const todos = useQueueTodos()
  const status = useTodoOverviewState(s => s.status)
  const busy = pending || (todos && status === 'loading')
  const newTaskOpen = useCore(s => s.newTaskOpen)
  if (!connected) return <p role="status">{t('WorkQueue.waiting')}</p>
  if (report !== null) return <section className="wb-report">
    <div className="wb-tools">
      <button className="button" onClick={() => setReport(null)}><ArrowLeftIcon />{t('WorkQueue.reportBack')}</button>
      {report && <CopyButton text={report} label={t('Common.copyReport')}>{t('Common.copyReport')}</CopyButton>}
      {report && <button className="button primary" disabled={newTaskOpen || report.length > MAX_DETAILS_LENGTH} onClick={() => {
        if (useCore.getState().newTaskOpen || useCore.getState().rpc !== rpc) return
        closeActionDialog()
        setNewTaskOpen(true, { title: t('WorkQueue.handoffTitle'), details: report, agent: null, repos: [] })
      }}>{t('WorkQueue.handoff')}</button>}
    </div>
    {report.length > MAX_DETAILS_LENGTH && <p className="wb-warning" role="alert">{t('WorkQueue.reportTooLong', { count: MAX_DETAILS_LENGTH })}</p>}
    <p className="wb-note">{t('WorkQueue.reportHelp')} {t('WorkQueue.notReported')}</p>
    {report ? <pre className="wb-preview">{report}</pre> : <p>{t('WorkQueue.emptyReport')}</p>}
  </section>
  const paths = [...new Set(rows.flatMap(row => row.projects))].sort()
  if (project && !paths.includes(project)) paths.push(project)
  const names = new Map<string, number>()
  const scoped = narrowWork(rows, query, project, name)
  const active = !todos && filter === 'todo' ? 'all' : filter
  const visible = active === 'all' ? scoped : scoped.filter(row => row.tags.includes(active))
  const now = Date.now()
  const searched = !!(query.trim() || project)
  return <section>
    <div className="wb-tools task-workspace-tools">
      <label className="task-board-search-wrap">
        <SearchIcon />
        <input type="search" className="task-board-search" value={query} placeholder={t('WorkQueue.search')} aria-label={t('WorkQueue.search')}
          onChange={e => { setQuery(e.target.value); setLimit(pageSize) }} />
      </label>
      <ChatPicker size="large" placement="below" label={t('WorkQueue.project')} value={project} placeholder={t('WorkQueue.projects')}
        onChange={path => { setProject(path); setLimit(pageSize) }}
        search={paths.length > 6 ? { label: t('WorkQueue.project'), empty: t('WorkQueue.noMatch') } : undefined}
        options={[{ value: '', label: t('WorkQueue.projects') }, ...paths.map(path => {
          const label = name(path)
          const number = (names.get(label) ?? 0) + 1
          names.set(label, number)
          return { value: path, label: number > 1 ? label + ' (' + number + ')' : label }
        })]} />
      <button type="button" disabled={busy} className="icon-button" title={t('WorkQueue.refresh')} aria-label={t('WorkQueue.refresh')}
        onClick={() => { void refreshAttentionSummaries(); if (todos) void refreshOpenTodos() }}><RefreshIcon /></button>
      <button className="button primary" disabled={!visible.length || active === 'draft'} onClick={() => setReport(workBrief(visible, new Date().toLocaleDateString(getLocale())))}>{t('WorkQueue.brief')}</button>
    </div>
    <SlidingSegments className="wb-filters task-workspace-view-switch" selection={active} role="group" aria-label={t('WorkQueue.filters')}>
      {(['all', ...WORK_FILTERS] as const).map(key => (key !== 'todo' || todos) && <button type="button" key={key} aria-pressed={key === active}
        onClick={() => { setFilter(key); setLimit(pageSize) }}>{t(`WorkQueue.${key}`)} <span>{key === 'all' ? scoped.length : scoped.filter(row => row.tags.includes(key)).length}</span></button>)}
    </SlidingSegments>
    <div className="wb-note" role="status">
      {busy && <p>{t('WorkQueue.refreshing')}</p>}
      {error && <p>{t('WorkQueue.partial')}</p>}
      {mode === 'limited' && <p>{t('WorkQueue.limited')}</p>}
      {todos && status === 'failed' && <p>{t('WorkQueue.todosMissing')}</p>}
      {active === 'draft' && <p>{t('WorkQueue.draftScope')}</p>}
    </div>
    <ul className="wb-list">{visible.slice(0, limit).map(row => <Entry key={row.key} row={row} now={now} />)}</ul>
    {!busy && !visible.length && <div className="task-workspace-empty">
      {searched ? t('WorkQueue.noMatch') : active !== 'all' || error || (todos && status === 'failed') || mode === 'limited' ? t('WorkQueue.none') : t('WorkQueue.ready')}
      {(searched || active !== 'all') && <button className="link-button" onClick={() => { setQuery(''); setProject(''); setFilter('all'); setLimit(pageSize) }}>{t('WorkQueue.clear')}</button>}
    </div>}
    {visible.length > limit && <button className="button" onClick={() => setLimit(limit + pageSize)}>{t('WorkQueue.more', { count: Math.min(pageSize, visible.length - limit) })}</button>}
    {!searched && active === 'all' && <RecentWork now={now} rows={rows} />}
  </section>
}
