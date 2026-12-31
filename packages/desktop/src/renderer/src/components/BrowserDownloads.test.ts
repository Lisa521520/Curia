import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { createRpcClient, type BrowserDownload, type RpcConnection } from '@antumi/protocol'
import { useCore } from '../core-store'
import { setLocale, t } from '../i18n'
import {
  BrowserDownloadsButton, BrowserDownloadsPanel, browserDownloadsBody, browserDownloadsSnapshot,
  clearBrowserDownloads, connectBrowserDownloads, downloadSize, retryBrowserDownloads
} from './BrowserDownloads'

vi.hoisted(() => { vi.stubGlobal('window', { antumi: undefined }) })
// Read the live stores when rendering on the server, as the other component tests do.
vi.mock('zustand', async (original) => {
  const zustand = await original<typeof import('zustand')>()
  const make = <T>(initializer: StateCreator<T>) => {
    const store = zustand.create(initializer)
    return Object.assign((selector?: (state: T) => unknown) => (selector ? selector(store.getState()) : store.getState()), store)
  }
  return { ...zustand, create: <T>(initializer?: StateCreator<T>) => (initializer ? make(initializer) : make) }
})

const firstId = '11111111-1111-4111-8111-111111111111'
const secondId = '33333333-3333-4333-8333-333333333333'
const tabId = '22222222-2222-4222-8222-222222222222'

const download = (overrides: Partial<BrowserDownload> = {}): BrowserDownload => ({
  id: firstId, tabId, conversationId: null, url: 'https://example.com/a.zip', filename: 'a.zip', path: '/downloads/a.zip',
  receivedBytes: 10, totalBytes: 20, state: 'progressing', paused: false, startedAt: 1, finishedAt: null, ...overrides
})

// A connection whose replies and events the test releases by hand, so a failed read and a retry
// can be ordered against a late reply or an event.
function fakeRpc(features: string[] = ['browser-file-transfers']) {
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
    answer(index: number, result: BrowserDownload[]) {
      client.receive(JSON.stringify({ jsonrpc: '2.0', id: call(index).id, result }))
    },
    reject(index: number, message: string) {
      client.receive(JSON.stringify({ jsonrpc: '2.0', id: call(index).id, error: { code: -32000, message } }))
    },
    changed(downloads: BrowserDownload[]) {
      client.receive(JSON.stringify({ jsonrpc: '2.0', method: 'browser.downloadsChanged', params: { downloads } }))
    }
  }
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0))
const renderPanel = (snapshot = browserDownloadsSnapshot(), onRetry: () => void = () => {}) =>
  renderToStaticMarkup(createElement(BrowserDownloadsPanel, { ...snapshot, onRetry }))

beforeEach(() => {
  setLocale('zh-CN')
  clearBrowserDownloads()
  useCore.setState(useCore.getInitialState(), true)
})

describe('downloadSize', () => {
  it('shows small files in bytes and keeps a decimal while the number is small', () => {
    expect(downloadSize(17)).toBe('17 B')
    expect(downloadSize(1536)).toBe('1.5 KB')
    expect(downloadSize(300 * 1024)).toBe('300 KB')
    expect(downloadSize(2.25 * 1024 ** 2)).toBe('2.3 MB')
    expect(downloadSize(3 * 1024 ** 3)).toBe('3.0 GB')
  })
})

