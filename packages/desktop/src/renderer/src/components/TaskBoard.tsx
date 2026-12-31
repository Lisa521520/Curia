// Modified for Curia; see MODIFICATIONS.md.
import { SlidingSegments } from './SlidingSegments'
import { getLocale, localized, t, tr } from '../i18n'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { create } from 'zustand'
import { AGENT_KINDS, type AgentKind, type Task, type TaskStatus } from '@antumi/protocol'
import { timeAgo } from '../conversation-state'
import { selectTask, setNewTaskOpen, useCore, type ConnectionState } from '../core-store'
import { agentLabel, STATUS_LABEL } from '../labels'
import { setPreference, TASK_SORTS, usePreferences } from '../preferences'
import { isShortcut, recordingShortcut, useShortcutLabel } from '../keyboard-shortcuts'
import { boardColumns, boardProjects, type BoardColumn, type BoardFilter, type TaskSort } from '../task-board'
import { waitingOn } from '../task-waiting'
import { saveTaskText } from '../unsaved-edits'
import { ChatPicker } from './ChatPicker'
import { menuPoint, type MenuPoint } from './ContextMenu'
import { AgentIcon, BoardIcon, FilterIcon, ListIcon, SearchIcon } from './icons'
import { Popover } from './Popover'
import { projectName, projectNames } from './ProjectPicker'
import { StatusIcon } from './StatusIcon'
import { cardAction, TaskContextMenu, useChatTurn } from './TaskActions'
import { TaskAlerts } from './TaskAlerts'
import { TitleEditor } from './TitleEditor'
import { TaskActivity } from './TaskActivity'
import { TaskDependencies } from './TaskDependencies'
import { useTaskActivity } from '../work-activity'
import { PullRequestChip } from './PullRequestChip'
import { livePullRequests, usePullRequests } from '../pull-requests'
import './management-workspace.css'
import './task-workspace.css'

// The way back from a task to the board, at the start of its header; Esc goes there too.
export function BoardCrumb() {
  return (
    <span className="board-crumb">
      <button type="button" className="board-crumb-link" data-tooltip={t('TaskBoard.backToTaskBoardEsc')} onClick={() => selectTask(null)}>{t('GitInspector.task')}</button>
      <span className="board-crumb-sep" aria-hidden="true">/</span>
    </span>
  )
}

const SORT_LABEL: Record<TaskSort, string> = localized(() => ({ recent: t('TaskBoard.byRecentActivity'), created: t('TaskBoard.byCreationTime'), title: t('TaskBoard.byTitle') }))

// Kept while a task is open, so going back finds the board as it was left.
type TaskCategory = 'all' | TaskStatus
type TaskView = 'list' | 'board'
export const useBoardFilter = create<BoardFilter & { allDone: boolean; category: TaskCategory; view: TaskView }>(() => ({
  query: '', project: null, agent: null, allDone: false, category: 'all', view: 'list'
}))

// A list applies the same sort across statuses; the board keeps one sorted column per status.
function listTasks(columns: readonly BoardColumn[], sort: TaskSort) {
  return columns.flatMap((column) => column.tasks).sort((a, b) => sort === 'recent'
    ? b.updatedAt - a.updatedAt : sort === 'created'
      ? b.createdAt - a.createdAt : a.title.localeCompare(b.title, getLocale()))
}

// An empty board is only an answer once core has answered; while the connection is being made,
// the cache is all there is to show and no rows does not mean no tasks.
export function boardEmptyMessage(connection: ConnectionState | undefined, narrowed: boolean):
  'SettingsPage.connecting' | 'SettingsPage.waitingForCoreToStart' | 'DependencyPicker.noMatchingTasks' | 'TaskBoard.noTasks' {
  if (connection === 'connecting') return 'SettingsPage.connecting'
  if (connection === 'waiting-for-core') return 'SettingsPage.waitingForCoreToStart'
  return narrowed ? 'DependencyPicker.noMatchingTasks' : 'TaskBoard.noTasks'
}

