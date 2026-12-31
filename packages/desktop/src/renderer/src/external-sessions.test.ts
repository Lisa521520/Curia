// Modified for Curia; see MODIFICATIONS.md.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRpcClient, type ExternalSession, type RpcConnection } from '@antumi/protocol'
import { externalSessionsKey, setCacheScope } from './backend-cache'
import { useCore } from './core-store'
import { externalSessionsScanDue, loadExternalSessions, RESCAN_INTERVAL_MS, useExternalSessions } from './external-sessions'

const session: ExternalSession = {
  agent: 'dsh', sessionId: 'session-1', cwd: '/work', title: 'Curia notes', firstPrompt: 'notes',
  startedAt: 1, updatedAt: 2, status: 'new', conversationId: null, problem: null, continuation: 'native'
}

let storage: Storage

beforeEach(() => {
  const values = new Map<string, string>()
  storage = {
    get length() { return values.size },
    key: (index) => [...values.keys()][index] ?? null,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, String(value)) },
    removeItem: (key) => { values.delete(key) },
    clear: () => { values.clear() }
  }
  vi.stubGlobal('localStorage', storage)
  vi.stubGlobal('window', { localStorage: storage })
  setCacheScope('local')
  useExternalSessions.setState({ sessions: null, loading: false }, true)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

function connection(): { rpc: RpcConnection; sent: Array<{ id: number; method: string; params: unknown }> } {
  const sent: Array<{ id: number; method: string; params: unknown }> = []
  const client = createRpcClient((frame) => { sent.push(JSON.parse(frame)) })
  return { rpc: { ...client, features: ['session-import'], close() {}, closed: new Promise(() => {}) }, sent }
}

describe('external session scans', () => {
  it('reports a failed scan as a failure and recovers on retry', async () => {
    const { rpc, sent } = connection()
    useCore.setState({ ...useCore.getInitialState(), rpc })
    const first = loadExternalSessions()
    await vi.waitFor(() => expect(sent).toHaveLength(1))
    rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[0]!.id, error: { code: -32000, message: 'scan failed' } }))
    await first
    expect(useExternalSessions.getState()).toMatchObject({ sessions: [], loading: false, failed: true })

    const retry = loadExternalSessions()
    await vi.waitFor(() => expect(sent).toHaveLength(2))
    rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[1]!.id, result: { sessions: [session] } }))
    await retry
    expect(useExternalSessions.getState()).toMatchObject({ sessions: [session], loading: false, failed: false })
  })

  it('keeps the cached sessions when a refresh fails', async () => {
    const { rpc, sent } = connection()
    useCore.setState({ ...useCore.getInitialState(), rpc })
    useExternalSessions.setState({ sessions: [session], loading: false, failed: false })
    const refresh = loadExternalSessions()
    await vi.waitFor(() => expect(sent).toHaveLength(1))
    rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[0]!.id, error: { code: -32000, message: 'scan failed' } }))
    await refresh
    expect(useExternalSessions.getState()).toMatchObject({ sessions: [session], loading: false, failed: true })
  })

  it('swaps cached rows for the running backend without dropping an in-flight or failed scan', () => {
    const { rpc } = connection()
    const localSession = { ...session, sessionId: 'local-session', title: 'Local backend' }
    const remoteSession = { ...session, sessionId: 'remote-session', title: 'Remote backend' }
    storage.setItem(externalSessionsKey('local'), JSON.stringify([localSession]))
    storage.setItem(externalSessionsKey('wsl:Ubuntu'), JSON.stringify([remoteSession]))
    setCacheScope('wsl:Ubuntu')
    useExternalSessions.setState({ owner: rpc, loading: true, sessions: [session], failed: false })
    setCacheScope('local')
    expect(useExternalSessions.getState()).toMatchObject({ owner: rpc, loading: true, sessions: [localSession] })

    useExternalSessions.setState({ loading: false, failed: true, sessions: [remoteSession] })
    setCacheScope('wsl:Ubuntu')
    expect(useExternalSessions.getState()).toMatchObject({ owner: rpc, loading: false, failed: true, sessions: [remoteSession] })
    setCacheScope('local')
    expect(useExternalSessions.getState()).toMatchObject({ owner: rpc, loading: false, failed: true, sessions: [localSession] })
  })

  it('reads the previous scan from the active backend scope', async () => {
    setCacheScope('wsl:Ubuntu')
    storage.setItem(externalSessionsKey('wsl:Ubuntu'), JSON.stringify([session]))
    vi.resetModules()
    const loaded = await import('./external-sessions')
    expect(loaded.useExternalSessions.getState().sessions).toEqual([session])
  })

  it('reuses the scan when the draft page opens again on the same connection', async () => {
    const { rpc, sent } = connection()
    useCore.setState({ ...useCore.getInitialState(), rpc })
    const first = loadExternalSessions()
    await vi.waitFor(() => expect(sent).toHaveLength(1))
    rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[0]!.id, result: { sessions: [session] } }))
    await first

    await loadExternalSessions()
    expect(sent).toHaveLength(1)
  })

  it('reuses a finished scan only until its reuse window passes', async () => {
    const { rpc, sent } = connection()
    useCore.setState({ ...useCore.getInitialState(), rpc })
    useExternalSessions.setState({ sessions: [], loading: false, failed: false, owner: rpc, loadedAt: Date.now() - RESCAN_INTERVAL_MS - 1 })
    const refresh = loadExternalSessions()
    await vi.waitFor(() => expect(sent).toHaveLength(1))
    expect(useExternalSessions.getState()).toMatchObject({ owner: rpc, loading: true })
    rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[0]!.id, result: { sessions: [] } }))
    await refresh
    expect(useExternalSessions.getState()).toMatchObject({ sessions: [], loading: false, failed: false })
    expect(useExternalSessions.getState().loadedAt).toEqual(expect.any(Number))

    await loadExternalSessions()
    expect(sent).toHaveLength(1)
  })
})

describe('external session scan state', () => {
  it('tells a due scan apart from a reused, running, failed or other-connection read', () => {
    const { rpc } = connection()
    const other = connection().rpc
    const now = 1_000_000
    const done = { owner: rpc, loading: false, failed: false, loadedAt: now }
    expect(externalSessionsScanDue(done, rpc, now)).toBe(false)
    expect(externalSessionsScanDue(done, rpc, now + RESCAN_INTERVAL_MS - 1)).toBe(false)
    expect(externalSessionsScanDue(done, rpc, now + RESCAN_INTERVAL_MS)).toBe(true)
    expect(externalSessionsScanDue({ ...done, loadedAt: undefined }, rpc, now)).toBe(false)
    expect(externalSessionsScanDue({ ...done, failed: true }, rpc, now)).toBe(true)
    expect(externalSessionsScanDue({ ...done, loading: true }, rpc, now)).toBe(false)
    expect(externalSessionsScanDue({ ...done, owner: other }, rpc, now)).toBe(true)
    expect(externalSessionsScanDue({ ...done, owner: other, loading: true }, rpc, now)).toBe(true)
    expect(externalSessionsScanDue(done, null, now)).toBe(false)
  })
})
