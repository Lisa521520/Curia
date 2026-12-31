import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { ChatCatalog, RpcConnection } from '@antumi/protocol'
import { cachedChatCatalog, invalidateChatCatalog, prefetchChatCatalog, refreshChatCatalog } from './agent-models'

const catalog: ChatCatalog = { models: [{ id: 'model-a', label: 'Model A', description: null, efforts: [], isDefault: true }] }
const fresh: ChatCatalog = { models: [{ id: 'model-b', label: 'Model B', description: null, efforts: [], isDefault: true }] }

function connection(reply: (params?: unknown) => Promise<ChatCatalog | null>): { rpc: RpcConnection; calls: string[]; sent: unknown[] } {
  const calls: string[] = []
  const sent: unknown[] = []
  const rpc = {
    features: [],
    async call(method: string, params?: unknown) { calls.push(method); sent.push(params); return reply(params) },
    close() {},
    closed: new Promise(() => {})
  } as unknown as RpcConnection
  return { rpc, calls, sent }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('chat catalog cache', () => {
  it('asks once per connection and serves later drafts from the same answer', async () => {
    const { rpc, calls } = connection(async () => catalog)
    expect(cachedChatCatalog(rpc, 'codex')).toBeUndefined()
    prefetchChatCatalog(rpc, 'codex', 'codex', null)
    expect(cachedChatCatalog(rpc, 'codex')).toBeUndefined()
    await settle()
    expect(cachedChatCatalog(rpc, 'codex')).toEqual(catalog)
    expect(calls).toEqual(['conversations.chatCatalog'])

    prefetchChatCatalog(rpc, 'codex', 'codex', null)
    await settle()
    expect(calls).toHaveLength(1)
  })

  it('shows a failed lookup as unavailable but asks core again on the next prefetch', async () => {
    let fail = true
    const { rpc, calls } = connection(async () => {
      if (fail) throw new Error('no catalog')
      return catalog
    })
    prefetchChatCatalog(rpc, 'codex', 'codex', null)
    await settle()
    // Unavailable for the moment, not remembered as an answer.
    expect(cachedChatCatalog(rpc, 'codex')).toBeNull()
    expect(calls).toHaveLength(1)

    fail = false
    prefetchChatCatalog(rpc, 'codex', 'codex', null)
    await settle()
    expect(calls).toHaveLength(2)
    expect(cachedChatCatalog(rpc, 'codex')).toEqual(catalog)
  })

  it('does not pin a null or empty answer: the next prefetch asks core again', async () => {
    const answers: Array<ChatCatalog | null> = [null, { models: [] }, catalog]
    const { rpc, calls } = connection(async () => answers.shift() ?? null)
    prefetchChatCatalog(rpc, 'claude', 'claude', null)
    await settle()
    expect(cachedChatCatalog(rpc, 'claude')).toBeNull()
    prefetchChatCatalog(rpc, 'claude', 'claude', null)
    await settle()
    expect(cachedChatCatalog(rpc, 'claude')).toBeNull()
    prefetchChatCatalog(rpc, 'claude', 'claude', null)
    await settle()
    expect(calls).toHaveLength(3)
    expect(cachedChatCatalog(rpc, 'claude')).toEqual(catalog)
  })

  it('asks again for an agent after its cache is invalidated and keeps other agents', async () => {
    const { rpc, calls } = connection(async (params) => {
      return (params as { modelProvider?: string })?.modelProvider ? fresh : catalog
    })
    prefetchChatCatalog(rpc, 'codex', 'codex', null)
    prefetchChatCatalog(rpc, 'claude', 'claude', null)
    prefetchChatCatalog(rpc, 'claude|gateway|1', 'claude', 'gateway')
    await settle()
    expect(calls).toHaveLength(3)
    expect(cachedChatCatalog(rpc, 'claude|gateway|1')).toEqual(fresh)

    invalidateChatCatalog('claude')
    expect(cachedChatCatalog(rpc, 'claude')).toBeUndefined()
    expect(cachedChatCatalog(rpc, 'claude|gateway|1')).toBeUndefined()
    expect(cachedChatCatalog(rpc, 'codex')).toEqual(catalog)

    prefetchChatCatalog(rpc, 'claude', 'claude', null)
    await settle()
    expect(calls).toHaveLength(4)
    expect(cachedChatCatalog(rpc, 'claude')).toEqual(catalog)
  })

  it('clears every agent and an unavailable answer on a global invalidation', async () => {
    let answer: ChatCatalog | null = catalog
    const { rpc, calls } = connection(async () => answer)
    prefetchChatCatalog(rpc, 'codex', 'codex', null)
    await settle()
    expect(cachedChatCatalog(rpc, 'codex')).toEqual(catalog)

    invalidateChatCatalog()
    expect(cachedChatCatalog(rpc, 'codex')).toBeUndefined()
    answer = null
    prefetchChatCatalog(rpc, 'codex', 'codex', null)
    await settle()
    expect(cachedChatCatalog(rpc, 'codex')).toBeNull()

    invalidateChatCatalog()
    expect(cachedChatCatalog(rpc, 'codex')).toBeUndefined()
    prefetchChatCatalog(rpc, 'codex', 'codex', null)
    await settle()
    expect(calls).toHaveLength(3)
  })

  it('keeps one request in flight for concurrent prefetches', async () => {
    let release: (value: ChatCatalog | null) => void = () => {}
    const { rpc, calls } = connection(() => new Promise<ChatCatalog | null>((resolve) => { release = resolve }))
    prefetchChatCatalog(rpc, 'codex', 'codex', null)
    prefetchChatCatalog(rpc, 'codex', 'codex', null)
    expect(calls).toHaveLength(1)

    release(catalog)
    await settle()
    expect(cachedChatCatalog(rpc, 'codex')).toEqual(catalog)
    prefetchChatCatalog(rpc, 'codex', 'codex', null)
    await settle()
    expect(calls).toHaveLength(1)
  })

  it('drops a late reply that an invalidation superseded', async () => {
    const replies: Array<(value: ChatCatalog | null) => void> = []
    const { rpc, calls } = connection(() => new Promise<ChatCatalog | null>((resolve) => { replies.push(resolve) }))
    prefetchChatCatalog(rpc, 'claude', 'claude', null)
    expect(calls).toHaveLength(1)

    invalidateChatCatalog('claude')
    prefetchChatCatalog(rpc, 'claude', 'claude', null)
    expect(calls).toHaveLength(2)

    replies[1]?.(fresh)
    await settle()
    expect(cachedChatCatalog(rpc, 'claude')).toEqual(fresh)
    replies[0]?.(catalog)
    await settle()
    expect(cachedChatCatalog(rpc, 'claude')).toEqual(fresh)
  })

  it('forces a fresh core answer into the cache with refreshChatCatalog', async () => {
    let answer: ChatCatalog | null = null
    const { rpc, calls, sent } = connection(async () => answer)
    prefetchChatCatalog(rpc, 'claude', 'claude', null)
    await settle()
    expect(cachedChatCatalog(rpc, 'claude')).toBeNull()

    answer = fresh
    await expect(refreshChatCatalog(rpc, 'claude', 'claude', null)).resolves.toEqual(fresh)
    expect(calls).toHaveLength(2)
    expect(sent[1]).toMatchObject({ agent: 'claude', refresh: true })
    expect(sent[1]).not.toHaveProperty('modelProvider')
    expect(cachedChatCatalog(rpc, 'claude')).toEqual(fresh)
  })

  it('keeps a failed refresh unavailable and retryable', async () => {
    const { rpc, sent } = connection(async () => { throw new Error('offline') })
    await expect(refreshChatCatalog(rpc, 'claude|gateway|1', 'claude', 'gateway')).rejects.toThrow('offline')
    expect(sent[0]).toMatchObject({ agent: 'claude', modelProvider: 'gateway', refresh: true })
    expect(cachedChatCatalog(rpc, 'claude|gateway|1')).toBeNull()

    await expect(refreshChatCatalog(rpc, 'claude|gateway|1', 'claude', 'gateway')).rejects.toThrow('offline')
    expect(sent).toHaveLength(2)
  })

  it('starts empty for a new connection', async () => {
    const first = connection(async () => catalog)
    prefetchChatCatalog(first.rpc, 'codex', 'codex', null)
    await settle()
    expect(cachedChatCatalog(first.rpc, 'codex')).toEqual(catalog)

    const second = connection(async () => catalog)
    expect(cachedChatCatalog(second.rpc, 'codex')).toBeUndefined()
    expect(second.calls).toHaveLength(0)
    prefetchChatCatalog(second.rpc, 'codex', 'codex', null)
    await settle()
    expect(second.calls).toHaveLength(1)
    expect(cachedChatCatalog(second.rpc, 'codex')).toEqual(catalog)
    expect(cachedChatCatalog(first.rpc, 'codex')).toBeUndefined()
  })

  // Mounted hooks are not run by this module test or by server rendering; guard that the effect
  // below re-runs on an invalidation, which is what makes a mounted picker ask again.
  it('keys the hook effect on the invalidation count', () => {
    const source = readFileSync(new URL('./agent-models.ts', import.meta.url), 'utf8')
    expect(source).toContain('const epoch = invalidation')
    expect(source).toContain('[enabled, rpc, key, agent, providerId, epoch]')
  })
})