// The tasks, one column per status. Each card offers the step that moves its task on; the rest is
// in the task itself, which a click opens.
export function TaskBoard() {
  const newTaskKey = useShortcutLabel('new-task')
  const tasks = useCore((s) => s.tasks)
  const connection = useCore((s) => s.connection)
  const filter = useBoardFilter()
  const sort = usePreferences((p) => p.taskSort)
  const abandoned = usePreferences((p) => p.showAbandonedTasks)
  const list = useMemo(() => Object.values(tasks), [tasks, getLocale()])
  const columns = useMemo(
    () => boardColumns(list, filter, sort, { abandoned, allDone: filter.allDone }),
    [list, filter, sort, abandoned, getLocale()]
  )
  const category = filter.category === 'abandoned' && !abandoned ? 'all' : filter.category
  const shownColumns = category === 'all' ? columns : columns.filter((column) => column.status === category)
  const shownTasks = listTasks(shownColumns, sort)
  const total = columns.reduce((sum, column) => sum + column.total, 0)
  const shownTotal = shownColumns.reduce((sum, column) => sum + column.total, 0)
  const earlier = shownTotal - shownTasks.length
  const heading = category === 'all' ? t('TaskBoard.allTasks') : STATUS_LABEL[category]
  const [menu, setMenu] = useState<{ id: string; at: MenuPoint } | null>(null)
  const closeMenu = useCallback(() => setMenu(null), [])
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const closeFilters = useCallback(() => setFiltersOpen(false), [])
  const menuTask = menu ? tasks[menu.id] : undefined
  // A status picked in the nav narrows the view as well: an empty list for one status asks for
  // another status, while an empty "all" still means there are no tasks.
  const narrowed = filter.query.trim() !== '' || filter.project !== null || filter.agent !== null || category !== 'all'
  const waiting = connection === 'connecting' || connection === 'waiting-for-core'
  const emptyMessage = t(boardEmptyMessage(connection, narrowed))
  const waitingEmpty = waiting && shownTotal === 0
  const now = Date.now()

  // N and the header button open the same task form.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (useCore.getState().settingsOpen || event.repeat || recordingShortcut() || !isShortcut('quick-add-task', event)) return
      if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable="true"], .xterm, [role="menu"], dialog')) return
      if (document.querySelector('dialog[open]')) return
      event.preventDefault()
      setNewTaskOpen(true)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const renderTask = (task: Task, appearance: 'row' | 'card') => (
    <TaskCard
      key={task.id}
      task={task}
      tasks={tasks}
      now={now}
      appearance={appearance}
      renaming={renamingId === task.id}
      menuOpen={menu?.id === task.id}
      onRenamed={() => {
        setRenamingId(null)
        // The inline title input replaces the title button; return focus to the title after it
        // closes instead of leaving it on the page body.
        requestAnimationFrame(() => requestAnimationFrame(() => {
          if (window.document.activeElement !== window.document.body) return
          window.document.querySelector<HTMLElement>(`[data-task-id="${CSS.escape(task.id)}"] .task-card-title`)?.focus()
        }))
      }}
      onMenu={(at) => setMenu({ id: task.id, at })}
    />
  )

  return (
    <section className="task-board management-workspace" aria-label={t('GitInspector.task')}>
      <nav className="management-nav" aria-label={t('GitInspector.task')}>
        <h2 className="management-nav-heading">{t('GitInspector.task')}</h2>
        <div className="management-nav-group">
          <button type="button" className="management-nav-item" aria-current={category === 'all' ? 'page' : undefined}
            onClick={() => useBoardFilter.setState({ category: 'all' })}>
            <ListIcon />
            <span>{t('TaskBoard.allTasks')}</span>
            <span className="count">{total}</span>
          </button>
          {columns.map((column) => (
            <button key={column.status} type="button" className="management-nav-item"
              aria-current={category === column.status ? 'page' : undefined}
              onClick={() => useBoardFilter.setState({ category: column.status })}>
              <StatusIcon status={column.status} decorative />
              <span>{STATUS_LABEL[column.status]}</span>
              <span className="count">{column.total}</span>
            </button>
          ))}
        </div>
      </nav>
      <div className="management-content task-workspace-content" data-view={filter.view}>
        <div className="management-inner task-workspace-inner" data-view={filter.view}>
          <header className="management-header task-workspace-header">
            <div className="task-workspace-heading">
              <h2>{heading}</h2>
              <span className="count">{shownTotal}</span>
            </div>
            <div className="management-header-actions task-workspace-tools">
              <label className="task-board-search-wrap">
                <SearchIcon />
                <input
                  className="task-board-search"
                  type="search"
                  aria-label={t('DependencyPicker.searchTasks')}
                  placeholder={t('TaskBoard.titleSourceKeyOrTaskId')}
                  value={filter.query}
                  onChange={(event) => useBoardFilter.setState({ query: event.target.value })}
                />
              </label>
              <span className="menu-anchor">
                <button type="button" className="tool-button task-board-filter"
                  aria-label={t('TaskBoard.filterSort')} aria-haspopup="dialog" aria-expanded={filtersOpen}
                  data-active={filter.project !== null || filter.agent !== null || abandoned || sort !== 'created' || undefined}
                  data-tooltip={t('TaskBoard.filterSort')} onClick={() => setFiltersOpen((open) => !open)}><FilterIcon /></button>
                {filtersOpen && <Popover align="end" label={t('TaskBoard.filterSort')} onClose={closeFilters}>
                  <div className="task-board-filter-menu">
                    <ProjectFilter tasks={list} value={filter.project} />
                    <AgentFilter tasks={list} value={filter.agent} />
                    <SortButton value={sort} />
                    <button type="button" className="task-board-chip" aria-pressed={abandoned}
                      onClick={() => {
                        setPreference('showAbandonedTasks', !abandoned)
                        if (abandoned && category === 'abandoned') useBoardFilter.setState({ category: 'all' })
                      }}>{t('TaskBoard.showCancelled')}</button>
                  </div>
                </Popover>}
              </span>
              <SlidingSegments className="task-workspace-view-switch" selection={filter.view} role="group">
                <button type="button" aria-label={t('TaskBoard.listView')} aria-pressed={filter.view === 'list'}
                  data-tooltip={t('TaskBoard.listView')} onClick={() => useBoardFilter.setState({ view: 'list' })}><ListIcon /><span>{t('TaskBoard.listView')}</span></button>
                <button type="button" aria-label={t('TaskBoard.boardView')} aria-pressed={filter.view === 'board'}
                  data-tooltip={t('TaskBoard.boardView')} onClick={() => useBoardFilter.setState({ view: 'board' })}><BoardIcon /><span>{t('TaskBoard.boardView')}</span></button>
              </SlidingSegments>
              <button type="button" className="button primary task-board-new" aria-label={t('NewTaskDialog.createdManually')} data-tooltip={newTaskKey} onClick={() => setNewTaskOpen(true)}>{t('NewTaskDialog.createdManually')}</button>
            </div>
          </header>
          {filter.view === 'list' ? (
            <div className="task-workspace-list" aria-label={heading} aria-busy={waitingEmpty || undefined}>
              {shownTasks.length === 0 ? <p className="task-workspace-empty" role={waiting ? 'status' : undefined}>{emptyMessage}</p>
                : shownTasks.map((task) => renderTask(task, 'row'))}
              {earlier > 0 && <button type="button" className="task-board-more task-workspace-more" onClick={() => useBoardFilter.setState({ allDone: true })}>{tr('TaskBoard.showEarlier', { hidden: earlier })}</button>}
            </div>
          ) : waitingEmpty ? (
            <div className="task-workspace-list" aria-busy="true">
              <p className="task-workspace-empty" role="status">{emptyMessage}</p>
            </div>
          ) : (
            <TaskDependencies columns={shownColumns}>
              <div className="task-board-columns" data-single={shownColumns.length === 1 || undefined}>
                {shownColumns.map((column) => (
                  <Column key={column.status} column={column} narrowed={narrowed}>
                    {column.tasks.map((task) => renderTask(task, 'card'))}
                  </Column>
                ))}
              </div>
            </TaskDependencies>
          )}
        </div>
      </div>
      {menu && menuTask && (
        <TaskContextMenu task={menuTask} at={menu.at} onClose={closeMenu} onRename={() => setRenamingId(menuTask.id)} />
      )}
    </section>
  )
}

