import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createRpcClient, Task, type ListeningPort, type RpcClient, type RpcConnection } from '@antumi/protocol'
import { openPort, portGroups, portKey, portUrl, portScanFailure, refreshPortsNow, samePortTab, startPortPolling, stopPort, usePorts } from './port-state'
import { setPortsMaximized, showBrowserTab, showTerminal, toggleBrowserPanel, togglePortsPanel, toggleTerminalPanel, useCore } from './core-store'
import { ALL_TABS, useBrowserTabs } from './browser-state'

const port: ListeningPort = { sessionId: 'session', pid: 123, startedAt: 'start', port: 3000, address: '127.0.0.1', command: 'node', canStop: true, terminalId: null, conversationId: null, taskId: null, label: null, cwd: '/project' }
beforeEach(() => useCore.setState(useCore.getInitialState(), true))

type Sent = { id: number; method: string; params: unknown }

function connect(features: readonly string[]): { rpc: RpcConnection; client: RpcClient; sent: Sent[] } {
  const sent: Sent[] = []
  const client = createRpcClient((frame) => { sent.push(JSON.parse(frame)) })
  const rpc: RpcConnection = { ...client, features, close() {}, closed: new Promise(() => {}) }
  useCore.setState({ rpc, connection: 'connected' })
  return { rpc, client, sent }
}

function at(sent: Sent[], index: number): Sent {
  const request = sent[index]
  if (!request) throw new Error(`no request at ${index}`)
  return request
}

function answer(client: RpcClient, request: Sent, outcome: { result: unknown } | { error: string }): void {
  const frame = 'error' in outcome
    ? { jsonrpc: '2.0', id: request.id, error: { code: -32000, message: outcome.error } }
    : { jsonrpc: '2.0', id: request.id, result: outcome.result }
  client.receive(JSON.stringify(frame))
}

async function flush(): Promise<void> {
  for (let i = 0; i < 10; i++) await Promise.resolve()
}

describe('port presentation', () => {
  it.each([['*','http://127.0.0.1:3000/'], ['0.0.0.0','http://127.0.0.1:3000/'], ['::','http://[::1]:3000/'], ['::1','http://[::1]:3000/'], ['127.0.0.1','http://127.0.0.1:3000/']])('opens %s on a usable local address', (address, url) => {
    expect(portUrl({ ...port, address })).toBe(url)
  })

  it('distinguishes a port reused by a new process and IPv4/IPv6 listeners', () => {
    expect(portKey(port)).not.toBe(portKey({ ...port, startedAt: 'later' }))
    expect(portKey(port)).not.toBe(portKey({ ...port, address: '::1' }))
  })

  it('reuses a tab on any loopback spelling of the same port and scheme, whatever its current path', () => {
    const local = { ...port, address: '0.0.0.0', port: 5173 }
    expect(samePortTab('http://localhost:5173/dashboard', local)).toBe(true)
    expect(samePortTab('http://127.0.0.1:5173/', local)).toBe(true)
    expect(samePortTab('https://localhost:5173/', local)).toBe(false)
    expect(samePortTab('http://localhost:5174/', local)).toBe(false)
    expect(samePortTab('not a url', local)).toBe(false)
    expect(samePortTab('http://[::1]:5173/x', { ...port, address: '::', port: 5173 })).toBe(true)
  })

  it('groups services by task, while keeping unrelated terminals distinct', () => {
    const task = Task.parse({ id: 'task', title: 'Login page', details: '', status: 'running', agent: 'claude', repos: [], dependsOn: [], createdAt: 0, updatedAt: 0 })
    const groups = portGroups([{ ...port, taskId: task.id }, { ...port, taskId: task.id, port: 8080 }, { ...port, sessionId: 'another' }], { task }, {}, [])
    expect(groups.map((each) => [each.title, each.ports.length])).toEqual([['Login page', 2], ['终端', 1]])
  })

  it('keeps the ports from the last successful scan when a scan fails', () => {
    const previous = { ports: [{ ...port, label: 'Frontend' }], problem: null }
    expect(portScanFailure(previous, new Error('scan timed out'))).toEqual({ ports: previous.ports, problem: 'scan timed out' })
    expect(portScanFailure(previous, 'not available')).toEqual({ ports: previous.ports, problem: 'not available' })
  })
})

