import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { createRpcClient, type BrowserHistoryEntry, type RpcConnection } from '@antumi/protocol'
import { useCore } from '../core-store'
import { usePreferences } from '../preferences'
import { t } from '../i18n'
import {
  FrequentPages, FrequentPagesResults, SiteIcon, browserHistoryFailed, browserHistoryLoading, browserHistoryReady,
  browserHistoryRequest, browserHistorySnapshot, connectBrowserHistory, frequentPagesShown,
  type BrowserHistoryAnswer, type BrowserHistorySnapshot
} from './BrowserHistory'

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

const entry = (url: string, overrides: Partial<BrowserHistoryEntry> = {}): BrowserHistoryEntry => ({
  url, conversationId: null, title: url, visitedAt: 1, visits: 1, ...overrides
})

// A connection whose replies the test releases by hand, so a failed read, a retry and a late
// reply from a replaced query can be ordered.
function fakeRpc(features: string[] = ['browser-history']) {
  const calls: { id: number; method: string }[] = []
  const client = createRpcClient((frame) => {
    const request = JSON.parse(frame) as { id: number; method: string }
    calls.push({ id: request.id, method: request.method })
  })
  const rpc: RpcConnection = { ...client, features, close() {}, closed: new Promise(() => {}) }
  const call = (index: number) => {
    const found = calls[index]
    if (!found) throw new Error(`no call ${index}`)
    return found
  }
  return {
    rpc,
    calls,
    answer(index: number, result: BrowserHistoryEntry[]) {
      client.receive(JSON.stringify({ jsonrpc: '2.0', id: call(index).id, result }))
    },
    reject(index: number, message: string) {
      client.receive(JSON.stringify({ jsonrpc: '2.0', id: call(index).id, error: { code: -32000, message } }))
    }
  }
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0))
const queryA = browserHistoryRequest('a', false, 'frequent', 12, 0)
const queryB = browserHistoryRequest('b', false, 'frequent', 12, 0)
const search = (query: string) => ({ query, agents: false, order: 'frequent' as const, limit: 12 })

beforeEach(() => {
  useCore.setState(useCore.getInitialState(), true)
  usePreferences.setState({ browserHistoryAgents: false })
})

describe('browser site icons', () => {
  it('draws the letter fallback instead of requesting a blocked remote favicon', () => {
    const html = renderToStaticMarkup(createElement(SiteIcon, { url: 'https://biohub.ai/esm/protein/atlas' }))
    expect(html).toContain('data-letter')
    expect(html).not.toContain('<img')
  })

  it('draws a globe for an address with no leading letter', () => {
    const html = renderToStaticMarkup(createElement(SiteIcon, { url: 'http://127.0.0.1:3000' }))
    expect(html).toContain('data-globe')
  })
})

