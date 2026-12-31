// Modified for Curia; see MODIFICATIONS.md.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { createRpcClient, RpcRequest, rpcSchemas, Task, type RpcConnection, type TaskLaunchOptions } from '@antumi/protocol'
import { useCore } from '../core-store'
import { setLocale, t } from '../i18n'
import { DEFAULT_PREFERENCES, usePreferences } from '../preferences'
import { TaskSteps } from './TaskActions'
import { createLaunchSaves, launchOptions, launchUpdate, startTaskLaunch, taskLaunchSaves, type TaskLaunch } from './TaskLaunch'

vi.hoisted(() => {
  const matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  const values = new Map<string, string>()
  const localStorage = {
    get length() { return values.size },
    key: (index: number) => [...values.keys()][index] ?? null,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, String(value)) },
    removeItem: (key: string) => { values.delete(key) },
    clear: () => { values.clear() }
  }
  vi.stubGlobal('window', { antumi: undefined, matchMedia, localStorage, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true })
  vi.stubGlobal('localStorage', localStorage)
  vi.stubGlobal('matchMedia', matchMedia)
  vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel', languages: ['en-US'] })
})

// Read the live store instead of Zustand's fixed SSR hydration snapshot.
vi.mock('zustand', async (load) => {
  const zustand = await load<typeof import('zustand')>()
  return { ...zustand, create: <T>() => (initializer: StateCreator<T>) => {
    const store = zustand.create(initializer)
    return Object.assign((selector: (state: T) => unknown) => selector(store.getState()), store)
  } }
})

vi.mock('../appearance', () => ({ isDarkTheme: () => false, onThemeChange: () => () => {} }))

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const FEATURES = ['environment', 'task-launch', 'task-launch-options', 'chat-options', 'model-providers', 'squads']

const task = (overrides: Partial<Task> = {}): Task => Task.parse({
  id: uuid(10), title: '启动任务', details: '', status: 'pending',
  repos: [{ path: '/repo', worktreePath: null, branch: null }], dependsOn: [], agent: null, createdAt: 1, updatedAt: 2, ...overrides
})
const setTask = (overrides: Partial<Task> = {}): Task => {
  const value = task(overrides)
  useCore.setState({ tasks: { [value.id]: value } })
  return value
}

const rpcWith = (features: readonly string[]): RpcConnection => ({ ...createRpcClient(() => {}), features, close() {}, closed: new Promise<void>(() => {}) })

// A connection whose answers the test controls, without a socket.
function rpcAnswering(features: readonly string[], answer: (request: { id: number; method: string; params?: unknown }) => Promise<unknown> | unknown): RpcConnection {
  let receive: (frame: string) => void = () => {}
  const client = createRpcClient((raw) => {
    const request = RpcRequest.parse(JSON.parse(raw))
    void Promise.resolve().then(() => answer(request)).then(
      (result) => receive(JSON.stringify({ jsonrpc: '2.0', id: request.id, result })),
      (error: unknown) => receive(JSON.stringify({ jsonrpc: '2.0', id: request.id, error: { code: -32000, message: error instanceof Error ? error.message : String(error) } }))
    )
  })
  receive = client.receive
  return { ...client, features, close() {}, closed: new Promise<void>(() => {}) }
}

function gate() {
  let release!: () => void
  const promise = new Promise<void>((resolve) => { release = resolve })
  return { promise, release }
}

const launchOf = (overrides: Partial<TaskLaunch> = {}): TaskLaunch => ({
  defaultModel: undefined,
  model: undefined,
  modelId: undefined,
  efforts: [],
  effort: undefined,
  providerId: null,
  providerFixed: false,
  routeReady: true,
  onProvider: false,
  providersSupported: true,
  catalog: { models: [] },
  offered: ['plan', 'ask'],
  mode: 'ask',
  planOnly: false,
  ...overrides
})

const labelledButton = (html: string, label: string) => new RegExp(`<button[^>]*aria-label="${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>`).exec(html)?.[0] ?? ''

