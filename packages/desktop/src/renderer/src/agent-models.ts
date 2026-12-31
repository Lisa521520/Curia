import { useEffect, useSyncExternalStore } from 'react'
import type { AgentKind, ChatCatalog, ChatModel, ModelProvider, RpcConnection } from '@antumi/protocol'
import { useCore } from './core-store'
import { catalogKey } from './model-provider-choice'

// A model and effort picked for an agent to start in; absent is its default.
export type ModelChoice = { model?: string; effort?: string }

// Catalogs are kept in one module cache per connection. The home draft, task dialogs and pickers ask
// for the same agent; sharing the answer keeps reopening a draft instant and stops the picker from
// falling back to a loading row after its first visit. A new core connection starts a clean cache.
const catalogs = new Map<string, ChatCatalog>()
// A failed or empty answer is shown as unavailable for now, never kept as the answer: the next
// prefetch (a later mount, a retry or an invalidation) asks core again, as core itself does.
const unavailable = new Set<string>()
// key -> the request allowed to write it, so a reply superseded by a retry or invalidation is dropped.
const pending = new Map<string, number>()
let owner: RpcConnection | null = null
let nextRequest = 0
let version = 0
// Bumped only when an invalidation makes mounted pickers ask again, not on every answer, so a
// failed answer stays visible for its retry instead of asking in a loop.
let invalidation = 0
const listeners = new Set<() => void>()

function markCatalog(stage: string): void {
  if (typeof window === 'undefined') return
  try {
    const w = window as unknown as { __boot?: [string, number][] }
    ;(w.__boot ??= []).push([`catalog:${stage}`, Math.round(performance.now())])
  } catch { /* outside the window */ }
}

function emit(): void {
  version++
  for (const listener of listeners) listener()
}
function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
function snapshot(): number { return version }

function switchOwner(rpc: RpcConnection | null): void {
  if (owner === rpc) return
  owner = rpc
  catalogs.clear()
  unavailable.clear()
  pending.clear()
}

// undefined while asking or before this connection has an answer; null when the last ask found no
// catalog, which stays retryable rather than remembered.
export function cachedChatCatalog(rpc: RpcConnection | null, key: string | null): ChatCatalog | null | undefined {
  if (!rpc || !key || owner !== rpc) return undefined
  const catalog = catalogs.get(key)
  if (catalog !== undefined) return catalog
  return unavailable.has(key) ? null : undefined
}

function requestChatCatalog(rpc: RpcConnection, key: string, agent: AgentKind, providerId: string | null | undefined, refresh: boolean): Promise<ChatCatalog | null> {
  const token = ++nextRequest
  pending.set(key, token)
  // A retry or refresh shows its own load instead of the answer or failure it replaces.
  catalogs.delete(key)
  unavailable.delete(key)
  markCatalog('start')
  emit()
  const params = { agent, ...(providerId ? { modelProvider: providerId } : {}), ...(refresh ? { refresh: true } : {}) }
  const accept = (catalog: ChatCatalog | null): ChatCatalog | null => {
    if (owner !== rpc || pending.get(key) !== token) return catalog
    pending.delete(key)
    if (catalog && catalog.models.length > 0) {
      catalogs.set(key, catalog)
      unavailable.delete(key)
      markCatalog('end')
    } else {
      // An empty catalog is no answer either: keep it retryable instead of pinning an empty picker.
      catalogs.delete(key)
      unavailable.add(key)
      markCatalog('failed')
    }
    emit()
    return catalog
  }
  return rpc.call('conversations.chatCatalog', params).then(accept, (error: unknown) => {
    if (owner === rpc && pending.get(key) === token) {
      pending.delete(key)
      catalogs.delete(key)
      unavailable.add(key)
      markCatalog('failed')
      emit()
    }
    throw error
  })
}

