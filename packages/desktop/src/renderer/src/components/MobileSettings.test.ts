import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { createRpcClient, type MobilePairing, type MobileRelay, type MobileRelaySetup, type MobileStatus, type RpcConnection } from '@antumi/protocol'
import { useCore } from '../core-store'
import { t } from '../i18n'
import { createPairingActions, followMobileStatus, loadRelaySetup, MobilePairingView, MobileSettings, MobileSettingsView, readMobileStatus, relaySetupKey, type MobileStatusState } from './MobileSettings'

// Read the live store when rendering on the server, as the other component tests do.
vi.mock('zustand', async (original) => {
  const actual = await original<typeof import('zustand')>()
  return { ...actual, create: <T>() => (initializer: StateCreator<T>) => {
    const store = actual.create(initializer)
    return Object.assign((selector: (state: T) => unknown) => selector(store.getState()), store)
  } }
})

const status: MobileStatus = {
  enabled: true,
  port: 7820,
  state: 'running',
  error: null,
  addresses: ['192.168.1.20'],
  pairing: null,
  devices: [],
  pushUrl: null,
  extraHosts: [],
  relay: null,
  bridge: null
}

type Answer<T = MobileStatus> = { result: T } | { error: string }

function mobileRpc(answer: () => Answer): RpcConnection {
  const client = createRpcClient((raw) => {
    const request: { id: number } = JSON.parse(raw)
    const reply = answer()
    if ('error' in reply) client.receive(JSON.stringify({ jsonrpc: '2.0', id: request.id, error: { code: -32000, message: reply.error } }))
    else client.receive(JSON.stringify({ jsonrpc: '2.0', id: request.id, result: reply.result }))
  })
  return { ...client, features: ['mobile'], close() {}, closed: Promise.resolve() }
}

type RpcCall = { id: number; method: string; params: unknown }

// Replies stay pending until the test answers them, like a slow core.
function pendingMobileRpc<T = MobileStatus>() {
  const calls: RpcCall[] = []
  const client = createRpcClient((raw) => {
    const call: RpcCall = JSON.parse(raw)
    calls.push(call)
  })
  const rpc: RpcConnection = { ...client, features: ['mobile'], close() {}, closed: Promise.resolve() }
  const respond = (index: number, reply: Answer<T>) => {
    const call = calls[index]
    if (!call) throw new Error(`no RPC at index ${index}`)
    if ('error' in reply) client.receive(JSON.stringify({ jsonrpc: '2.0', id: call.id, error: { code: -32000, message: reply.error } }))
    else client.receive(JSON.stringify({ jsonrpc: '2.0', id: call.id, result: reply.result }))
  }
  return { rpc, calls, respond }
}

const view = (state: MobileStatusState) => renderToStaticMarkup(createElement(MobileSettingsView, {
  phones: true,
  wechat: false,
  state,
  onRetry: () => {},
  onStatus: () => {}
}))

beforeEach(() => {
  useCore.setState(useCore.getInitialState(), true)
})

describe('phone settings status read', () => {
  it('shows the loading line until a status arrives', () => {
    const html = view({ phase: 'loading' })
    expect(html).toContain(t('MobileSettings.loading'))
    expect(html).not.toContain('role="alert"')
    expect(html).not.toContain(t('Common.retry'))
  })

  it('reports a failed read with a retry instead of loading forever', () => {
    const html = view({ phase: 'failed', error: 'mobile offline' })
    expect(html).toContain('role="alert"')
    expect(html).toContain(t('MobileSettings.loadFailed', { reason: 'mobile offline' }))
    expect(html).toContain(`>${t('Common.retry')}</button>`)
    expect(html).not.toContain(t('MobileSettings.loading'))
    expect(html).not.toContain(t('MobileSettings.wifi'))
  })

  it('shows the status once a retry succeeds after a failed read', async () => {
    let attempts = 0
    const rpc = mobileRpc(() => (++attempts === 1 ? { error: 'mobile offline' } : { result: status }))

    const failed = await readMobileStatus(rpc)
    expect(failed).toEqual({ phase: 'failed', error: 'mobile offline' })
    const failedHtml = view(failed)
    expect(failedHtml).toContain(t('MobileSettings.loadFailed', { reason: 'mobile offline' }))
    expect(failedHtml).toContain(t('Common.retry'))

    const ready = await readMobileStatus(rpc)
    expect(ready).toEqual({ phase: 'ready', status })
    const readyHtml = view(ready)
    expect(readyHtml).toContain(t('MobileSettings.running', { port: 7820 }))
    expect(readyHtml).toContain(t('MobileSettings.addPhone'))
    expect(readyHtml).not.toContain(t('MobileSettings.loading'))
    expect(readyHtml).not.toContain(t('Common.retry'))
  })

  it('recovers from a failed read when the phone status changes', async () => {
    const rpc = mobileRpc(() => ({ error: 'mobile offline' }))
    const seen: MobileStatusState[] = []
    const stop = followMobileStatus(rpc, (state) => seen.push(state))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(seen).toEqual([{ phase: 'failed', error: 'mobile offline' }])

    rpc.receive(JSON.stringify({ jsonrpc: '2.0', method: 'mobile.changed', params: { status } }))
    expect(seen.at(-1)).toEqual({ phase: 'ready', status })
    const recovered = seen.at(-1)
    if (recovered) {
      const html = view(recovered)
      expect(html).toContain(t('MobileSettings.running', { port: 7820 }))
      expect(html).not.toContain('role="alert"')
      expect(html).not.toContain(t('MobileSettings.loading'))
    }
    stop()
  })

  it('shows the loading line on the first render of the settings page', () => {
    useCore.setState({ rpc: mobileRpc(() => ({ error: 'not read while rendering' })), connection: 'connected' })
    const html = renderToStaticMarkup(createElement(MobileSettings))
    expect(html).toContain(t('MobileSettings.loading'))
    expect(html).not.toContain(t('Common.retry'))
  })
})

