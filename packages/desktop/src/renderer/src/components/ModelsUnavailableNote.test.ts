import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { StateCreator } from 'zustand'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ModelProvider, createRpcClient, type AgentKind, type ChatCatalog, type Environment, type RpcConnection } from '@antumi/protocol'
import { cachedChatCatalog, invalidateChatCatalog, prefetchChatCatalog } from '../agent-models'
import { useCore } from '../core-store'
import { t } from '../i18n'
import { ModelsUnavailableNote, retryModelsUnavailable } from './ModelsUnavailableNote'

vi.mock('zustand', async (load) => {
  const zustand = await load<typeof import('zustand')>()
  return { ...zustand, create: <T>() => (initializer: StateCreator<T>) => {
    const store = zustand.create(initializer)
    return Object.assign((selector: (state: T) => unknown) => selector(store.getState()), store)
  } }
})

const catalog: ChatCatalog = { models: [{ id: 'model-a', label: 'Model A', description: null, efforts: [], isDefault: true }] }
const fresh: ChatCatalog = { models: [{ id: 'model-b', label: 'Model B', description: null, efforts: [], isDefault: true }] }
const environment = (tool: AgentKind, status: 'missing' | 'ok'): Environment => ({
  checks: [{ tool, status, path: status === 'missing' ? null : `/bin/${tool}`, version: null, signedIn: null }], searchPath: [], checkedAt: 0
})

function replies() {
  const sent: Array<{ id: number; method: string; params: unknown }> = []
  const client = createRpcClient((frame) => sent.push(JSON.parse(frame)))
  const rpc: RpcConnection = { ...client, features: ['chat-catalog-refresh', 'chat-catalog-problem'], close() {}, closed: new Promise(() => {}) }
  return { rpc, client, sent }
}

beforeEach(() => {
  invalidateChatCatalog()
  useCore.setState(useCore.getInitialState(), true)
})

describe('models unavailable note', () => {
  it('shows the reason with retry and settings actions', () => {
    const rpc: RpcConnection = { ...createRpcClient(() => {}), features: ['chat-catalog-problem'], close() {}, closed: new Promise(() => {}) }
    useCore.setState({ rpc, environment: environment('claude', 'missing') })
    const html = renderToStaticMarkup(createElement(ModelsUnavailableNote, { agent: 'claude' }))
    expect(html).toContain('models-unavailable')
    expect(html).toContain(`>${t('Common.retry')}</button>`)
    expect(html).toContain(`>${t('ModelsUnavailable.openSettings')}</button>`)
  })

  it('does not offer a retry without a connection to ask', () => {
    useCore.setState({ rpc: null, environment: environment('claude', 'missing') })
    const html = renderToStaticMarkup(createElement(ModelsUnavailableNote, { agent: 'claude' }))
    expect(html).toMatch(new RegExp(`<button[^>]*disabled=""[^>]*>${t('Common.retry')}</button>`))
  })
})

describe('retrying an unavailable catalog', () => {
  it('asks core to refresh and writes the answer into the shared cache', async () => {
    const { rpc, client, sent } = replies()
    const retrying = retryModelsUnavailable(rpc, 'claude', null, [])
    await vi.waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]).toMatchObject({ method: 'conversations.chatCatalog', params: { agent: 'claude', refresh: true } })
    client.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[0]?.id, result: catalog }))
    await retrying
    expect(cachedChatCatalog(rpc, 'claude')).toEqual(catalog)
  })

  it('replaces a cached answer with the refreshed one', async () => {
    const { rpc, client, sent } = replies()
    prefetchChatCatalog(rpc, 'claude', 'claude', null)
    await vi.waitFor(() => expect(sent).toHaveLength(1))
    client.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[0]?.id, result: catalog }))
    await vi.waitFor(() => expect(cachedChatCatalog(rpc, 'claude')).toEqual(catalog))

    const retrying = retryModelsUnavailable(rpc, 'claude', null, [])
    await vi.waitFor(() => expect(sent).toHaveLength(2))
    expect(sent[1]).toMatchObject({ params: { agent: 'claude', refresh: true } })
    client.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[1]?.id, result: fresh }))
    await retrying
    expect(cachedChatCatalog(rpc, 'claude')).toEqual(fresh)
  })

  it('refreshes a provider catalog under the key its picker reads', async () => {
    const gateway = ModelProvider.parse({
      id: 'gateway', name: 'Gateway', preset: 'custom', anthropic: null,
      openai: { chatUrl: 'https://gateway.example.com/v1/chat/completions', responsesUrl: 'https://gateway.example.com/v1/responses' },
      models: [{ id: 'gw', label: null, contextWindow: null, maxOutput: null, efforts: [] }],
      defaultModel: 'gw', smallModel: 'gw', agents: ['codex'], hasKey: true, revision: 1, createdAt: 0, updatedAt: 0
    })
    const providerCatalog: ChatCatalog = { models: [{ id: 'gw', label: 'GW', description: null, efforts: [], isDefault: true }] }
    const { rpc, client, sent } = replies()
    const retrying = retryModelsUnavailable(rpc, 'codex', 'gateway', [gateway])
    await vi.waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]).toMatchObject({ method: 'conversations.chatCatalog', params: { agent: 'codex', modelProvider: 'gateway', refresh: true } })
    client.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[0]?.id, result: providerCatalog }))
    await retrying
    expect(cachedChatCatalog(rpc, 'codex|gateway|1')).toEqual(providerCatalog)
  })

  it('keeps the retry button wired to the refresh helper', () => {
    const source = readFileSync(new URL('./ModelsUnavailableNote.tsx', import.meta.url), 'utf8')
    expect(source).toContain('retryModelsUnavailable(rpc, agent, provider, providers)')
    expect(source).toContain('onClick={retry}')
    expect(source).toContain("t('Common.retry')")
  })
})
