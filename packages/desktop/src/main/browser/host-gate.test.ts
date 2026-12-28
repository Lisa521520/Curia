import { describe, expect, it, vi } from 'vitest'
import type { CallbackResponse, Session } from 'electron'
import { BROWSER_HOST_DECISION_WAIT_MS } from '@antumi/protocol'
import { applyBrowserPermissionPolicy, browserPermissionAllowed, gatedHost, HostGate, navigationBlocked, openedTabUserOwned, type GatedSession } from './host-gate'

describe('gatedHost', () => {
  it('names the host of a top-level navigation to a site outside local development', () => {
    expect(gatedHost({ url: 'https://example.com/a', resourceType: 'mainFrame' })).toBe('example.com')
    expect(gatedHost({ url: 'http://app.example.test:3000/', resourceType: 'mainFrame' })).toBeNull()
    expect(gatedHost({ url: 'http://localhost:5173/', resourceType: 'mainFrame' })).toBeNull()
  })

  it('lets subresources, frames and non-web schemes through', () => {
    expect(gatedHost({ url: 'https://cdn.example.com/x.js', resourceType: 'script' })).toBeNull()
    expect(gatedHost({ url: 'https://example.com/', resourceType: 'subFrame' })).toBeNull()
    expect(gatedHost({ url: 'data:text/html,hi', resourceType: 'mainFrame' })).toBeNull()
    expect(gatedHost({ url: 'about:blank', resourceType: 'mainFrame' })).toBeNull()
    expect(gatedHost({ url: 'not a url', resourceType: 'mainFrame' })).toBeNull()
  })
})

describe('navigationBlocked', () => {
  it('keeps a conversation tab to web pages and its blank start page', () => {
    expect(navigationBlocked({ url: 'file:///C:/Users/me/.ssh/id_rsa', resourceType: 'mainFrame' }, false)).toBe(true)
    expect(navigationBlocked({ url: 'data:text/html,<iframe src="https://example.com">', resourceType: 'mainFrame' }, false)).toBe(true)
    // Pages generate blob: documents for previews and downloads; core still refuses agent navigation to one.
    expect(navigationBlocked({ url: 'blob:https://example.com/1', resourceType: 'mainFrame' }, false)).toBe(false)
    expect(navigationBlocked({ url: 'about:blank', resourceType: 'mainFrame' }, false)).toBe(false)
    expect(navigationBlocked({ url: 'http://localhost:5173/', resourceType: 'mainFrame' }, false)).toBe(false)
    expect(navigationBlocked({ url: 'https://example.com/', resourceType: 'mainFrame' }, false)).toBe(false)
    expect(navigationBlocked({ url: 'not a url', resourceType: 'mainFrame' }, false)).toBe(false)
  })

  it('leaves the user\'s own tab and subframes alone', () => {
    expect(navigationBlocked({ url: 'file:///C:/Users/me/notes.html', resourceType: 'mainFrame' }, true)).toBe(false)
    expect(navigationBlocked({ url: 'data:text/html,hi', resourceType: 'mainFrame' }, true)).toBe(false)
    expect(navigationBlocked({ url: 'data:text/html,hi', resourceType: 'subFrame' }, false)).toBe(false)
    expect(navigationBlocked({ url: 'https://example.com/embed', resourceType: 'subFrame' }, false)).toBe(false)
  })
})

describe('openedTabUserOwned', () => {
  it('keeps user tabs and files the user opened in a conversation\'s browser the user\'s own', () => {
    expect(openedTabUserOwned(null, undefined)).toBe(true)
    expect(openedTabUserOwned(null, 'https://example.com/')).toBe(true)
    expect(openedTabUserOwned('conv', undefined)).toBe(false)
    expect(openedTabUserOwned('conv', 'http://localhost:5173/')).toBe(false)
    expect(openedTabUserOwned('conv', 'https://example.com/')).toBe(false)
    expect(openedTabUserOwned('conv', 'file:///C:/Users/me/page.html')).toBe(true)
    expect(openedTabUserOwned('conv', 'data:text/html,hi')).toBe(true)
  })
})

describe('browser permission policy', () => {
  it('allows only fullscreen and sanitized clipboard writes', () => {
    expect(browserPermissionAllowed('fullscreen')).toBe(true)
    expect(browserPermissionAllowed('clipboard-sanitized-write')).toBe(true)
    for (const refused of ['media', 'geolocation', 'notifications', 'display-capture', 'clipboard-read', 'midi', 'hid', 'serial', 'usb', 'fileSystem', 'openExternal', 'window-management', 'unknown']) {
      expect(browserPermissionAllowed(refused), refused).toBe(false)
    }
  })

  it('installs deny-by-default request and check handlers on a session', () => {
    type Request = (contents: unknown, permission: string, callback: (granted: boolean) => void) => void
    type Check = (contents: unknown, permission: string) => boolean
    let request: Request | null = null
    let check: Check | null = null
    const target = {
      setPermissionRequestHandler(handler: unknown) { request = handler as Request },
      setPermissionCheckHandler(handler: unknown) { check = handler as Check }
    }
    applyBrowserPermissionPolicy(target as unknown as Pick<Session, 'setPermissionRequestHandler' | 'setPermissionCheckHandler'>)
    expect(request).not.toBeNull()
    expect(check).not.toBeNull()
    const asks = (permission: string): { request: boolean; check: boolean } => {
      let granted = true
      request!(null, permission, (value) => { granted = value })
      return { request: granted, check: check!(null, permission) }
    }
    expect(asks('fullscreen')).toEqual({ request: true, check: true })
    expect(asks('clipboard-sanitized-write')).toEqual({ request: true, check: true })
    for (const refused of ['media', 'geolocation', 'notifications', 'display-capture', 'clipboard-read']) {
      expect(asks(refused), refused).toEqual({ request: false, check: false })
    }
  })
})

