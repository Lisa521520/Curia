// The hook drives a real ImageCache and the real chunked attachment reader; only React's
// hooks and the RPC connection are faked, since these tests run without a DOM.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { bytesToBase64 } from './base64'
import { useImageLoad } from './attachment-images'

const hooks = vi.hoisted(() => {
  const effects = new Map<number, { deps?: readonly unknown[]; cleanup?: () => void }>()
  const pending: (() => void)[] = []
  const values = new Map<number, unknown>()
  const rpc = { call: vi.fn() }
  const store: { rpc: typeof rpc | null } = { rpc }
  return { effects, pending, values, rpc, store, cursor: 0 }
})

vi.mock('react', async (load) => {
  const react = await load<typeof import('react')>()
  return {
    ...react,
    useState: (initial: unknown) => {
      const index = hooks.cursor++
      if (!hooks.values.has(index)) hooks.values.set(index, typeof initial === 'function' ? (initial as () => unknown)() : initial)
      return [
        hooks.values.get(index),
        (next: unknown) => hooks.values.set(index, typeof next === 'function' ? (next as (current: unknown) => unknown)(hooks.values.get(index)) : next)
      ]
    },
    useCallback: (fn: unknown) => fn,
    useEffect: (effect: () => void | (() => void), deps?: readonly unknown[]) => {
      const index = hooks.cursor++
      const previous = hooks.effects.get(index)
      if (previous && deps && previous.deps?.length === deps.length && deps.every((value, at) => Object.is(value, previous.deps?.[at]))) return
      hooks.pending.push(() => {
        previous?.cleanup?.()
        const cleanup = effect()
        hooks.effects.set(index, { deps, cleanup: typeof cleanup === 'function' ? cleanup : undefined })
      })
    }
  }
})

vi.mock('./core-store', () => ({
  useCore: Object.assign((selector: (state: typeof hooks.store) => unknown) => selector(hooks.store), {
    getState: () => hooks.store,
    subscribe: () => () => {}
  }),
  perform: async (action: (rpc: typeof hooks.rpc) => Promise<unknown>) => action(hooks.rpc)
}))

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

// Renders the hook, then runs the effects React would schedule for that render.
function render(id = 'a'.repeat(64) + '.png') {
  hooks.cursor = 0
  const state = useImageLoad(id)
  for (const effect of hooks.pending.splice(0)) effect()
  return state
}

describe('useImageLoad', () => {
  beforeEach(() => {
    hooks.effects.clear()
    hooks.values.clear()
    hooks.pending.splice(0)
    hooks.rpc.call.mockReset()
  })

  it('moves from loading to a URL on a successful read', async () => {
    hooks.rpc.call.mockImplementation(async (method: string) => {
      if (method === 'attachments.stat') return { size: 3, mime: 'image/png' }
      return { data: bytesToBase64(Uint8Array.from([1, 2, 3])) }
    })
    expect(render()).toMatchObject({ url: null, failed: false })
    await flush()
    expect(render()).toMatchObject({ failed: false })
    expect(render().url).toMatch(/^blob:/)
  })

  it('reports a failed stat as failed, and recovers when retried', async () => {
    let failure = true
    hooks.rpc.call.mockImplementation(async (method: string) => {
      if (method === 'attachments.stat') {
        if (failure) throw new Error('attachment-not-found')
        return { size: 3, mime: 'image/png' }
      }
      return { data: bytesToBase64(Uint8Array.from([1, 2, 3])) }
    })
    render('b'.repeat(64) + '.png')
    await flush()
    const failed = render('b'.repeat(64) + '.png')
    expect(failed).toMatchObject({ url: null, failed: true })
    expect(render('b'.repeat(64) + '.png').failed).toBe(true)
    failure = false
    failed.retry()
    // Retrying gives up the old failure at once and shows loading until the new read settles.
    const retrying = render('b'.repeat(64) + '.png')
    expect(retrying).toMatchObject({ url: null, failed: false })
    await flush()
    const recovered = render('b'.repeat(64) + '.png')
    expect(recovered).toMatchObject({ failed: false })
    expect(recovered.url).toMatch(/^blob:/)
    expect(hooks.rpc.call.mock.calls.filter(([method]) => method === 'attachments.stat')).toHaveLength(2)
  })
})
