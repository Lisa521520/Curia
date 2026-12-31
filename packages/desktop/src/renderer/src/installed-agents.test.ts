// Modified for Curia; see MODIFICATIONS.md.
import { describe, expect, it, vi } from 'vitest'
import { AGENT_KINDS, createRpcClient, RpcRequest, type Environment, type EnvironmentCheck, type RpcConnection } from '@antumi/protocol'
import { useCore } from './core-store'
import { agentChoices, detectedAgents, installedAgents, otherInstalledAgent, scannedAgents, startDisabledAgentsMirror } from './installed-agents'
import { usePreferences } from './preferences'

const check = (tool: EnvironmentCheck['tool'], status: EnvironmentCheck['status']): EnvironmentCheck => ({ tool, status, version: null, path: null, signedIn: null })
const environment = (...checks: EnvironmentCheck[]): Environment => ({ checks, searchPath: [], checkedAt: 0 })

describe('installedAgents', () => {
  it('offers every agent until core has looked', () => {
    expect(installedAgents(null)).toEqual(AGENT_KINDS)
  })

  it('offers what core found, a shim it could not ask included', () => {
    expect(installedAgents(environment(check('git', 'ok'), check('claude', 'ok'), check('codex', 'missing')))).toEqual(['claude'])
    expect(installedAgents(environment(check('claude', 'missing'), check('codex', 'unknown')))).toEqual(['codex'])
  })

  it('offers every agent when none is found, so there is something to install', () => {
    expect(installedAgents(environment(check('git', 'ok'), check('claude', 'missing'), check('codex', 'missing')))).toEqual(AGENT_KINDS)
  })

  it('leaves out the agents the user turned off', () => {
    const both = environment(check('claude', 'ok'), check('codex', 'ok'))
    expect(installedAgents(both, ['claude'])).toEqual(['codex'])
    expect(installedAgents(null, ['codex'])).toEqual(AGENT_KINDS.filter((kind) => kind !== 'codex'))
  })

  it('keeps the agents found when every one is off, so there is always a choice', () => {
    expect(installedAgents(environment(check('claude', 'ok'), check('codex', 'missing')), ['claude'])).toEqual(['claude'])
  })
})

describe('scannedAgents', () => {
  it('is empty until core has scanned, then only what it found', () => {
    expect(scannedAgents(null)).toEqual([])
    expect(scannedAgents(environment(check('claude', 'ok'), check('codex', 'missing')))).toEqual(['claude'])
    expect(scannedAgents(environment(check('claude', 'ok'), check('codex', 'unknown')))).toEqual(['claude', 'codex'])
  })

  it('stays empty when nothing was found, rather than offering every agent', () => {
    expect(scannedAgents(environment(check('git', 'ok'), check('claude', 'missing'), check('codex', 'missing')))).toEqual([])
  })

  it('leaves out the agents turned off', () => {
    expect(scannedAgents(environment(check('claude', 'ok'), check('codex', 'ok')), ['claude'])).toEqual(['codex'])
  })
})

describe('detectedAgents', () => {
  it('lists what core found whether or not it is turned off', () => {
    expect(detectedAgents(environment(check('claude', 'ok'), check('codex', 'unknown')))).toEqual(['claude', 'codex'])
  })
})

describe('agentChoices', () => {
  it('offers nothing until a scanning core has answered', () => {
    expect(agentChoices(null, [], true, false)).toMatchObject({ agents: [], scanning: true, failed: false, scansAgents: true })
    expect(agentChoices(null, [], true, true)).toMatchObject({ agents: [], scanning: false, failed: true, scansAgents: true })
  })

  it('offers only what the scan found, including none when nothing was found', () => {
    expect(agentChoices(environment(check('claude', 'ok'), check('codex', 'missing')), [], true, false)).toMatchObject({ agents: ['claude'], scanning: false, failed: false })
    expect(agentChoices(environment(check('claude', 'missing'), check('codex', 'missing')), [], true, false)).toMatchObject({ agents: [], scanning: false, failed: false })
    expect(agentChoices(environment(check('claude', 'ok'), check('codex', 'ok')), ['claude'], true, false)).toMatchObject({ agents: ['codex'], scanning: false, failed: false })
  })

  it('keeps a cached scan while a refresh fails, as the new-conversation page does', () => {
    expect(agentChoices(environment(check('claude', 'ok')), [], true, true)).toMatchObject({ agents: ['claude'], scanning: false, failed: false })
  })

  it('keeps the old full list for a core that cannot scan', () => {
    expect(agentChoices(null, [], false, false)).toMatchObject({ agents: AGENT_KINDS, scanning: false, failed: false, scansAgents: false })
    expect(agentChoices(null, ['codex'], false, false)).toMatchObject({ agents: AGENT_KINDS.filter((kind) => kind !== 'codex'), scanning: false, failed: false })
  })
})

describe('otherInstalledAgent', () => {
  it('names another agent that is here, or none', () => {
    expect(otherInstalledAgent('claude', ['claude', 'codex'])).toBe('codex')
    expect(otherInstalledAgent('claude', ['claude'])).toBeNull()
    expect(otherInstalledAgent('codex', ['claude'])).toBe('claude')
  })
})

