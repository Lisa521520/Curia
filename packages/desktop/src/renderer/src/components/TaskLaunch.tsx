// Modified for Curia; see MODIFICATIONS.md.
import { useCallback, useEffect, useSyncExternalStore, useState } from 'react'
import { checkStartMode, type ChatCatalog, type ChatPermissionMode, type RpcParams, type Task, type TaskLaunchOptions } from '@antumi/protocol'
import { resolveModel, useProviderCatalog, type ResolvedModel } from '../agent-models'
import { loadConversation, updateTask, useCore, useTaskLaunchSupported } from '../core-store'
import { ProviderPicker } from './ProviderPicker'
import { ChatModelPicker } from './ChatPicker'
import { effortLabel, startModes, useAgentBackend } from './ChatOptionsBar'
import { taskLaunchProvider, type TaskProviderSelection } from '../task-launch-provider'

export type TaskLaunch = ResolvedModel & TaskProviderSelection & {
  providersSupported: boolean
  // undefined while core is asked, null when the agent lists none.
  catalog: ChatCatalog | null | undefined
  offered: readonly ChatPermissionMode[]
  // The task's own mode while it can take it, else planning.
  mode: ChatPermissionMode
  // Unfinished dependencies leave planning only.
  planOnly: boolean
}

type TaskUpdate = Omit<RpcParams<'tasks.update'>, 'id'>

// The task update a launch pick needs, or null when the task already keeps those values.
export function launchUpdate(task: Task, next: TaskLaunchOptions): TaskUpdate | null {
  const changed = ('permissionMode' in next && next.permissionMode !== task.launch.permissionMode)
    || ('model' in next && next.model !== task.launch.model)
    || ('effort' in next && next.effort !== task.launch.effort)
    || ('modelProvider' in next && next.modelProvider !== task.launch.modelProvider)
  return changed ? { launch: { ...task.launch, ...next } } : null
}

export type LaunchSaves = {
  pending(taskId: string): boolean
  // Resolves whether the save reached core; a failed save is already shown as the app's error.
  save(taskId: string, patch: TaskUpdate): Promise<boolean>
  subscribe(listener: () => void): () => void
}

// Launch picks are written to the task before a start reads them. While one is on its way the
// start is held, so a click cannot start in the launch the pick replaces.
export function createLaunchSaves(write: (taskId: string, patch: TaskUpdate) => Promise<boolean>): LaunchSaves {
  const counts = new Map<string, number>()
  const listeners = new Set<() => void>()
  const notify = () => { for (const listener of [...listeners]) listener() }
  const count = (taskId: string, delta: number) => {
    const next = (counts.get(taskId) ?? 0) + delta
    if (next > 0) counts.set(taskId, next)
    else counts.delete(taskId)
    notify()
  }
  return {
    pending: (taskId) => (counts.get(taskId) ?? 0) > 0,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    save: (taskId, patch) => {
      count(taskId, 1)
      const run = (() => {
        try { return write(taskId, patch) } catch { return Promise.resolve(false) }
      })()
      return run.catch(() => false).finally(() => count(taskId, -1))
    }
  }
}

export const taskLaunchSaves = createLaunchSaves(async (taskId, patch) => (await updateTask(taskId, patch)) !== null)

// A pick is saved before the start reads it; while it is in flight the start waits for it.
export function useLaunchSaves(task: Task): { saving: boolean; save: (next: TaskLaunchOptions) => Promise<boolean> } {
  const saving = useSyncExternalStore(taskLaunchSaves.subscribe, () => taskLaunchSaves.pending(task.id), () => taskLaunchSaves.pending(task.id))
  const save = useCallback((next: TaskLaunchOptions) => {
    const patch = launchUpdate(task, next)
    return patch ? taskLaunchSaves.save(task.id, patch) : Promise.resolve(true)
  }, [task])
  return { saving, save }
}