describe('what the downloads panel shows', () => {
  it('never calls an unsettled or failed read empty', () => {
    expect(browserDownloadsBody({ downloads: [], status: 'idle', error: null })).toEqual({ kind: 'loading' })
    expect(browserDownloadsBody({ downloads: [], status: 'loading', error: null })).toEqual({ kind: 'loading' })
    expect(browserDownloadsBody({ downloads: [], status: 'failed', error: 'offline' })).toEqual({ kind: 'failed', message: 'offline' })
    expect(browserDownloadsBody({ downloads: [], status: 'failed', error: null })).toEqual({ kind: 'failed', message: '' })
    expect(browserDownloadsBody({ downloads: [], status: 'ready', error: null })).toEqual({ kind: 'empty' })
    expect(browserDownloadsBody({ downloads: [download()], status: 'ready', error: null })).toEqual({ kind: 'list', downloads: [download()] })
  })

  it('renders a failed read with a readable error and retry instead of the empty session copy', () => {
    const html = renderPanel({ downloads: [], status: 'failed', error: 'browser host not ready' })
    expect(html).toContain('role="alert"')
    expect(html).toContain('browser host not ready')
    expect(html).toContain(`>${t('Common.retry')}</button>`)
    expect(html).not.toContain(t('BrowserDownloads.empty'))
  })

  it('shows the retry button only in the failed state and the empty copy only once a read settled empty', () => {
    const loading = renderPanel({ downloads: [], status: 'loading', error: null })
    expect(loading).toContain('role="status"')
    expect(loading).not.toContain(t('BrowserDownloads.empty'))
    expect(loading).not.toContain(t('Common.retry'))

    const empty = renderPanel({ downloads: [], status: 'ready', error: null })
    expect(empty).toContain(t('BrowserDownloads.empty'))
    expect(empty).not.toContain(t('Common.retry'))

    const list = renderPanel({ downloads: [download()], status: 'ready', error: null })
    expect(list).toContain('a.zip')
    expect(list).not.toContain(t('BrowserDownloads.empty'))
    expect(list).not.toContain(t('Common.retry'))
  })
})

describe('download states in the panel', () => {
  const renderList = (...downloads: BrowserDownload[]) => renderPanel({ downloads, status: 'ready', error: null })

  it('shows a finished download that is syncing as syncing, without cancel, progress or finished-file actions', () => {
    const html = renderList(download({ state: 'progressing', finishedAt: null, syncing: true, receivedBytes: 20, totalBytes: 20 }))
    expect(html).toContain(t('BrowserDownloads.syncing'))
    expect(html).not.toContain(t('BrowserDownloads.downloading'))
    expect(html).not.toContain(t('Common.cancel'))
    expect(html).not.toContain('<progress')
    expect(html).not.toContain('100%')
    expect(html).not.toContain(t('ChatBrowserCard.open'))
    expect(html).not.toContain(t('BrowserDownloads.reveal'))
  })

  it('keeps a running download as downloading with cancel and progress, and takes an absent or false flag as not syncing', () => {
    for (const entry of [download(), download({ syncing: false })]) {
      const html = renderList(entry)
      expect(html).toContain(t('BrowserDownloads.downloading'))
      expect(html).toContain(t('Common.cancel'))
      expect(html).toContain('<progress')
      expect(html).toContain('50%')
      expect(html).not.toContain(t('BrowserDownloads.syncing'))
    }
  })

  it('keeps completed, cancelled, interrupted and paused rows as they were', () => {
    const completed = renderList(download({ state: 'completed', finishedAt: 2, receivedBytes: 20 }))
    expect(completed).toContain(t('BrowserDownloads.completed'))
    expect(completed).toContain(t('ChatBrowserCard.open'))
    expect(completed).toContain(t('BrowserDownloads.reveal'))
    expect(completed).not.toContain(t('Common.cancel'))
    expect(completed).not.toContain('<progress')

    // “已取消” contains the cancel button's text, so the settled rows are checked for buttons at all.
    const cancelled = renderList(download({ state: 'cancelled', finishedAt: 2 }))
    expect(cancelled).toContain(t('BrowserDownloads.cancelled'))
    expect(cancelled).not.toContain('<button')
    expect(cancelled).not.toContain('<progress')

    const interrupted = renderList(download({ state: 'interrupted', finishedAt: 2 }))
    expect(interrupted).toContain(t('BrowserDownloads.interrupted'))
    expect(interrupted).not.toContain('<button')
    expect(interrupted).not.toContain('<progress')

    const paused = renderList(download({ paused: true }))
    expect(paused).toContain(t('BrowserDownloads.paused'))
    expect(paused).not.toContain(t('BrowserDownloads.downloading'))
    expect(paused).toContain(t('Common.cancel'))
    expect(paused).toContain('<progress')
  })
})

