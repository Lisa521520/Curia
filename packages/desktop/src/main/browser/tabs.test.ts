import { EventEmitter } from 'node:events'
import { describe, expect, it } from 'vitest'
import type { Page } from 'playwright-core'
import { TabRegistry, type TabAttachment } from './tabs'

// Only what the registry reads of a page.
class FakePage extends EventEmitter {
  closed = false
  constructor(private href = 'about:blank', private name = '') {
    super()
  }
  url() {
    return this.href
  }
  async title() {
    return this.name
  }
  isClosed() {
    return this.closed
  }
  mainFrame() {
    return this
  }
  go(href: string, name: string) {
    this.href = href
    this.name = name
    this.emit('request', { isNavigationRequest: () => true, frame: () => this, method: () => 'GET', url: () => href, resourceType: () => 'document' })
    this.emit('framenavigated', this)
    this.emit('load')
  }
  close() {
    this.closed = true
    this.emit('close')
  }
  asPage(): Page {
    return this as unknown as Page
  }
}

const attachment: TabAttachment = { close: async () => {}, setViewport: async () => {} }

describe('TabRegistry', () => {
  it('keeps a conversation\'s tabs apart from another\'s and marks the one last used', () => {
    const registry = new TabRegistry(() => {})
    const a = registry.add('conv-a', new FakePage().asPage(), attachment)
    const b = registry.add('conv-a', new FakePage().asPage(), attachment)
    registry.add('conv-b', new FakePage().asPage(), attachment)
    expect(registry.ofConversation('conv-a').map((tab) => tab.id)).toEqual([a.id, b.id])
    expect(registry.describe(a).active).toBe(false)
    expect(registry.describe(b).active).toBe(true)
    registry.touch(a)
    expect(registry.describe(a).active).toBe(true)
    expect(registry.size).toBe(3)
  })

  it('follows the page through a navigation and forgets it when it closes', async () => {
    const changes: number[] = []
    const registry = new TabRegistry(() => changes.push(registry.size))
    const page = new FakePage()
    const tab = registry.add('conv', page.asPage(), attachment)
    page.go('https://example.com/', 'Example')
    expect(tab.loading).toBe(false)
    await new Promise((resolve) => setImmediate(resolve))
    expect(registry.describe(tab)).toMatchObject({ url: 'https://example.com/', title: 'Example', viewport: null })
    page.close()
    expect(() => registry.get(tab.id)).toThrow('标签页不存在')
    expect(registry.ofConversation('conv')).toEqual([])
    // Noticed twice, from the page and the view: the second is nothing.
    registry.remove(tab.id)
    expect(registry.size).toBe(0)
  })

  it('reads the console since the last navigation when asked', () => {
    const registry = new TabRegistry(() => {})
    const page = new FakePage()
    const tab = registry.add('conv', page.asPage(), attachment)
    page.emit('console', { type: () => 'log', text: () => 'before' })
    page.go('https://example.com/', '')
    page.emit('console', { type: () => 'error', text: () => 'after' })
    page.emit('pageerror', new Error('boom'))
    expect(registry.console(tab, true).messages.map((entry) => entry.text)).toEqual(['after'])
    expect(registry.console(tab, false).messages.map((entry) => entry.text)).toEqual(['before', 'after'])
    expect(registry.console(tab, true).errors).toEqual(['boom'])
  })

  it('marks a user\'s blank new tab and a link-opened foreground tab, and clears the start page on loading', () => {
    const changes: number[] = []
    const registry = new TabRegistry(() => changes.push(1))
    const blank = registry.add(null, new FakePage().asPage(), attachment, null, true, true)
    expect(registry.describe(blank)).toMatchObject({ newTab: true })
    expect(registry.describe(blank).userFocus).toBeUndefined()
    expect(changes.length).toBe(1)
    registry.clearNewTab(blank)
    expect(registry.describe(blank).newTab).toBeUndefined()
    expect(changes.length).toBe(2)
    registry.clearNewTab(blank)
    expect(changes.length).toBe(2)
    const agent = registry.add('conv', new FakePage().asPage(), attachment, null, false, false, true)
    expect(registry.describe(agent)).toMatchObject({ conversationId: 'conv', userFocus: true })
    expect(registry.describe(agent).newTab).toBeUndefined()
    const normal = registry.add(null, new FakePage().asPage(), attachment)
    expect(registry.describe(normal).newTab).toBeUndefined()
    expect(registry.describe(normal).userFocus).toBeUndefined()
  })

  it('reorders tabs by drag without changing the active one, across owners too', () => {
    const registry = new TabRegistry(() => {})
    const a = registry.add('conv', new FakePage().asPage(), attachment)
    const b = registry.add('conv', new FakePage().asPage(), attachment)
    const user = registry.add(null, new FakePage().asPage(), attachment)
    registry.move(user.id, a.id)
    expect(registry.all().map((tab) => tab.id)).toEqual([user.id, a.id, b.id])
    expect(registry.describe(user).active).toBe(true)
    expect(registry.describe(b).active).toBe(true)
    registry.move(user.id, null)
    expect(registry.all().map((tab) => tab.id)).toEqual([a.id, b.id, user.id])
    expect(registry.ofConversation('conv').map((tab) => tab.id)).toEqual([a.id, b.id])
    expect(() => registry.move('missing', null)).toThrow('标签页不存在')
    expect(() => registry.move(a.id, 'missing')).toThrow('标签页不存在')
    registry.move(a.id, a.id)
    expect(registry.all().map((tab) => tab.id)).toEqual([a.id, b.id, user.id])
  })

  it('reports whether the page can go back or forward, and only notifies on a change', () => {
    const changes: number[] = []
    const registry = new TabRegistry(() => changes.push(1))
    const tab = registry.add(null, new FakePage().asPage(), attachment)
    expect(registry.describe(tab).canGoBack).toBeUndefined()
    expect(registry.describe(tab).canGoForward).toBeUndefined()
    registry.setHistory(tab, true, false)
    expect(registry.describe(tab)).toMatchObject({ canGoBack: true })
    expect(registry.describe(tab).canGoForward).toBeUndefined()
    expect(changes.length).toBe(2)
    registry.setHistory(tab, true, false)
    expect(changes.length).toBe(2)
    registry.setHistory(tab, true, true)
    expect(registry.describe(tab)).toMatchObject({ canGoBack: true, canGoForward: true })
    expect(changes.length).toBe(3)
  })

  it('carries the size a tab is held at', () => {
    const registry = new TabRegistry(() => {})
    const tab = registry.add(null, new FakePage().asPage(), attachment, { width: 390, height: 844 })
    expect(registry.describe(tab).viewport).toEqual({ width: 390, height: 844 })
    registry.setViewport(tab, null)
    expect(registry.describe(tab).viewport).toBeNull()
  })
  it('keeps a native page through a debugger disconnect and reconnects it under the same owner and id', () => {
    const registry = new TabRegistry(() => {})
    const original = new FakePage('https://example.com/', 'Checkout')
    const tab = registry.add(null, original.asPage(), attachment)
    registry.share(tab, 'conv')
    registry.setDebugging(tab, true)
    original.close()
    expect(registry.get(tab.id)).toBe(tab)
    const resumed = new FakePage('https://example.com/', 'Checkout')
    registry.replacePage(tab, resumed.asPage())
    expect(registry.describe(tab)).toMatchObject({ id: tab.id, conversationId: 'conv', userOwned: true, debugging: false })
    registry.share(tab, null)
    expect(registry.ofConversation('conv')).toEqual([])
    expect(registry.get(tab.id).page).toBe(resumed.asPage())
    resumed.close()
    expect(registry.size).toBe(0)
  })

})
