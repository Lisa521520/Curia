import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createRpcClient, RpcError, type HistoryAccessRequest, type RpcConnection } from '@antumi/protocol'
import { rpcErrorMessage } from '../core-store'
import { setLocale, t } from '../i18n'
import {
  historyConsentError, PENDING_HISTORY_INITIAL, PendingHistoryNotice, readPendingHistory, settlePendingHistory
} from './HistoryConsent'

vi.hoisted(() => {
  const matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('window', { antumi: undefined, matchMedia, addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('matchMedia', matchMedia)
  vi.stubGlobal('navigator', { userAgent: 'Windows', platform: 'Win32' })
  vi.stubGlobal('localStorage', { getItem: () => null, setItem() {} })
})

const request: HistoryAccessRequest = {
  requestId: '00000000-0000-4000-8000-000000000001',
  conversationId: '00000000-0000-4000-8000-000000000002',
  conversationTitle: 'Source',
  agent: 'codex',
  providerName: null,
  model: null,
  expiresAt: 1_900_000_000_000,
  scope: { kind: 'list', limit: 15, searching: false, from: 0, to: 1_700_000_000_000 }
}

type Reply = { requests: HistoryAccessRequest[] } | { error: string }

function historyRpc(replies: Reply[]): RpcConnection {
  let index = 0
  const client = createRpcClient((raw) => {
    const call: { id: number } = JSON.parse(raw)
    const reply = replies[index++]
    if (!reply) throw new Error('unexpected RPC call')
    if ('error' in reply) client.receive(JSON.stringify({ jsonrpc: '2.0', id: call.id, error: { code: -32000, message: reply.error } }))
    else client.receive(JSON.stringify({ jsonrpc: '2.0', id: call.id, result: { requests: reply.requests } }))
  })
  return { ...client, features: ['history-consent'], close() {}, closed: Promise.resolve() }
}

beforeEach(() => {
  setLocale('zh-CN')
})

describe('history consent errors', () => {
  it('reports a gone request as stale', () => {
    expect(historyConsentError(new RpcError('请求已结束。', -32000, 'history-request-gone'))).toBe(t('History.stale'))
  })

  it('keeps the real reason for internal and connection failures', () => {
    const internal = new RpcError('disk full', -32603, 'internal-error')
    expect(historyConsentError(internal)).toBe(rpcErrorMessage(internal))
    expect(historyConsentError(internal)).toContain('disk full')
    expect(historyConsentError(internal)).not.toBe(t('History.stale'))

    const dropped = new Error('connection closed')
    expect(historyConsentError(dropped)).toBe('connection closed')
    expect(historyConsentError(dropped)).not.toBe(t('History.stale'))
  })
})

describe('pending history read', () => {
  const notice = (error: string) => renderToStaticMarkup(createElement(PendingHistoryNotice, { error, onRetry: () => {} }))

  it('shows a failed first read with a retry instead of silently clearing', async () => {
    const owner = historyRpc([{ error: 'history offline' }, { requests: [request] }])

    const failed = settlePendingHistory(PENDING_HISTORY_INITIAL, owner, await readPendingHistory(owner))
    expect(failed).toEqual({ owner, requests: null, error: 'history offline' })
    const html = notice(failed.error ?? '')
    expect(html).toContain('role="alert"')
    expect(html).toContain(t('ChatMentionMenu.loadFailed'))
    expect(html).toContain('history offline')
    expect(html).toContain(`>${t('Common.retry')}</button>`)

    const ready = settlePendingHistory(failed, owner, await readPendingHistory(owner))
    expect(ready).toEqual({ owner, requests: [request], error: null })
  })

  it('keeps the queue already on screen when a later read fails, and recovers on retry', async () => {
    const owner = historyRpc([{ requests: [request] }, { error: 'history offline' }, { requests: [request] }])

    const loaded = settlePendingHistory(PENDING_HISTORY_INITIAL, owner, await readPendingHistory(owner))
    expect(loaded).toEqual({ owner, requests: [request], error: null })

    const failed = settlePendingHistory(loaded, owner, await readPendingHistory(owner))
    expect(failed).toEqual({ owner, requests: [request], error: 'history offline' })
    expect(notice(failed.error ?? '')).toContain('role="alert"')
    expect(notice(failed.error ?? '')).toContain('history offline')

    const recovered = settlePendingHistory(failed, owner, await readPendingHistory(owner))
    expect(recovered).toEqual({ owner, requests: [request], error: null })
  })

  it('does not carry the previous connection’s queue or error onto a new owner', async () => {
    const first = historyRpc([{ requests: [request] }])
    const loaded = settlePendingHistory(PENDING_HISTORY_INITIAL, first, await readPendingHistory(first))
    const second = historyRpc([{ error: 'history offline' }])

    const failed = settlePendingHistory(loaded, second, await readPendingHistory(second))

    expect(failed).toEqual({ owner: second, requests: null, error: 'history offline' })
  })
})