describe('port scanning', () => {
  it('keeps the newest scan when an older scan answers last', async () => {
    const { client, sent } = connect(['ports'])
    const known = { ...port, port: 4000 }
    const fresh = { ports: [], problem: null }
    usePorts.setState({ list: { ports: [known], problem: null }, loading: false })
    const older = refreshPortsNow()
    const newer = refreshPortsNow()
    const first = at(sent, 0)
    const second = at(sent, 1)
    expect([first.method, second.method]).toEqual(['ports.list', 'ports.list'])
    expect(usePorts.getState().loading).toBe(true)
    answer(client, second, { result: fresh })
    await newer
    expect(usePorts.getState()).toMatchObject({ loading: false, list: fresh })
    // The older scan comes back with the port that the newer scan no longer found.
    answer(client, first, { result: { ports: [port], problem: null } })
    await older
    expect(usePorts.getState()).toMatchObject({ loading: false, list: fresh })
  })

  it('lets only the newest scan decide loading and the reported problem', async () => {
    const { client, sent } = connect(['ports'])
    usePorts.setState({ list: { ports: [port], problem: 'old scan failed' }, loading: false })

    const olderFailure = refreshPortsNow()
    const newerSuccess = refreshPortsNow()
    answer(client, at(sent, 1), { result: { ports: [], problem: null } })
    await newerSuccess
    answer(client, at(sent, 0), { error: 'stale scan failed' })
    await olderFailure
    expect(usePorts.getState()).toMatchObject({ loading: false, list: { ports: [], problem: null } })

    const olderSuccess = refreshPortsNow()
    const newerFailure = refreshPortsNow()
    answer(client, at(sent, 2), { result: { ports: [port], problem: null } })
    await olderSuccess
    expect(usePorts.getState()).toMatchObject({ loading: true, list: { ports: [], problem: null } })
    answer(client, at(sent, 3), { error: 'new scan failed' })
    await newerFailure
    expect(usePorts.getState()).toMatchObject({ loading: false, list: { ports: [], problem: 'new scan failed' } })
  })

  it('lets a stop scan supersede an in-flight poll and own the next poll', async () => {
    vi.useFakeTimers()
    let stopPolling: (() => void) | undefined
    try {
      const { rpc, client, sent } = connect(['ports'])
      const known = { ...port, port: 4000 }
      usePorts.setState({ list: { ports: [known], problem: null }, loading: false })
      stopPolling = startPortPolling(rpc)
      const poll = at(sent, 0)
      expect(poll.method).toBe('ports.list')
      expect(usePorts.getState().loading).toBe(true)

      const stopping = stopPort(known)
      const stop = at(sent, 1)
      expect(stop.method).toBe('ports.stop')
      answer(client, stop, { result: { ok: true } })
      await flush()
      const refresh = at(sent, 2)
      expect(refresh.method).toBe('ports.list')

      // The stop scan answers first with the port gone.
      answer(client, refresh, { result: { ports: [], problem: null } })
      await stopping
      expect(usePorts.getState()).toMatchObject({ loading: false, list: { ports: [], problem: null } })

      // The stop scan arms the next poll.
      await vi.advanceTimersByTimeAsync(2000)
      const polls = sent.filter((each) => each.method === 'ports.list')
      expect(polls).toHaveLength(3)

      // The poll still in flight answers last with the pre-stop snapshot while that next poll runs.
      // It must not put the stopped port back, and as a superseded scan it must not arm a timer of
      // its own: the next interval stays quiet until the newest poll answers.
      answer(client, poll, { result: { ports: [known], problem: null } })
      await flush()
      expect(usePorts.getState()).toMatchObject({ loading: false, list: { ports: [], problem: null } })
      await vi.advanceTimersByTimeAsync(2000)
      expect(sent.filter((each) => each.method === 'ports.list')).toHaveLength(3)

      answer(client, at(polls, 2), { result: { ports: [], problem: null } })
      await flush()
    } finally {
      stopPolling?.()
      vi.useRealTimers()
    }
  })

  it('keeps known ports through a failed poll and waits before scanning again', async () => {
    vi.useFakeTimers()
    let stopPolling: (() => void) | undefined
    try {
      const { rpc, client, sent } = connect(['ports'])
      usePorts.setState({ list: { ports: [port], problem: null }, loading: false })
      stopPolling = startPortPolling(rpc)
      expect(usePorts.getState().loading).toBe(true)
      answer(client, at(sent, 0), { error: 'scan timed out' })
      await flush()
      expect(usePorts.getState()).toMatchObject({ loading: false, list: { ports: [port], problem: 'scan timed out' } })
      expect(sent).toHaveLength(1)

      await vi.advanceTimersByTimeAsync(2000)
      expect(sent).toHaveLength(2)
      answer(client, at(sent, 1), { result: { ports: [], problem: null } })
      await flush()
      expect(usePorts.getState()).toMatchObject({ loading: false, list: { ports: [], problem: null } })
    } finally {
      stopPolling?.()
      vi.useRealTimers()
    }
  })
})

