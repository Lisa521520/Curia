import { useEffect } from 'react'
import { create } from 'zustand'
import type { BackendLocation, BackendLocationState } from '../../shared/backend-location'
import { backendLocation } from './desktop-bridge'
import { cacheScopeOfRunning, setCacheScope } from './backend-cache'

// What main says of where the backend runs; null until it has, and outside Electron. `dismissed`
// lasts for this start only: the notice comes back with the next one if the problem does.
export const useBackendLocation = create<{ state: BackendLocationState | null; reading: boolean; dismissed: boolean }>()(() => ({ state: null, reading: false, dismissed: false }))

// Ask main where the backend actually runs and make that the cache scope. Shared by every window
// (the request popup and panels too), and by readBackendLocation, so a window never paints or
// fills caches for a backend other than the one it talks to.
let resolving: Promise<BackendLocationState | null> | null = null
export function resolveBackendCacheScope(): Promise<BackendLocationState | null> {
  resolving ??= (async () => {
    try {
      const state = await backendLocation()
      if (state) {
        useBackendLocation.setState({ state })
        // A chosen backend that did not start ran here instead; caches follow what runs.
        setCacheScope(cacheScopeOfRunning(state))
      }
      return state
    } catch {
      return null
    } finally {
      resolving = null
    }
  })()
  return resolving
}

// Re-asks main, which lists the distros afresh; a failed read keeps what was known.
export async function readBackendLocation(): Promise<void> {
  useBackendLocation.setState({ reading: true })
  try {
    await resolveBackendCacheScope()
  } finally {
    useBackendLocation.setState({ reading: false })
  }
}

export function useBackendLocationFeed(): void {
  useEffect(() => { void readBackendLocation() }, [])
}

export function useBackendLocationShown(): boolean {
  return useBackendLocation((s) => (s.state?.wsl || s.state?.ssh) ?? false)
}

export function dismissBackendLocationNotice(): void {
  useBackendLocation.setState({ dismissed: true })
}

// A place other than this machine.
export type RemoteLocation = Exclude<BackendLocation, { kind: 'local' }>

// The place the user chose when this machine's backend runs instead, because the one there did
// not start: the tasks they see are not the ones they expect. Null otherwise.
export function notStarted(state: BackendLocationState | null): RemoteLocation | null {
  if (!state || state.chosen.kind === 'local' || state.running !== 'local' || !state.problem) return null
  return state.chosen
}

export function sameLocation(a: BackendLocation, b: BackendLocation): boolean {
  if (a.kind === 'local' || b.kind === 'local') return a.kind === b.kind
  if (a.kind === 'ssh' || b.kind === 'ssh') return a.kind === 'ssh' && b.kind === 'ssh' && a.host === b.host
  return a.distro === b.distro
}

// What the settings page has to show: a target it can switch to, a remote the user already chose
// (even one this build cannot run), or why that remote did not start.
export function backendLocationSettingsVisible(state: BackendLocationState | null): boolean {
  return state === null || state.wsl || state.ssh || state.chosen.kind !== 'local' || state.problem !== null
}