function Column({ column, narrowed, children }: { column: BoardColumn; narrowed: boolean; children: ReactNode }) {
  const hidden = column.total - column.tasks.length
  return (
    <section className="task-board-column" aria-label={STATUS_LABEL[column.status]} data-status={column.status}>
      <h3 className="task-board-column-title">
        <StatusIcon status={column.status} decorative />
        <span>{STATUS_LABEL[column.status]}</span>
        <span className="count">{column.total}</span>
      </h3>
      {column.total === 0 && narrowed ? <p className="task-board-column-empty">{t('DependencyPicker.noMatchingTasks')}</p> : children}
      {hidden > 0 && (
        <button type="button" className="task-board-more" onClick={() => useBoardFilter.setState({ allDone: true })}>{tr('TaskBoard.showEarlier', { hidden: hidden })}</button>
      )}
    </section>
  )
}

function TaskCard({ task, tasks, now, appearance, renaming, menuOpen, onRenamed, onMenu }: {
  task: Task
  tasks: Readonly<Record<string, Task>>
  now: number
  appearance: 'row' | 'card'
  renaming: boolean
  menuOpen: boolean
  onRenamed: () => void
  onMenu: (at: MenuPoint) => void
}) {
  const turn = useChatTurn(task)
  const activity = useTaskActivity(task)
  const pullRequests = livePullRequests(usePullRequests(task.id))
  const dependencies = task.dependsOn.map((id) => tasks[id]).filter((dependency) => dependency !== undefined)
  const action = cardAction(task, dependencies, turn, pullRequests)
  // A chat task that has not started its work: planning, or holding the plan it saved.
  const planning = task.status === 'pending' && task.conversationId !== null
  const agent = task.agent ? agentLabel(task.agent) : 'Agent'
  const title = renaming ? (
    <TitleEditor title={task.title} label={t('NewTaskDialog.taskTitle')} onSave={(title) => saveTaskText(task.id, 'title', title)} onDone={onRenamed} />
  ) : (
    <button type="button" className="task-card-title" title={task.title} onKeyDown={(event) => {
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Home' && event.key !== 'End') return
      const titles = [...document.querySelectorAll<HTMLButtonElement>('.task-board .task-card-title')].filter((each) => each.getClientRects().length > 0)
      if (titles.length === 0) return
      event.preventDefault()
      const index = Math.max(0, titles.indexOf(event.currentTarget))
      const next = event.key === 'Home' ? 0
        : event.key === 'End' ? titles.length - 1
          : Math.max(0, Math.min(titles.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1)))
      titles[next]?.focus()
    }}>
      {task.title}
      {dependencies.length > 0 && <span className="visually-hidden">{t('TaskBoard.dependencies', { titles: dependencies.map((dependency) => dependency.title).join(getLocale() === 'en' ? ', ' : '、') })}</span>}
    </button>
  )
  const tags = (planning || task.source || pullRequests.length > 0 || waitingOn(task, tasks) > 0) && (
    <span className="task-card-tags">
      {task.source && <span className="task-tag mono">{task.source.key}</span>}
      {task.sourceInvestigationOnly && task.status === 'pending' && <span className="task-tag">{t('TaskBoard.sourceInvestigation')}</span>}
      {pullRequests.map((link) => <PullRequestChip key={link.repoPath} link={link} />)}
      {planning && <span className="task-tag task-tag-refining">{task.plan && !task.plan.approved ? t('TaskBoard.planSaved') : t('TaskBoard.planning')}</span>}
      {waitingOn(task, tasks) > 0 && <span className="task-tag">{t('TaskBoard.waitingForDependencies')}</span>}
    </span>
  )
  const meta = (
    <span className="task-card-meta">
      <span className="task-card-agent" title={agent}><AgentIcon agent={task.agent} /></span>
      <span className="task-card-project">{projectNames(task.repos.map((repo) => repo.path))}</span>
      <span className="task-card-time">{timeAgo(task.updatedAt, now)}</span>
    </span>
  )
  const actionButton = action && (
    <span className="task-card-action">
      <button
        type="button"
        className="button"
        aria-disabled={action.reason !== null}
        data-tooltip={action.reason ? t('TaskBoard.cannotYet', { value1: action.label, value2: action.reason }) : action.hint}
        onClick={() => {
          if (!action.reason) action.run()
        }}
      >
        {action.label}
      </button>
    </span>
  )
  return (
    <article
      className={appearance === 'row' ? 'task-card task-workspace-row' : 'task-card'}
      data-task-id={task.id}
      data-menu-open={menuOpen || undefined}
      data-abandoned={task.status === 'abandoned' || undefined}
      onClick={(event) => {
        if (!renaming && !(event.target instanceof Element && event.target.closest('.task-card-action'))) selectTask(task.id, task.conversationId ? 'chat' : undefined)
      }}
      onContextMenu={(event) => {
        event.preventDefault()
        onMenu(menuPoint(event))
      }}
      onKeyDown={(event) => {
        if (renaming) return
        // The title is a button; the menu key there opens the task's menu, while action buttons
        // inside the card keep their own keys.
        const fromTitle = event.target instanceof HTMLElement && event.target.classList.contains('task-card-title')
        if (event.target !== event.currentTarget && !fromTitle) return
        if (event.key !== 'ContextMenu' && !(event.key === 'F10' && event.shiftKey)) return
        event.preventDefault()
        const bounds = event.currentTarget.getBoundingClientRect()
        onMenu({ x: bounds.left + 12, y: bounds.bottom, origin: event.currentTarget })
      }}
    >
      {appearance === 'row' ? (
        <>
          <div className="task-workspace-mark"><StatusIcon status={task.status} waiting={waitingOn(task, tasks)} decorative /></div>
          <div className="task-workspace-row-copy">
            {title}
            {meta}
            {tags}
            <TaskAlerts task={task} />
            {activity && <TaskActivity activity={activity} />}
          </div>
          <div className="task-workspace-row-actions">
            <span className="status-pill" data-status={task.status}>{STATUS_LABEL[task.status]}</span>
            {actionButton}
          </div>
        </>
      ) : (
        <>
          {title}
          {tags}
          <TaskAlerts task={task} />
          {activity && <TaskActivity activity={activity} />}
          {meta}
          {actionButton}
        </>
      )}
    </article>
  )
}

