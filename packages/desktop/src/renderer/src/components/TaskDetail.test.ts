// Modified for Curia; see MODIFICATIONS.md.
import { describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'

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

const { serialTaskUpdates } = await import('./TaskDetail')

function gate() {
  let resolve!: (value: boolean) => void
  const promise = new Promise<boolean>((done) => { resolve = done })
  return { promise, resolve }
}

describe('serialTaskUpdates', () => {
  it('sends each pick only after the one before it answered, in order', async () => {
    const calls: unknown[] = []
    const gates: ReturnType<typeof gate>[] = []
    const save = serialTaskUpdates((patch) => {
      calls.push(patch)
      const next = gate()
      gates.push(next)
      return next.promise
    })
    const first = save({ dependsOn: ['A'] })
    const second = save({ dependsOn: ['A', 'B'] })
    await expect.poll(() => calls.length).toBe(1)
    expect(calls).toEqual([{ dependsOn: ['A'] }])
    gates[0]!.resolve(true)
    await first
    await expect.poll(() => calls.length).toBe(2)
    expect(calls).toEqual([{ dependsOn: ['A'] }, { dependsOn: ['A', 'B'] }])
    gates[1]!.resolve(true)
    await second
  })

  it('rejects a failed save and still lets the next pick try', async () => {
    const calls: unknown[] = []
    let attempt = 0
    const save = serialTaskUpdates(async (patch) => {
      calls.push(patch)
      attempt += 1
      return attempt !== 1
    })
    const first = save({ dependsOn: ['A'] })
    const second = save({ dependsOn: ['A', 'B'] })
    await expect(first).rejects.toThrow('task update failed')
    await expect(second).resolves.toBeUndefined()
    expect(calls).toEqual([{ dependsOn: ['A'] }, { dependsOn: ['A', 'B'] }])
  })
})
