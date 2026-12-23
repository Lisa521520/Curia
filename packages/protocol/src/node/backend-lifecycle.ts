// Modified for Curia; see MODIFICATIONS.md.
import { randomBytes } from 'node:crypto'
import { request as httpRequest } from 'node:http'
import net from 'node:net'
import { z } from 'zod'
import type { AgentKind } from '../agent'
import { PROTOCOL_VERSION, coreUrl, type CoreEndpoint } from '../rpc'
import { readCoreEndpoint, removeCoreEndpoint } from './core-endpoint'
import { daemonSchemas } from './daemon-protocol'
import { antumiPaths } from './paths'
import { compareVersions } from '../version-order'

// How an app treats a backend of another build. One app per home (this machine, a WSL distro)
// replaces any. A server several computers reach keeps one newer than the asking app: replacing
// it would have two apps of different versions take turns at it (docs/REMOTE.md 版本).
export type ReplaceRule = { keepNewer?: boolean; buildId?: string }

// Whether the app of `version` replaces what runs at `running`.
function replaces(running: string | undefined, buildId: string | undefined, version: string, rule: ReplaceRule): boolean {
  if (running === version) return rule.buildId !== undefined && buildId !== rule.buildId
  return !rule.keepNewer || running === undefined || compareVersions(running, version) < 0
}

// The rules for replacing a running daemon and core with an app's own, on plain Node: the desktop
// app runs them on this machine, and backend-control inside a WSL distro.

// A core.json can outlive its core when the process is killed outright. A port, and the pid
// beside it, may then belong to something else entirely; only the core that wrote the token can
// answer system.hello, so nothing is stopped until it has.
const CORE_HELLO_TIMEOUT_MS = 1500
const CORE_HANDSHAKE_TIMEOUT_MS = 1000
const CoreHello = z.object({ protocolVersion: z.number().int().positive(), serverVersion: z.string(), buildId: z.string().optional() })
const CoreReply = z.object({ id: z.unknown(), result: z.unknown().optional(), error: z.unknown().optional() })

type CoreProbe = 'core' | 'stale' | 'unknown'
type HelloProbe = 'core' | 'mismatch' | 'timeout' | 'invalid' | 'no-websocket' | 'transport'
type HandshakeProbe = 'core-like' | 'unrelated' | 'unknown'

function probeHello(endpoint: CoreEndpoint): Promise<HelloProbe> {
  return new Promise((resolve) => {
    if (typeof WebSocket !== 'function') {
      resolve('no-websocket')
      return
    }
    let settled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let socket: WebSocket | undefined
    let opened = false
    const settle = (probe: HelloProbe) => {
      if (settled) return
      settled = true
      if (timer !== undefined) clearTimeout(timer)
      try {
        socket?.close()
      } catch {
        // The probe is done either way.
      }
      resolve(probe)
    }
    try {
      socket = new WebSocket(coreUrl(endpoint))
    } catch {
      settle('invalid')
      return
    }
    timer = setTimeout(() => settle('timeout'), CORE_HELLO_TIMEOUT_MS)
    socket.onopen = () => {
      opened = true
      try {
        socket?.send(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'system.hello', params: { protocolVersion: PROTOCOL_VERSION } }))
      } catch {
        settle('mismatch')
      }
    }
    socket.onmessage = (event) => {
      let raw: unknown
      try {
        raw = JSON.parse(String(event.data))
      } catch {
        settle('mismatch')
        return
      }
      const reply = CoreReply.safeParse(raw)
      if (!reply.success) {
        settle('mismatch')
        return
      }
      if (reply.data.id !== 1) return
      const hello = CoreHello.safeParse(reply.data.result)
      if (reply.data.error !== undefined || !hello.success ||
          hello.data.protocolVersion !== endpoint.protocolVersion ||
          (endpoint.buildId !== undefined && hello.data.buildId !== endpoint.buildId) ||
          (endpoint.version !== undefined && hello.data.serverVersion !== endpoint.version)) {
        settle('mismatch')
        return
      }
      settle('core')
    }
    socket.onerror = () => settle(opened ? 'mismatch' : 'transport')
    socket.onclose = () => settle(opened ? 'mismatch' : 'transport')
  })
}

