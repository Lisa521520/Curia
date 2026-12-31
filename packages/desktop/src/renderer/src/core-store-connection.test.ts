// Modified for Curia; see MODIFICATIONS.md.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { connectRpc, createRpcClient, PROTOCOL_VERSION, Task, type Environment, type RpcConnection } from '@antumi/protocol'
import { bootCacheKey, setCacheScope } from './backend-cache'
import { refreshEnvironment, startCoreConnection, useCore } from './core-store'
import { t } from './i18n'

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

type EnvironmentRequest = {
  refresh: boolean
  resolve: (environment: Environment) => void
  reject: (message: string) => void
}

// A core with only the environment feature: every list answers empty (usage unavailable), and each
// environment scan waits until the test answers it, so its timing is deterministic.
function environmentRpc() {
  const environmentRequests: EnvironmentRequest[] = []
  let client: ReturnType<typeof createRpcClient> | null = null
  let finishClosed: (() => void) | null = null
  const base = createRpcClient((frame) => {
    const request = JSON.parse(frame) as { id: number; method: string; params?: { refresh?: boolean } }
    if (request.method === 'system.environment') {
      environmentRequests.push({
        refresh: request.params?.refresh === true,
        resolve: (environment) => { client?.receive(JSON.stringify({ jsonrpc: '2.0', id: request.id, result: environment })) },
        reject: (message) => { client?.receive(JSON.stringify({ jsonrpc: '2.0', id: request.id, error: { code: -32000, message } })) }
      })
      return
    }
    const reply = request.method === 'usage.list'
      ? { jsonrpc: '2.0', id: request.id, error: { code: -32000, message: 'usage unavailable' } }
      : { jsonrpc: '2.0', id: request.id, result: [] }
    queueMicrotask(() => { client?.receive(JSON.stringify(reply)) })
  })
  client = base
  const close = vi.fn()
  const closed = new Promise<void>((resolve) => { finishClosed = () => resolve() })
  const rpc: RpcConnection = { ...base, features: ['environment'], close, closed }
  return { rpc, close, environmentRequests, disconnect: () => { finishClosed?.() } }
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

  it('keeps the cached environment visible until this connection’s own scan settles', async () => {
    const { rpc, environmentRequests } = environmentRpc()
    vi.mocked(connectRpc).mockResolvedValue(rpc)
    const cached = environment(1)
    useCore.setState({ environment: cached })
    const stop = startCoreConnection()
    try {
      await vi.waitFor(() => expect(useCore.getState().connection).toBe('connected'))
      expect(environmentRequests).toHaveLength(1)
      expect(useCore.getState()).toMatchObject({ environment: cached, environmentSettled: false, environmentError: null })

      const fresh = environment(2)
      environmentRequests[0]!.resolve(fresh)
      await vi.waitFor(() => expect(useCore.getState().environmentSettled).toBe(true))
      expect(useCore.getState()).toMatchObject({ environment: fresh, environmentSettled: true, environmentError: null })
    } finally {
      stop()
    }
  })

  it('settles a failed environment scan while keeping the cached environment', async () => {
    const { rpc, environmentRequests } = environmentRpc()
    vi.mocked(connectRpc).mockResolvedValue(rpc)
    const cached = environment(1)
    useCore.setState({ environment: cached })
    const stop = startCoreConnection()
    try {
      await vi.waitFor(() => expect(useCore.getState().connection).toBe('connected'))
      expect(useCore.getState()).toMatchObject({ environmentSettled: false, environmentError: null })

      environmentRequests[0]!.reject('scan failed')
      await vi.waitFor(() => expect(useCore.getState().environmentSettled).toBe(true))
      // The failure still settles the scan, so the startup skeleton is not held until its timeout,
      // and the old list stays on screen instead of being replaced by an empty one.
      expect(useCore.getState()).toMatchObject({ environment: cached, environmentError: 'scan failed', error: null, connection: 'connected' })
    } finally {
      stop()
    }
  })

  it('clears settlement on reconnect while keeping the last scan on screen', async () => {
    const first = environmentRpc()
    const second = environmentRpc()
    vi.mocked(connectRpc).mockResolvedValueOnce(first.rpc).mockResolvedValueOnce(second.rpc).mockImplementation(() => new Promise<RpcConnection>(() => {}))
    const stop = startCoreConnection()
    try {
      await vi.waitFor(() => expect(useCore.getState().connection).toBe('connected'))
      const scanned = environment(1)
      first.environmentRequests[0]!.resolve(scanned)
      await vi.waitFor(() => expect(useCore.getState().environmentSettled).toBe(true))
      expect(useCore.getState().environment).toEqual(scanned)

      first.disconnect()
      await vi.waitFor(() => expect(useCore.getState().connection).toBe('connecting'))
      expect(useCore.getState()).toMatchObject({ rpc: null, environment: scanned, environmentSettled: false, environmentError: null })
      await vi.waitFor(() => expect(second.environmentRequests).toHaveLength(1), { timeout: 3000 })
      await vi.waitFor(() => expect(useCore.getState().connection).toBe('connected'))
      // The cached scan stays for continuity, but it is not this new connection's answer.
      expect(useCore.getState()).toMatchObject({ environment: scanned, environmentSettled: false })

      const fresh = environment(2)
      second.environmentRequests[0]!.resolve(fresh)
      await vi.waitFor(() => expect(useCore.getState().environmentSettled).toBe(true))
      expect(useCore.getState()).toMatchObject({ environment: fresh, environmentSettled: true, environmentError: null })
    } finally {
      stop()
    }
  })

  it('ignores the previous connection’s late scan while the new connection is still scanning', async () => {
    const first = environmentRpc()
    const second = environmentRpc()
    vi.mocked(connectRpc).mockResolvedValueOnce(first.rpc).mockResolvedValueOnce(second.rpc).mockImplementation(() => new Promise<RpcConnection>(() => {}))
    const cached = environment(1)
    useCore.setState({ environment: cached })
    const stop = startCoreConnection()
    try {
      await vi.waitFor(() => expect(useCore.getState().connection).toBe('connected'))
      expect(first.environmentRequests).toHaveLength(1)
      expect(useCore.getState()).toMatchObject({ environment: cached, environmentSettled: false })

      first.disconnect()
      await vi.waitFor(() => expect(useCore.getState().connection).toBe('connecting'))
      expect(useCore.getState()).toMatchObject({ rpc: null, environment: cached, environmentSettled: false, environmentError: null })
      await vi.waitFor(() => expect(second.environmentRequests).toHaveLength(1), { timeout: 3000 })
      await vi.waitFor(() => expect(useCore.getState().connection).toBe('connected'))
      expect(useCore.getState()).toMatchObject({ environment: cached, environmentSettled: false })

      // The old connection answers late: it must neither settle nor replace the new connection’s scan.
      first.environmentRequests[0]!.resolve(environment(2))
      await new Promise((resolve) => setTimeout(resolve, 20))
      expect(useCore.getState()).toMatchObject({ environment: cached, environmentSettled: false, environmentError: null })

      const fresh = environment(3)
      second.environmentRequests[0]!.resolve(fresh)
      await vi.waitFor(() => expect(useCore.getState().environmentSettled).toBe(true))
      expect(useCore.getState()).toMatchObject({ environment: fresh, environmentSettled: true, environmentError: null })
    } finally {
      stop()
    }
  })

  it('ignores a previous connection’s late scan failure after the new connection settled', async () => {
    const first = environmentRpc()
    const second = environmentRpc()
    vi.mocked(connectRpc).mockResolvedValueOnce(first.rpc).mockResolvedValueOnce(second.rpc).mockImplementation(() => new Promise<RpcConnection>(() => {}))
    const stop = startCoreConnection()
    try {
      await vi.waitFor(() => expect(useCore.getState().connection).toBe('connected'))
      first.disconnect()
      await vi.waitFor(() => expect(second.environmentRequests).toHaveLength(1), { timeout: 3000 })
      await vi.waitFor(() => expect(useCore.getState().connection).toBe('connected'))

      const fresh = environment(2)
      second.environmentRequests[0]!.resolve(fresh)
      await vi.waitFor(() => expect(useCore.getState().environmentSettled).toBe(true))
      first.environmentRequests[0]!.reject('old scan failed')
      await new Promise((resolve) => setTimeout(resolve, 20))
      expect(useCore.getState()).toMatchObject({ environment: fresh, environmentSettled: true, environmentError: null, error: null })
    } finally {
      stop()
    }
  })
})

