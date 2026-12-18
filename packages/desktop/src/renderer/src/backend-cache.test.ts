// Modified for Curia; see MODIFICATIONS.md.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BackendLocationState } from '../../shared/backend-location'
import type { Environment } from '@antumi/protocol'
import { cacheScopeOfLocation, cacheScopeOfRunning } from './backend-cache'

const environment = (checkedAt: number): Environment => ({ checks: [], searchPath: [], checkedAt })
const location = (chosen: 'local' | 'remote', running: 'local' | 'wsl'): BackendLocationState => ({
  wsl: true,
  ssh: false,
  chosen: chosen === 'local' ? { kind: 'local' } : { kind: 'wsl', distro: 'Ubuntu' },
  running,
  distros: [],
  problem: chosen === 'remote' && running === 'local' ? { kind: 'wsl-unavailable' } : null
})

let windowStub: { antumi: { setBackendLocation?: (location: unknown) => Promise<unknown>; backendLocation?: () => Promise<unknown> }; localStorage: Storage }

beforeEach(() => {
  vi.resetModules()
  const values = new Map<string, string>()
  const storage: Storage = {
    get length() { return values.size },
    key: (index) => [...values.keys()][index] ?? null,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, String(value)) },
    removeItem: (key) => { values.delete(key) },
    clear: () => { values.clear() }
  }
  windowStub = { antumi: { setBackendLocation: vi.fn(async () => true) }, localStorage: storage }
  vi.stubGlobal('localStorage', storage)
  vi.stubGlobal('window', windowStub)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

async function modules() {
  const bridge = await import('./desktop-bridge')
  const backend = await import('./backend-cache')
  const cache = await import('./boot-cache')
  const where = await import('./backend-location-state')
  return { ...bridge, ...backend, ...cache, ...where }
}

describe('backend cache scope', () => {
  it('names the backend that actually runs, not one that failed to start', () => {
    expect(cacheScopeOfLocation({ kind: 'local' })).toBe('local')
    expect(cacheScopeOfLocation({ kind: 'wsl', distro: 'Ubuntu' })).toBe('wsl:Ubuntu')
    expect(cacheScopeOfLocation({ kind: 'ssh', host: 'dev@example' })).toBe('ssh:dev@example')
    expect(cacheScopeOfRunning({ chosen: { kind: 'wsl', distro: 'Ubuntu' }, running: 'local' })).toBe('local')
    expect(cacheScopeOfRunning({ chosen: { kind: 'ssh', host: 'dev@example' }, running: 'ssh' })).toBe('ssh:dev@example')
    expect(cacheScopeOfRunning({ chosen: { kind: 'wsl', distro: 'Ubuntu' }, running: 'wsl' })).toBe('wsl:Ubuntu')
  })

  it('clears the chosen backend caches and starts the next launch on its scope', async () => {
    const first = await modules()
    first.setCacheScope('local')
    first.writeBootCache({ environment: environment(1) })
    localStorage.setItem(first.bootCacheKey('wsl:Ubuntu'), JSON.stringify({ environment: environment(2) }))
    localStorage.setItem(first.externalSessionsKey('wsl:Ubuntu'), '[]')

    expect(await first.setBackendLocation({ kind: 'wsl', distro: 'Ubuntu' })).toBe(true)
    expect(localStorage.getItem(first.bootCacheKey('wsl:Ubuntu'))).toBeNull()
    expect(localStorage.getItem(first.externalSessionsKey('wsl:Ubuntu'))).toBeNull()
    expect(first.readBootCache().environment).toEqual(environment(1))

    vi.resetModules()
    const next = await modules()
    expect(next.activeCacheScope()).toBe('wsl:Ubuntu')
    expect(next.readBootCache()).toEqual({})
  })

  it('keeps this window on its own backend when the switch is refused', async () => {
    windowStub.antumi.setBackendLocation = vi.fn(async () => false)
    const first = await modules()
    first.setCacheScope('local')
    first.writeBootCache({ environment: environment(1) })
    expect(await first.setBackendLocation({ kind: 'wsl', distro: 'Ubuntu' })).toBe(false)
    expect(first.activeCacheScope()).toBe('local')

    vi.resetModules()
    const next = await modules()
    expect(next.activeCacheScope()).toBe('local')
    expect(next.readBootCache().environment).toEqual(environment(1))
  })

  it('keeps the target backend caches when the switch is refused', async () => {
    windowStub.antumi.setBackendLocation = vi.fn(async () => false)
    const first = await modules()
    first.setCacheScope('local')
    localStorage.setItem(first.bootCacheKey('wsl:Ubuntu'), JSON.stringify({ environment: environment(2) }))
    localStorage.setItem(first.externalSessionsKey('wsl:Ubuntu'), '[]')
    expect(await first.setBackendLocation({ kind: 'wsl', distro: 'Ubuntu' })).toBe(false)
    expect(localStorage.getItem(first.bootCacheKey('wsl:Ubuntu'))).not.toBeNull()
    expect(localStorage.getItem(first.externalSessionsKey('wsl:Ubuntu'))).not.toBeNull()
  })

  it('holds caches back until main reports the running backend, then follows remote recovery', async () => {
    localStorage.setItem('antumi.backend-cache-scope.v1', 'local')
    localStorage.setItem('antumi.boot-cache.v2:local', JSON.stringify({ environment: environment(1) }))
    localStorage.setItem('antumi.boot-cache.v2:wsl:Ubuntu', JSON.stringify({ environment: environment(2) }))
    windowStub.antumi.backendLocation = vi.fn(async () => location('remote', 'wsl'))
    const first = await modules()
    expect(first.cacheScopeReady()).toBe(false)
    expect(first.readBootCache()).toEqual({})
    first.writeBootCache({ environment: environment(9) })
    expect(JSON.parse(localStorage.getItem('antumi.boot-cache.v2:local') ?? '{}')).toEqual({ environment: environment(1) })

    await first.readBackendLocation()
    expect(first.cacheScopeReady()).toBe(true)
    expect(first.activeCacheScope()).toBe('wsl:Ubuntu')
    expect(first.readBootCache().environment).toEqual(environment(2))
    expect(JSON.parse(localStorage.getItem('antumi.boot-cache.v2:local') ?? '{}')).toEqual({ environment: environment(1) })
  })

  it('stays on local caches when the chosen remote backend fell back to this machine', async () => {
    localStorage.setItem('antumi.backend-cache-scope.v1', 'local')
    localStorage.setItem('antumi.backend-cache-next.v1', 'wsl:Ubuntu')
    localStorage.setItem('antumi.boot-cache.v2:local', JSON.stringify({ environment: environment(1) }))
    localStorage.setItem('antumi.boot-cache.v2:wsl:Ubuntu', JSON.stringify({ environment: environment(2) }))
    windowStub.antumi.backendLocation = vi.fn(async () => location('remote', 'local'))
    const first = await modules()
    expect(first.cacheScopeReady()).toBe(false)
    expect(first.readBootCache()).toEqual({})

    await first.readBackendLocation()
    expect(first.activeCacheScope()).toBe('local')
    expect(first.readBootCache().environment).toEqual(environment(1))
    expect(localStorage.getItem('antumi.boot-cache.v2:wsl:Ubuntu')).not.toBeNull()
    expect(localStorage.getItem('antumi.backend-cache-next.v1')).toBeNull()
  })
})