// The WebSocket never opened, so ask the same endpoint with an ordinary upgrade request: a Curia
// core rejecting the stored token (401/403) or accepting an upgrade is core-like and keeps its
// file; a refused connection or a non-WebSocket answer is something else entirely.
function probeHandshake(endpoint: CoreEndpoint): Promise<HandshakeProbe> {
  return new Promise((resolve) => {
    let settled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let request: ReturnType<typeof httpRequest> | undefined
    let closeSocket: (() => void) | null = null
    const settle = (probe: HandshakeProbe) => {
      if (settled) return
      settled = true
      if (timer !== undefined) clearTimeout(timer)
      closeSocket?.()
      try {
        request?.destroy()
      } catch {
        // The probe is done either way.
      }
      resolve(probe)
    }
    try {
      const url = new URL(coreUrl(endpoint))
      request = httpRequest({
        hostname: url.hostname,
        port: Number(url.port),
        path: `${url.pathname}${url.search}`,
        headers: {
          Connection: 'Upgrade',
          Upgrade: 'websocket',
          'Sec-WebSocket-Key': randomBytes(16).toString('base64'),
          'Sec-WebSocket-Version': '13'
        }
      })
    } catch {
      settle('unrelated')
      return
    }
    timer = setTimeout(() => settle('unknown'), CORE_HANDSHAKE_TIMEOUT_MS)
    request.on('upgrade', (_response, socket) => {
      socket.on('error', () => {})
      closeSocket = () => socket.destroy()
      settle('core-like')
    })
    request.on('response', (response) => {
      response.on('error', () => {})
      response.resume()
      settle(response.statusCode === 401 || response.statusCode === 403 ? 'core-like' : 'unrelated')
    })
    request.on('error', (error) => {
      const code = error instanceof Error && 'code' in error ? String(error.code) : ''
      settle(code === 'ECONNREFUSED' || code === 'ENOENT' || code === 'ECONNRESET' || code === 'EPIPE' || code === 'ECONNABORTED' ? 'unrelated' : 'unknown')
    })
    request.end()
  })
}

async function probeCore(endpoint: CoreEndpoint): Promise<CoreProbe> {
  const hello = await probeHello(endpoint)
  if (hello === 'core') return 'core'
  if (hello === 'invalid') return 'stale'
  if (hello === 'transport') {
    const handshake = await probeHandshake(endpoint)
    return handshake === 'unrelated' ? 'stale' : 'unknown'
  }
  // A timeout, a WebSocket that opened and then failed identity, or no WebSocket implementation
  // proves nothing: leave the file and pid alone rather than starting a second core.
  return 'unknown'
}

export type CoreStatus = { state: 'core'; endpoint: CoreEndpoint } | { state: 'stale' | 'unknown' }

// Whether the core this home's core.json names is still serving it. Only a stale file is removed;
// a probe that timed out or failed after answering as a core-like service leaves it, so callers do
// not start a second core or report a live one stopped.
export async function coreStatus(home?: string): Promise<CoreStatus> {
  const endpoint = await readCoreEndpoint(home)
  if (endpoint === null) return { state: 'stale' }
  const probe = await probeCore(endpoint)
  if (probe === 'core') return { state: 'core', endpoint }
  if (probe === 'stale') await removeCoreEndpoint(endpoint.pid, home).catch(() => {})
  return { state: probe === 'stale' ? 'stale' : 'unknown' }
}

