// Modified for Curia; see MODIFICATIONS.md.
import type { Conversation, Environment, ModelProvider, Task } from '@antumi/protocol'
import { bootCacheKey, cacheScopeReady } from './backend-cache'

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

function storage(): Storage | null {
  try { return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null } catch { return null }
}

function readAt(key: string): BootCache {
  try {
    const raw = storage()?.getItem(key)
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

export function readBootCache(): BootCache {
  if (!cacheScopeReady()) return {}
  return readAt(bootCacheKey())
}

export function writeBootCache(cache: BootCache): void {
  if (!cacheScopeReady()) return
  try {
    const target = storage()
    if (target) {
      const key = bootCacheKey()
      const previous = readAt(key)
      // A scan still running leaves environment empty; a request popup never asks for providers.
      // Keep the earlier values rather than erasing them before the next launch.
      const environment = cache.environment ?? previous.environment
      const modelProviders = cache.modelProviders ?? previous.modelProviders
      const { conversations, tasks } = cache
      target.setItem(key, JSON.stringify({ conversations, tasks, environment, modelProviders }))
    }
  } catch { /* over quota or no storage: caching is an optional head start */ }
}