export function prefetchChatCatalog(rpc: RpcConnection | null, key: string | null, agent: AgentKind | null, providerId?: string | null): void {
  if (!rpc || !key || !agent) return
  if (owner !== rpc) { switchOwner(rpc); emit() }
  if (catalogs.has(key) || pending.has(key)) return
  void requestChatCatalog(rpc, key, agent, providerId, false).catch(() => {})
}

// Asks core for a fresh catalog (it may hold a stale or empty one), writes the answer into the
// shared cache and returns it. Rejects when the RPC fails, for a caller reporting its own check.
export function refreshChatCatalog(rpc: RpcConnection | null, key: string | null, agent: AgentKind | null, providerId?: string | null): Promise<ChatCatalog | null> {
  if (!rpc || !key || !agent) return Promise.resolve(null)
  if (owner !== rpc) { switchOwner(rpc); emit() }
  return requestChatCatalog(rpc, key, agent, providerId, true)
}

function matchesAgent(key: string, agent: AgentKind | undefined): boolean {
  return agent === undefined || key === agent || key.startsWith(`${agent}|`)
}

// Drops cached answers for one agent (its own route and its provider routes) or for every agent,
// and makes mounted pickers ask again. A request in flight is superseded so its late answer cannot
// restore what the CLI, account or proxy change just invalidated.
export function invalidateChatCatalog(agent?: AgentKind): void {
  for (const key of [...catalogs.keys()]) if (matchesAgent(key, agent)) catalogs.delete(key)
  for (const key of [...unavailable]) if (matchesAgent(key, agent)) unavailable.delete(key)
  for (const key of [...pending.keys()]) if (matchesAgent(key, agent)) pending.delete(key)
  invalidation++
  emit()
}

export function useChatCatalog(rpc: RpcConnection | null, key: string | null, agent: AgentKind | null, providerId?: string | null, enabled = true): ChatCatalog | null | undefined {
  useSyncExternalStore(subscribe, snapshot, () => 0)
  // Read on render after the store notified; an invalidation changes it and re-asks below.
  const epoch = invalidation
  useEffect(() => {
    if (enabled && rpc && key && agent) prefetchChatCatalog(rpc, key, agent, providerId)
  }, [enabled, rpc, key, agent, providerId, epoch])
  if (!key) return null
  if (!enabled) return undefined
  return cachedChatCatalog(rpc, key)
}

// The models an agent offers, or a model provider offers it, asked of core once each while the caller
// is shown: undefined while the answer is on its way, null when there is none.
export function useAgentCatalog(agent: AgentKind | null, enabled: boolean, provider: ModelProvider | null = null, selected?: string | null): ChatCatalog | null | undefined {
  const rpc = useCore((s) => s.rpc)
  const providerId = selected === undefined ? provider?.id : selected
  const key = agent ? selected && !provider ? `${agent}|${selected}` : catalogKey(agent, provider) : null
  return useChatCatalog(rpc, key, agent, providerId, enabled)
}

export function useProviderCatalog(agent: AgentKind | null, selected: string | null | undefined, enabled = true) {
  const provider = useCore((state) => state.modelProviders.find((each) => each.id === selected) ?? null)
  return useAgentCatalog(agent, enabled, provider, selected ?? null)
}

export type ResolvedModel = {
  defaultModel: ChatModel | undefined
  // The model it will run: the one picked, else the default.
  model: ChatModel | undefined
  // The one picked, when the catalog lists it; undefined is the default.
  modelId: string | undefined
  efforts: readonly string[]
  effort: string | undefined
}

// A choice as the catalog can take it: a model it lists, an effort that model takes.
export function resolveModel(catalog: ChatCatalog | null | undefined, choice: ModelChoice): ResolvedModel {
  const defaultModel = catalog?.models.find((each) => each.isDefault)
  const picked = catalog?.models.find((each) => each.id === choice.model)
  const model = picked ?? defaultModel
  const efforts = model?.efforts ?? []
  return {
    defaultModel,
    model,
    modelId: picked?.id,
    efforts,
    effort: choice.effort && efforts.includes(choice.effort) ? choice.effort : undefined
  }
}