function fakeSession() {
  let listener: Parameters<GatedSession['webRequest']['onBeforeRequest']>[1] | null = null
  let installs = 0
  const session: GatedSession = {
    webRequest: {
      onBeforeRequest(_filter, next) {
        installs++
        listener = next
      }
    }
  }
  const navigate = (url: string, webContentsId = 7, resourceType = 'mainFrame') => new Promise<CallbackResponse>((resolve) => {
    if (!listener) throw new Error('gate not installed')
    listener({ url, resourceType, webContentsId }, resolve)
  })
  return { session, navigate, installs: () => installs }
}

describe('HostGate', () => {
  it('gives up on a check nobody answers in time, and reports why the tab was stopped', async () => {
    vi.useFakeTimers()
    const asked: string[] = []
    const gate = new HostGate(() => null, (check) => asked.push(check.checkId))
    const outcome = gate['check']({ checkId: 'c1', tabId: 't1', conversationId: 'conv', host: 'example.com', url: 'https://example.com/' })
    expect(asked).toEqual(['c1'])
    await vi.advanceTimersByTimeAsync(BROWSER_HOST_DECISION_WAIT_MS)
    expect(await outcome).toBe('awaiting-host')
    vi.useRealTimers()
  })

  it('resolves a check as core answers it, once', async () => {
    const gate = new HostGate(() => null, () => {})
    const outcome = gate['check']({ checkId: 'c2', tabId: 't1', conversationId: 'conv', host: 'example.com', url: 'https://example.com/' })
    gate.resolve('c2', false)
    gate.resolve('c2', true)
    expect(await outcome).toBe('denied')
    expect(gate.takeOutcome('t1')).toBe('done')
  })

  it('holds a tab\'s navigation in the network stack until core answers, and cancels a denied one', async () => {
    const asked: string[] = []
    const gate = new HostGate((id) => (id === 7 ? { id: 't1', conversationId: 'conv', userOwned: false } : null), (check) => asked.push(check.checkId))
    const fake = fakeSession()
    gate.install(fake.session)
    gate.install(fake.session)
    expect(fake.installs()).toBe(1)

    const allowed = fake.navigate('https://example.com/')
    await vi.waitFor(() => expect(asked).toHaveLength(1))
    gate.resolve(asked[0] ?? '', true)
    expect(await allowed).toEqual({})

    const denied = fake.navigate('https://other.example/')
    await vi.waitFor(() => expect(asked).toHaveLength(2))
    gate.resolve(asked[1] ?? '', false)
    expect(await denied).toEqual({ cancel: true })
    expect(gate.takeOutcome('t1')).toBe('denied')
  })

  it('lets through what is no tab\'s, or stays local, without asking', async () => {
    const ask = vi.fn()
    const gate = new HostGate((id) => (id === 7 ? { id: 't1', conversationId: null, userOwned: true } : null), ask)
    const fake = fakeSession()
    gate.install(fake.session)
    expect(await fake.navigate('https://example.com/', 99)).toEqual({})
    expect(await fake.navigate('http://localhost:3000/')).toEqual({})
    expect(ask).not.toHaveBeenCalled()
  })

  it('rejects file: and data: top-level loads in a conversation tab before asking core', async () => {
    const ask = vi.fn()
    const gate = new HostGate((id) => (id === 7 ? { id: 't1', conversationId: 'conv', userOwned: false } : null), ask)
    const fake = fakeSession()
    gate.install(fake.session)
    expect(await fake.navigate('file:///C:/Users/me/.ssh/id_rsa')).toEqual({ cancel: true })
    expect(gate.takeOutcome('t1')).toBe('denied')
    expect(await fake.navigate('data:text/html,hi')).toEqual({ cancel: true })
    expect(await fake.navigate('blob:https://example.com/1')).toEqual({})
    expect(await fake.navigate('about:blank')).toEqual({})
    expect(ask).not.toHaveBeenCalled()
  })

  it('keeps file: and data: pages working in the user\'s own tab, and leaves subframes to the page', async () => {
    const ask = vi.fn()
    const gate = new HostGate((id) => (id === 7 ? { id: 't1', conversationId: null, userOwned: true } : null), ask)
    const fake = fakeSession()
    gate.install(fake.session)
    expect(await fake.navigate('file:///C:/Users/me/notes.html')).toEqual({})
    expect(await fake.navigate('data:text/html,hi')).toEqual({})
    // A conversation tab may still load subresources/iframes; the site gate only asks about top-level
    // navigation, and core refuses a data: top-level page before it can wrap an unapproved host.
    const agent = new HostGate((id) => (id === 7 ? { id: 't1', conversationId: 'conv', userOwned: false } : null), ask)
    const agentFake = fakeSession()
    agent.install(agentFake.session)
    expect(await agentFake.navigate('https://example.com/embed', 7, 'subFrame')).toEqual({})
    expect(await agentFake.navigate('data:text/html,hi', 7, 'subFrame')).toEqual({})
    expect(ask).not.toHaveBeenCalled()
  })
})
