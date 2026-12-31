// Modified for Curia; see MODIFICATIONS.md.
import { ChildProcess } from 'node:child_process'
import net from 'node:net'
import { PassThrough } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { startTunnelHelper } from '../../../../core/src/backend-tunnel'
import { BackendLink, type BackendLinkOptions } from './backend-link'
import type { LinuxBackendPlace } from './linux-backend'
import type { LinuxTarget } from './linux-target'

// Counts local SOCKS entries, so a link that carries no connections is shown to start none.
const socksStarted = vi.hoisted(() => ({ count: 0 }))
vi.mock('./socks-entry', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./socks-entry')>()
  return {
    ...actual,
    startSocksEntry: (...args: Parameters<typeof actual.startSocksEntry>) => {
      socksStarted.count += 1
      return actual.startSocksEntry(...args)
    }
  }
})

// A wsl.exe or ssh child that is the real tunnel helper, run in this process on the child's stdio.
class HelperChild extends ChildProcess {
  constructor() {
    super()
    const stdin = new PassThrough()
    const stdout = new PassThrough()
    this.stdin = stdin
    this.stdout = stdout
    this.stderr = new PassThrough()
    void startTunnelHelper({ stdin, stdout }).then((helper) => helper.stopped.then(() => stdout.end()), () => stdout.end())
  }
  override kill(): boolean {
    this.stdin?.end()
    return true
  }
}

const PLACE: LinuxBackendPlace = { node: '/usr/bin/node', dir: '/home/me/.antumi-lite/backend/1', home: '/home/me', path: '/usr/bin' }
const cleanups: (() => void)[] = []

beforeEach(() => {
  socksStarted.count = 0
})
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup()
})

function target() {
  const spawned: HelperChild[] = []
  const made: LinuxTarget = {
    run: async () => ({ code: 0, stdout: '', stderr: '', timedOut: false }),
    spawn: () => {
      const child = new HelperChild()
      spawned.push(child)
      return child
    },
    launch: () => {}
  }
  return { made, spawned }
}

// A server that says its name, then echoes: which end a connection reached, and that bytes pass.
async function named(name: string): Promise<number> {
  const server = net.createServer((socket) => {
    socket.write(`${name}:`)
    socket.pipe(socket)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  cleanups.push(() => server.close())
  const address = server.address()
  return address && typeof address === 'object' ? address.port : 0
}

function ask(port: number, text: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = net.connect(port, '127.0.0.1')
    cleanups.push(() => socket.destroy())
    let got = ''
    socket.on('data', (chunk: Buffer) => {
      got += chunk.toString()
      if (got.endsWith(text)) socket.end()
    })
    socket.on('close', () => resolve(got))
    socket.on('error', reject)
    socket.write(text)
  })
}

// What a browser sends through the proxy: greet with no authentication, ask for host:port, then speak.
function throughSocks(proxyPort: number, port: number, text: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = net.connect(proxyPort, '127.0.0.1')
    cleanups.push(() => socket.destroy())
    // CONNECT to 127.0.0.1:port, the server reached from where the helper runs.
    const request = Buffer.from([5, 1, 0, 1, 127, 0, 0, 1, port >> 8, port & 0xff])
    let stage: 'greeting' | 'request' | 'data' = 'greeting'
    let got = ''
    socket.on('error', reject)
    socket.on('close', () => {
      if (got.endsWith(text)) resolve(got)
      else reject(new Error(`the proxy closed before "${text}": ${JSON.stringify(got)}`))
    })
    socket.on('connect', () => socket.write(Buffer.from([5, 1, 0])))
    socket.on('data', (chunk: Buffer) => {
      got += chunk.toString('latin1')
      if (stage === 'greeting') {
        if (got.length < 2) return
        if (got.charCodeAt(0) !== 5 || got.charCodeAt(1) !== 0) return reject(new Error(`the proxy refused: ${JSON.stringify(got)}`))
        got = got.slice(2)
        stage = 'request'
        socket.write(request)
      }
      if (stage === 'request') {
        if (got.length < 10) return
        if (got.charCodeAt(0) !== 5 || got.charCodeAt(1) !== 0) return reject(new Error(`the proxy could not connect: ${JSON.stringify(got)}`))
        got = got.slice(10)
        stage = 'data'
        socket.write(text)
      }
      if (stage === 'data' && got.endsWith(text)) socket.end()
    })
  })
}

describe('BackendLink.socksPort', () => {
  it('makes no proxy where the helper carries no connections, and starts neither one nor a helper', async () => {
    const { made, spawned } = target()
    for (const options of [{ label: 'WSL' }, { label: 'WSL', connects: false }] satisfies BackendLinkOptions[]) {
      const link = new BackendLink(made, PLACE, { ...options, log: () => {} })
      cleanups.push(() => link.stop())
      expect(await link.socksPort()).toBeNull()
      // Asking again changes nothing.
      expect(await link.socksPort()).toBeNull()
    }
    expect(socksStarted.count).toBe(0)
    expect(spawned).toEqual([])
  })

  it('makes one proxy for a link whose helper connects, reaching what the helper reaches', async () => {
    const { made, spawned } = target()
    const link = new BackendLink(made, PLACE, { label: 'ssh', connects: true, log: () => {} })
    cleanups.push(() => link.stop())
    const core = await named('core')
    expect(await link.connect({ corePort: core, browserHost: null })).toBe(true)
    expect(spawned).toHaveLength(1)

    const port = await link.socksPort()
    expect(port).toEqual(expect.any(Number))
    expect(await link.socksPort()).toBe(port)
    expect(socksStarted.count).toBe(1)

    // The browser's connection is made by the helper, so it reaches the server there.
    expect(await throughSocks(port ?? 0, core, 'ping')).toBe('core:ping')
    // The UI's way to core still works alongside it.
    expect(await ask(link.corePort() ?? 0, 'ui')).toBe('core:ui')
  })
})