beforeEach(() => {
  setLocale('zh-CN')
  usePreferences.setState(DEFAULT_PREFERENCES, true)
  useCore.setState({ ...useCore.getInitialState(), connection: 'connected', rpc: rpcWith([]), environment: null, environmentError: null }, true)
})

describe('launch picks saving', () => {
  it('sends only the updates a pick changes', () => {
    const value = task({ agent: 'claude', launch: { permissionMode: 'ask', model: 'm1', effort: 'high', modelProvider: 'p1' } })
    expect(launchUpdate(value, { permissionMode: 'ask' })).toBeNull()
    expect(launchUpdate(value, { model: 'm1' })).toBeNull()
    expect(launchUpdate(value, { effort: 'high' })).toBeNull()
    expect(launchUpdate(value, { modelProvider: 'p1' })).toBeNull()
    expect(launchUpdate(value, { permissionMode: 'plan' })).toEqual({ launch: { permissionMode: 'plan', model: 'm1', effort: 'high', modelProvider: 'p1' } })
    expect(launchUpdate(value, { model: 'm2', effort: null })).toEqual({ launch: { permissionMode: 'ask', model: 'm2', effort: null, modelProvider: 'p1' } })
  })

  it('tracks a save until it settles and turns a failure into false', async () => {
    const hold = gate()
    const writes: unknown[] = []
    const saves = createLaunchSaves(async (taskId, patch) => {
      writes.push({ taskId, patch })
      await hold.promise
      return false
    })
    const seen: boolean[] = []
    const unsubscribe = saves.subscribe(() => seen.push(saves.pending('t1')))
    const run = saves.save('t1', { launch: { permissionMode: 'plan' } })
    expect(saves.pending('t1')).toBe(true)
    expect(writes).toEqual([{ taskId: 't1', patch: { launch: { permissionMode: 'plan' } } }])
    hold.release()
    await expect(run).resolves.toBe(false)
    expect(saves.pending('t1')).toBe(false)
    expect(seen).toEqual([true, false])
    unsubscribe()

    const throwing = createLaunchSaves(async () => { throw new Error('offline') })
    await expect(throwing.save('t2', { launch: {} })).resolves.toBe(false)
    expect(throwing.pending('t2')).toBe(false)
  })

  it('holds a start while a pick is saving, then starts with what the pick saved', async () => {
    const value = setTask({ agent: 'claude', launch: { permissionMode: 'ask' } })
    const hold = gate()
    const saves = createLaunchSaves(async (_taskId, patch) => {
      await hold.promise
      return patch.launch?.permissionMode === 'plan'
    })
    const saved = saves.save(value.id, { launch: { ...value.launch, permissionMode: 'plan', model: 'm2', effort: 'high' } })
    expect(saves.pending(value.id)).toBe(true)
    const starts: TaskLaunchOptions[] = []
    const control = {
      saving: () => saves.pending(value.id),
      confirmQuota: async () => true,
      start: async (options: TaskLaunchOptions) => { starts.push(options); return true }
    }
    await expect(startTaskLaunch(value, launchOf({ mode: 'ask' }), control)).resolves.toBe(false)
    expect(starts).toEqual([])

    hold.release()
    await expect(saved).resolves.toBe(true)
    expect(saves.pending(value.id)).toBe(false)
    const savedTask = { ...value, launch: { permissionMode: 'plan' as const, model: 'm2', effort: 'high' } }
    await expect(startTaskLaunch(savedTask, launchOf({ mode: 'plan', modelId: 'm2', effort: 'high' }), control)).resolves.toBe(true)
    expect(starts).toEqual([{ permissionMode: 'plan', model: 'm2', effort: 'high', modelProvider: null }])
    expect(launchOptions(launchOf({ mode: 'plan', modelId: 'm2', effort: 'high' }))).toEqual({ permissionMode: 'plan', model: 'm2', effort: 'high', modelProvider: null })
  })

  it('does not start when a pick begins while the quota prompt is open', async () => {
    const value = setTask({ agent: 'claude', launch: { permissionMode: 'ask' } })
    let answer!: (allowed: boolean) => void
    const quota = new Promise<boolean>((resolve) => { answer = resolve })
    let saving = false
    const starts: TaskLaunchOptions[] = []
    const run = startTaskLaunch(value, launchOf({ mode: 'ask' }), {
      saving: () => saving,
      confirmQuota: () => {
        saving = true
        return quota
      },
      start: async (options) => { starts.push(options); return true }
    })
    answer(true)
    await expect(run).resolves.toBe(false)
    expect(starts).toEqual([])
  })

  it('reports a failed save and does not start', async () => {
    const value = setTask({ agent: 'claude', launch: { permissionMode: 'ask' } })
    const starts: unknown[] = []
    useCore.setState({
      connection: 'connected',
      rpc: rpcAnswering(FEATURES, (request) => {
        if (request.method === 'tasks.update') throw new Error('save failed')
        if (request.method === 'tasks.start') { starts.push(request.params); return value }
        throw new Error(`unexpected ${request.method}`)
      }),
      environment: null,
      environmentError: null
    })
    const run = taskLaunchSaves.save(value.id, { launch: { ...value.launch, permissionMode: 'plan' } })
    expect(taskLaunchSaves.pending(value.id)).toBe(true)
    const attempted = await startTaskLaunch(value, launchOf({ mode: 'ask' }), {
      saving: () => taskLaunchSaves.pending(value.id),
      confirmQuota: async () => true,
      start: async () => { starts.push('start'); return true }
    })
    expect(attempted).toBe(false)
    await expect(run).resolves.toBe(false)
    expect(taskLaunchSaves.pending(value.id)).toBe(false)
    expect(useCore.getState().error).not.toBeNull()
    expect(starts).toEqual([])
  })
})

