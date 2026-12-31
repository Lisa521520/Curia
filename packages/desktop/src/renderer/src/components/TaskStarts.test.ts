// Modified for Curia; see MODIFICATIONS.md.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { Task, type RepoStartOptions, type RpcConnection, type TaskRepo } from '@antumi/protocol'
import { useCore } from '../core-store'
import { setLocale, t } from '../i18n'
import { loadErrorText } from './BranchStatus'
import { TaskStarts, TaskStartsView } from './TaskStarts'
import { requestStartOptions, startOptionsKey, startOptionsLoad, taskStartRows, type StartOptionsAnswer, type StartOptionsState } from './task-start-options'

vi.hoisted(() => {
  const matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('window', { antumi: undefined, matchMedia, addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('matchMedia', matchMedia)
  vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel' })
})

// Read the store's current state during render, as the app does in the browser; without this the
// server snapshot React asks for is the empty initial state.
vi.mock('zustand', async (importOriginal) => {
  const zustand = await importOriginal<typeof import('zustand')>()
  return { ...zustand, create: <T>() => (initializer: StateCreator<T>) => {
    const store = zustand.create(initializer)
    return Object.assign((selector: (state: T) => unknown) => selector(store.getState()), store)
  } }
})

const option = (overrides: Partial<RepoStartOptions> = {}): RepoStartOptions => ({
  path: '/code/app',
  git: true,
  current: 'feature/login',
  fallback: 'refs/remotes/origin/main',
  stacked: false,
  refs: ['refs/heads/main', 'refs/remotes/origin/main'],
  ...overrides
})
const repo = (patch: Partial<TaskRepo> = {}): TaskRepo => ({
  path: '/code/app', worktreePath: null, branch: null, startRef: null, start: null, ...patch
})
const task = (repos: readonly TaskRepo[], patch: Partial<Task> = {}): Task => Task.parse({
  id: 'task-1', title: '登录接口', details: '', status: 'pending', repos, dependsOn: [], agent: null, createdAt: 0, updatedAt: 0, ...patch
})
const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

const fakeRpc = (features: readonly string[] = ['task-start']) => {
  const call = vi.fn(async (_method: string, _params: unknown): Promise<readonly RepoStartOptions[]> => [])
  return { features, call, close() {}, closed: new Promise<void>(() => {}) }
}
type FakeRpc = ReturnType<typeof fakeRpc>
const loadOptions = (rpc: FakeRpc, id: string) => rpc.call('tasks.startOptions', { id })
const renderView = (subject: Task, state: StartOptionsState, extras: { supported?: boolean; referable?: boolean; onRetry?: () => void } = {}) =>
  renderToStaticMarkup(createElement(TaskStartsView, {
    task: subject,
    supported: extras.supported ?? true,
    referable: extras.referable ?? false,
    state,
    onRetry: extras.onRetry ?? (() => {})
  }))

beforeEach(() => {
  setLocale('zh-CN')
  useCore.setState({ ...useCore.getInitialState(), rpc: null, tasks: {}, startingTasks: [] }, true)
})

describe('start options loading', () => {
  it('shows a failed start-options read in the row with a retry, then the retried read brings back the picker', async () => {
    const subject = task([repo()])
    const rpc = fakeRpc()
    let answer: StartOptionsAnswer | null = null
    let attempt = 0
    const key = () => startOptionsKey(rpc, subject, attempt) ?? ''
    const request = () => requestStartOptions(key(), answer, () => loadOptions(rpc, subject.id), loadErrorText, (next) => { answer = next })

    // Before the first answer the row stays as it was: no row for a pending project, no placeholder.
    expect(renderView(subject, startOptionsLoad(answer, key()))).toBe('')
    rpc.call.mockRejectedValueOnce(new Error('core unavailable'))
    request()
    await tick()
    expect(rpc.call).toHaveBeenCalledTimes(1)
    expect(rpc.call).toHaveBeenLastCalledWith('tasks.startOptions', { id: subject.id })

    const failed = startOptionsLoad(answer, key())
    expect(failed).toEqual({ phase: 'failed', options: null, error: 'core unavailable' })
    const failedHtml = renderView(subject, failed)
    expect(failedHtml).toContain(`<dt>${t('TaskStarts.startingPoint')}</dt>`)
    expect(failedHtml).toContain('class="task-starts"')
    expect(failedHtml).toContain('role="alert"')
    expect(failedHtml).toContain('core unavailable')
    expect(failedHtml).toContain(t('Common.retry'))
    expect(failedHtml).not.toContain('task-start-button')

    // A failure is settled: it is not retried by itself, only when the retry changes the key.
    request()
    await tick()
    expect(rpc.call).toHaveBeenCalledTimes(1)

    attempt += 1
    expect(startOptionsLoad(answer, key())).toEqual({ phase: 'loading', options: null, error: null })
    rpc.call.mockResolvedValueOnce([option()])
    request()
    await tick()
    expect(rpc.call).toHaveBeenCalledTimes(2)
    const ready = startOptionsLoad(answer, key())
    expect(ready).toEqual({ phase: 'ready', options: [option()], error: null })
    const readyHtml = renderView(subject, ready)
    expect(readyHtml).toContain('class="chip task-start-button"')
    expect(readyHtml).toContain('origin/main')
    expect(readyHtml).not.toContain('role="alert"')
    expect(readyHtml).not.toContain(t('Common.retry'))
  })

  it('keeps an empty error readable with the existing localized fallback', async () => {
    const subject = task([repo()])
    const rpc = fakeRpc()
    let answer: StartOptionsAnswer | null = null
    const key = startOptionsKey(rpc, subject) ?? ''
    rpc.call.mockRejectedValueOnce(new Error(''))
    requestStartOptions(key, answer, () => loadOptions(rpc, subject.id), loadErrorText, (next) => { answer = next })
    await tick()
    const failed = startOptionsLoad(answer, key)
    expect(failed).toEqual({ phase: 'failed', options: null, error: t('labels.gitOperationFailed') })
    expect(renderView(subject, failed)).toContain(t('labels.gitOperationFailed'))
  })

  it('treats options from an earlier key as stale, and a failed refresh never shows them as current', async () => {
    const rpc = fakeRpc()
    const first = task([repo()])
    const second = task([repo()], { dependsOn: ['dep-1'] })
    const firstKey = startOptionsKey(rpc, first) ?? ''
    const nextKey = startOptionsKey(rpc, second) ?? ''
    expect(nextKey).not.toBe(firstKey)
    let answer: StartOptionsAnswer | null = { key: firstKey, status: 'ready', options: [option({ current: 'old-branch', fallback: 'refs/remotes/origin/old' })] }
    expect(renderView(first, startOptionsLoad(answer, firstKey))).toContain('origin/old')

    // Changing a dependency changes the key: the old options are no longer current.
    const stale = startOptionsLoad(answer, nextKey)
    expect(stale).toEqual({ phase: 'loading', options: null, error: null })
    expect(renderView(second, stale)).toBe('')

    rpc.call.mockRejectedValueOnce(new Error('git unavailable'))
    requestStartOptions(nextKey, answer, () => loadOptions(rpc, second.id), loadErrorText, (next) => { answer = next })
    await tick()
    const failed = startOptionsLoad(answer, nextKey)
    expect(failed).toEqual({ phase: 'failed', options: null, error: 'git unavailable' })
    const failedHtml = renderView(second, failed)
    expect(failedHtml).toContain('role="alert"')
    expect(failedHtml).toContain('git unavailable')
    expect(failedHtml).toContain(t('Common.retry'))
    expect(failedHtml).not.toContain('origin/old')
    expect(failedHtml).not.toContain('task-start-button')

    // A successful retry replaces the options; the old branch is gone for good.
    const retryKey = startOptionsKey(rpc, second, 1) ?? ''
    rpc.call.mockResolvedValueOnce([option({ current: 'new-branch', fallback: 'refs/remotes/origin/new' })])
    requestStartOptions(retryKey, answer, () => loadOptions(rpc, second.id), loadErrorText, (next) => { answer = next })
    await tick()
    const refreshed = startOptionsLoad(answer, retryKey)
    expect(refreshed).toEqual({ phase: 'ready', options: [option({ current: 'new-branch', fallback: 'refs/remotes/origin/new' })], error: null })
    const refreshedHtml = renderView(second, refreshed)
    expect(refreshedHtml).toContain('origin/new')
    expect(refreshedHtml).not.toContain('origin/old')
  })

  it('ignores an answer that arrives after the key changed or the request was cancelled', async () => {
    const rpc = fakeRpc()
    const subject = task([repo()])
    const answer: { current: StartOptionsAnswer | null } = { current: null }
    let releaseOld: (options: readonly RepoStartOptions[]) => void = () => {}
    const oldKey = startOptionsKey(rpc, subject, 0) ?? ''
    const newKey = startOptionsKey(rpc, subject, 1) ?? ''
    expect(newKey).not.toBe(oldKey)

    const cancelOld = requestStartOptions(oldKey, answer.current, () => new Promise((resolve) => { releaseOld = resolve }), loadErrorText, (next) => { answer.current = next })
    rpc.call.mockResolvedValueOnce([option({ fallback: 'refs/remotes/origin/new' })])
    requestStartOptions(newKey, answer.current, () => loadOptions(rpc, subject.id), loadErrorText, (next) => { answer.current = next })
    await tick()
    // A superseded response arriving late must not overwrite the newer answer.
    cancelOld()
    releaseOld([option({ fallback: 'refs/remotes/origin/old' })])
    await tick()
    expect(answer.current?.key).toBe(newKey)
    expect(startOptionsLoad(answer.current, newKey)).toMatchObject({ phase: 'ready', options: [option({ fallback: 'refs/remotes/origin/new' })] })
    expect(startOptionsLoad(answer.current, oldKey)).toEqual({ phase: 'loading', options: null, error: null })
  })

  it('re-reads when the connection changes and ignores a settled answer for the old connection', async () => {
    const subject = task([repo()])
    const first = fakeRpc()
    const reconnected = fakeRpc()
    const firstKey = startOptionsKey(first, subject) ?? ''
    const nextKey = startOptionsKey(reconnected, subject) ?? ''
    expect(nextKey).not.toBe(firstKey)
    let answer: StartOptionsAnswer | null = { key: firstKey, status: 'ready', options: [option({ fallback: 'refs/remotes/origin/old' })] }
    expect(startOptionsLoad(answer, nextKey)).toEqual({ phase: 'loading', options: null, error: null })

    reconnected.call.mockResolvedValueOnce([option({ fallback: 'refs/remotes/origin/new' })])
    requestStartOptions(nextKey, answer, () => loadOptions(reconnected, subject.id), loadErrorText, (next) => { answer = next })
    await tick()
    expect(startOptionsLoad(answer, nextKey)).toMatchObject({ phase: 'ready', options: [option({ fallback: 'refs/remotes/origin/new' })] })
    expect(startOptionsLoad(answer, firstKey)).toEqual({ phase: 'loading', options: null, error: null })
  })
})

describe('starting-point rows', () => {
  it('shows one error row for projects still waiting on options, beside recorded starts', () => {
    const recorded = { ref: 'origin/main', commit: '0123456789abcdef', note: null, at: 1 }
    const mixed = task([
      repo({ path: '/code/app', start: recorded }),
      repo({ path: '/code/lib' }),
      repo({ path: '/code/docs', branch: 'antumi/docs' })
    ])
    expect(taskStartRows({ task: mixed, referable: false, options: null, error: 'git unavailable' }).map((row) => row.kind)).toEqual(['record', 'failed'])
    // Stale options passed alongside a failure never become current pickers.
    expect(taskStartRows({ task: mixed, referable: false, options: [option({ path: '/code/lib' })], error: 'git unavailable' }).map((row) => row.kind)).toEqual(['record', 'failed'])

    const html = renderView(mixed, { phase: 'failed', options: null, error: 'git unavailable' })
    expect(html).toContain('0123456')
    expect(html).toContain('role="alert"')
    expect(html).toContain(t('Common.retry'))
    expect(html).not.toContain('task-start-button')
  })

  it('shows no failure row when every project has a recorded start or an existing branch', () => {
    const recorded = { ref: 'origin/main', commit: '0123456789abcdef', note: null, at: 1 }
    const started = task([repo({ path: '/code/app', start: recorded })])
    expect(taskStartRows({ task: started, referable: false, options: null, error: 'git unavailable' }).map((row) => row.kind)).toEqual(['record'])
    const html = renderView(started, { phase: 'failed', options: null, error: 'git unavailable' })
    expect(html).toContain('0123456')
    expect(html).not.toContain('role="alert"')
    expect(html).not.toContain(t('Common.retry'))

    const branched = task([repo({ branch: 'antumi/task-1' })])
    expect(taskStartRows({ task: branched, referable: false, options: null, error: 'git unavailable' })).toEqual([])
    expect(renderView(branched, { phase: 'failed', options: null, error: 'git unavailable' })).toBe('')
  })

  it('keeps the recorded row and shows no placeholder row while options load', () => {
    const recorded = { ref: 'origin/main', commit: '0123456789abcdef', note: null, at: 1 }
    const started = task([repo({ start: recorded })])
    const rows = taskStartRows({ task: started, referable: false, options: null, error: null })
    expect(rows.map((row) => row.kind)).toEqual(['record'])
    const html = renderView(started, { phase: 'loading', options: null, error: null })
    expect(html).toContain('origin/main')
    expect(html).not.toContain('role="alert"')
    expect(html).not.toContain('task-start-button')
  })

  it('keeps a reference-only project and a reference-capable additional project as before', () => {
    const rpc = fakeRpc()
    const refs = task([repo({ path: '/code/app' }), repo({ path: '/docs', reference: true })])
    const refsKey = startOptionsKey(rpc, refs) ?? ''
    const refsReady = startOptionsLoad({
      key: refsKey,
      status: 'ready',
      options: [option({ path: '/code/app' }), option({ path: '/docs', git: false, current: null, fallback: null, refs: [] })]
    }, refsKey)
    const refsHtml = renderView(refs, refsReady, { referable: true })
    expect(refsHtml).toContain(t('TaskStarts.reference'))
    expect(refsHtml).toMatch(/<button[^>]*class="chip task-start-button"[^>]*disabled/)

    const additional = task([repo({ path: '/code/app' }), repo({ path: '/docs' })])
    const additionalKey = startOptionsKey(rpc, additional) ?? ''
    const additionalReady = startOptionsLoad({
      key: additionalKey,
      status: 'ready',
      options: [option({ path: '/code/app' }), option({ path: '/docs', git: false, current: null, fallback: null, refs: [] })]
    }, additionalKey)
    const additionalHtml = renderView(additional, additionalReady, { referable: true })
    expect(additionalHtml).toContain(t('TaskStarts.needsReference'))
    expect(additionalHtml).toContain('data-kind="default"')
    expect(additionalHtml).toContain('>origin/main<')
  })

  it('offers no picker for a non-git additional project on a core without references', () => {
    const rpc = fakeRpc()
    const subject = task([repo({ path: '/code/app' }), repo({ path: '/docs' })])
    const key = startOptionsKey(rpc, subject) ?? ''
    const ready = startOptionsLoad({
      key,
      status: 'ready',
      options: [option({ path: '/code/app' }), option({ path: '/docs', git: false, current: null, fallback: null, refs: [] })]
    }, key)
    const html = renderView(subject, ready, { referable: false })
    expect(html).toContain('data-kind="default"')
    expect(html).toContain('>origin/main<')
    expect(html).not.toContain(t('TaskStarts.needsReference'))
    expect(html).not.toContain(`>${t('TaskStarts.reference')}<`)
    expect(html).not.toContain('title="/docs"')
    expect(html.match(/class="chip task-start-button"/g)).toHaveLength(1)
  })
})

describe('the TaskStarts component', () => {
  it('stays hidden when core cannot start tasks', () => {
    useCore.setState({ ...useCore.getInitialState(), rpc: fakeRpc([]) as unknown as RpcConnection, tasks: {}, startingTasks: [] }, true)
    expect(renderToStaticMarkup(createElement(TaskStarts, { task: task([repo()]) }))).toBe('')
  })

  it('keeps the existing loading appearance: no row for a pending project, recorded starts while loading', () => {
    useCore.setState({ ...useCore.getInitialState(), rpc: fakeRpc() as unknown as RpcConnection, tasks: {}, startingTasks: [] }, true)
    expect(renderToStaticMarkup(createElement(TaskStarts, { task: task([repo()]) }))).toBe('')

    const recorded = { ref: 'origin/main', commit: '0123456789abcdef', note: null, at: 1 }
    const html = renderToStaticMarkup(createElement(TaskStarts, { task: task([repo({ start: recorded })]) }))
    expect(html).toContain(`<dt>${t('TaskStarts.startingPoint')}</dt>`)
    expect(html).toContain('origin/main')
    expect(html).toContain('0123456')
    expect(html).not.toContain('role="alert"')
    expect(html).not.toContain('task-start-button')
  })
})