// The core serving this home, once it proves it is one; unknown leaves the file and pid untouched.
export async function runningCore(home?: string): Promise<CoreEndpoint | null> {
  const status = await coreStatus(home)
  return status.state === 'core' ? status.endpoint : null
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const DaemonReply = z.object({ id: z.unknown(), result: z.record(z.string(), z.unknown()).optional() })

function parsedLine(line: string): unknown {
  try {
    return JSON.parse(line)
  } catch {
    return null
  }
}

// One request to the daemon over its socket, as core speaks to it: a JSON line out, the line
// with the same id back. Null when no daemon answers, or this one does not know the method.
function daemonCall(method: 'info' | 'retire', home?: string): Promise<Record<string, unknown> | null> {
  return new Promise((resolve) => {
    const socket = net.connect(antumiPaths(home).daemonSocket)
    let buffered = ''
    const settle = (value: Record<string, unknown> | null) => {
      socket.destroy()
      resolve(value)
    }
    socket.setTimeout(2000, () => settle(null))
    socket.once('error', () => settle(null))
    socket.once('connect', () => socket.write(`${JSON.stringify({ id: 1, method, params: {} })}\n`))
    socket.on('data', (chunk) => {
      buffered += chunk.toString('utf8')
      for (const line of buffered.split('\n').slice(0, -1)) {
        // Daemon events share the socket; only the reply to this request settles it.
        const reply = DaemonReply.safeParse(parsedLine(line))
        if (reply.success && reply.data.id === 1) settle(reply.data.result ?? null)
      }
      buffered = buffered.slice(buffered.lastIndexOf('\n') + 1)
    })
  })
}

// A daemon from another build is replaced only when it runs nothing (an agent, a terminal shell):
// it decides that itself, so nothing starts between asking and leaving. One that still runs
// something stays, and is asked again later (replaceOldDaemon); one from before info and retire
// stays until it ends (a restart of the computer). True when it left.
let reportedBusy: unknown = null
export async function retireOldDaemon(version: string, home?: string, rule: ReplaceRule = {}): Promise<boolean> {
  const info = await daemonCall('info', home)
  if (!info || !replaces(typeof info.version === 'string' ? info.version : undefined, typeof info.buildId === 'string' ? info.buildId : undefined, version, rule)) return false
  const answer = await daemonCall('retire', home)
  if (answer?.retired !== true) {
    // Asked every few minutes: say so once per daemon, not each time.
    if (reportedBusy !== info.pid) console.log(`[antumi] daemon ${String(info.version)} still runs ${String(answer?.live ?? '?')} sessions; keeping it until they end`)
    reportedBusy = info.pid
    return false
  }
  console.log(`[antumi] daemon ${String(info.version)} is older than this app (${version}); replacing it`)
  const until = Date.now() + 10_000
  while (Date.now() < until) {
    if (await daemonPresence(home) === 'gone') return true
    await sleep(200)
  }
  return await daemonPresence(home) === 'gone'
}

// Asks an older core to leave, and waits for it to: it closes its server and removes its endpoint
// file on SIGTERM. Sessions live in the daemon, so the agents it served run on; the new core takes
// them up again. The endpoint must already have answered as this home's core. True once its
// process is gone.
async function retireCore(endpoint: CoreEndpoint, version: string, home?: string): Promise<boolean> {
  console.log(`[antumi] core ${endpoint.version ?? '(unversioned)'} is older than this app (${version}); replacing it`)
  let gone: boolean
  try {
    process.kill(endpoint.pid, 'SIGTERM')
    gone = await exited(endpoint.pid)
  } catch {
    gone = !alive(endpoint.pid)
  }
  // Windows ends a process without letting it remove its core.json; a verified core that is gone
  // must not leave a pointer another process can be mistaken for.
  if (gone) await removeCoreEndpoint(endpoint.pid, home).catch(() => {})
  return gone
}

// Whether a process still exists: only ESRCH says it does not (EPERM is one of someone else's).
function alive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return !(error instanceof Error && 'code' in error && error.code === 'ESRCH')
  }
}

async function exited(pid: number, ms = 10_000): Promise<boolean> {
  const until = Date.now() + ms
  while (Date.now() < until && alive(pid)) await sleep(200)
  return !alive(pid)
}

// Whether an app of this version starts a daemon: an older one left, or none runs at all (it
// crashed, or was killed). Core waits for one and reconnects by itself, but only an app starts it.
export async function daemonToStart(version: string, home?: string, rule: ReplaceRule = {}): Promise<boolean> {
  return (await retireOldDaemon(version, home, rule)) || (await daemonPresence(home)) === 'gone'
}

