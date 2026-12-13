import { once } from 'node:events'
import type { Server } from 'node:net'

// Some Windows installations allocate dynamic ports as low as 1024. A valid TCP
// listener there can still be unreachable to Fetch and Chromium WebSockets.
// https://fetch.spec.whatwg.org/#port-blocking (ports above the privileged range)
const restricted = new Set([
  1719, 1720, 1723, 2049, 3659, 4045, 4190, 5060, 5061, 6000, 6566,
  6665, 6666, 6667, 6668, 6669, 6679, 6697, 10080
])

type Listener = {
  address(): { port: number } | string | null
  close(done: (error?: Error) => void): void
}

export function closeListener(server: Listener): Promise<void> {
  return new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
}

// Inspect the actual listener before publishing it. Never change a requested
// port, retry a bind error or make a second attempt at a client operation.
export async function bindWebPort<T extends Listener>(
  requested: number, open: () => Promise<T>, close: (server: T) => Promise<void> = closeListener
): Promise<{ server: T; port: number }> {
  for (let attempt = 0; attempt < 16; attempt++) {
    const server = await open()
    let port: number
    try {
      const address = server.address()
      if (!address || typeof address === 'string' || !Number.isInteger(address.port) || address.port < 1 || address.port > 65535) {
        throw new Error('local web listener has no TCP port')
      }
      port = address.port
    } catch (error) {
      await close(server)
      throw error
    }
    if (requested !== 0 || (port >= 1024 && !restricted.has(port))) return { server, port }
    await close(server)
  }
  throw new Error('could not allocate a browser-compatible local port after 16 attempts')
}

export async function listenWebLoopback(server: Server): Promise<number> {
  const { port } = await bindWebPort(0, async () => {
    await once(server.listen(0, '127.0.0.1'), 'listening')
    return server
  })
  return port
}
