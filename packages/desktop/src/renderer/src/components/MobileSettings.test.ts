import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { createRpcClient, type MobilePairing, type MobileStatus, type RpcConnection } from '@antumi/protocol'
import { useCore } from '../core-store'
import { t } from '../i18n'
import { createPairingActions, followMobileStatus, MobilePairingView, MobileSettings, MobileSettingsView, readMobileStatus, type MobileStatusState } from './MobileSettings'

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

type Answer = { result: MobileStatus } | { error: string }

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
function pendingMobileRpc() {
  const calls: RpcCall[] = []
  const client = createRpcClient((raw) => {
    const call: RpcCall = JSON.parse(raw)
    calls.push(call)
  })
  const rpc: RpcConnection = { ...client, features: ['mobile'], close() {}, closed: Promise.resolve() }
  const respond = (index: number, reply: Answer) => {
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
