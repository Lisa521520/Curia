import { beforeEach, describe, expect, it } from 'vitest'
import { createRpcClient, Task, type ListeningPort, type RpcConnection } from '@antumi/protocol'
import { portGroups, portKey, portUrl, openPort, portScanFailure, refreshPortsNow, samePortTab, usePorts } from './port-state'
import { setPortsMaximized, showBrowserTab, showTerminal, toggleBrowserPanel, togglePortsPanel, toggleTerminalPanel, useCore } from './core-store'

const port: ListeningPort = { sessionId: 'session', pid: 123, startedAt: 'start', port: 3000, address: '127.0.0.1', command: 'node', canStop: true, terminalId: null, conversationId: null, taskId: null, label: null, cwd: '/project' }
beforeEach(() => useCore.setState(useCore.getInitialState(), true))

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