const pairing: MobilePairing = {
  id: 'pairing-1',
  uri: 'antumi://pair?p=test',
  expiresAt: 1_900_000_000_000,
  request: { name: 'Pixel', platform: 'android', code: '123456' }
}

function pairingView(busy: boolean, request: MobilePairing['request'] = pairing.request) {
  return renderToStaticMarkup(createElement(MobilePairingView, {
    pairing: { ...pairing, request },
    busy,
    now: 0,
    onAnswer: () => {},
    onCancel: () => {}
  }))
}

function buttonHtml(html: string, label: string): string {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = new RegExp(`<button[^>]*>${escaped}</button>`).exec(html)
  if (!match) throw new Error(`button not found: ${label}`)
  return match[0]
}

describe('phone pairing confirmation', () => {
  it('disables every pairing button while busy and enables it again when idle', () => {
    const answerLabels = [t('MobileSettings.allowView'), t('MobileSettings.allowOperate'), t('MobileSettings.refuse')]
    const idle = pairingView(false)
    for (const label of answerLabels) expect(buttonHtml(idle, label)).not.toContain('disabled')
    const busy = pairingView(true)
    for (const label of answerLabels) expect(buttonHtml(busy, label)).toContain('disabled=""')

    expect(buttonHtml(pairingView(false, null), t('MobileSettings.cancel'))).not.toContain('disabled')
    expect(buttonHtml(pairingView(true, null), t('MobileSettings.cancel'))).toContain('disabled=""')
  })

  it('removes the pairing card once the refreshed status has no pairing', () => {
    expect(view({ phase: 'ready', status: { ...status, pairing } })).toContain(t('MobileSettings.confirmTitle', { name: 'Pixel' }))
    expect(view({ phase: 'ready', status: { ...status, pairing: null } })).not.toContain(t('MobileSettings.confirmTitle', { name: 'Pixel' }))
  })

  it('sends only the first confirm while it is in flight, then allows another click after it settles', async () => {
    const { rpc, calls, respond } = pendingMobileRpc()
    useCore.setState({ rpc, connection: 'connected' })
    const seen: (MobileStatus | null)[] = []
    const busy: boolean[] = []
    const actions = createPairingActions('pairing-1', (next) => seen.push(next), (value) => busy.push(value))

    const first = actions.answer('view')
    const second = actions.answer('operate')
    expect(actions.busy()).toBe(true)
    expect(calls.map((call) => call.method)).toEqual(['mobile.confirmPairing'])
    expect(calls[0]?.params).toEqual({ pairingId: 'pairing-1', access: 'view' })
    await second
    expect(calls).toHaveLength(1)
    expect(busy).toEqual([true])
    expect(seen).toEqual([])

    respond(0, { result: status })
    await first
    expect(seen).toEqual([status])
    expect(busy).toEqual([true, false])
    expect(actions.busy()).toBe(false)

    const next = actions.answer('operate')
    expect(calls.map((call) => call.method)).toEqual(['mobile.confirmPairing', 'mobile.confirmPairing'])
    expect(calls[1]?.params).toEqual({ pairingId: 'pairing-1', access: 'operate' })
    respond(1, { result: status })
    await next
    expect(seen).toEqual([status, status])
  })

  it('shares one lock between allowing and cancelling, so a different second action is dropped', async () => {
    const { rpc, calls, respond } = pendingMobileRpc()
    useCore.setState({ rpc, connection: 'connected' })
    const seen: (MobileStatus | null)[] = []
    const actions = createPairingActions('pairing-1', (next) => seen.push(next))

    const confirm = actions.answer('operate')
    const cancel = actions.cancel()
    expect(calls.map((call) => call.method)).toEqual(['mobile.confirmPairing'])
    respond(0, { result: status })
    await Promise.all([confirm, cancel])
    expect(seen).toEqual([status])

    const lateCancel = actions.cancel()
    expect(calls.map((call) => call.method)).toEqual(['mobile.confirmPairing', 'mobile.cancelPairing'])
    respond(1, { result: status })
    await lateCancel
  })

  it('sends cancelPairing only once while a cancel is in flight', async () => {
    const { rpc, calls, respond } = pendingMobileRpc()
    useCore.setState({ rpc, connection: 'connected' })
    const busy: boolean[] = []
    const actions = createPairingActions('pairing-1', () => {}, (value) => busy.push(value))

    const first = actions.cancel()
    const second = actions.cancel()
    expect(calls.map((call) => call.method)).toEqual(['mobile.cancelPairing'])
    await second
    expect(calls).toHaveLength(1)
    expect(busy).toEqual([true])
    respond(0, { result: status })
    await first
    expect(busy).toEqual([true, false])
    expect(actions.busy()).toBe(false)
  })

  it('releases the lock when the RPC fails so the user can try again', async () => {
    const { rpc, calls, respond } = pendingMobileRpc()
    useCore.setState({ rpc, connection: 'connected' })
    const busy: boolean[] = []
    const actions = createPairingActions('pairing-1', () => {}, (value) => busy.push(value))

    const failed = actions.answer('operate')
    respond(0, { error: 'mobile-pairing-gone' })
    await failed
    expect(useCore.getState().error).toBe('mobile-pairing-gone')
    expect(busy).toEqual([true, false])
    expect(actions.busy()).toBe(false)

    const retry = actions.answer('operate')
    expect(calls.map((call) => call.method)).toEqual(['mobile.confirmPairing', 'mobile.confirmPairing'])
    respond(1, { result: status })
    await retry
    expect(actions.busy()).toBe(false)
  })
})