describe('what the frequent pages show', () => {
  const renderResults = (history: BrowserHistorySnapshot, query = '', onRetry: () => void = () => {}) =>
    renderToStaticMarkup(createElement(FrequentPagesResults, { history, query, onOpen: () => {}, onRetry }))

  it('shows a failed read and a retry instead of an empty history', () => {
    const html = renderResults(browserHistoryFailed(queryA, 'database is locked').snapshot)
    expect(html).toContain('role="alert"')
    expect(html).toContain(t('ChatMentionMenu.loadFailed'))
    expect(html).toContain(t('Common.retry'))
    expect(html).toContain(`>${t('Common.retry')}</button>`)
    expect(html).not.toContain(t('BrowserHistory.noPagesYet'))
    expect(html).not.toContain(t('BrowserHistory.noMatchingPages'))
    expect(html).not.toContain(t('DashboardPanel.loading'))
  })

  it('shows loading rather than the empty copy while a query is on its way', () => {
    const html = renderResults(browserHistoryLoading(queryA).snapshot)
    expect(html).toContain('role="status"')
    expect(html).toContain(t('DashboardPanel.loading'))
    expect(html).not.toContain(t('Common.retry'))
    expect(html).not.toContain(t('BrowserHistory.noPagesYet'))
    expect(html).not.toContain(t('BrowserHistory.noMatchingPages'))
  })

  it('keeps the empty copy only for a settled empty answer, with no error or retry', () => {
    const html = renderResults(browserHistoryReady(queryA, []).snapshot)
    expect(html).toContain(t('BrowserHistory.noPagesYet'))
    expect(html).not.toContain('role="alert"')
    expect(html).not.toContain(t('Common.retry'))
    expect(html).not.toContain(t('DashboardPanel.loading'))
    expect(renderResults(browserHistoryReady(queryA, []).snapshot, 'missing')).toContain(t('BrowserHistory.noMatchingPages'))
  })

  it('shows the pages and no failure once a query settled', () => {
    const html = renderResults(browserHistoryReady(queryA, [entry('https://example.com/a', { title: 'Example A' })]).snapshot)
    expect(html).toContain('Example A')
    expect(html).toContain('example.com')
    expect(html).not.toContain('role="alert"')
    expect(html).not.toContain(t('Common.retry'))
  })

  it('keeps the section for loading and failed reads, hiding only a settled empty history nobody asked about', () => {
    expect(frequentPagesShown(browserHistoryFailed(queryA, 'database is locked').snapshot, '', false)).toBe(true)
    expect(frequentPagesShown(browserHistoryLoading(queryA).snapshot, '', false)).toBe(true)
    expect(frequentPagesShown(browserHistoryReady(queryA, [entry('https://example.com/a')]).snapshot, '', false)).toBe(true)
    expect(frequentPagesShown(browserHistoryReady(queryA, []).snapshot, '', false)).toBe(false)
    expect(frequentPagesShown(browserHistoryReady(queryA, []).snapshot, 'missing', false)).toBe(true)
    expect(frequentPagesShown(browserHistoryReady(queryA, []).snapshot, '', true)).toBe(true)
    expect(frequentPagesShown({ entries: [], status: 'idle', error: null }, '', true)).toBe(false)
  })
})