describe('startDisabledAgentsMirror', () => {
  it('tells core the agents turned off once it keeps the list, and again on each change', async () => {
    const sent: Array<ReturnType<typeof RpcRequest.parse>> = []
    const client = createRpcClient((frame) => sent.push(RpcRequest.parse(JSON.parse(frame))))
    const rpc: RpcConnection = { ...client, features: [], close() {}, closed: new Promise(() => {}) }
    usePreferences.setState({ disabledAgents: ['codex'] })
    useCore.setState({ rpc, chatSettings: null })
    const stop = startDisabledAgentsMirror()
    // An older core keeps no such list.
    useCore.setState({ chatSettings: { promptSuggestions: true } })
    expect(sent).toEqual([])
    useCore.setState({ chatSettings: { promptSuggestions: true, disabledAgents: [] } })
    expect(sent.map((frame) => frame.params)).toEqual([{ disabledAgents: ['codex'] }])
    useCore.setState({ chatSettings: { promptSuggestions: true, disabledAgents: [] } })
    expect(sent).toHaveLength(1)
    rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[0]?.id, result: { promptSuggestions: true, disabledAgents: ['codex'] } }))
    await expect.poll(() => useCore.getState().chatSettings?.disabledAgents).toEqual(['codex'])
    usePreferences.setState({ disabledAgents: [] })
    expect(sent.map((frame) => frame.params)).toEqual([{ disabledAgents: ['codex'] }, { disabledAgents: [] }])
    stop()
  })

  it('retries a failed write and never lets an old connection overwrite settings', async () => {
    vi.useFakeTimers()
    const sent: Array<ReturnType<typeof RpcRequest.parse>> = []
    const client = createRpcClient((frame) => sent.push(RpcRequest.parse(JSON.parse(frame))))
    const rpc: RpcConnection = { ...client, features: [], close() {}, closed: new Promise(() => {}) }
    usePreferences.setState({ disabledAgents: ['claude'] })
    useCore.setState({ rpc, chatSettings: { promptSuggestions: true, disabledAgents: [] }, error: null })
    const stop = startDisabledAgentsMirror()
    try {
      expect(sent).toHaveLength(1)
      rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[0]!.id, error: { code: -32000, message: 'temporary failure' } }))
      await vi.advanceTimersByTimeAsync(1000)
      expect(sent).toHaveLength(2)
      // Updating other settings in the meantime must not be undone by this acknowledgement.
      useCore.setState({ chatSettings: { promptSuggestions: false, disabledAgents: [] } })
      rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[1]!.id, result: { promptSuggestions: true, disabledAgents: ['claude'] } }))
      await vi.advanceTimersByTimeAsync(0)
      expect(useCore.getState().chatSettings).toMatchObject({ promptSuggestions: false, disabledAgents: ['claude'] })
      // A newly connected core must not receive an old connection's settings response.
      usePreferences.setState({ disabledAgents: ['codex'] })
      const secondSent: Array<ReturnType<typeof RpcRequest.parse>> = []
      const nextClient = createRpcClient((frame) => secondSent.push(RpcRequest.parse(JSON.parse(frame))))
      const next: RpcConnection = { ...nextClient, features: [], close() {}, closed: new Promise(() => {}) }
      useCore.setState({ rpc: next, chatSettings: { promptSuggestions: false, disabledAgents: [] } })
      expect(secondSent).toHaveLength(1)
      rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[2]!.id, result: { promptSuggestions: true, disabledAgents: ['codex'] } }))
      await vi.advanceTimersByTimeAsync(0)
      expect(useCore.getState().chatSettings?.disabledAgents).toEqual([])
      next.receive(JSON.stringify({ jsonrpc: '2.0', id: secondSent[0]!.id, result: { promptSuggestions: true, disabledAgents: ['codex'] } }))
      await vi.advanceTimersByTimeAsync(0)
      expect(useCore.getState().chatSettings?.disabledAgents).toEqual(['codex'])
    } finally { stop(); vi.useRealTimers() }
  })
  it('does not retry indefinitely when a core acknowledges but ignores the disabled list', async () => {
    vi.useFakeTimers()
    const sent: Array<ReturnType<typeof RpcRequest.parse>> = []
    const client = createRpcClient((frame) => sent.push(RpcRequest.parse(JSON.parse(frame))))
    const rpc: RpcConnection = { ...client, features: [], close() {}, closed: new Promise(() => {}) }
    usePreferences.setState({ disabledAgents: ['claude'] })
    useCore.setState({ rpc, chatSettings: { promptSuggestions: true, disabledAgents: [] }, error: null })
    const stop = startDisabledAgentsMirror()
    try {
      for (let i = 0; i < 3; i++) {
        expect(sent).toHaveLength(i + 1)
        rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[i]!.id, result: { promptSuggestions: true, disabledAgents: [] } }))
        await vi.advanceTimersByTimeAsync(1000 * 2 ** i)
      }
      await vi.advanceTimersByTimeAsync(60_000)
      expect(sent).toHaveLength(3)
      expect(useCore.getState().error).toBeTruthy()
    } finally { stop(); vi.useRealTimers() }
  })

})
