// Modified for Curia; see MODIFICATIONS.md.
import type { BackendLocation, BackendLocationState } from '../../shared/backend-location'

// The sidebar summaries and history kept on disk belong to one backend: this machine, a WSL
// distro or an SSH host. A window's caches wait for main to say which backend actually runs (a
// chosen one that failed runs here instead), so a write or a failed start never crosses backends.
const SCOPE_KEY = 'antumi.backend-cache-scope.v1'
const PENDING_KEY = 'antumi.backend-cache-next.v1'
const DEFAULT_SCOPE = 'local'
const BOOT_PREFIX = 'antumi.boot-cache.v2:'
const SESSIONS_PREFIX = 'antumi.external-sessions.v2:'

type Listener = (scope: string) => void
const listeners = new Set<Listener>()
let current: string | null = null
// False until the window has heard from main which backend actually runs. A scope hint from the
// last launch is not enough: a remote backend that failed then can run on the next one, and its
// window must not paint or fill this machine's caches before it knows.
let resolved = false

function storage(): Storage | null {
  try { return typeof localStorage !== 'undefined' ? localStorage : null } catch { return null }
}

function locationBridge(): boolean {
  return typeof window !== 'undefined' && typeof window.antumi?.backendLocation === 'function'
}

// Whether cached summaries may be read or written under the active scope. Outside Electron (and
// with a main too old to say where the backend runs), the scope hints from storage are all there is.
export function cacheScopeReady(): boolean {
  return resolved || !locationBridge()
}

export function cacheScopeOfLocation(location: BackendLocation): string {
  if (location.kind === 'wsl') return `wsl:${location.distro}`
  if (location.kind === 'ssh') return `ssh:${location.host}`
  return DEFAULT_SCOPE
}

// What this window talks to: a chosen WSL or SSH backend that would not start runs here instead.
export function cacheScopeOfRunning(state: Pick<BackendLocationState, 'chosen' | 'running'>): string {
  if (state.running === 'wsl' && state.chosen.kind === 'wsl') return `wsl:${state.chosen.distro}`
  if (state.running === 'ssh' && state.chosen.kind === 'ssh') return `ssh:${state.chosen.host}`
  return DEFAULT_SCOPE
}

// The scope this window's caches use: the running backend once main has said, else the last hint.
export function activeCacheScope(): string {
  if (current !== null) return current
  let scope = DEFAULT_SCOPE
  try {
    const target = storage()
    scope = target?.getItem(PENDING_KEY) ?? target?.getItem(SCOPE_KEY) ?? DEFAULT_SCOPE
  } catch {
    // No storage: keep the default scope.
  }
  current = scope
  return scope
}

export function bootCacheKey(scope: string = activeCacheScope()): string {
  return `${BOOT_PREFIX}${scope}`
}

export function externalSessionsKey(scope: string = activeCacheScope()): string {
  return `${SESSIONS_PREFIX}${scope}`
}

export function clearBackendCache(scope: string): void {
  try {
    const target = storage()
    target?.removeItem(bootCacheKey(scope))
    target?.removeItem(externalSessionsKey(scope))
  } catch {
    // Nothing to clear.
  }
}

// The backend the user chose to switch to: the next launch starts from its caches and this window
// keeps writing under its own scope until it exits.
export function setPendingCacheScope(scope: string): void {
  try { storage()?.setItem(PENDING_KEY, scope) } catch { /* Next launch keeps its own scope. */ }
}

export function clearPendingCacheScope(): void {
  try { storage()?.removeItem(PENDING_KEY) } catch { /* Nothing to clear. */ }
}

// The backend this launch ended up talking to (the chosen one, or this machine when it failed).
// A pending choice is consumed either way; listeners hear the first resolution even when it names
// the same hint the window started with, because caches were held back until now.
export function setCacheScope(scope: string): boolean {
  const previous = activeCacheScope()
  const first = !resolved
  try {
    const target = storage()
    if (!target) return false
    target.setItem(SCOPE_KEY, scope)
    target.removeItem(PENDING_KEY)
  } catch {
    return false
  }
  current = scope
  resolved = true
  if (first || previous !== scope) for (const listener of listeners) listener(scope)
  return true
}

export function onCacheScopeChange(listener: Listener): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