describe('port panel navigation', () => {
  it('closes inspectors when the port panel opens', () => {
    useCore.setState({ inspectorOpen: true, conversationInspectorOpen: true })
    togglePortsPanel()
    expect(useCore.getState()).toMatchObject({ portsPanelOpen: true, inspectorOpen: false, conversationInspectorOpen: false })
    useCore.setState({ inspectorOpen: true })
    expect(useCore.getState().portsPanelOpen).toBe(false)
  })

  it('stacks two of the three panels, and a third puts the top one away', async () => {
    useCore.setState({ terminals: [{ id: 'terminal', sessionId: 's', cwd: '/p', title: 'dev', createdAt: 0 }] })
    toggleBrowserPanel()
    togglePortsPanel()
    expect(useCore.getState()).toMatchObject({ utilityPanelOrder: ['browser', 'ports'], browserPanelOpen: true, portsPanelOpen: true })
    await toggleTerminalPanel()
    expect(useCore.getState()).toMatchObject({ utilityPanelOrder: ['ports', 'terminal'], browserPanelOpen: false, portsPanelOpen: true, terminalPanelOpen: true })
    showBrowserTab('tab')
    expect(useCore.getState()).toMatchObject({ utilityPanelOrder: ['terminal', 'browser'], portsPanelOpen: false, browserPanelOpen: true })
    // Already up: it stays where it is.
    showTerminal('terminal')
    expect(useCore.getState()).toMatchObject({ utilityPanelOrder: ['terminal', 'browser'], activeTerminalId: 'terminal' })
    await toggleTerminalPanel()
    expect(useCore.getState()).toMatchObject({ utilityPanelOrder: ['browser'], terminalPanelOpen: false })
  })

  it('lets a panel opened beside a maximized one show, back at its size', () => {
    togglePortsPanel()
    setPortsMaximized(true)
    toggleBrowserPanel()
    expect(useCore.getState()).toMatchObject({ utilityPanelOrder: ['ports', 'browser'], portsMaximized: false })
  })

  it('does not leave another utility maximized behind a maximized port panel', () => {
    useCore.setState({ terminalMaximized: true, browserMaximized: true })
    setPortsMaximized(true)
    expect(useCore.getState()).toMatchObject({ portsMaximized: true, terminalMaximized: false, browserMaximized: false })
  })

  it('watches browser ownership before opening a conversation tab and focuses its result', async () => {
    const sent: Array<{ id: number; method: string; params: unknown }> = []
    const client = createRpcClient((frame) => sent.push(JSON.parse(frame)))
    const rpc: RpcConnection = { ...client, features: ['ports', 'browser'], close() {}, closed: new Promise(() => {}) }
    useCore.setState({ rpc, connection: 'connected', portsPanelOpen: true, utilityPanelOrder: ['ports'] })
    const operation = openPort({ ...port, conversationId: '11111111-1111-4111-8111-111111111111' })
    const watch = sent[0]
    if (!watch) throw new Error('no watch request')
    expect(watch.method).toBe('browser.watchAll')
    client.receive(JSON.stringify({ jsonrpc: '2.0', id: watch.id, result: [] }))
    await Promise.resolve()
    await Promise.resolve()
    const open = sent[1]
    if (!open) throw new Error('no open request')
    expect(open).toMatchObject({ method: 'browser.newTab', params: { conversationId: '11111111-1111-4111-8111-111111111111', url: 'http://127.0.0.1:3000/' } })
    client.receive(JSON.stringify({ jsonrpc: '2.0', id: open.id, result: { id: '55555555-5555-4555-8555-555555555555', conversationId: '11111111-1111-4111-8111-111111111111', url: 'http://127.0.0.1:3000/', title: 'Page', active: true, loading: false, createdAt: 0 } }))
    await operation
    // The page opens under the ports it came from.
    expect(useCore.getState()).toMatchObject({ browserPanelOpen: true, portsPanelOpen: true, utilityPanelOrder: ['ports', 'browser'] })
    expect(useCore.getState().error).toBeNull()
  })

  it('keeps known ports through a failed retry and replaces them after a successful one', async () => {
    const sent: Array<{ id: number; method: string; params: unknown }> = []
    const client = createRpcClient((frame) => sent.push(JSON.parse(frame)))
    const rpc: RpcConnection = { ...client, features: ['ports'], close() {}, closed: new Promise(() => {}) }
    useCore.setState({ rpc, connection: 'connected' })
    usePorts.setState({ list: { ports: [port], problem: null }, loading: false })
    const retry = refreshPortsNow()
    const first = sent[0]
    if (!first) throw new Error('no ports.list request')
    expect(first.method).toBe('ports.list')
    expect(usePorts.getState()).toMatchObject({ loading: true, list: { ports: [port] } })
    client.receive(JSON.stringify({ jsonrpc: '2.0', id: first.id, error: { code: -32000, message: 'scan failed' } }))
    await retry
    expect(usePorts.getState().loading).toBe(false)
    expect(usePorts.getState().list.ports).toEqual([port])
    expect(usePorts.getState().list.problem).toBeTruthy()
    const again = refreshPortsNow()
    const second = sent[1]
    if (!second) throw new Error('no second ports.list request')
    const next = { ...port, port: 5173, label: 'Frontend' }
    client.receive(JSON.stringify({ jsonrpc: '2.0', id: second.id, result: { ports: [next], problem: null } }))
    await again
    expect(usePorts.getState()).toMatchObject({ loading: false, list: { ports: [next], problem: null } })
  })
})