const relay = (bandwidth: number | null): MobileRelay => ({
  server: '8.159.153.95', port: 51820, address: '10.77.0.2', state: 'connected', error: null, handshakeAt: null, bandwidth
})

// Stands for what core builds in relay-config.ts: the tc shaping appears only with a bandwidth.
const relaySetup = (bandwidth: number | null): MobileRelaySetup => ({
  serverScript: bandwidth === null
    ? 'cat > /etc/wireguard/wg-antumi.conf <<\'EOF\'\n[Interface]\nEOF'
    : `cat > /etc/wireguard/wg-antumi.conf <<'EOF'\n# tc qdisc replace dev %i root handle 1: htb rate ${bandwidth * 930}kbit\nEOF`,
  phoneConfig: '[Interface]\nAddress = 10.77.0.1/32'
})

describe('relay server script refresh', () => {
  it('reads the script again when only the bandwidth changes, and shows the new one', async () => {
    const before = relay(null)
    const after = relay(20)
    // What the form saves when only the bandwidth was edited: server and port stay the same.
    expect(after.server).toBe(before.server)
    expect(after.port).toBe(before.port)
    expect(relaySetupKey(after)).not.toBe(relaySetupKey(before))
    // A status update that changes nothing the script is built from must not ask again.
    const statusOnly = { ...after, state: 'failed', error: 'exited', handshakeAt: 5 }
    expect(relaySetupKey(statusOnly)).toBe(relaySetupKey(after))

    const { rpc, calls, respond } = pendingMobileRpc<MobileRelaySetup>()
    const shown: MobileRelaySetup[] = []
    const firstKey = relaySetupKey(before)
    void loadRelaySetup(rpc, () => firstKey, (setup) => shown.push(setup))
    expect(calls.map((call) => call.method)).toEqual(['mobile.relaySetup'])
    respond(0, { result: relaySetup(null) })
    await vi.waitFor(() => expect(shown).toHaveLength(1))
    expect(shown[0]!.serverScript).not.toContain('tc qdisc')

    const nextKey = relaySetupKey(after)
    void loadRelaySetup(rpc, () => nextKey, (setup) => shown.push(setup))
    expect(calls.map((call) => call.method)).toEqual(['mobile.relaySetup', 'mobile.relaySetup'])
    respond(1, { result: relaySetup(20) })
    await vi.waitFor(() => expect(shown).toHaveLength(2))
    expect(shown[1]!.serverScript).toContain('tc qdisc')
    expect(shown[1]!.serverScript).toContain('18600kbit')
  })

  it('drops a slow answer for a relay setting that has since changed', async () => {
    const { rpc, calls, respond } = pendingMobileRpc<MobileRelaySetup>()
    const shown: MobileRelaySetup[] = []
    let current = relaySetupKey(relay(null))
    // The first script is still on its way when the user saves a bandwidth.
    const first = loadRelaySetup(rpc, () => current, (setup) => shown.push(setup))
    current = relaySetupKey(relay(20))
    const second = loadRelaySetup(rpc, () => current, (setup) => shown.push(setup))
    expect(calls).toHaveLength(2)
    respond(0, { result: relaySetup(null) })
    respond(1, { result: relaySetup(20) })
    await Promise.all([first, second])
    expect(shown).toEqual([relaySetup(20)])
  })
})