// Which of daemon and core to start for an app of this version, after asking any older one to leave.
export async function backendToStart(version: string, home?: string, rule: ReplaceRule = {}): Promise<('daemon' | 'core')[]> {
  const daemon = await daemonToStart(version, home, rule)
  const core = await coreStatus(home)
  if (core.state === 'unknown') {
    // A slow or busy core may still be starting or answering; starting another beside it would
    // open a second core on the same home and database.
    console.warn('[antumi] core did not answer; keeping its endpoint rather than starting a duplicate')
    return daemon ? ['daemon'] : []
  }
  // A core of this build stays, and a newer one where the rule keeps it: it reconnects to a new
  // daemon by itself.
  if (core.state === 'core' && !replaces(core.endpoint.version, core.endpoint.buildId, version, rule)) return daemon ? ['daemon'] : []
  if (core.state === 'core' && !await retireCore(core.endpoint, version, home)) {
    console.warn('[antumi] previous core did not stop; keeping it rather than starting a duplicate')
    return daemon ? ['daemon'] : []
  }
  // The core can restart independently of a live daemon (which may still have user terminals).
  // Recheck after retiring the core: do not launch a competing daemon for this home.
  return await daemonPresence(home) === 'gone' ? ['daemon', 'core'] : ['core']
}

// Whether a daemon serves the socket. Only a refused connection or no socket at all proves none
// does; a timeout or any other error proves nothing.
export function daemonPresence(home?: string): Promise<'there' | 'gone' | 'unknown'> {
  return new Promise((resolve) => {
    const socket = net.connect(antumiPaths(home).daemonSocket)
    const settle = (presence: 'there' | 'gone' | 'unknown') => {
      socket.destroy()
      resolve(presence)
    }
    socket.setTimeout(2000, () => settle('unknown'))
    socket.once('connect', () => settle('there'))
    socket.once('error', (error) => settle('code' in error && (error.code === 'ECONNREFUSED' || error.code === 'ENOENT') ? 'gone' : 'unknown'))
  })
}

export type InstallBlocker = { sessionId: string; agent?: AgentKind }
// stopped false: blockers are the sessions the daemon still runs, or null when daemon or core
// could not be shown to have stopped (no answer, or still there after the wait).
export type BackendStop = { stopped: true } | { stopped: false; blockers: InstallBlocker[] | null }

// Before an installer replaces the app's files, which Windows will not do while daemon and core
// run from them (and the NSIS installer ends every Curia.exe it finds): the daemon leaves only if
// it runs nothing (it decides, as for retireOldDaemon), then core goes. Running agents are never
// stopped for an update; which sessions run comes back instead. Nothing counts as stopped until
// its process is seen gone.
export async function stopBackendForInstall(version: string, home?: string): Promise<BackendStop> {
  const presence = await daemonPresence(home)
  if (presence === 'unknown') return { stopped: false, blockers: null }
  if (presence === 'there') {
    const info = await daemonCall('info', home)
    const answer = daemonSchemas.retire.result.safeParse(await daemonCall('retire', home))
    if (!answer.success) return { stopped: false, blockers: null }
    if (!answer.data.retired) return { stopped: false, blockers: answer.data.blockers ?? [] }
    const pid = typeof info?.pid === 'number' ? info.pid : null
    const gone = pid === null ? await daemonGone(home) : await exited(pid)
    if (!gone) return { stopped: false, blockers: null }
  }
  const core = await coreStatus(home)
  // A core that did not answer has not been shown gone; the installer must not replace its files.
  if (core.state === 'unknown') return { stopped: false, blockers: null }
  if (core.state === 'core' && !(await retireCore(core.endpoint, version, home))) return { stopped: false, blockers: null }
  return { stopped: true }
}

async function daemonGone(home?: string): Promise<boolean> {
  const until = Date.now() + 10_000
  while (Date.now() < until) {
    if ((await daemonPresence(home)) === 'gone') return true
    await sleep(200)
  }
  return false
}
