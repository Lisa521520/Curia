import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { createRpcClient, type MobileStatus, type RpcConnection } from '@antumi/protocol'
import { useCore } from '../core-store'
import { t } from '../i18n'
import { followMobileStatus, MobileSettings, MobileSettingsView, readMobileStatus, type MobileStatusState } from './MobileSettings'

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
