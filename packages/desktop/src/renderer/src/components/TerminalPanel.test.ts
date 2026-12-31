import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { createRpcClient, type RpcConnection, type Terminal } from '@antumi/protocol'

vi.hoisted(() => {
  vi.stubGlobal('window', { antumi: undefined, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel' })
})
// Read the live store when rendering on the server, as the other component tests do.
vi.mock('zustand', async (original) => {
  const zustand = await original<typeof import('zustand')>()
  const make = <T>(initializer: StateCreator<T>) => {
    const store = zustand.create(initializer)
    return Object.assign((selector?: (state: T) => unknown) => (selector ? selector(store.getState()) : store.getState()), store)
  }
  return { ...zustand, create: <T>(initializer?: StateCreator<T>) => (initializer ? make(initializer) : make) }
})

const { TerminalPanel, terminalPanelBody } = await import('./TerminalPanel')
const { openTerminal, toggleTerminalPanel, useCore } = await import('../core-store')
const { setLocale, t } = await import('../i18n')

const terminal: Terminal = { id: '00000001-0000-4000-8000-000000000000', sessionId: 'session-1', cwd: '/project', title: 'project', createdAt: 0 }
const otherTerminal: Terminal = { ...terminal, id: '00000002-0000-4000-8000-000000000000', sessionId: 'session-2', title: 'other' }

function mockRpc(): { rpc: RpcConnection; sent: Array<{ id: number; method: string; params: unknown }> } {
  const sent: Array<{ id: number; method: string; params: unknown }> = []
  const client = createRpcClient((frame) => sent.push(JSON.parse(frame)))
  return { rpc: { ...client, features: [], close() {}, closed: new Promise(() => {}) }, sent }
}

const render = () => renderToStaticMarkup(createElement(TerminalPanel))

beforeEach(() => {
  setLocale('zh-CN')
  useCore.setState(useCore.getInitialState(), true)
})

describe('what the terminal panel shows without a terminal', () => {
  it('shows opening rather than the empty state while a shell is being opened', () => {
    expect(terminalPanelBody({ hasTerminal: false, opening: true, connected: true })).toEqual({ kind: 'opening' })
  })

  it('shows the empty state only once the connection is up and nothing is opening', () => {
    expect(terminalPanelBody({ hasTerminal: false, opening: false, connected: true })).toEqual({ kind: 'empty' })
  })

  it('waits for the connection instead of claiming there are no terminals', () => {
    expect(terminalPanelBody({ hasTerminal: false, opening: false, connected: false })).toEqual({ kind: 'connecting' })
    // An existing terminal stays on screen even while reconnecting or while another tab opens.
    expect(terminalPanelBody({ hasTerminal: true, opening: false, connected: false })).toEqual({ kind: 'terminal' })
    expect(terminalPanelBody({ hasTerminal: true, opening: true, connected: true })).toEqual({ kind: 'terminal' })
  })
})

describe('terminal panel rendering', () => {
  it('shows the opening line and busy state before the first terminal exists', () => {
    useCore.setState({ connection: 'connected', terminalPanelOpen: true, openingTerminals: 1 })
    const html = render()
    expect(html).toContain(t('InstalledAgentsSettings.openingTerminal'))
    expect(html).toContain('aria-busy="true"')
    expect(html).not.toContain(t('TerminalPanel.noOpenTerminals'))
  })

  it('shows the empty line once the connection is up and no shell is opening', () => {
    useCore.setState({ connection: 'connected', terminalPanelOpen: true })
    const html = render()
    expect(html).toContain(t('TerminalPanel.noOpenTerminals'))
    expect(html).not.toContain(t('InstalledAgentsSettings.openingTerminal'))
    expect(html).not.toContain('aria-busy="true"')
  })

  it('shows the connection state in a panel window that opens before core answers', () => {
    useCore.setState({ connection: 'connecting', terminalPanelOpen: true })
    const html = render()
    expect(html).toContain(t('PortsPanel.notConnected'))
    expect(html).toContain('aria-busy="true"')
    expect(html).not.toContain(t('TerminalPanel.noOpenTerminals'))
  })

  it('keeps an open terminal visible while another one is opening', () => {
    useCore.setState({ connection: 'connected', terminalPanelOpen: true, terminals: [terminal], activeTerminalId: terminal.id, openingTerminals: 1 })
    const html = render()
    expect(html).toContain(terminal.title)
    expect(html).not.toContain(t('InstalledAgentsSettings.openingTerminal'))
  })

  it('keeps the terminal surface on screen and says it is reconnecting while core is away', () => {
    useCore.setState({ rpc: null, connection: 'connecting', terminalPanelOpen: true, terminals: [terminal], activeTerminalId: terminal.id })
    const html = render()
    expect(html).toContain('class="terminal"')
    expect(html).toContain('class="terminal-frame"')
    expect(html).toContain(terminal.title)
    expect(html).toContain(t('PortsPanel.notConnected'))
    expect(html).toContain('role="status"')
    expect(html).toContain('data-connection="reconnecting"')
    expect(html).not.toContain(t('InstalledAgentsSettings.openingTerminal'))
  })

  it('drops the reconnect notice once a connection is back, keeping the same terminal surface', () => {
    const { rpc } = mockRpc()
    useCore.setState({ rpc, connection: 'connected', terminalPanelOpen: true, terminals: [terminal], activeTerminalId: terminal.id })
    const html = render()
    expect(html).toContain('class="terminal"')
    expect(html).toContain(terminal.title)
    expect(html).not.toContain(t('PortsPanel.notConnected'))
    expect(html).not.toContain('data-connection="reconnecting"')
  })
})

describe('opening a shell from the panel', () => {
  it('shows opening until terminals.open answers, then the new terminal', async () => {
    const { rpc, sent } = mockRpc()
    useCore.setState({ rpc, connection: 'connected' })
    const opening = toggleTerminalPanel()
    expect(useCore.getState()).toMatchObject({ terminalPanelOpen: true, openingTerminals: 1, terminals: [], activeTerminalId: null, error: null })
    expect(sent[0]).toMatchObject({ method: 'terminals.open' })
    expect(render()).not.toContain(t('TerminalPanel.noOpenTerminals'))

    rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[0]?.id, result: terminal }))
    await opening
    expect(useCore.getState()).toMatchObject({ terminalPanelOpen: true, openingTerminals: 0, activeTerminalId: terminal.id, terminals: [terminal], error: null })
    const html = render()
    expect(html).toContain(terminal.title)
    expect(html).not.toContain(t('InstalledAgentsSettings.openingTerminal'))
  })

  it('reports a failed open and leaves the opening state instead of spinning', async () => {
    const { rpc, sent } = mockRpc()
    useCore.setState({ rpc, connection: 'connected' })
    const opening = toggleTerminalPanel()
    expect(useCore.getState().openingTerminals).toBe(1)

    rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[0]?.id, error: { code: -32000, message: 'daemon unavailable' } }))
    await opening
    expect(useCore.getState()).toMatchObject({ openingTerminals: 0, terminals: [], terminalPanelOpen: true, error: 'daemon unavailable' })
    const html = render()
    expect(html).not.toContain(t('InstalledAgentsSettings.openingTerminal'))
    expect(html).toContain(t('TerminalPanel.noOpenTerminals'))
  })

  it('does not report opening when there is no connection to open with', async () => {
    await openTerminal()
    expect(useCore.getState()).toMatchObject({ openingTerminals: 0, error: t('coreStore.notConnectedToAntumiCore') })
  })

  it('does not start a second shell when the panel is toggled back open while its shell is opening', async () => {
    const { rpc, sent } = mockRpc()
    useCore.setState({ rpc, connection: 'connected' })
    const first = toggleTerminalPanel()
    expect(useCore.getState()).toMatchObject({ terminalPanelOpen: true, openingTerminals: 1 })
    await toggleTerminalPanel()
    expect(useCore.getState().terminalPanelOpen).toBe(false)
    await toggleTerminalPanel()
    expect(useCore.getState()).toMatchObject({ terminalPanelOpen: true, openingTerminals: 1 })
    expect(sent.filter((frame) => frame.method === 'terminals.open')).toHaveLength(1)

    rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[0]?.id, result: terminal }))
    await first
    expect(useCore.getState()).toMatchObject({ openingTerminals: 0, terminals: [terminal], activeTerminalId: terminal.id })
  })

  it('keeps opening until every overlapping open settles', async () => {
    const { rpc, sent } = mockRpc()
    useCore.setState({ rpc, connection: 'connected' })
    const first = openTerminal('/first')
    const second = openTerminal('/second')
    expect(useCore.getState().openingTerminals).toBe(2)
    expect(sent.map((frame) => frame.method)).toEqual(['terminals.open', 'terminals.open'])

    rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[0]?.id, result: terminal }))
    await first
    expect(useCore.getState()).toMatchObject({ openingTerminals: 1, terminals: [terminal], activeTerminalId: terminal.id })
    expect(render()).toContain(terminal.title)

    rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[1]?.id, result: otherTerminal }))
    await second
    expect(useCore.getState()).toMatchObject({ openingTerminals: 0, terminals: [terminal, otherTerminal], activeTerminalId: otherTerminal.id })
  })
})