describe('refreshing the environment', () => {
  it('replaces the cached environment and clears an earlier failure once the refresh answers', async () => {
    const { rpc, environmentRequests } = environmentRpc()
    const cached = environment(1)
    useCore.setState({ rpc, connection: 'connected', environment: cached, environmentSettled: true, environmentError: 'previous failure' })
    const refresh = refreshEnvironment()
    await vi.waitFor(() => expect(environmentRequests).toHaveLength(1))
    expect(environmentRequests[0]!.refresh).toBe(true)
    // A retry keeps the old error visible until the new scan actually settles.
    expect(useCore.getState()).toMatchObject({ environment: cached, environmentSettled: true, environmentError: 'previous failure' })

    const fresh = environment(2)
    environmentRequests[0]!.resolve(fresh)
    await refresh
    expect(useCore.getState()).toMatchObject({ environment: fresh, environmentSettled: true, environmentError: null })
  })

  it('turns a failed refresh into a settled error while keeping the cached environment', async () => {
    const { rpc, environmentRequests } = environmentRpc()
    const cached = environment(1)
    useCore.setState({ rpc, connection: 'connected', environment: cached, environmentSettled: true, environmentError: null })
    const refresh = refreshEnvironment()
    await vi.waitFor(() => expect(environmentRequests).toHaveLength(1))

    environmentRequests[0]!.reject('scan failed')
    await refresh
    expect(useCore.getState()).toMatchObject({ environment: cached, environmentSettled: true, environmentError: 'scan failed', error: 'scan failed' })
  })

  it('settles a failed first scan without leaving the home page scanning forever', async () => {
    const { rpc, environmentRequests } = environmentRpc()
    useCore.setState({ rpc, connection: 'connected', environment: null, environmentSettled: false, environmentError: null })
    const refresh = refreshEnvironment()
    await vi.waitFor(() => expect(environmentRequests).toHaveLength(1))

    environmentRequests[0]!.reject('scan failed')
    await refresh
    expect(useCore.getState()).toMatchObject({ environment: null, environmentSettled: true, environmentError: 'scan failed', error: 'scan failed' })
  })

  it('reports an unavailable connection instead of leaving the refresh pending', async () => {
    useCore.setState({ rpc: null, connection: 'waiting-for-core', environment: null, environmentSettled: false, environmentError: null })
    await refreshEnvironment()
    const message = t('coreStore.notConnectedToAntumiCore')
    expect(useCore.getState()).toMatchObject({ environmentSettled: true, environmentError: message, error: message })
  })

  it('ignores a refresh that answers after the connection was replaced', async () => {
    const first = environmentRpc()
    const second = environmentRpc()
    const cached = environment(1)
    useCore.setState({ rpc: first.rpc, connection: 'connected', environment: cached, environmentSettled: false, environmentError: null })
    const refresh = refreshEnvironment()
    await vi.waitFor(() => expect(first.environmentRequests).toHaveLength(1))
    useCore.setState({ rpc: second.rpc, connection: 'connecting', environment: cached, environmentSettled: false, environmentError: null })

    first.environmentRequests[0]!.resolve(environment(2))
    await refresh
    expect(useCore.getState()).toMatchObject({ rpc: second.rpc, environment: cached, environmentSettled: false, environmentError: null, error: null })
  })

  it('drops a refresh failure from a connection that has since been replaced', async () => {
    const first = environmentRpc()
    const second = environmentRpc()
    const cached = environment(1)
    useCore.setState({ rpc: first.rpc, connection: 'connected', environment: cached, environmentSettled: false, environmentError: null })
    const refresh = refreshEnvironment()
    await vi.waitFor(() => expect(first.environmentRequests).toHaveLength(1))
    useCore.setState({ rpc: second.rpc, connection: 'connecting', environment: cached, environmentSettled: false, environmentError: null })

    first.environmentRequests[0]!.reject('stale failure')
    await refresh
    expect(useCore.getState()).toMatchObject({ rpc: second.rpc, environment: cached, environmentSettled: false, environmentError: null, error: null })
  })

  it('lets a successful retry stand when the first scan answers late', async () => {
    const { rpc, environmentRequests } = environmentRpc()
    vi.mocked(connectRpc).mockResolvedValue(rpc)
    const stop = startCoreConnection()
    try {
      await vi.waitFor(() => expect(useCore.getState().connection).toBe('connected'))
      expect(environmentRequests.map((request) => request.refresh)).toEqual([false])

      const refresh = refreshEnvironment()
      await vi.waitFor(() => expect(environmentRequests).toHaveLength(2))
      expect(environmentRequests[1]!.refresh).toBe(true)
      const fresh = environment(5)
      environmentRequests[1]!.resolve(fresh)
      await refresh
      expect(useCore.getState()).toMatchObject({ environment: fresh, environmentSettled: true, environmentError: null })

      environmentRequests[0]!.reject('old scan failed')
      await new Promise((resolve) => setTimeout(resolve, 20))
      expect(useCore.getState()).toMatchObject({ environment: fresh, environmentSettled: true, environmentError: null, error: null })
    } finally {
      stop()
    }
  })
})
