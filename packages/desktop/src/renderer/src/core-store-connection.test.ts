// Modified for Curia; see MODIFICATIONS.md.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { connectRpc, createRpcClient, PROTOCOL_VERSION, Task, type Environment, type RpcConnection } from '@antumi/protocol'
import { bootCacheKey, setCacheScope } from './backend-cache'
import { startCoreConnection, useCore } from './core-store'

vi.mock('@antumi/protocol', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@antumi/protocol')>()
  return { ...actual, connectRpc: vi.fn() }
})

const endpoint = { port: 43123, token: 'token', pid: 1, protocolVersion: PROTOCOL_VERSION }
const task = Task.parse({ id: 'task', title: 'Review me', details: '', status: 'review', conversationId: 'chat', repos: [], dependsOn: [], agent: 'claude', createdAt: 0, updatedAt: 0 })
const environment = (checkedAt: number): Environment => ({ checks: [], searchPath: [], checkedAt })

beforeEach(() => {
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
  vi.stubGlobal('window', {
    antumi: { getCoreEndpoint: vi.fn(async () => endpoint) },
    localStorage: storage,
    addEventListener() {},
    removeEventListener() {}
  })
  vi.mocked(connectRpc).mockReset()
  setCacheScope('local')
  useCore.setState({ ...useCore.getInitialState(), rpc: null, connection: 'connecting', environment: null, tasks: {}, conversations: {} }, true)
})

afterEach(() => {
  setCacheScope('local')
  vi.mocked(connectRpc).mockReset()
  vi.unstubAllGlobals()
})

function requestConnection() {
  const sent: Array<{ id: number; method: string }> = []
  const close = vi.fn()
  const client = createRpcClient((frame) => { sent.push(JSON.parse(frame)) })
  const rpc: RpcConnection = { ...client, features: [], close, closed: new Promise(() => {}) }
  return { rpc, sent, client, close }
}