// The board's filters and sort are the app's pickers, as wide as what they say and opening below.
function ProjectFilter({ tasks, value }: { tasks: readonly Task[]; value: string | null }) {
  const projects = useMemo(() => boardProjects(tasks), [tasks, getLocale()])
  if (projects.length < 2 && value === null) return null
  return (
    <ChatPicker
      label={t('TaskBoard.filterByProject')}
      value={value ?? ''}
      placeholder={t('TaskBoard.allProjects')}
      options={[{ value: '', label: t('TaskBoard.allProjects') }, ...projects.map((project) => ({ value: project, label: projectName(project), description: project }))]}
      size="field"
      placement="below"
      onChange={(project) => useBoardFilter.setState({ project: project || null })}
    />
  )
}

function AgentFilter({ tasks, value }: { tasks: readonly Task[]; value: AgentKind | null }) {
  const used = AGENT_KINDS.filter((agent) => tasks.some((task) => task.agent === agent))
  if (used.length < 2 && value === null) return null
  return (
    <ChatPicker
      label={t('TaskBoard.filterByAgent')}
      value={value ?? ''}
      placeholder={t('TaskBoard.allAgents')}
      options={[{ value: '', label: t('TaskBoard.allAgents') }, ...used.map((agent) => ({ value: agent, label: agentLabel(agent), icon: <AgentIcon agent={agent} /> }))]}
      size="field"
      placement="below"
      onChange={(picked) => useBoardFilter.setState({ agent: AGENT_KINDS.find((agent) => agent === picked) ?? null })}
    />
  )
}

function SortButton({ value }: { value: TaskSort }) {
  return (
    <ChatPicker
      label={t('ConversationList.sortBy')}
      value={value}
      placeholder={SORT_LABEL[value]}
      options={TASK_SORTS.map((sort) => ({ value: sort, label: SORT_LABEL[sort] }))}
      size="field"
      placement="below"
      align="end"
      onChange={(picked) => {
        const sort = TASK_SORTS.find((each) => each === picked)
        if (sort) setPreference('taskSort', sort)
      }}
    />
  )
}
