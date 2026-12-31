// Modified for Curia; see MODIFICATIONS.md.
import { t, tr } from '../i18n'
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { createsCycle, shortTaskId, type Task } from '@antumi/protocol'
import { selectTask, useCore } from '../core-store'
import { STATUS_LABEL } from '../labels'
import { waitingOn } from '../task-waiting'
import { Popover } from './Popover'
import { StatusIcon } from './StatusIcon'

function TaskChip({ task, onRemove }: { task: Task; onRemove?: () => void }) {
  const waiting = useCore((s) => waitingOn(task, s.tasks))
  const status = waiting > 0 ? t('DependencyPicker.waitingForTasks', { value1: STATUS_LABEL[task.status], waiting: waiting }) : STATUS_LABEL[task.status]
  return (
    <span className="chip">
      <button
        type="button"
        className="chip-main"
        title={t('DependencyPicker.clickToOpen', { status: status })}
        onClick={() => selectTask(task.id)}
      >
        <StatusIcon status={task.status} waiting={waiting} decorative />
        <span className="chip-title">{task.title}</span>
      </button>
      {onRemove && (
        <button type="button" className="chip-remove" aria-label={t('DependencyPicker.removeDependency', { value1: task.title })} onClick={onRemove}>
          ×
        </button>
      )}
    </span>
  )
}

// A pick builds on the choices made since the task was last saved, so a second pick before the
// first save lands still includes the first instead of being rebuilt from the task's old list.
export function chosenDependencies(dependsOn: readonly string[], picked: readonly string[] | null): readonly string[] {
  return picked ?? dependsOn
}

export function addDependency(dependsOn: readonly string[], id: string): string[] {
  return dependsOn.includes(id) ? [...dependsOn] : [...dependsOn, id]
}

export function removeDependency(dependsOn: readonly string[], id: string): string[] {
  return dependsOn.filter((each) => each !== id)
}

// A failed save takes back the choices it carried, unless a later pick has replaced them; that
// later pick owns the next save, so it stays and can be retried.
export function dependenciesAfterFailure(picked: readonly string[] | null, failed: readonly string[]): readonly string[] | null {
  return picked === failed ? null : picked
}

function DependencyMenu({
  candidates,
  looped,
  onAdd,
  onClose
}: {
  candidates: readonly Task[]
  looped: number
  onAdd: (id: string) => void
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const needle = query.trim().toLowerCase()
  const shown = needle
    ? candidates.filter((task) => task.title.toLowerCase().includes(needle) || task.id.startsWith(needle))
    : candidates
  const add = (id: string) => {
    setQuery('')
    onAdd(id)
  }
  const onSearchKey = (event: KeyboardEvent) => {
    const first = shown[0]
    if (event.key === 'Enter' && first) {
      event.preventDefault()
      add(first.id)
    }
  }

  return (
    <Popover label={t('DependencyPicker.addDependency')} onClose={onClose}>
      {candidates.length > 0 && (
        <input
          className="input menu-search"
          value={query}
          placeholder={t('DependencyPicker.searchTasks')}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onSearchKey}
          aria-label={t('DependencyPicker.searchTasks')}
        />
      )}
      {shown.length > 0 && (
        <ul className="menu-list">
          {shown.map((task) => (
            <li key={task.id} className="menu-row">
              <button type="button" className="menu-item" title={STATUS_LABEL[task.status]} onClick={() => add(task.id)}>
                <StatusIcon status={task.status} decorative />
                <span className="menu-item-title">{task.title}</span>
                <span className="menu-item-path mono">{shortTaskId(task.id)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {shown.length === 0 && (
        <p className="menu-note">{candidates.length > 0 ? t('DependencyPicker.noMatchingTasks') : t('DependencyPicker.noOtherTasksAvailableAsDependencies')}</p>
      )}
      {looped > 0 && <p className="menu-note">{tr('DependencyPicker.excludedTasksThatWouldCreateADependencyCycle', { looped: looped })}</p>}
    </Popover>
  )
}

// Controlled like ProjectPicker. `taskId` is null for a task not created yet,
// which nothing can depend on, so no candidate can close a loop.
export function DependencyPicker({
  taskId,
  dependsOn,
  onChange
}: {
  taskId: string | null
  dependsOn: readonly string[]
  onChange: (ids: string[]) => void | Promise<unknown>
}) {
  const tasks = useCore((s) => s.tasks)
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState<readonly string[] | null>(null)
  const pickedRef = useRef<readonly string[] | null>(null)
  useEffect(() => {
    if (picked && picked.length === dependsOn.length && picked.every((id, index) => id === dependsOn[index])) {
      pickedRef.current = null
      setPicked(null)
    }
  }, [dependsOn, picked])
  const selected = chosenDependencies(dependsOn, picked)
  const current = () => chosenDependencies(dependsOn, pickedRef.current)
  const change = (next: string[]) => {
    pickedRef.current = next
    setPicked(next)
    const fail = () => {
      const remaining = dependenciesAfterFailure(pickedRef.current, next)
      if (remaining === pickedRef.current) return
      pickedRef.current = remaining
      setPicked(remaining)
    }
    let saved: void | Promise<unknown>
    try {
      saved = onChange(next)
    } catch {
      fail()
      return
    }
    if (saved) {
      void saved.then(() => {
        // Saved: follow the task's copy again (core may keep ids in its own order), unless a later
        // pick has already replaced this one.
        if (pickedRef.current === next) {
          pickedRef.current = null
          setPicked(null)
        }
      }, fail)
    }
  }
  const close = useCallback(() => setOpen(false), [])
  const lookup = (id: string) => tasks[id]?.dependsOn ?? []
  const dependencies = selected.map((id) => tasks[id]).filter((dependency) => dependency !== undefined)
  // An abandoned task will never be done, so nothing can usefully wait on it.
  const others = Object.values(tasks)
    .filter((other) => other.id !== taskId && !selected.includes(other.id) && other.status !== 'abandoned')
    .sort((a, b) => b.createdAt - a.createdAt)
  // Tasks that would close a loop are left out rather than offered and refused.
  const candidates = taskId ? others.filter((other) => !createsCycle(lookup, taskId, other.id)) : others

  return (
    <div className="chip-field">
      {dependencies.map((dependency) => (
        <TaskChip
          key={dependency.id}
          task={dependency}
          onRemove={() => change(removeDependency(current(), dependency.id))}
        />
      ))}
      <span className="menu-anchor">
        <button
          type="button"
          className="chip chip-add-button"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen((current) => !current)}
        >{t('DependencyPicker.addDependency_789')}</button>
        {/* Stays open after a pick so several dependencies can be added in a row. */}
        {open && (
          <DependencyMenu
            candidates={candidates}
            looped={others.length - candidates.length}
            onAdd={(id) => change(addDependency(current(), id))}
            onClose={close}
          />
        )}
      </span>
    </div>
  )
}

export function TaskDependents({ dependents }: { dependents: readonly Task[] }) {
  return (
    <div className="chip-field">
      {dependents.map((dependent) => (
        <TaskChip key={dependent.id} task={dependent} />
      ))}
    </div>
  )
}