describe('reading history over RPC', () => {
  it('records a failed first read, then lists the entries once a retry succeeds', async () => {
    const backend = fakeRpc()
    let answer: BrowserHistoryAnswer | null = null
    let stop = connectBrowserHistory(backend.rpc, search('a'), queryA, (next) => { answer = next })
    expect(browserHistorySnapshot(answer, queryA)).toEqual({ entries: [], status: 'loading', error: null })

    backend.reject(0, 'database is locked')
    await vi.waitFor(() => expect(answer?.snapshot.status).toBe('failed'))
    expect(browserHistorySnapshot(answer, queryA)).toEqual({ entries: [], status: 'failed', error: 'database is locked' })
    const failed = renderToStaticMarkup(createElement(FrequentPagesResults, {
      history: browserHistorySnapshot(answer, queryA), query: '', onOpen: () => {}, onRetry: () => {}
    }))
    expect(failed).toContain('role="alert"')
    expect(failed).toContain(t('Common.retry'))
    expect(failed).not.toContain(t('BrowserHistory.noPagesYet'))

    // A retry clears the failure at once and asks again on the same query.
    stop()
    answer = browserHistoryLoading(queryA)
    expect(browserHistorySnapshot(answer, queryA)).toEqual({ entries: [], status: 'loading', error: null })
    stop = connectBrowserHistory(backend.rpc, search('a'), queryA, (next) => { answer = next })
    const found = [entry('https://example.com/a', { title: 'Example A' })]
    backend.answer(1, found)
    await vi.waitFor(() => expect(answer?.snapshot.status).toBe('ready'))
    expect(browserHistorySnapshot(answer, queryA)).toEqual({ entries: found, status: 'ready', error: null })
    const recovered = renderToStaticMarkup(createElement(FrequentPagesResults, {
      history: browserHistorySnapshot(answer, queryA), query: '', onOpen: () => {}, onRetry: () => {}
    }))
    expect(recovered).toContain('Example A')
    expect(recovered).not.toContain(t('Common.retry'))
    expect(recovered).not.toContain('role="alert"')
    expect(backend.calls.map((call) => call.method)).toEqual(['browserHistory.search', 'browserHistory.search'])
    stop()
  })

  it('drops query A at once when query B replaces it, and shows B\'s failure instead of A', async () => {
    const backend = fakeRpc()
    let answer: BrowserHistoryAnswer | null = null
    let stop = connectBrowserHistory(backend.rpc, search('a'), queryA, (next) => { answer = next })
    backend.answer(0, [entry('https://a.example/')])
    await vi.waitFor(() => expect(answer?.snapshot.status).toBe('ready'))
    expect(browserHistorySnapshot(answer, queryA).entries).toHaveLength(1)

    // The current request is B: A's answer is already loading, not entries, even before B answers.
    stop()
    stop = connectBrowserHistory(backend.rpc, search('b'), queryB, (next) => { answer = next })
    expect(browserHistorySnapshot(answer, queryB)).toEqual({ entries: [], status: 'loading', error: null })

    backend.reject(1, 'database is locked')
    await vi.waitFor(() => expect(answer?.snapshot.status).toBe('failed'))
    const shown = browserHistorySnapshot(answer, queryB)
    expect(shown).toEqual({ entries: [], status: 'failed', error: 'database is locked' })
    expect(shown.entries).toEqual([])
    const html = renderToStaticMarkup(createElement(FrequentPagesResults, { history: shown, query: 'b', onOpen: () => {}, onRetry: () => {} }))
    expect(html).toContain('role="alert"')
    expect(html).toContain(t('Common.retry'))
    expect(html).not.toContain('a.example')
    stop()
  })

  it('lets a late reply from the replaced query change nothing', async () => {
    const backend = fakeRpc()
    let answer: BrowserHistoryAnswer | null = null
    let reports = 0
    const stopA = connectBrowserHistory(backend.rpc, search('a'), queryA, (next) => { reports += 1; answer = next })
    const stopB = connectBrowserHistory(backend.rpc, search('b'), queryB, (next) => { reports += 1; answer = next })
    // Query B replaces A before A answered; A's cleanup has stopped it reporting.
    stopA()
    backend.answer(1, [entry('https://b.example/')])
    await vi.waitFor(() => expect(answer?.snapshot.status).toBe('ready'))
    backend.answer(0, [entry('https://a.example/')])
    await flush()
    expect(reports).toBe(1)
    expect(browserHistorySnapshot(answer, queryB)).toEqual({ entries: [entry('https://b.example/')], status: 'ready', error: null })
    stopB()
  })

  it('never shows an answer tagged with another query under the current one', () => {
    // The hook tags every answer with its request; stale ready and stale failed answers read as loading.
    expect(browserHistorySnapshot(browserHistoryReady(queryA, [entry('https://a.example/')]), queryB)).toEqual({ entries: [], status: 'loading', error: null })
    expect(browserHistorySnapshot(browserHistoryFailed(queryA, 'old failure'), queryB)).toEqual({ entries: [], status: 'loading', error: null })
    expect(browserHistorySnapshot(browserHistoryFailed(queryA, 'old failure'), null)).toEqual({ entries: [], status: 'idle', error: null })
    // A late failure for the old query cannot hide the answer the current query already has.
    const current = browserHistoryReady(queryB, [entry('https://b.example/')])
    expect(browserHistorySnapshot(current, queryB)).toEqual({ entries: [entry('https://b.example/')], status: 'ready', error: null })
    expect(browserHistorySnapshot(browserHistoryFailed(queryA, 'old failure'), queryB).entries).toEqual([])
  })

  it('keeps a settled empty history empty without an error', async () => {
    const backend = fakeRpc()
    const request = browserHistoryRequest('', false, 'frequent', 12, 0)
    let answer: BrowserHistoryAnswer | null = null
    const stop = connectBrowserHistory(backend.rpc, search(''), request, (next) => { answer = next })
    backend.answer(0, [])
    await vi.waitFor(() => expect(answer?.snapshot.status).toBe('ready'))
    expect(browserHistorySnapshot(answer, request)).toEqual({ entries: [], status: 'ready', error: null })
    stop()
  })
})

describe('the frequent pages section on a supported core', () => {
  const rpc = (...features: string[]): RpcConnection => ({ ...createRpcClient(() => {}), features, close() {}, closed: new Promise(() => {}) })

  it('shows a loading section while a supported core is read, and hides the section without history support', () => {
    useCore.setState({ ...useCore.getInitialState(), rpc: rpc('browser-history') })
    const html = renderToStaticMarkup(createElement(FrequentPages))
    expect(html).toContain(t('BrowserHistory.frequentPages'))
    expect(html).toContain('role="status"')
    expect(html).toContain(t('DashboardPanel.loading'))
    expect(html).not.toContain(t('Common.retry'))

    useCore.setState({ ...useCore.getInitialState(), rpc: rpc('bookmarks') })
    expect(renderToStaticMarkup(createElement(FrequentPages))).toBe('')
  })
})
