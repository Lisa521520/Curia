import { describe, expect, it, vi } from 'vitest'
import { PROTOCOL_VERSION } from './rpc'
import { RpcError, connectRpc, createRpcClient } from './client'

describe('createRpcClient', () => {
  it('resolves results and rejects errors by request id', async () => {
    const sent: string[] = []
    const client = createRpcClient((frame) => sent.push(frame))

    const ok = client.call('tasks.delete', { id: 'a' })
    const failed = client.call('tasks.get', { id: 'b' })
    const [first, second] = sent.map((frame) => JSON.parse(frame))

    client.receive(
      JSON.stringify({
        jsonrpc: '2.0',
        id: second.id,
        error: { code: -32000, message: 'nope', data: { reason: 'task-not-found' } }
      })
    )
    client.receive(JSON.stringify({ jsonrpc: '2.0', id: first.id, result: { ok: true } }))

    await expect(ok).resolves.toEqual({ ok: true })
    await expect(failed).rejects.toMatchObject({ reason: 'task-not-found' })
    await expect(failed).rejects.toBeInstanceOf(RpcError)
  })

  it('ignores notifications it does not know about', () => {
    const client = createRpcClient(() => {})
    const seen: string[] = []
    client.on('tasks.deleted', ({ id }) => seen.push(id))

    client.receive(JSON.stringify({ jsonrpc: '2.0', method: 'future.thing', params: {} }))
    client.receive(JSON.stringify({ jsonrpc: '2.0', method: 'tasks.deleted', params: { id: 'x' } }))

    expect(seen).toEqual(['x'])
  })

  it('loads known agents from a newer core in both environment results and notifications', async () => {
    const sent: string[] = []
    const client = createRpcClient((frame) => sent.push(frame))
    const check = { tool: 'codex', status: 'ok', version: '1.0.0', path: '/bin/codex', signedIn: true }
    const environment = {
      checks: [check, { ...check, tool: 'future-agent' }],
      cliInstallations: [{ agent: 'future-agent', command: 'install future', shell: 'bash' }],
      searchPath: [], checkedAt: 0
    }
    const result = client.call('system.environment', {})
    const request = JSON.parse(sent[0]!)
    client.receive(JSON.stringify({ jsonrpc: '2.0', id: request.id, result: environment }))
    const expected = { ...environment, checks: [check], cliInstallations: [] }
    await expect(result).resolves.toEqual(expected)
    const seen: unknown[] = []
    client.on('system.environmentChanged', ({ environment }) => seen.push(environment))
    client.receive(JSON.stringify({ jsonrpc: '2.0', method: 'system.environmentChanged', params: { environment } }))
    expect(seen).toEqual([expected])
  })
})


describe('connectRpc', () => {
  it('registers only the connection explicitly configured to receive history requests', async () => {
    const registrations: unknown[] = []
    class Socket {
      onopen?: () => void
      onmessage?: (event: { data: string }) => void
      onclose?: () => void

      constructor() {
        queueMicrotask(() => this.onopen?.())
      }

      send(frame: string) {
        const request = JSON.parse(frame)
        registrations.push(request.params)
        this.onmessage?.({
          data: JSON.stringify({
            jsonrpc: '2.0', id: request.id,
            result: { protocolVersion: PROTOCOL_VERSION, serverVersion: 'test', features: [] }
          })
        })
      }

      close() {
        this.onclose?.()
      }
    }
    vi.stubGlobal('WebSocket', Socket)
    try {
      const ordinary = await connectRpc('ws://localhost')
      ordinary.close()
      const desktop = await connectRpc('ws://localhost', undefined, { historyDesktop: true })
      desktop.close()
      expect(registrations).toEqual([
        { protocolVersion: PROTOCOL_VERSION },
        { protocolVersion: PROTOCOL_VERSION, historyDesktop: true }
      ])
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it.each([
    { behavior: 'never opens', open: false },
    { behavior: 'ignores system.hello', open: true }
  ])('times out when the socket $behavior', async ({ open }) => {
    vi.useFakeTimers()
    let socket: Socket | undefined
    class Socket {
      onopen?: () => void
      onmessage?: (event: { data: string }) => void
      onclose?: () => void
      readonly sent: Array<{ id: number; method: string }> = []
      closed = false

      constructor() {
        socket = this
        if (open) queueMicrotask(() => this.onopen?.())
      }

      send(frame: string) {
        this.sent.push(JSON.parse(frame))
      }

      close() {
        this.closed = true
        this.onclose?.()
      }
    }
    vi.stubGlobal('WebSocket', Socket)
    try {
      const attempt = connectRpc('ws://localhost', undefined, { timeoutMs: 1000 })
      const rejection = expect(attempt).rejects.toThrow('Curia core connection timed out after 1000 ms')
      await Promise.resolve()
      expect(socket?.sent.map((request) => request.method)).toEqual(open ? ['system.hello'] : [])
      await vi.advanceTimersByTimeAsync(1000)
      await rejection
      expect(socket?.closed).toBe(true)
      if (!open) {
        socket?.onopen?.()
        expect(socket?.sent).toEqual([])
      }
    } finally {
      vi.unstubAllGlobals()
      vi.useRealTimers()
    }
  })
})
