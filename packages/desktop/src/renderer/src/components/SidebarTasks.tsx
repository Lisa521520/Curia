// Modified for Curia; see MODIFICATIONS.md.
import { t } from '../i18n'
import { tasksWaitingOnUser } from '../attention'
import { selectTask, useActionableItems, useTaskBoardOpen } from '../core-store'
import { CountBadge } from './CountBadge'
import { BoardIcon } from './icons'

// The sidebar's way to the task board, which holds every task: the entry counts only the ones held
// up on the user; new tasks are created from the board.
export function SidebarTasks() {
  const open = useTaskBoardOpen()
  const waiting = tasksWaitingOnUser(useActionableItems())
  const label = t('SidebarTasks.tasks', { value1: waiting ? t('SidebarTasks.needYourResponse', { waiting: waiting }) : '' })
  return (
    <nav className="sidebar-tasks" aria-label={t('sidebar.tasks')}>
      <div className="sidebar-tasks-entry">
        <button type="button" className="inbox-entry" aria-current={open} aria-label={label} data-tooltip={label} data-tooltip-side="right" onClick={() => selectTask(null)}>
          <BoardIcon />
          <span className="sidebar-navigation-label">{t('sidebar.tasks')}</span>
          <CountBadge count={waiting} title={t('SidebarTasks.tasksNeedYourResponse', { waiting: waiting })} />
        </button>
      </div>
    </nav>
  )
}
