// Modified for Curia; see MODIFICATIONS.md.
import { chmod, mkdir } from 'node:fs/promises'
import net from 'node:net'
import {
  DaemonRequest,
  createLineDecoder,
  daemonSchemas,
  isDaemonMethod,
  antumiPaths,
  type DaemonMethod,
  type DaemonResult
} from '@antumi/protocol/node'
import packageJson from '../package.json' with { type: 'json' }
import { claimEndpoint } from './endpoint-claim'
import { createSessionHost } from './session-host'
import { AwakeService } from './awake-service'
import { timestampConsole } from './log-timestamps'

timestampConsole()

// Packaged, the Electron binary runs the daemon as plain Node. Sessions inherit this process's
// environment, and the flag must not leak into them: it would turn any Electron app a shell or
// an agent starts into a Node interpreter.
delete process.env.ELECTRON_RUN_AS_NODE

const paths = antumiPaths()
await mkdir(paths.home, { recursive: true, mode: 0o700 })
await claimEndpoint(paths.daemonSocket)

const clients = new Set<net.Socket>()
const awake = new AwakeService()
const host = createSessionHost((event) => {
  const line = `${JSON.stringify(event)}\n`
  clients.forEach((client) => client.write(line))
}, awake, {
  version: packageJson.version,
  ...(process.env.ANTUMI_BACKEND_BUILD ? { buildId: process.env.ANTUMI_BACKEND_BUILD } : {}),
  leave: () => shutdown()
})

async function dispatch<M extends DaemonMethod>(method: M, raw: unknown): Promise<DaemonResult<M>> {
  const result = await host.handlers[method](daemonSchemas[method].params.parse(raw))
  return daemonSchemas[method].result.parse(result)
}

async function handleLine(socket: net.Socket, line: string): Promise<void> {
  let request
  try {
    request = DaemonRequest.parse(JSON.parse(line))
  } catch {
    return
  }
  const { id, method, params } = request
  const reply = (body: object) => socket.write(`${JSON.stringify({ id, ...body })}\n`)
  if (!isDaemonMethod(method)) {
    reply({ error: 'unknown-method' })
    return
  }
  try {
    reply({ result: await dispatch(method, params) })
  } catch (error) {
    reply({ error: error instanceof Error ? error.message : String(error) })
  }
}

const server = net.createServer((socket) => {
  clients.add(socket)
  socket.on('data', createLineDecoder((line) => { void handleLine(socket, line) }))
  socket.on('close', () => clients.delete(socket))
  socket.on('error', () => clients.delete(socket))
})

// Another local launch can win between endpoint discovery and listen. Only the winner serves
// sessions; the losing startup must not crash noisily or interfere with that daemon.
server.once('error', (error: NodeJS.ErrnoException) => {
  if (error.code === 'EADDRINUSE' && !server.listening) {
    awake.dispose()
    console.log('[antumi-daemon] another daemon is already listening')
    process.exit(0)
  }
  console.error('[antumi-daemon] server error', error)
  process.exit(1)
})

server.listen(paths.daemonSocket, async () => {
  if (process.platform !== 'win32') {
    await chmod(paths.daemonSocket, 0o600)
  }
  console.log(`[antumi-daemon] listening on ${paths.daemonSocket}`)
})

let shuttingDown = false
async function shutdown(): Promise<void> {
  if (shuttingDown) return
  shuttingDown = true
  awake.dispose()
  // Wait for the agents to actually leave — the polite kill first, then force — so no process
  // outlives the daemon that owns it.
  const left = await host.killAllAndWait(2_000, 5_000)
  if (left > 0) console.error(`[antumi-daemon] ${left} session(s) would not exit`)
  // Clients still connected (core) would keep close waiting; they reconnect to the next daemon.
  clients.forEach((client) => client.destroy())
  server.close(() => process.exit(0))
}
process.on('SIGINT', () => { void shutdown() })
process.on('SIGTERM', () => { void shutdown() })
