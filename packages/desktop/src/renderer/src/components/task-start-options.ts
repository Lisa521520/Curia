// Modified for Curia; see MODIFICATIONS.md.
import type { RepoStartOptions, Task, TaskRepo } from '@antumi/protocol'

// What the starting-point read last answered, and for which request. A failure stays a failure
// of its own: the row shows it with a retry instead of vanishing, and options from an earlier
// request never become current again.
export type StartOptionsAnswer =
  | { key: string; status: 'ready'; options: readonly RepoStartOptions[] }
  | { key: string; status: 'failed'; error: string }

export type StartOptionsState =
  | { phase: 'idle'; options: null; error: null }
  | { phase: 'loading'; options: null; error: null }
  | { phase: 'ready'; options: readonly RepoStartOptions[]; error: null }
  | { phase: 'failed'; options: null; error: string }

const identities = new WeakMap<object, number>()
let nextIdentity = 0
function identity(value: object): number {
  let id = identities.get(value)
  if (id === undefined) identities.set(value, id = ++nextIdentity)
  return id
}

// Re-read when the connection, task, repos, dependencies or retry count changes.
export function startOptionsKey(rpc: object | null, task: Pick<Task, 'id' | 'repos' | 'dependsOn'>, attempt = 0): string | null {
  if (!rpc) return null
  const repos = task.repos.map((repo) => `${repo.path}\n${repo.branch ?? ''}`).join('\n')
  return JSON.stringify([attempt, identity(rpc), task.id, repos, task.dependsOn])
}

export function startOptionsLoad(answer: StartOptionsAnswer | null, key: string | null): StartOptionsState {
  if (key === null) return { phase: 'idle', options: null, error: null }
  if (answer?.key !== key) return { phase: 'loading', options: null, error: null }
  if (answer.status === 'ready') return { phase: 'ready', options: answer.options, error: null }
  return { phase: 'failed', options: null, error: answer.error }
}

// Asks once per key. A settled answer, including a failure, stays put until the key changes;
// a retry advances the attempt in the key. An answer that arrives after cancellation is ignored.
export function requestStartOptions(
  key: string | null,
  answer: StartOptionsAnswer | null,
  load: () => Promise<readonly RepoStartOptions[]>,
  errorText: (failure: unknown) => string,
  receive: (answer: StartOptionsAnswer) => void
): () => void {
  if (key === null || answer?.key === key) return () => {}
  let current = true
  load().then(
    (options) => { if (current) receive({ key, status: 'ready', options }) },
    (failure: unknown) => { if (current) receive({ key, status: 'failed', error: errorText(failure) }) }
  )
  return () => { current = false }
}

export type TaskStartRow =
  | { kind: 'record'; repo: TaskRepo & { start: NonNullable<TaskRepo['start']> } }
  | { kind: 'picker'; repo: TaskRepo; option: RepoStartOptions; additional: boolean }
  | { kind: 'failed'; error: string }

// One row per project that has something to say: a recorded start, a picker once its options
// are current, or one failure row for the projects still waiting on those options. A recorded
// start or an existing branch needs no options, so a failed read does not add a failure row for
// them. Options for another request are never used as current options, even if passed in.
export function taskStartRows({ task, referable, options, error }: {
  task: Pick<Task, 'repos'>
  referable: boolean
  options: readonly RepoStartOptions[] | null
  error: string | null
}): TaskStartRow[] {
  const rows: TaskStartRow[] = []
  let pending = 0
  let pendingAt = -1
  task.repos.forEach((repo, index) => {
    const additional = referable && index > 0
    if (repo.start && !repo.reference) {
      rows.push({ kind: 'record', repo: { ...repo, start: repo.start } })
      return
    }
    if (repo.branch) return
    if (pendingAt === -1) pendingAt = rows.length
    pending += 1
    if (error !== null) return
    const option = options?.find((each) => each.path === repo.path)
    if (!option || (!option.git && !additional)) return
    rows.push({ kind: 'picker', repo, option, additional: additional && !repo.worktreePath })
  })
  if (error !== null && pending > 0) rows.splice(pendingAt, 0, { kind: 'failed', error })
  return rows
}
