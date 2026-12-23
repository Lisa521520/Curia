import { once } from 'node:events'
import net from 'node:net'
import WebSocket from 'ws'
import { describe, expect, it } from 'vitest'
import { startHostServer, type HostHandlers, type HostServer } from './host-server'

function handlers(): HostHandlers {
  // No RPC is dispatched by these transport-only tests.
  return new Proxy(Object.create(null), {
    get: () => () => { throw new Error('unexpected RPC') }
  })
}

async function listening(): Promise<HostServer> {
  return startHostServer(handlers())
}

describe('browser host transport close', () => {
  it('keeps a cooperating WebSocket close graceful', async () => {
    const host = await listening()
    const client = new WebSocket(`ws://127.0.0.1:${host.port}/?token=${host.token}`)
    try {
      await once(client, 'open')
      const clientClosed = once(client, 'close')
      await host.close()
      await clientClosed
      expect(client.readyState).toBe(WebSocket.CLOSED)
    } finally {
      host.forceClose()
      client.terminate()
    }
  })

  it('terminates a client that never answers the close handshake', async () => {
    const host = await listening()
    const socket = net.connect(host.port, '127.0.0.1')
    try {
      await once(socket, 'connect')
      let response = ''
      const upgraded = new Promise<void>((resolve) => {
        socket.on('data', (chunk: Buffer) => {
          response += chunk.toString()
          if (response.includes('\r\n\r\n')) resolve()
        })
      })
      socket.write(
        `GET /?token=${host.token} HTTP/1.1\r\n` +
        `Host: 127.0.0.1:${host.port}\r\n` +
        'Connection: Upgrade\r\nUpgrade: websocket\r\n' +
        'Sec-WebSocket-Key: AAECAwQFBgcICQoLDA0ODw==\r\nSec-WebSocket-Version: 13\r\n\r\n'
      )
      await upgraded
      expect(response).toContain('101 Switching Protocols')

      let settled = false
      const closing = host.close()
      void closing.then(() => { settled = true })
      await new Promise((resolve) => setTimeout(resolve, 30))
      expect(settled).toBe(false)

      const clientClosed = once(socket, 'close')
      host.forceClose()
      await closing
      await clientClosed
      expect(socket.destroyed).toBe(true)
    } finally {
      host.forceClose()
      socket.destroy()
    }
  })
})
