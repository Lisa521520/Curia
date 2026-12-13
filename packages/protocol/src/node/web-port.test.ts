import { createServer } from 'node:http'
import { describe, expect, it, vi } from 'vitest'
import { bindWebPort, closeListener, listenWebLoopback } from './web-port'

function listener(port: number, closed: number[]) {
  return {
    address: () => ({ port }),
    close: (done: (error?: Error) => void) => {
      setImmediate(() => { closed.push(port); done() })
    }
  }
}

describe('local endpoints for Fetch and WebSockets', () => {
  it('waits for each rejected port to close and keeps the successful listener', async () => {
    const closed: number[] = []
    const ports = [81, 3659, 6665, 6669, 10080, 10081]
    const accepted = listener(10081, closed)
    let n = 0
    const bound = await bindWebPort(0, async () => {
      expect(closed).toEqual(ports.slice(0, n))
      const port = ports[n++]
      if (!port) throw new Error('extra bind')
      return port === 10081 ? accepted : listener(port, closed)
    })
    expect(bound.port).toBe(10081)
    expect(bound.server).toBe(accepted)
    expect(closed).toEqual(ports.slice(0, -1))
  })

  it('keeps an explicitly selected port', async () => {
    const closed: number[] = []
    const { port } = await bindWebPort(3659, async () => listener(3659, closed))
    expect(port).toBe(3659)
    expect(closed).toEqual([])
  })

  it('limits the number of allocations and closes even the last unsuitable one', async () => {
    const closed: number[] = []
    const start = vi.fn(async () => listener(6000, closed))
    await expect(bindWebPort(0, start)).rejects.toThrow(/16 attempts/)
    expect(start).toHaveBeenCalledTimes(16)
    expect(closed).toEqual(Array(16).fill(6000))
  })

  it('propagates bind and close failures without retrying', async () => {
    const failure = new Error('bind failed')
    const failBind = vi.fn(async () => { throw failure })
    await expect(bindWebPort(0, failBind)).rejects.toBe(failure)
    expect(failBind).toHaveBeenCalledTimes(1)
    const stop = new Error('close failed')
    const failClose = vi.fn(async () => ({
      address: () => ({ port: 6000 }), close: (done: (error?: Error) => void) => done(stop)
    }))
    await expect(bindWebPort(0, failClose)).rejects.toBe(stop)
    expect(failClose).toHaveBeenCalledTimes(1)
  })

  it('releases a listener with a missing or unreadable address', async () => {
    const closed: number[] = []
    for (const address of [() => null, () => 'pipe', () => ({ port: 0 }), () => { throw new Error('read failed') }]) {
      await expect(bindWebPort(0, async () => ({ ...listener(1, closed), address }))).rejects.toThrow(/TCP port|read failed/)
    }
    expect(closed).toEqual([1, 1, 1, 1])
  })

  it('rebinds one real HTTP server without duplicating requests or startup listeners', async () => {
    const received: string[] = []
    const server = createServer((req, res) => { received.push(req.url ?? ''); res.end('ok') })
    const original = [server.listenerCount('error'), server.listenerCount('listening')]
    const read = vi.spyOn(server, 'address').mockReturnValueOnce({ address: '127.0.0.1', family: 'IPv4', port: 3659 })
    try {
      const port = await listenWebLoopback(server)
      expect(read.mock.calls.length).toBeGreaterThan(1)
      expect(server.address()).toMatchObject({ address: '127.0.0.1', port })
      expect([server.listenerCount('error'), server.listenerCount('listening')]).toEqual(original)
      const reply = await fetch(`http://127.0.0.1:${port}/once`)
      expect(await reply.text()).toBe('ok')
      expect(received).toEqual(['/once'])
    } finally {
      read.mockRestore()
      if (server.listening) await closeListener(server)
    }
    expect(server.listening).toBe(false)
  })
})
