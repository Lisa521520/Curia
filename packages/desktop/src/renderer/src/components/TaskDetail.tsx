// Modified for Curia; see MODIFICATIONS.md.
import { localized, t, tr } from '../i18n'
import { useEffect, useMemo, useRef, useState } from 'react'
import { checkChangePrimary, checkEditProjects, type RpcParams, type Task } from '@antumi/protocol'
import { selectConversation, selectTask, updateTask, useCore, useTaskCancelSupported } from '../core-store'
import { dayAndTime } from '../labels'
import { saveTaskText, unsavedTaskText, useTaskSaveState, type SaveState } from '../unsaved-edits'
import { MarkdownEditor } from './MarkdownEditor'
import { SourceLink } from './SourceLink'
import { BoardCrumb } from './TaskBoard'
import { TaskAlerts } from './TaskAlerts'
import { TaskPlanCard } from './TaskPlanCard'
import { TaskImages, useImageAdder } from './TaskImages'
import { reopenTask, TaskStatusMenu, TaskSteps, TaskToolbar } from './TaskActions'
import { DependencyPicker, TaskDependents } from './DependencyPicker'
import { ProjectPicker } from './ProjectPicker'
import { TaskStarts } from './TaskStarts'
import { TaskAutoRun } from './TaskAutoRun'
import './task-secondary.css'

// Drafts are local and saved on blur so a remote update never clobbers typing. While nobody is
// typing here the draft follows the task, so a title changed elsewhere shows and is never written
// back stale on blur.
function useDraft(value: string, save: (next: string) => void) {
  const [draft, setDraft] = useState(value)
  const focused = useRef(false)
  const baseline = useRef(value)
  useEffect(() => { if (!focused.current) setDraft(value) }, [value])
  return {
    value: draft,
    onChange: (e: { target: { value: string } }) => setDraft(e.target.value),
    onFocus: () => { focused.current = true; baseline.current = value },
    onBlur: () => {
      focused.current = false
      // A blank title is not saved; put the last good one back instead of leaving an empty field
      // that no later task update would restore.
      if (draft.trim() === '') { setDraft(value); return }
      if (draft !== value && draft !== baseline.current) save(draft)
      else if (draft !== value) setDraft(value)
    }
  }
}

const SAVE_TEXT: Record<SaveState, string> = localized(() => ({
  saving: t('Common.saving'),
  saved: t('TaskDetail.saved'),
  failed: t('TaskDetail.saveFailedRetriesAutomaticallyAfterCoreReconnects')
}))

type TaskUpdate = Omit<RpcParams<'tasks.update'>, 'id'>

// Sends task updates one after another, in the order they were picked, so a later pick is saved
// after the earlier one instead of racing it. A failed save rejects only its own caller.
export function serialTaskUpdates(save: (patch: TaskUpdate) => Promise<boolean>): (patch: TaskUpdate) => Promise<void> {
  let chain: Promise<unknown> = Promise.resolve()
  return (patch) => {
    const run = chain.then(async () => {
      if (!await save(patch)) throw new Error('task update failed')
    })
    chain = run.catch(() => undefined)
    return run
  }
}

function SaveIndicator({ taskId }: { taskId: string }) {
  const state = useTaskSaveState(taskId)
  return state && <span className="save-state" data-state={state} role="status">{SAVE_TEXT[state]}</span>
}

// Why a task was cancelled, and the way back; how many times it was redone, why last, and where the
// earlier goes are kept. From before redoing kept the task: which task a redo came from, or took over.
function Lineage({ task, tasks }: { task: Task; tasks: Record<string, Task> }) {
  const link = (other: Task) => (
    <button type="button" className="link-button" onClick={() => selectTask(other.id)}>
      「{other.title}」
    </button>
  )
  const reopenable = useTaskCancelSupported()
  if (task.status === 'abandoned') {
    const successor = Object.values(tasks).find((other) => other.derivedFrom === task.id)
    return (
      <p className="lineage" data-abandoned="true">{tr('TaskDetail.cancelled', { value1: task.abandonReason ? `：${task.abandonReason}` : '', value2: successor
          ? <>{tr('TaskDetail.continuedByThisWorktreeRemainsOnDisk', { value1: link(successor) })}</>
          : reopenable && <button type="button" className="link-button" onClick={() => void reopenTask(task)}>{t('TaskActions.reopen')}</button> })}</p>
    )
  }
  const last = task.attempts.at(-1)
  if (last) {
    const branches = task.attempts.flatMap((attempt) => attempt.branches.map((kept) => kept.branch))
    return (
      <p className="lineage">{tr('TaskDetail.redoneTimes', { value1: task.attempts.length, value2: last.reason ? t('TaskDetail.lastReason', { value1: last.reason }) : '', value3: branches.length > 0 && <>{tr('TaskDetail.previousChangesAreOnBranch', { value1: <span className="mono">{branches.join('、')}</span> })}</> })}</p>
    )
  }
  const predecessor = task.derivedFrom ? tasks[task.derivedFrom] : undefined
  if (!predecessor) {
    return null
  }
  return (
    <p className="lineage">{tr('TaskDetail.redoneFromAbandoned', { value1: link(predecessor), value2: predecessor.abandonReason ? `：${predecessor.abandonReason}` : '' })}</p>
  )
}