describe('opening a port page', () => {
  it('opens one tab when Open Page is clicked twice before the first tab exists', async () => {
    const { client, sent } = connect(['ports', 'browser'])
    useCore.setState({ portsPanelOpen: true, utilityPanelOrder: ['ports'] })
    const target = { ...port, port: 3001 }
    const opened = { id: '55555555-5555-4555-8555-555555555555', conversationId: null, url: 'http://127.0.0.1:3001/', title: 'Page', active: true, loading: false, createdAt: 0 }
    const first = openPort(target)
    const second = openPort({ ...target })
    expect(second).toBe(first)
    const watches = sent.filter((each) => each.method === 'browser.watchAll')
    expect(watches).toHaveLength(1)
    answer(client, at(watches, 0), { result: [] })
    await flush()
    const opens = sent.filter((each) => each.method === 'browser.newTab')
    expect(opens).toHaveLength(1)
    expect(opens[0]?.params).toEqual({ url: 'http://127.0.0.1:3001/' })
    answer(client, at(opens, 0), { result: opened })
    await Promise.all([first, second])
    expect(sent.filter((each) => each.method === 'browser.watchAll')).toHaveLength(1)
    expect(sent.filter((each) => each.method === 'browser.newTab')).toHaveLength(1)
    expect(useCore.getState()).toMatchObject({ browserPanelOpen: true, portsPanelOpen: true, utilityPanelOrder: ['ports', 'browser'], error: null })
  })

  it('reloads an existing same-port tab once and selects it once for two quick clicks', async () => {
    const { client, sent } = connect(['ports', 'browser'])
    useCore.setState({ portsPanelOpen: true, utilityPanelOrder: ['ports'] })
    const existing = { id: '66666666-6666-4666-8666-666666666666', conversationId: null, url: 'http://localhost:3002/dashboard', title: 'Page', active: true, loading: false, userDriving: false, agentActing: false, viewport: null, createdAt: 0 }
    useBrowserTabs.setState({ [ALL_TABS]: { tabs: [existing], selectedId: null } })
    let selections = 0
    const off = useBrowserTabs.subscribe((state) => { if (state[ALL_TABS]?.selectedId === existing.id) selections++ })
    try {
      const target = { ...port, port: 3002 }
      const first = openPort(target)
      const second = openPort(target)
      const watches = sent.filter((each) => each.method === 'browser.watchAll')
      expect(watches).toHaveLength(1)
      answer(client, at(watches, 0), { result: [existing] })
      await flush()
      const navigates = sent.filter((each) => each.method === 'browser.userNavigate')
      expect(navigates).toHaveLength(1)
      expect(navigates[0]?.params).toEqual({ tabId: existing.id, to: { history: 'reload' } })
      expect(sent.filter((each) => each.method === 'browser.newTab')).toHaveLength(0)
      answer(client, at(navigates, 0), { result: existing })
      await Promise.all([first, second])
      expect(selections).toBe(1)
    } finally {
      off()
      useBrowserTabs.setState({})
    }
  })

  it('opens a tab again after the previous attempt failed', async () => {
    const { client, sent } = connect(['ports', 'browser'])
    useCore.setState({ portsPanelOpen: true, utilityPanelOrder: ['ports'] })
    const target = { ...port, port: 3003 }
    const failed = openPort(target)
    const firstWatch = at(sent, 0)
    expect(firstWatch.method).toBe('browser.watchAll')
    answer(client, firstWatch, { result: [] })
    await flush()
    const firstOpen = at(sent, 1)
    expect(firstOpen.method).toBe('browser.newTab')
    answer(client, firstOpen, { error: 'browser is not ready' })
    await failed
    expect(useCore.getState().error).toBeTruthy()

    const retried = openPort(target)
    expect(retried).not.toBe(failed)
    const watches = sent.filter((each) => each.method === 'browser.watchAll')
    expect(watches).toHaveLength(2)
    answer(client, at(watches, 1), { result: [] })
    await flush()
    const opens = sent.filter((each) => each.method === 'browser.newTab')
    expect(opens).toHaveLength(2)
    answer(client, at(opens, 1), { result: { id: '77777777-7777-4777-8777-777777777777', conversationId: null, url: 'http://127.0.0.1:3003/', title: 'Page', active: true, loading: false, createdAt: 0 } })
    await retried
    expect(useCore.getState().browserPanelOpen).toBe(true)
  })
})
