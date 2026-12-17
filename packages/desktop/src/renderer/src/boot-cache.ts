// Modified for Curia; see MODIFICATIONS.md.
import type { Conversation, Environment, ModelProvider, Task } from '@antumi/protocol'

// The sidebar summaries of the last session, so the window is populated on its first frame while
// core starts and the authoritative lists arrive. Empty on a first launch or without storage.
export type BootCache = {
  conversations?: Record<string, Conversation>
  tasks?: Record<string, Task>
  // Readiness for the cached history list: without these the cached sessions would be filtered out
  // until the fresh environment arrives (it is asked for only after connecting).
  environment?: Environment
  modelProviders?: ModelProvider[]
}

const KEY = 'antumi.boot-cache.v1'

function storage(): Storage | null {
  try { return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null } catch { return null }
}

export function readBootCache(): BootCache {
  try {
    const raw = storage()?.getItem(KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as BootCache | null
    if (!parsed || typeof parsed !== 'object') return {}
    return {
      conversations: parsed.conversations && typeof parsed.conversations === 'object' ? parsed.conversations : undefined,
      tasks: parsed.tasks && typeof parsed.tasks === 'object' ? parsed.tasks : undefined,
      environment: parsed.environment && typeof parsed.environment === 'object' ? parsed.environment : undefined,
      modelProviders: Array.isArray(parsed.modelProviders) ? parsed.modelProviders : undefined
    }
  } catch {
    return {}
  }
}

export function writeBootCache(cache: BootCache): void {
  try {
    const target = storage()
    if (target) {
      const { conversations, tasks, environment, modelProviders } = cache
      target.setItem(KEY, JSON.stringify({ conversations, tasks, environment, modelProviders }))
    }
  } catch { /* over quota or no storage: caching is an optional head start */ }
}