describe('reading downloads over RPC', () => {
  it('records a failed first read, shows error and retry, then lists downloads after retry', async () => {
    const backend = fakeRpc()
    let stop = connectBrowserDownloads(backend.rpc)
    expect(browserDownloadsSnapshot()).toEqual({ downloads: [], status: 'loading', error: null })
    expect(renderPanel()).not.toContain(t('BrowserDownloads.empty'))

    backend.reject(0, 'browser host not ready')
    await vi.waitFor(() => expect(browserDownloadsSnapshot().status).toBe('failed'))
    expect(browserDownloadsSnapshot()).toEqual({ downloads: [], status: 'failed', error: 'browser host not ready' })
    const failed = renderPanel(browserDownloadsSnapshot(), retryBrowserDownloads)
    expect(failed).toContain('role="alert"')
    expect(failed).toContain('browser host not ready')
    expect(failed).toContain(`>${t('Common.retry')}</button>`)
    expect(failed).not.toContain(t('BrowserDownloads.empty'))

    // The hook effect reruns on the bumped attempt: drop the old subscription and connect again.
    stop()
    retryBrowserDownloads()
    expect(browserDownloadsSnapshot()).toEqual({ downloads: [], status: 'loading', error: null })
    stop = connectBrowserDownloads(backend.rpc)
    expect(backend.calls.map((call) => call.method)).toEqual(['browser.downloads', 'browser.downloads'])

    backend.answer(1, [download()])
    await vi.waitFor(() => expect(browserDownloadsSnapshot().status).toBe('ready'))
    expect(browserDownloadsSnapshot()).toEqual({ downloads: [download()], status: 'ready', error: null })
    const recovered = renderPanel()
    expect(recovered).toContain('a.zip')
    expect(recovered).not.toContain(t('BrowserDownloads.empty'))
    expect(recovered).not.toContain(t('Common.retry'))
    stop()
  })

  it('lets a downloadsChanged event clear a failed read and replace the list', async () => {
    const backend = fakeRpc()
    const stop = connectBrowserDownloads(backend.rpc)
    backend.reject(0, 'offline')
    await vi.waitFor(() => expect(browserDownloadsSnapshot().status).toBe('failed'))

    const fresh = download({ id: secondId, filename: 'b.zip' })
    backend.changed([fresh])
    expect(browserDownloadsSnapshot()).toEqual({ downloads: [fresh], status: 'ready', error: null })
    // A retry clicked against the stale failed panel does not clear the list the event brought.
    retryBrowserDownloads()
    expect(browserDownloadsSnapshot()).toEqual({ downloads: [fresh], status: 'ready', error: null })
    const html = renderPanel()
    expect(html).toContain('b.zip')
    expect(html).not.toContain(t('BrowserDownloads.empty'))
    expect(html).not.toContain(t('Common.retry'))
    stop()
  })

  it('keeps an event’s list when the read it overtook answers late', async () => {
    const backend = fakeRpc()
    const stop = connectBrowserDownloads(backend.rpc)
    const fresh = download({ id: secondId, filename: 'fresh.zip' })
    backend.changed([fresh])
    expect(browserDownloadsSnapshot()).toEqual({ downloads: [fresh], status: 'ready', error: null })

    backend.answer(0, [download({ filename: 'stale.zip' })])
    await flush()
    expect(browserDownloadsSnapshot()).toEqual({ downloads: [fresh], status: 'ready', error: null })
    stop()
  })

  it('keeps an event’s list when the read it overtook fails late', async () => {
    const backend = fakeRpc()
    const stop = connectBrowserDownloads(backend.rpc)
    const fresh = download({ id: secondId, filename: 'fresh.zip' })
    backend.changed([fresh])
    backend.reject(0, 'stale failure')
    await flush()
    expect(browserDownloadsSnapshot()).toEqual({ downloads: [fresh], status: 'ready', error: null })
    stop()
  })

  it('does not let a reply or event from an old connection overwrite the new one', async () => {
    const first = fakeRpc()
    const second = fakeRpc()
    // The old effect has not been cleaned up yet: its late reply and event must still lose to the
    // connection that is now asking.
    connectBrowserDownloads(first.rpc)
    const stop = connectBrowserDownloads(second.rpc)
    first.answer(0, [download({ filename: 'old.zip' })])
    first.changed([download({ id: secondId, filename: 'old-event.zip' })])
    await flush()
    expect(browserDownloadsSnapshot()).toEqual({ downloads: [], status: 'loading', error: null })

    second.answer(0, [download({ id: secondId, filename: 'new.zip' })])
    await vi.waitFor(() => expect(browserDownloadsSnapshot().status).toBe('ready'))
    expect(browserDownloadsSnapshot().downloads.map((entry) => entry.filename)).toEqual(['new.zip'])
    stop()
  })

  it('ignores a slow reply from an earlier read after a retry started a newer one', async () => {
    const backend = fakeRpc()
    let stop = connectBrowserDownloads(backend.rpc)
    // The old effect may still be live while the retry's reconnection is being set up.
    retryBrowserDownloads()
    stop = connectBrowserDownloads(backend.rpc)
    const fresh = download({ id: secondId, filename: 'fresh.zip' })
    backend.answer(0, [download({ filename: 'old.zip' })])
    await flush()
    expect(browserDownloadsSnapshot().status).toBe('loading')
    expect(browserDownloadsSnapshot().downloads).toEqual([])

    backend.answer(1, [fresh])
    await vi.waitFor(() => expect(browserDownloadsSnapshot().status).toBe('ready'))
    expect(browserDownloadsSnapshot().downloads).toEqual([fresh])
    stop()
  })

  it('keeps the syncing flag from a downloadsChanged event and shows the finished state once it clears', () => {
    const backend = fakeRpc()
    const stop = connectBrowserDownloads(backend.rpc)
    backend.changed([download({ syncing: true, receivedBytes: 20, totalBytes: 20 })])
    expect(browserDownloadsSnapshot().downloads[0]?.syncing).toBe(true)
    const syncing = renderPanel()
    expect(syncing).toContain(t('BrowserDownloads.syncing'))
    expect(syncing).not.toContain(t('Common.cancel'))
    expect(syncing).not.toContain('<progress')

    backend.changed([download({ state: 'completed', finishedAt: 2, receivedBytes: 20, totalBytes: 20 })])
    const completed = renderPanel()
    expect(completed).toContain(t('BrowserDownloads.completed'))
    expect(completed).toContain(t('ChatBrowserCard.open'))

    backend.changed([download({ state: 'interrupted', finishedAt: 2, receivedBytes: 20, totalBytes: 20 })])
    const interrupted = renderPanel()
    expect(interrupted).toContain(t('BrowserDownloads.interrupted'))
    expect(interrupted).not.toContain(t('BrowserDownloads.syncing'))
    stop()
  })
})