export function TaskDetail({ taskId }: { taskId: string }) {
  const task = useCore((s) => s.tasks[taskId])
  if (!task) {
    return null
  }
  return <TaskDetailBody key={task.id} task={task} />
}

function TaskDetailBody({ task }: { task: Task }) {
  const tasks = useCore((s) => s.tasks)
  // Text core has not confirmed yet wins over core's copy, so a failed save stays on screen.
  const title = useDraft(unsavedTaskText(task.id, 'title') ?? task.title, (next) => {
    if (next.trim()) {
      saveTaskText(task.id, 'title', next.trim())
    }
  })
  const dependents = Object.values(tasks).filter((other) => other.dependsOn.includes(task.id))
  const images = useImageAdder(task.id)
  const save = useMemo(() => serialTaskUpdates(async (patch) => (await updateTask(task.id, patch)) !== null), [task.id])

  return (
    <section className="detail task-detail" aria-label={t('NewTaskDialog.taskDetails')} {...images.handlers}>
      <header className="detail-header task-detail-header">
        <div className="task-detail-breadcrumb"><BoardCrumb /><span>{t('NewTaskDialog.taskDetails')}</span></div>
        <TaskAlerts task={task} />
        <SourceLink source={task.source} />
        <SaveIndicator taskId={task.id} />
        <TaskToolbar task={task} view="detail" />
      </header>

      <div className="task-detail-layout">
        <div className="task-detail-heading">
          <input title={title.value} className="input title-input" {...title} maxLength={200} aria-label={t('ConversationList.title')} />
          <Lineage task={task} tasks={tasks} />
          <div className="task-detail-actions">
            <TaskSteps task={task} labelled />
            {!task.conversationId && task.sourceInvestigationConversationId && (
              <button type="button" className="button" onClick={() => selectConversation(task.sourceInvestigationConversationId ?? null)}>
                {t('SourceInboxView.viewConversation')}
              </button>
            )}
          </div>
        </div>

        <aside className="task-detail-side" aria-label={t('TaskDetail.taskProperties')}>
          <h2 className="task-section-heading">{t('TaskDetail.taskProperties')}</h2>
          <dl className="props">
            <dt>{t('TaskActions.status')}</dt>
            <dd><TaskStatusMenu task={task} /></dd>
            <dt>{t('ChatMentionMenu.project')}</dt>
            <dd>
              <ProjectPicker
                summary
                projects={task.repos}
                locked={checkEditProjects(task) !== null}
                primaryLocked={checkChangePrimary(task) !== null}
                onChange={(repos) => save({ repos })}
              />
            </dd>
            <TaskStarts task={task} />
            <dt>{t('TaskDetail.dependencies')}</dt>
            <dd>
              <DependencyPicker
                taskId={task.id}
                dependsOn={task.dependsOn}
                onChange={(dependsOn) => save({ dependsOn })}
              />
              <TaskAutoRun task={task} />
            </dd>
            <dt>{t('FileMarkdown.image')}</dt>
            <dd>
              <TaskImages task={task} uploading={images.uploading} onAddFiles={(files) => void images.add(files)} />
            </dd>
            {dependents.length > 0 && (
              <>
                <dt>{t('TaskDetail.dependents')}</dt>
                <dd>
                  <TaskDependents dependents={dependents} />
                </dd>
              </>
            )}
          </dl>
          <p className="task-detail-created">{tr('TaskDetail.created', { value1: dayAndTime(task.createdAt) })}</p>
        </aside>

        <div className="task-detail-main">
          <TaskPlanCard task={task} />

          <h2 className="task-section-heading">{t('NewTaskDialog.taskDetails')}</h2>
          <MarkdownEditor
            className="task-detail-details"
            value={unsavedTaskText(task.id, 'details') ?? task.details}
            onSave={(next) => saveTaskText(task.id, 'details', next)}
            label={t('NewTaskDialog.taskDetails')}
            hint={t('TaskDetail.goalContextAcceptanceCriteriaImportantFilesMarkdownSupported')}
          />
        </div>
      </div>
    </section>
  )
}