describe('start from details while a pick is saving', () => {
  it('disables the start and the mode menu until the pick is saved, then starts with it', async () => {
    const value = setTask({ agent: 'claude', launch: { permissionMode: 'ask' } })
    const hold = gate()
    const updates: unknown[] = []
    const serverTask = { ...value, launch: { permissionMode: 'plan' as const } }
    useCore.setState({
      connection: 'connected',
      rpc: rpcAnswering(FEATURES, async (request) => {
        if (request.method === 'tasks.update') {
          updates.push(rpcSchemas['tasks.update'].params.parse(request.params))
          await hold.promise
          return serverTask
        }
        throw new Error(`unexpected ${request.method}`)
      }),
      environment: null,
      environmentError: null
    })
    const saving = taskLaunchSaves.save(value.id, { launch: { ...value.launch, permissionMode: 'plan' } })
    expect(taskLaunchSaves.pending(value.id)).toBe(true)
    const pendingHtml = renderToStaticMarkup(createElement(TaskSteps, { task: value, labelled: true }))
    const held = labelledButton(pendingHtml, t('TaskActions.executeDirectly'))
    expect(held).toContain('aria-disabled="true"')
    expect(held).toContain(t('Common.saving'))
    expect(labelledButton(pendingHtml, t('TaskActions.chooseHowToStart'))).toContain('disabled=""')

    // Core's changed notification lands before the update answer, as the client's store sees it.
    useCore.setState({ tasks: { [value.id]: serverTask } })
    hold.release()
    await expect(saving).resolves.toBe(true)
    expect(taskLaunchSaves.pending(value.id)).toBe(false)
    expect(updates).toEqual([{ id: value.id, launch: { ...value.launch, permissionMode: 'plan' } }])
    const savedHtml = renderToStaticMarkup(createElement(TaskSteps, { task: serverTask, labelled: true }))
    expect(labelledButton(savedHtml, t('SquadLaunchDialog.startPlanning'))).not.toContain('aria-disabled="true"')
    expect(labelledButton(savedHtml, t('TaskActions.chooseHowToStart'))).not.toContain('disabled=""')
  })
})