describe('the downloads button', () => {
  const supportedRpc = (): RpcConnection => {
    const client = createRpcClient(() => {})
    return { ...client, features: ['browser-file-transfers'], close() {}, closed: new Promise(() => {}) }
  }
  const renderButton = (downloads: BrowserDownload[] = []) => renderToStaticMarkup(createElement(BrowserDownloadsButton, { downloads }))

  it('marks a failed read on the button instead of showing a count', async () => {
    useCore.setState({ ...useCore.getInitialState(), rpc: supportedRpc() })
    const backend = fakeRpc()
    const stop = connectBrowserDownloads(backend.rpc)
    backend.reject(0, 'browser host not ready')
    await vi.waitFor(() => expect(browserDownloadsSnapshot().status).toBe('failed'))

    const html = renderButton()
    expect(html).toContain(t('ChatMentionMenu.loadFailed'))
    expect(html).toContain('aria-hidden="true">!</span>')
    stop()
  })

  it('keeps the active count badge while the list is ready', () => {
    useCore.setState({ ...useCore.getInitialState(), rpc: supportedRpc() })
    const backend = fakeRpc()
    const stop = connectBrowserDownloads(backend.rpc)
    backend.changed([download(), download({ id: secondId, filename: 'done.zip', state: 'completed', finishedAt: 2 })])
    const html = renderButton([download(), download({ id: secondId, filename: 'done.zip', state: 'completed', finishedAt: 2 })])
    expect(html).toContain('class="tool-button-badge">1</span>')
    expect(html).not.toContain('aria-hidden="true">!</span>')
    stop()
  })
})
