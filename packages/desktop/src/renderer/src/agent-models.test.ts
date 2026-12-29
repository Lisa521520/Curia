import { describe, expect, it, vi } from 'vitest'
import type { ChatCatalog, RpcConnection } from '@antumi/protocol'
import { cachedChatCatalog, prefetchChatCatalog } from './agent-models'

const catalog: ChatCatalog = { models: [{ id: 'model-a', label: 'Model A', description: null, efforts: [], isDefault: true }] }

function connection(reply: () => Promise<ChatCatalog | null>): { rpc: RpcConnection; calls: string[] } {
  const calls: string[] = []
  const rpc = {
    features: [],
    async call(method: string) { calls.push(method); return reply() },
    close() {},
    closed: new Promise(() => {})
  } as unknown as RpcConnection
  return { rpc, calls }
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

  it('caches a failed lookup as unavailable and asks again for another agent', async () => {
    const { rpc, calls } = connection(async () => { throw new Error('no catalog') })
    prefetchChatCatalog(rpc, 'codex', 'codex', null)
    await settle()
    expect(cachedChatCatalog(rpc, 'codex')).toBeNull()
    expect(calls).toHaveLength(1)

    prefetchChatCatalog(rpc, 'claude', 'claude', null)
    await settle()
    expect(calls).toHaveLength(2)
  })

  it('starts empty for a new connection', async () => {
    const first = connection(async () => catalog)
    prefetchChatCatalog(first.rpc, 'codex', 'codex', null)
    await settle()
    expect(cachedChatCatalog(first.rpc, 'codex')).toEqual(catalog)

    const second = connection(async () => catalog)
    expect(cachedChatCatalog(second.rpc, 'codex')).toBeUndefined()
    expect(second.calls).toHaveLength(0)
  })
})