describe('core connection startup', () => {
  it('closes a failed connection and detaches its listeners before retrying, keeping the scanned environment', async () => {
    const connections: Array<{ rpc: RpcConnection; close: ReturnType<typeof vi.fn>; receive: (frame: string) => void }> = []
    vi.mocked(connectRpc).mockImplementation(() => {
      if (connections.length > 0) return new Promise<RpcConnection>(() => {})
      let client: ReturnType<typeof createRpcClient> | null = null
      const base = createRpcClient((frame) => {
        const request = JSON.parse(frame)
        if (request.method === 'tasks.list') {
          queueMicrotask(() => client?.receive(JSON.stringify({ jsonrpc: '2.0', id: request.id, error: { code: -32000, message: 'tasks failed' } })))
        }
      })
      client = base
      const close = vi.fn()
      const rpc: RpcConnection = { ...base, features: [], close, closed: new Promise(() => {}) }
      connections.push({ rpc, close, receive: (frame) => { base.receive(frame) } })
      return Promise.resolve(rpc)
    })

    const scanned = environment(3)
    useCore.setState({ environment: scanned })
    const stop = startCoreConnection()
    try {
      await vi.waitFor(() => expect(connections).toHaveLength(1))
      const first = connections[0]!
      await vi.waitFor(() => expect(first.close).toHaveBeenCalledOnce())

      expect(useCore.getState().environment).toEqual(scanned)
      expect(useCore.getState().rpc).toBeNull()
      expect(useCore.getState().connection).toBe('connecting')

      // A notification arriving on the failed connection must find no listener left.
      first.receive(JSON.stringify({ jsonrpc: '2.0', method: 'tasks.changed', params: { task } }))
      expect(useCore.getState().tasks).toEqual({})

      await vi.waitFor(() => expect(connectRpc).toHaveBeenCalledTimes(2), { timeout: 1500 })
      expect(first.close).toHaveBeenCalledOnce()
      stop()
      await new Promise((resolve) => setTimeout(resolve, 350))
      expect(connectRpc).toHaveBeenCalledTimes(2)
    } finally {
      stop()
    }
  })

  it('paints the caches of the backend that actually runs after a fallback', () => {
    const cached = environment(9)
    localStorage.setItem(bootCacheKey('wsl:Ubuntu'), JSON.stringify({ environment: cached, modelProviders: [] }))
    useCore.setState({ environment: null, tasks: {}, conversations: {}, rpc: null, connection: 'connecting' })

    setCacheScope('wsl:Ubuntu')
    expect(useCore.getState().environment).toEqual(cached)

    setCacheScope('local')
    expect(useCore.getState().environment).toBeNull()
  })

  it('aborts an in-flight handshake on stop and ignores a connection that resolves late', async () => {
    let signal: AbortSignal | undefined
    let finish: ((rpc: RpcConnection) => void) | undefined
    const close = vi.fn()
    const late: RpcConnection = { ...createRpcClient(() => {}), features: [], close, closed: new Promise(() => {}) }
    vi.mocked(connectRpc).mockImplementation((_url, _client, options) => {
      signal = options?.signal
      return new Promise<RpcConnection>((resolve) => { finish = resolve })
    })
    const stop = startCoreConnection()
    try {
      await vi.waitFor(() => expect(connectRpc).toHaveBeenCalledOnce())
      expect(signal?.aborted).toBe(false)
      stop()
      expect(signal?.aborted).toBe(true)
      finish?.(late)
      await vi.waitFor(() => expect(close).toHaveBeenCalledOnce())
      expect(useCore.getState().rpc).toBeNull()
      expect(useCore.getState().connection).toBe('connecting')
      expect(useCore.getState().tasks).toEqual({})
    } finally {
      stop()
    }
  })

  it('ignores an endpoint that arrives after stop', async () => {
    const antumi = window.antumi
    if (!antumi) throw new Error('missing bridge')
    let answer: ((value: unknown) => void) | undefined
    antumi.getCoreEndpoint = vi.fn(() => new Promise((resolve) => { answer = resolve }))
    vi.mocked(connectRpc).mockImplementation(() => new Promise<RpcConnection>(() => {}))
    const stop = startCoreConnection()
    try {
      await vi.waitFor(() => expect(answer).toBeDefined())
      stop()
      answer?.(endpoint)
      await new Promise((resolve) => setTimeout(resolve, 20))
      expect(connectRpc).not.toHaveBeenCalled()
      expect(useCore.getState().connection).toBe('connecting')
    } finally {
      stop()
    }
  })

  it('does not publish connected when stopped while the initial lists are loading', async () => {
    const { rpc, sent, client, close } = requestConnection()
    vi.mocked(connectRpc).mockResolvedValue(rpc)
    const stop = startCoreConnection('requests')
    try {
      await vi.waitFor(() => expect(sent.some((request) => request.method === 'tasks.list')).toBe(true))
      stop()
      expect(close).toHaveBeenCalledOnce()
      const tasks = sent.find((request) => request.method === 'tasks.list')
      if (!tasks) throw new Error('missing tasks request')
      client.receive(JSON.stringify({ jsonrpc: '2.0', id: tasks.id, result: [] }))
      await vi.waitFor(() => expect(sent.some((request) => request.method === 'conversations.list')).toBe(true))
      const conversations = sent.find((request) => request.method === 'conversations.list')
      if (!conversations) throw new Error('missing conversations request')
      client.receive(JSON.stringify({ jsonrpc: '2.0', id: conversations.id, result: [] }))
      await new Promise((resolve) => setTimeout(resolve, 20))
      expect(useCore.getState().connection).not.toBe('connected')
      expect(useCore.getState().rpc).toBeNull()
    } finally {
      stop()
    }
  })

  it('keeps cached providers when the request popup starts its partial connection', async () => {
    const cached = { environment: environment(4), modelProviders: [{ id: 'p1', name: 'Cached' }] }
    localStorage.setItem(bootCacheKey('local'), JSON.stringify(cached))
    vi.mocked(connectRpc).mockImplementation(async () => {
      const client = createRpcClient((frame) => {
        const request = JSON.parse(frame)
        if (request.method !== 'tasks.list' && request.method !== 'conversations.list') return
        queueMicrotask(() => client.receive(JSON.stringify({ jsonrpc: '2.0', id: request.id, result: [] })))
      })
      return { ...client, features: [], close: vi.fn(), closed: new Promise(() => {}) }
    })
    const stop = startCoreConnection('requests')
    try {
      await vi.waitFor(() => expect(useCore.getState().connection).toBe('connected'))
      await new Promise((resolve) => setTimeout(resolve, 450))
      const forCache = JSON.parse(localStorage.getItem(bootCacheKey('local')) ?? '{}')
      expect(forCache.modelProviders).toEqual(cached.modelProviders)
      expect(forCache.environment).toEqual(cached.environment)
      expect(useCore.getState().modelProviders).toEqual([])
    } finally {
      stop()
    }
  })

  it('resolves the running backend before a secondary window hydrates caches after a previous fallback', async () => {
    const remoteTask = Task.parse({ ...task, id: 'remote-task', title: 'Remote' })
    const localTask = Task.parse({ ...task, id: 'local-task', title: 'Local' })
    localStorage.setItem('antumi.backend-cache-scope.v1', 'local')
    localStorage.setItem('antumi.boot-cache.v2:local', JSON.stringify({ tasks: { [localTask.id]: localTask } }))
    localStorage.setItem('antumi.boot-cache.v2:wsl:Ubuntu', JSON.stringify({ tasks: { [remoteTask.id]: remoteTask } }))
    let answer: ((value: unknown) => void) | undefined
    const backendLocation = vi.fn(() => new Promise((resolve) => { answer = resolve }))
    vi.stubGlobal('window', {
      antumi: { getCoreEndpoint: vi.fn(() => new Promise(() => {})), backendLocation },
      localStorage,
      addEventListener() {},
      removeEventListener() {}
    })
    vi.resetModules()
    const fresh = await import('./core-store')
    const freshCache = await import('./backend-cache')
    const freshBoot = await import('./boot-cache')
    expect(freshCache.cacheScopeReady()).toBe(false)
    expect(fresh.useCore.getState().tasks).toEqual({})
    const stop = fresh.startCoreConnection('requests')
    try {
      await vi.waitFor(() => expect(backendLocation).toHaveBeenCalledOnce())
      expect(fresh.useCore.getState().tasks).toEqual({})
      answer?.({ wsl: true, ssh: false, chosen: { kind: 'wsl', distro: 'Ubuntu' }, running: 'wsl', distros: [], problem: null })
      await vi.waitFor(() => expect(freshCache.activeCacheScope()).toBe('wsl:Ubuntu'))
      await vi.waitFor(() => expect(fresh.useCore.getState().tasks).toEqual({ [remoteTask.id]: remoteTask }))
      expect(freshCache.cacheScopeReady()).toBe(true)
      expect(freshBoot.readBootCache().tasks).toEqual({ [remoteTask.id]: remoteTask })
    } finally {
      stop()
    }
  })

})
