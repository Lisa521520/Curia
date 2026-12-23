// Modified for Curia; see MODIFICATIONS.md.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { createRpcClient, type BrowserTab, type RpcConnection } from '@antumi/protocol'
import { useCore } from '../core-store'
import { usePreferences } from '../preferences'
import { AddressSuggestions } from './BrowserHistory'
import { BrowserStartPage } from './BrowserStartPage'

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

const bookmark = { id: '11111111-1111-4111-8111-111111111111', title: 'ESM Atlas', url: 'https://biohub.ai/esm', folder: null, createdAt: 1 }
const tab: BrowserTab = {
  id: '22222222-2222-4222-8222-222222222222', conversationId: null, userOwned: true, url: 'about:blank', title: '', loading: false,
  active: true, newTab: true, userDriving: false, agentActing: false, viewport: null, createdAt: 1
}
const rpc = (...features: string[]): RpcConnection => ({ ...createRpcClient(() => {}), features, close() {}, closed: new Promise(() => {}) })
const render = (page: ReturnType<typeof createElement>) => renderToStaticMarkup(page)

beforeEach(() => {
  useCore.setState(useCore.getInitialState(), true)
  usePreferences.setState({ browserSearchEngine: 'bing' })
})

describe('BrowserStartPage', () => {
  it('puts a search box, the engine choice and the user\'s bookmarks on a new tab', () => {
    useCore.setState({ rpc: rpc('bookmarks', 'browser-history'), bookmarks: [bookmark] })
    const html = render(createElement(BrowserStartPage, { tab }))
    expect(html).toContain('role="search"')
    expect(html).toContain('placeholder="搜索或输入网址"')
    expect(html).toContain('收藏')
    expect(html).toContain('ESM Atlas')
    expect(html).toContain('biohub.ai')
    expect(html).toMatch(/<button[^>]*aria-checked="true"[^>]*>Bing<\/button>/)
    expect(html).toContain('百度')
    expect(html).toContain('Google')
  })

  it('shows the chosen engine as checked and leaves bookmarks out without the core\'s bookmark feature', () => {
    usePreferences.setState({ browserSearchEngine: 'google' })
    const html = render(createElement(BrowserStartPage, { tab: null }))
    expect(html).toMatch(/<button[^>]*aria-checked="true"[^>]*>Google<\/button>/)
    expect(html).not.toContain('aria-label="收藏"')
    expect(html).not.toContain('还没有收藏')
  })

  it('offers the search row first, then matching history rows, in the address bar', () => {
    const html = render(createElement(AddressSuggestions, {
      picked: 0,
      onPick: () => {},
      suggestions: [
        { kind: 'search', url: 'https://www.bing.com/search?q=x', query: '隔膜泵', engine: 'bing' },
        { kind: 'history', url: 'https://example.com/', entry: { url: 'https://example.com/', conversationId: null, title: 'Example page', visitedAt: 1, visits: 2 } }
      ]
    }))
    expect(html).toContain('用 Bing 搜索“隔膜泵”')
    expect(html).toContain('Example page')
    expect(html).toContain('aria-selected="true"')
  })
})
