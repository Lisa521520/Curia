// Modified for Curia; see MODIFICATIONS.md.
import { describe, expect, it } from 'vitest'
import { base64ToBytes, bytesToBase64 } from './base64'
import { ImageCache } from './image-cache'

describe('ImageCache', () => {
  it('loads an image once for everyone showing it, and keeps it a while after', async () => {
    const loads: string[] = []
    const revoked: string[] = []
    const cache = new ImageCache(
      async (id) => {
        loads.push(id)
        return `blob:${id}`
      },
      (url) => revoked.push(url),
      1
    )
    const a = cache.acquire('a')
    const again = cache.acquire('a')
    expect(await a.url).toBe('blob:a')
    expect(await again.url).toBe('blob:a')
    expect(loads).toEqual(['a'])

    a.release()
    again.release()
    cache.acquire('b').release()
    await Promise.resolve()
    // Only one idle URL is kept: the older one goes.
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(revoked).toEqual(['blob:a'])
    expect(cache.size).toBe(1)
  })

  it('forgets a failed load so the next viewer tries again', async () => {
    let attempts = 0
    const cache = new ImageCache(
      async () => {
        attempts += 1
        throw new Error('offline')
      },
      () => {}
    )
    const first = cache.acquire('a')
    expect(await first.url).toBeNull()
    expect(await first.result).toEqual({ url: null, failed: true })
    first.release()
    expect(await cache.acquire('a').url).toBeNull()
    expect(attempts).toBe(2)
  })

  it('reports a successful load as not failed, and starts over when a failure is asked for again', async () => {
    let attempts = 0
    const cache = new ImageCache(
      async () => {
        attempts += 1
        if (attempts === 1) throw new Error('offline')
        return 'blob:recovered'
      },
      () => {}
    )
    const failed = cache.acquire('a')
    expect(await failed.result).toEqual({ url: null, failed: true })
    // Asking again while the failed entry is still held (a viewer's retry) does not join the failure.
    const retried = cache.acquire('a')
    expect(await retried.result).toEqual({ url: 'blob:recovered', failed: false })
    expect(await retried.url).toBe('blob:recovered')
    expect(attempts).toBe(2)
    failed.release()
    retried.release()
    await Promise.resolve()
    expect(cache.size).toBe(1)
  })

  it('forgets a failed load that finishes after the last viewer releases', async () => {
    let fail: (reason?: unknown) => void = () => {}
    let attempts = 0
    const cache = new ImageCache(() => {
      attempts += 1
      return attempts === 1 ? new Promise<string>((_, reject) => { fail = reject }) : Promise.resolve('blob:retry')
    }, () => {})
    const first = cache.acquire('a')
    first.release()
    fail(new Error('offline'))
    expect(await first.url).toBeNull()
    expect(cache.size).toBe(0)
    expect(await cache.acquire('a').url).toBe('blob:retry')
    expect(attempts).toBe(2)
  })

  it('retires idle URLs and releases shared and late URLs exactly once', async () => {
    const revoked: string[] = []
    let finishLate: (url: string) => void = () => {}
    const cache = new ImageCache((id) => id === 'late' ? new Promise<string>((resolve) => { finishLate = resolve }) : Promise.resolve(`blob:${id}`),
      (url) => revoked.push(url))
    const idle = cache.acquire('idle')
    await idle.url
    idle.release()
    const active = cache.acquire('active')
    const alsoActive = cache.acquire('active')
    await active.url
    const late = cache.acquire('late')
    cache.retire()
    await Promise.resolve()
    expect(revoked).toEqual(['blob:idle'])
    active.release()
    expect(cache.size).toBe(2)
    alsoActive.release()
    late.release()
    expect(cache.size).toBe(0)
    finishLate('blob:late')
    await late.url
    await Promise.resolve()
    expect(revoked).toEqual(['blob:idle', 'blob:active', 'blob:late'])
    cache.retire()
    late.release()
    expect(revoked).toHaveLength(3)
  })
})

describe('base64', () => {
  it('round-trips bytes larger than one slice', () => {
    const bytes = Uint8Array.from({ length: 100_000 }, (_, index) => index % 251)
    // A slow, obviously correct reference: one character at a time.
    expect(bytesToBase64(bytes)).toBe(btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join('')))
    expect(Array.from(base64ToBytes(bytesToBase64(bytes)))).toEqual(Array.from(bytes))
  })
})