// How the task starts from its details: as its launch says, within what its agent and model offer
// now. null when not `enabled`, when core does not keep a launch, or when there is no agent to start.
export function useTaskLaunch(task: Task, dependencies: readonly Task[], enabled = true): TaskLaunch | null {
  const supported = useTaskLaunchSupported() && enabled
  const activeBackend = useAgentBackend(task.agent ?? null)
  const conversation = useCore((state) => task.conversationId ? state.conversations[task.conversationId] : undefined)
  const providers = useCore((state) => state.modelProviders)
  const providersSupported = useCore((state) => state.rpc?.features.includes('model-providers') ?? false)
  useEffect(() => { if (enabled && task.conversationId && !conversation) void loadConversation(task.conversationId) }, [enabled, task.conversationId, conversation])
  const route = taskLaunchProvider(task, conversation, providers)
  const catalog = useProviderCatalog(task.agent, route.providerId, supported && task.status === 'pending' && route.routeReady)
  if (!supported || !task.agent) return null
  const resolved = resolveModel(catalog, { model: task.launch.model ?? undefined, effort: task.launch.effort ?? undefined })
  const offered = startModes(task.agent, resolved.model, activeBackend)
  const wanted = task.launch.permissionMode ?? 'plan'
  // Auto depends on the model, so the task's mode stands until the catalog says otherwise.
  const takes = offered.includes(wanted) || catalog === undefined
  const mode = takes && !checkStartMode(dependencies, wanted) ? wanted : 'plan'
  return { ...resolved, ...route, providersSupported, catalog, offered, mode, planOnly: checkStartMode(dependencies, 'ask') !== null }
}

// What a start sends: the mode it shows, and the model and effort as the catalog takes them. Before
// the catalog is in, core uses the task's own.
export function launchOptions(launch: TaskLaunch): TaskLaunchOptions {
  return {
    permissionMode: launch.mode,
    ...(launch.catalog ? { model: launch.modelId ?? null, effort: launch.effort ?? null } : {}),
    ...(launch.providersSupported && !launch.providerFixed ? { modelProvider: launch.providerId } : {})
  }
}

export type LaunchStart = {
  // A launch pick for the task is still being saved, so a start would use what the pick replaces.
  saving: () => boolean
  confirmQuota: () => Promise<boolean>
  start: (options: TaskLaunchOptions) => Promise<boolean>
}

// A start from the details uses the launch the task keeps; a pick still being saved holds it.
export async function startTaskLaunch(task: Task, launch: TaskLaunch, control: LaunchStart): Promise<boolean> {
  if (control.saving() || !task.agent || !launch.routeReady || (!launch.providerFixed && launch.providerId && !launch.onProvider)) return false
  if (!await control.confirmQuota()) return false
  // A pick may have been made while the quota prompt was open.
  if (control.saving()) return false
  return control.start(launchOptions(launch))
}

// Whether one of the task's projects is no git repository, so a start that edits writes there itself;
// a reference project is only read.
export function useEditsInPlace(task: Task, enabled = true): boolean {
  const rpc = useCore((s) => s.rpc)
  const [inPlace, setInPlace] = useState(false)
  useEffect(() => {
    if (!enabled || !rpc?.features.includes('task-start')) return
    let current = true
    rpc.call('tasks.startOptions', { id: task.id }).then((repos) => {
      if (current) setInPlace(repos.some((repo) => !repo.git && !task.repos.find((each) => each.path === repo.path)?.reference))
    }, () => {})
    return () => { current = false }
  }, [enabled, rpc, task.id, task.repos])
  return inPlace
}

// The model and effort the task starts in, kept on the task as they are picked. The default model
// shows by name, so the button always says what will run.
export function TaskModelPicker({ task, launch }: { task: Task; launch: TaskLaunch }) {
  const { catalog, providerId, providerFixed, routeReady } = launch
  const { saving, save } = useLaunchSaves(task)
  if (!task.agent) return null
  const shown = launch.modelId ?? launch.defaultModel?.id ?? null
  return (
    <>
    <ProviderPicker agent={task.agent} value={providerId ?? null} disabled={providerFixed || !routeReady || saving} size="large" placement="below" onChange={(modelProvider) => {
      if (modelProvider !== (providerId ?? null)) void save({ modelProvider, model: null, effort: null })
    }} />
    {catalog?.models.length ? <ChatModelPicker
      models={catalog.models.map((each) => ({ value: each.id, label: each.label, description: each.description, efforts: each.efforts.map((one) => ({ value: one, label: effortLabel(one) })) }))}
      model={shown}
      effort={launch.effort ?? null}
      disabled={saving}
      align="start"
      placement="below"
      size="large"
      onModel={(model) => {
        if (model === shown) return
        const efforts = catalog.models.find((each) => each.id === model)?.efforts ?? []
        void save({ model, effort: launch.effort && efforts.includes(launch.effort) ? launch.effort : null })
      }}
      onEffort={(effort) => {
        if (effort !== (launch.effort ?? null)) void save({ model: shown, effort })
      }}
    /> : null}
    </>
  )
}
