import { useEffect, useSyncExternalStore } from 'react'
import type { AgentKind, ChatCatalog, ChatModel, ModelProvider, RpcConnection } from '@antumi/protocol'
import { useCore } from './core-store'
import { catalogKey } from './model-provider-choice'

// A model and effort picked for an agent to start in; absent is its default.
export type ModelChoice = { model?: string; effort?: string }

// Catalogs are kept in one module cache per connection. The home draft, task dialogs and pickers ask
// for the same agent; sharing the answer keeps reopening a draft instant and stops the picker from
// falling back to a loading row after its first visit. A new core connection starts a clean cache.
const catalogs = new Map<string, ChatCatalog | null>()
const pending = new Set<string>()
let owner: RpcConnection | null = null
let version = 0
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
  pending.clear()
}

// undefined while asking or before this connection has an answer; null when core has no catalog.
export function cachedChatCatalog(rpc: RpcConnection | null, key: string | null): ChatCatalog | null | undefined {
  if (!rpc || !key || owner !== rpc) return undefined
  return catalogs.has(key) ? catalogs.get(key) : undefined
}

export function prefetchChatCatalog(rpc: RpcConnection | null, key: string | null, agent: AgentKind | null, providerId?: string | null): void {
  if (!rpc || !key || !agent) return
  if (owner !== rpc) { switchOwner(rpc); emit() }
  if (catalogs.has(key) || pending.has(key)) return
  pending.add(key)
  markCatalog('start')
  rpc.call('conversations.chatCatalog', { agent, ...(providerId ? { modelProvider: providerId } : {}) }).then(
    (catalog) => {
      if (owner !== rpc) return
      pending.delete(key)
      catalogs.set(key, catalog)
      markCatalog('end')
      emit()
    },
    () => {
      if (owner !== rpc) return
      pending.delete(key)
      catalogs.set(key, null)
      markCatalog('failed')
      emit()
    }
  )
}

export function useChatCatalog(rpc: RpcConnection | null, key: string | null, agent: AgentKind | null, providerId?: string | null, enabled = true): ChatCatalog | null | undefined {
  useSyncExternalStore(subscribe, snapshot, () => 0)
  useEffect(() => {
    if (enabled && rpc && key && agent) prefetchChatCatalog(rpc, key, agent, providerId)
  }, [enabled, rpc, key, agent, providerId])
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
