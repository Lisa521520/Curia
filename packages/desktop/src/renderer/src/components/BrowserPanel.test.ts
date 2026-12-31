import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { createRpcClient, type BrowserStatus, type BrowserTab, type RpcConnection } from '@antumi/protocol'
import { t } from '../i18n'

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

const { BrowserPanel } = await import('./BrowserPanel')
const { useCore } = await import('../core-store')
const { usePreferences } = await import('../preferences')
const { receiveAllBrowserTabs, useBrowserTabs, useBrowserWatch } = await import('../browser-state')
const { clearBrowserDownloads, connectBrowserDownloads } = await import('./BrowserDownloads')

const rpc = (): RpcConnection => ({ ...createRpcClient(() => {}), features: ['browser'], close() {}, closed: new Promise(() => {}) })
const status = (state: BrowserStatus['state'], message?: string): BrowserStatus => ({ state, running: state === 'ready', ...(message ? { message } : {}) })
const page: BrowserTab = {
  id: '55555555-5555-4555-8555-555555555555', conversationId: null, userOwned: true, url: 'https://example.com/doc', title: 'Example doc',
  loading: false, active: true, userDriving: false, agentActing: false, viewport: null, createdAt: 1
}
const render = () => renderToStaticMarkup(createElement(BrowserPanel))

beforeEach(() => {
  useCore.setState(useCore.getInitialState(), true)
  usePreferences.setState({ browserSearchEngine: 'bing' })
  useBrowserTabs.setState({}, true)
  useBrowserWatch.setState({ rpc: null, answered: false })
  clearBrowserDownloads()
})

describe('the first render of the browser panel', () => {
  const open = (browser: BrowserStatus | null = null) => {
    const connection = rpc()
    useCore.setState({ rpc: connection, connection: 'connected', browser })
    return connection
  }

  it('shows loading, not the start page, until the watch of every tab answers', () => {
    const connection = open()
    useBrowserWatch.setState({ rpc: connection, answered: false })
    const html = render()
    expect(html).toContain('class="browser-empty"')
    expect(html).toContain('正在连接浏览器')
    expect(html).not.toContain('browser-start-host')
    expect(html).not.toContain('role="search"')
    // The browser being ready does not make an unread tab list an empty one either.
    useCore.setState({ browser: status('ready') })
    const ready = render()
    expect(ready).toContain('正在连接浏览器')
    expect(ready).not.toContain('browser-start-host')
    expect(ready).not.toContain('role="search"')
  })

  it('lets a connection error keep its own state while the tabs are still unread', () => {
    const connection = open(status('error', 'host down'))
    useBrowserWatch.setState({ rpc: connection, answered: false })
    const html = render()
    expect(html).toContain('browser-error')
    expect(html).toContain('host down')
    expect(html).not.toContain('browser-start-host')
    expect(html).not.toContain('role="search"')
  })

  it('keeps showing known tabs through a pending watch, never the start page', () => {
    const connection = open(status('ready'))
    receiveAllBrowserTabs([page])
    useBrowserWatch.setState({ rpc: connection, answered: false })
    const html = render()
    expect(html).not.toContain('browser-start-host')
    expect(html).not.toContain('role="search"')
    expect(html).not.toContain('class="browser-empty"')
    expect(html).toContain('browser-panel')
    expect(html).toContain('browser-address')
  })

  it('shows the start page only once a settled watch found no tabs', () => {
    const connection = open(status('ready'))
    useBrowserWatch.setState({ rpc: connection, answered: true })
    const html = render()
    expect(html).toContain('browser-start-host')
    expect(html).toContain('搜索或输入网址')
    expect(html).not.toContain('class="browser-empty"')
  })

  it('keeps the downloads entry on the start page while a failed read waits for a retry', async () => {
    const connection = { ...rpc(), features: ['browser', 'browser-file-transfers'], call: async () => { throw new Error('host down') } } as unknown as RpcConnection
    useCore.setState({ rpc: connection, connection: 'connected', browser: status('ready') })
    useBrowserWatch.setState({ rpc: connection, answered: true })
    const stop = connectBrowserDownloads(connection)
    try {
      await new Promise((resolve) => setTimeout(resolve, 0))
      const html = render()
      expect(html).toContain('browser-start-host')
      expect(html).toContain('browser-downloads-button')
      expect(html).toContain(t('ChatMentionMenu.loadFailed'))
    } finally {
      stop()
      clearBrowserDownloads()
    }
  })
})
