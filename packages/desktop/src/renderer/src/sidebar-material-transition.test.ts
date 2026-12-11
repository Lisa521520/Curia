import { describe, expect, it, vi } from 'vitest'
import { createSidebarMaterialTransition } from './sidebar-material-transition'

const flush = async () => { await Promise.resolve(); await Promise.resolve() }

describe('resident sidebar material presentation', () => {
  it('queries capability once at startup, then masks or reveals Mica without native calls', async () => {
    const paint = vi.fn()
    const queryNative = vi.fn(async () => true)
    const sync = createSidebarMaterialTransition({ paint, queryNative })
    sync(false, false)
    expect(paint).toHaveBeenLastCalledWith(false, false)
    await flush()

    for (let i = 0; i < 10; i++) {
      sync(true, false)
      expect(paint).toHaveBeenLastCalledWith(true, true)
      sync(false, false)
      expect(paint).toHaveBeenLastCalledWith(false, false)
    }
    expect(queryNative).toHaveBeenCalledTimes(1)
  })

  it('keeps the renderer opaque while querying and honors the latest intent', async () => {
    let reply: (value: boolean) => void = () => {}
    const paint = vi.fn()
    const queryNative = vi.fn(() => new Promise<boolean>(resolve => { reply = resolve }))
    const sync = createSidebarMaterialTransition({ paint, queryNative })
    sync(true, false)
    expect(paint).toHaveBeenLastCalledWith(false, false)
    sync(false, false)
    sync(true, false)
    sync(true, true)
    expect(paint).toHaveBeenLastCalledWith(true, false)
    reply(true)
    await flush()
    // A chosen app wallpaper masks the resident Mica even when enabled.
    expect(paint).toHaveBeenLastCalledWith(true, false)
    sync(true, false)
    expect(paint).toHaveBeenLastCalledWith(true, true)
    sync(false, true)
    expect(paint).toHaveBeenLastCalledWith(false, false)
    expect(queryNative).toHaveBeenCalledTimes(1)
  })

  it('uses CSS immediately without a bridge and after an unavailable native query otherwise', async () => {
    const paint = vi.fn()
    createSidebarMaterialTransition({ paint })(true, false)
    expect(paint).toHaveBeenLastCalledWith(true, false)

    const queryNative = vi.fn(async () => false)
    const sync = createSidebarMaterialTransition({ paint, queryNative })
    sync(true, false)
    expect(paint).toHaveBeenLastCalledWith(false, false)
    await flush()
    expect(paint).toHaveBeenLastCalledWith(true, false)
    sync(false, false)
    sync(true, false)
    expect(paint).toHaveBeenLastCalledWith(true, false)
    expect(queryNative).toHaveBeenCalledTimes(1)
  })

  it('does not reveal Mica when a pending query resolves after the preference is switched off', async () => {
    let reply: (value: boolean) => void = () => {}
    const paint = vi.fn()
    const sync = createSidebarMaterialTransition({ paint, queryNative: () => new Promise(resolve => { reply = resolve }) })
    sync(true, false)
    sync(false, false)
    reply(true)
    await flush()
    expect(paint.mock.calls.every(([enabled]) => enabled === false)).toBe(true)
  })
})
