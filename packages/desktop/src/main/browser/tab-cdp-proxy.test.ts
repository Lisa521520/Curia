import { afterEach, describe, expect, it } from 'vitest'
import { WebSocket } from 'ws'
import type { WebContents } from 'electron'
import { startTabProxy, type TabProxy } from './tab-cdp-proxy'

function fakeContents() {
  let attached = false
  const handlers = new Set<(...args: unknown[]) => void>()
  const debuggerApi = {
    isAttached: () => attached,
    attach: () => { attached = true },
    detach: () => { attached = false },
    on: (_event: string, handler: (...args: unknown[]) => void) => { handlers.add(handler) },
    off: (_event: string, handler: (...args: unknown[]) => void) => { handlers.delete(handler) },
    sendCommand: async (method: string): Promise<unknown> => method === 'Target.getTargetInfo' ? { targetInfo: { targetId: 'tab-target' } } : {}
  }
  return {
    id: 7,
    getTitle: () => 'Example',
    getURL: () => 'https://example.com/',
    getUserAgent: () => 'Mozilla/5.0',
    isDestroyed: () => false,
    debugger: debuggerApi
  } as unknown as WebContents
}

function connect(endpoint: string): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(endpoint)
    socket.once('open', () => resolve(socket))
    socket.once('error', reject)
  })
}

let proxy: TabProxy | null = null
afterEach(() => {
  proxy?.close()
  proxy = null
})

describe('tab CDP proxy', () => {
  it('hands Playwright a ws endpoint and keeps the token out of discovery', async () => {
    proxy = await startTabProxy(fakeContents())
    const endpoint = new URL(proxy.endpoint)
    expect(endpoint.protocol).toBe('ws:')
    expect(endpoint.pathname).toMatch(/^\/devtools\/browser\/[0-9a-f]{32}$/)
    const token = endpoint.pathname.split('/').at(-1) ?? ''

    const discovery = await fetch(`${endpoint.protocol === 'ws:' ? 'http' : 'https'}://${endpoint.host}/json/version`)
    const text = await discovery.text()
    expect(discovery.status).toBe(200)
    expect(text).not.toContain(token)
    expect(JSON.parse(text)).not.toHaveProperty('webSocketDebuggerUrl')

    // Playwright connects to the ws URL directly, so automation must still answer over it.
    const socket = await connect(proxy.endpoint)
    try {
      const reply = await new Promise<Record<string, unknown>>((resolve) => {
        socket.once('message', (data) => resolve(JSON.parse(data.toString()) as Record<string, unknown>))
        socket.send(JSON.stringify({ id: 1, method: 'Browser.getVersion' }))
      })
      expect(reply).toMatchObject({ id: 1, result: { product: expect.stringContaining('Chrome/') } })
    } finally {
      socket.close()
    }
  })

  it('still refuses a websocket that does not carry the proxy token', async () => {
    proxy = await startTabProxy(fakeContents())
    const endpoint = new URL(proxy.endpoint)
    const wrong = `${endpoint.protocol}//${endpoint.host}/devtools/browser/${'0'.repeat(32)}`
    await expect(connect(wrong)).rejects.toThrow()
  })
})
