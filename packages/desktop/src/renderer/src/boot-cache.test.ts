// Modified for Curia; see MODIFICATIONS.md.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ModelProvider, type Environment } from '@antumi/protocol'

const environment = (checkedAt: number): Environment => ({ checks: [], searchPath: [], checkedAt })
const provider = () => ModelProvider.parse({
  id: 'p1', name: 'P', preset: 'custom',
  anthropic: { baseUrl: 'https://a.example.com/anthropic', auth: 'auth_token', env: {} },
  openai: null,
  models: [{ id: 'm', label: null, contextWindow: null, maxOutput: null, efforts: [] }],
  defaultModel: 'm', smallModel: 'm', agents: ['claude'],
  hasKey: true, revision: 1, createdAt: 0, updatedAt: 0
})

beforeEach(() => {
  vi.resetModules()
  const values = new Map<string, string>()
  const storage = {
    get length() { return values.size },
    key: (index: number) => [...values.keys()][index] ?? null,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, String(value)) },
    removeItem: (key: string) => { values.delete(key) },
    clear: () => { values.clear() }
  }
  vi.stubGlobal('localStorage', storage)
  vi.stubGlobal('window', { localStorage: storage })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

async function modules() {
  const backend = await import('./backend-cache')
  const cache = await import('./boot-cache')
  return { ...backend, ...cache }
}

describe('boot cache', () => {
  it('keeps the last scanned environment when a write has none yet', async () => {
    const { writeBootCache, readBootCache } = await modules()
    writeBootCache({ environment: environment(11) })
    writeBootCache({ conversations: {}, tasks: {}, modelProviders: [] })
    expect(readBootCache().environment).toEqual(environment(11))
  })

  it('keeps cached providers when a write has none, and clears them when told', async () => {
    const { writeBootCache, readBootCache } = await modules()
    const providers = [provider()]
    writeBootCache({ modelProviders: providers })
    writeBootCache({ conversations: {}, tasks: {} })
    expect(readBootCache().modelProviders).toEqual(providers)
    writeBootCache({ modelProviders: [] })
    expect(readBootCache().modelProviders).toEqual([])
  })

  it('keeps each backend cache apart', async () => {
    const { readBootCache, writeBootCache, setCacheScope } = await modules()
    setCacheScope('local')
    writeBootCache({ environment: environment(1) })
    setCacheScope('wsl:Ubuntu')
    expect(readBootCache()).toEqual({})
    writeBootCache({ environment: environment(2) })
    setCacheScope('local')
    expect(readBootCache().environment).toEqual(environment(1))
    setCacheScope('wsl:Ubuntu')
    expect(readBootCache().environment).toEqual(environment(2))
  })

  it('stages the chosen backend for the next launch without moving this window', async () => {
    const first = await modules()
    first.setCacheScope('local')
    first.writeBootCache({ environment: environment(1) })
    await import('./backend-cache').then(({ bootCacheKey }) => {
      localStorage.setItem(bootCacheKey('wsl:Ubuntu'), JSON.stringify({ environment: environment(2) }))
    })
    first.setPendingCacheScope('wsl:Ubuntu')
    // This window is still on local: a late write must not contaminate the chosen backend's cache.
    first.writeBootCache({ environment: environment(3) })
    expect(JSON.parse(localStorage.getItem('antumi.boot-cache.v2:wsl:Ubuntu') ?? '{}')).toEqual({ environment: environment(2) })
    expect(JSON.parse(localStorage.getItem('antumi.boot-cache.v2:local') ?? '{}')).toEqual({ environment: environment(3) })

    vi.resetModules()
    const next = await modules()
    expect(next.activeCacheScope()).toBe('wsl:Ubuntu')
    expect(next.readBootCache().environment).toEqual(environment(2))

    // The chosen backend did not start, so this machine runs instead: the next scope follows it.
    next.setCacheScope('local')
    expect(next.readBootCache().environment).toEqual(environment(3))
    vi.resetModules()
    expect((await modules()).activeCacheScope()).toBe('local')
  })
})
