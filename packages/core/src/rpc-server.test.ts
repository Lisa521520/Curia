import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { expect, it, vi } from 'vitest'
import { WebSocket, WebSocketServer } from 'ws'
import { connectRpc, coreUrl, PROTOCOL_VERSION, rpcSchemas, type RpcMethod } from '@antumi/protocol'
import { startRpcServer, type RpcHandlers } from './rpc-server'

it('chooses a reachable dynamic RPC port before publishing it and keeps authentication and shutdown intact', async () => {
  const token = randomUUID()
  const implemented: Partial<RpcHandlers> = {
    'system.hello': () => ({ protocolVersion: PROTOCOL_VERSION, serverVersion: 'test' })
  }
  const unused = () => { throw new Error('unexpected call') }
  const handlers = Object.fromEntries((Object.keys(rpcSchemas) as RpcMethod[]).map((key) => [key, implemented[key] ?? unused])) as RpcHandlers
  // Simulate a restricted Windows allocation without requiring any particular port to be free.
  const address = vi.spyOn(WebSocketServer.prototype, 'address').mockReturnValueOnce({ address: '127.0.0.1', family: 'IPv4', port: 3659 })
  const server = await startRpcServer({ port: 0, token, handlers }).finally(() => address.mockRestore())
  try {
    expect(server.port).not.toBe(3659)
    const rejected = new WebSocket(coreUrl({ port: server.port, token: 'wrong' }))
    await expect(once(rejected, 'open')).rejects.toThrow(/401/)
    expect(server.connections.size).toBe(0)
    const rpc = await connectRpc(coreUrl({ port: server.port, token }))
    expect(server.connections.size).toBe(1)
    const disposed = vi.fn()
    for (const connection of server.connections) connection.onClose(disposed)
    await Promise.all([server.close(), server.close(), rpc.closed])
    expect(server.connections.size).toBe(0)
    expect(disposed).toHaveBeenCalledTimes(1)
  } finally {
    await server.close()
  }
})
