import { readFileSync } from 'node:fs'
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

const { BrowserPanel, addressBarAfterEscape, addressBarAfterReload, settleAddressBar, viewportKey } = await import('./BrowserPanel')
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

  it('puts the shown tab\'s URL in the address bar on the first render, never about:blank on a new tab', () => {
    open(status('ready'))
    receiveAllBrowserTabs([page])
    expect(render()).toContain('value="https://example.com/doc"')
    receiveAllBrowserTabs([{ ...page, url: 'about:blank', newTab: true }])
    const fresh = render()
    expect(fresh).toContain('browser-address')
    expect(fresh).not.toContain('value="about:blank"')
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

describe('the address bar while a submitted address is on its way', () => {
  const oldUrl = 'https://example.com/old'
  const nextUrl = 'https://example.com/next'
  const redirectedUrl = 'https://example.com/redirected'
  const tabId = 'tab-1'
  const submitted = { tabId, url: nextUrl, previous: oldUrl }
  const bar = { address: nextUrl, pending: submitted }

  it('shows the tab\'s URL until the user edits, and keeps what they type', () => {
    expect(settleAddressBar({ address: '', pending: null }, oldUrl, tabId, false)).toEqual({ address: oldUrl, pending: null })
    // A tab URL changing under an edit never replaces the typed text.
    expect(settleAddressBar({ address: 'https://typed.example/', pending: null }, 'https://other.example/', tabId, true).address).toBe('https://typed.example/')
  })

  it('keeps a submitted address while its tab still shows the old URL, about:blank, or an empty start page', () => {
    for (const shown of [oldUrl, 'about:blank', '']) {
      const next = settleAddressBar(bar, shown, tabId, false)
      expect(next.address).toBe(nextUrl)
      expect(next.pending).toBe(submitted)
    }
  })

  it('lets go once the tab shows the submitted address', () => {
    expect(settleAddressBar(bar, nextUrl, tabId, false)).toEqual({ address: nextUrl, pending: null })
  })

  it('lets go when the tab redirects the submitted address to another one', () => {
    expect(settleAddressBar(bar, redirectedUrl, tabId, false)).toEqual({ address: redirectedUrl, pending: null })
    // A new tab's start page and about:blank keep the submitted address; the page it lands on ends the wait.
    const fresh = { address: nextUrl, pending: { tabId, url: nextUrl, previous: '' } }
    for (const shown of ['', 'about:blank']) expect(settleAddressBar(fresh, shown, tabId, false)).toEqual(fresh)
    expect(settleAddressBar(fresh, nextUrl, tabId, false)).toEqual({ address: nextUrl, pending: null })
    expect(settleAddressBar(fresh, redirectedUrl, tabId, false)).toEqual({ address: redirectedUrl, pending: null })
  })

  it('keeps the submitted address when a refused navigation leaves the tab where it started', () => {
    // The tab falls back to the old URL without ever showing another real address: the input stays.
    expect(settleAddressBar(bar, oldUrl, tabId, false)).toEqual(bar)
  })

  it('drops the wait when another tab is shown, keeping what is typed there', () => {
    expect(settleAddressBar(bar, 'https://user.example/', 'user-tab', false)).toEqual({ address: 'https://user.example/', pending: null })
    expect(settleAddressBar({ address: 'https://typing.example/', pending: submitted }, 'https://user.example/', 'user-tab', true)).toEqual({ address: 'https://typing.example/', pending: null })
  })

  it('lets the user type over a submitted address after a failed navigation', () => {
    const failed = settleAddressBar(bar, oldUrl, tabId, false)
    expect(failed.address).toBe(nextUrl)
    // Focusing alone keeps the submitted address; typing a different one ends its wait.
    expect(settleAddressBar(failed, oldUrl, tabId, true)).toEqual(failed)
    expect(settleAddressBar({ ...failed, address: 'https://typed.example/' }, oldUrl, tabId, true)).toEqual({ address: 'https://typed.example/', pending: null })
  })

  it('lets the user end the wait with Esc, putting the page\'s own address back', () => {
    const failed = settleAddressBar(bar, oldUrl, tabId, false)
    expect(failed).toEqual(bar)
    const escaped = addressBarAfterEscape(oldUrl)
    expect(escaped).toEqual({ address: oldUrl, pending: null })
    // With the wait over, the tab's next address is shown rather than the abandoned input.
    expect(settleAddressBar(escaped, redirectedUrl, tabId, false)).toEqual({ address: redirectedUrl, pending: null })
    expect(settleAddressBar(escaped, oldUrl, tabId, false)).toEqual({ address: oldUrl, pending: null })
  })

  it('settles a submitted address on the reloaded page\'s own URL when that page is reloaded', () => {
    // Reload runs the address the tab already had, not the submitted one still on its way.
    expect(addressBarAfterReload(bar, oldUrl, tabId)).toEqual({ address: oldUrl, pending: null })
    // Reloading another tab leaves the shown tab's submitted address waiting.
    expect(addressBarAfterReload(bar, oldUrl, 'other-tab')).toBe(bar)
    expect(addressBarAfterReload({ address: oldUrl, pending: null }, oldUrl, tabId)).toEqual({ address: oldUrl, pending: null })
  })

  it('wires the submitted address to the address it started from and Esc to the reset', () => {
    const source = readFileSync(new URL('./BrowserPanel.tsx', import.meta.url), 'utf8')
    expect(source).toContain('previous: shownAddress')
    expect(source).toContain('setBar(addressBarAfterEscape(shownAddress))')
  })

  it('wires reload to the action that ends a wait and settles the address bar', () => {
    const source = readFileSync(new URL('./BrowserPanel.tsx', import.meta.url), 'utf8')
    expect(source).toContain('if (step === \'reload\') void reloadBrowserTab(tab.id)')
    expect(source).toContain('void reloadBrowserTab(menu.tab.id)')
    expect(source).toContain('addressBarAfterReload(current, shownAddress, reload.tabId)')
  })
})

describe('closing a tab from the strip', () => {
  it('goes through the shared close action that ends a wait for another tab', () => {
    const source = readFileSync(new URL('./BrowserPanel.tsx', import.meta.url), 'utf8')
    expect(source).toContain('closeBrowserTab(tabId).then')
    expect(source).not.toContain("rpc.call('browser.closeTab'")
    // ×, middle click and the close menu all call the strip's one close action.
    expect(source).toContain('onClick={() => close(each.id)}')
    expect(source).toContain('onAuxClick={(event) => { if (event.button === 1) { event.preventDefault(); close(each.id) } }}')
    expect(source).toContain('close(menu.tab.id)')
  })
})

describe('the native page stage', () => {
  it('keys a held tab by its size rather than by the object a tab list carries', () => {
    const held = { width: 390, height: 844 }
    const fromList = { width: held.width, height: held.height }
    expect(fromList).not.toBe(held)
    expect(viewportKey(fromList)).toBe(viewportKey(held))
    expect(viewportKey({ width: 768, height: 1024 })).not.toBe(viewportKey(held))
    expect(viewportKey(null)).toBe('')
  })

  it('depends on the viewport size, not the viewport object, when showing the native page', () => {
    const source = readFileSync(new URL('./BrowserPanel.tsx', import.meta.url), 'utf8')
    expect(source).toContain('const heldKey = viewportKey(held)')
    expect(source).toContain('}, [tab.id, heldKey])')
    expect(source).not.toContain('}, [tab.id, held])')
  })
})
