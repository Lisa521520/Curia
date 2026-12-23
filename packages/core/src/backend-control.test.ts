// Modified for Curia; see MODIFICATIONS.md.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import net from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { WebSocketServer } from 'ws'
import { antumiPaths, writeCoreEndpoint } from '@antumi/protocol/node'
import { BACKEND_CONTROL_USAGE, backendControl, coreRuns, type BackendControlOptions } from './backend-control'

let home = ''
const cleanup: (() => unknown)[] = []
beforeEach(async () => {
  home = await mkdtemp(path.join(tmpdir(), 'antumi-backend-control-'))
})
afterEach(async () => {
  for (const each of cleanup.splice(0).reverse()) await each()
  await rm(home, { recursive: true, force: true })
})

// A core.json naming a port whose authenticated RPC answers system.hello, for a core of this
// version and pid.
async function fakeCore(version: string, pid: number, buildId?: string): Promise<number> {
  const server = new WebSocketServer({ host: '127.0.0.1', port: 0 })
  await once(server, 'listening')
  server.on('connection', (socket) => {
    socket.on('error', () => {})
    socket.on('message', (data) => {
      const frame = JSON.parse(data.toString())
      socket.send(JSON.stringify({ jsonrpc: '2.0', id: frame.id, result: { protocolVersion: 1, serverVersion: version, ...(buildId ? { buildId } : {}), features: [] } }))
    })
  })
  cleanup.push(async () => {
    for (const client of server.clients) client.terminate()
    await new Promise<void>((resolve) => server.close(() => resolve()))
  })
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('no port')
  await writeCoreEndpoint({ port: address.port, token: 't', pid, protocolVersion: 1, version, ...(buildId ? { buildId } : {}) }, home)
  return address.port
}

// A daemon of this version that answers info and leaves when asked to retire, as an idle one does.
async function fakeDaemon(version: string, buildId?: string): Promise<void> {
  const server = net.createServer((socket) => {
    socket.on('error', () => {})
    socket.on('data', (chunk: Buffer) => {
      for (const line of chunk.toString().split('\n').filter(Boolean)) {
        const { id, method } = JSON.parse(line)
        if (method === 'info') socket.write(`${JSON.stringify({ id, result: { version, pid: 1, ...(buildId ? { buildId } : {}) } })}\n`)
        if (method === 'retire') {
          socket.end(`${JSON.stringify({ id, result: { retired: true, live: 0 } })}\n`)
          server.close()
        }
      }
    })
  })
  server.listen(antumiPaths(home).daemonSocket)
  await once(server, 'listening')
  cleanup.push(() => new Promise((resolve) => server.close(() => resolve(undefined))))
}

async function prepareAnswer(buildId: string, options: Omit<BackendControlOptions, 'home'> = {}) {
  const outcome = await backendControl(['prepare', '2.0.0', buildId], { ...options, home })
  if (!('answer' in outcome) || !('start' in outcome.answer)) throw new Error('prepare did not answer')
  return outcome.answer
}

describe('backendControl', () => {
  it('names what to start', async () => {
    expect(await backendControl(['prepare', '2.0.0'], { home })).toEqual({ answer: { start: ['daemon', 'core'] } })
    const targeted = await prepareAnswer('archive-b', { coreRunning: async () => false })
    expect(targeted.start).toEqual(['daemon', 'core'])
    expect(targeted.leaseToken).toEqual(expect.any(String))
  })

  it('gives only one concurrent prepare permission to launch core', async () => {
    const answers = await Promise.all(Array.from({ length: 8 }, () => prepareAnswer('archive-concurrent', { coreRunning: async () => false })))
    const owners = answers.filter((answer) => answer.start.includes('core'))
    const waiters = answers.filter((answer) => !answer.start.includes('core'))
    expect(owners).toHaveLength(1)
    expect(owners[0]?.leaseToken).toEqual(expect.any(String))
    expect(waiters).toHaveLength(7)
    for (const waiter of waiters) {
      expect(waiter.coreStarting).toBe(true)
      expect(waiter.leaseToken).toBeUndefined()
    }
  })

  it('does not mistake a concurrent lease with a later timestamp for an expired one', async () => {
    let now = 2_000
    const options = { coreRunning: async () => false, now: () => now }
    expect((await prepareAnswer('archive-clock', options)).start).toContain('core')
    now = 1_000
    expect((await prepareAnswer('archive-clock', options)).coreStarting).toBe(true)
  })

  it('recovers an abandoned lease after its TTL without letting its old token delete the replacement', async () => {
    let now = 10_000
    const options = { coreRunning: async () => false, now: () => now, leaseTtlMs: 50 }
    const first = await prepareAnswer('archive-ttl', options)
    if (!first.leaseToken) throw new Error('first prepare did not acquire the lease')
    now += 49
    expect((await prepareAnswer('archive-ttl', options)).coreStarting).toBe(true)
    now += 2
    const replacement = await prepareAnswer('archive-ttl', options)
    if (!replacement.leaseToken) throw new Error('expired lease was not recoverable')
    expect(replacement.leaseToken).not.toBe(first.leaseToken)
    expect(await backendControl(['finish-core', 'archive-ttl', first.leaseToken], { home })).toEqual({ answer: { finished: false } })
    expect((await prepareAnswer('archive-ttl', options)).coreStarting).toBe(true)
    expect(await backendControl(['finish-core', 'archive-ttl', replacement.leaseToken], { home })).toEqual({ answer: { finished: true } })
  })

  it('waits for a target core already loading without creating a competing lease', async () => {
    await fakeDaemon('2.0.0', 'archive-loading')
    const waiting = await prepareAnswer('archive-loading', { coreRunning: async () => true })
    expect(waiting).toEqual({ start: [], coreStarting: true })
    const later = await prepareAnswer('archive-loading', { coreRunning: async () => false })
    expect(later.start).toContain('core')
    expect(later.leaseToken).toEqual(expect.any(String))
  })

  it('names a daemon to start once an older one left, or when none runs', async () => {
    expect(await backendControl(['replace-daemon', '2.0.0'], { home })).toEqual({ answer: { start: ['daemon'] } })
    await fakeDaemon('2.0.0')
    expect(await backendControl(['replace-daemon', '2.0.0'], { home })).toEqual({ answer: { start: [] } })
    expect(await backendControl(['replace-daemon', '3.0.0'], { home })).toEqual({ answer: { start: ['daemon'] } })
  })

  it('keeps a newer daemon with --keep-newer, as a shared server does', async () => {
    await fakeDaemon('3.0.0')
    expect(await backendControl(['replace-daemon', '2.0.0', '--keep-newer'], { home })).toEqual({ answer: { start: [] } })
    expect(await backendControl(['prepare', '2.0.0', '--keep-newer'], { home })).toEqual({ answer: { start: ['core'] } })
  })

  it('accepts an archive build for same-version daemon replacement', async () => {
    await fakeDaemon('2.0.0', 'archive-a')
    expect(await backendControl(['replace-daemon', '2.0.0', 'archive-b'], { home })).toEqual({ answer: { start: ['daemon'] } })
  })

  it('gives the running core, or null', async () => {
    expect(await backendControl(['endpoint'], { home, coreRunning: async () => false })).toEqual({ answer: { endpoint: null, coreRunning: false } })
    expect(await backendControl(['endpoint'], { home, coreRunning: async () => true })).toEqual({ answer: { endpoint: null, coreRunning: true } })
    const port = await fakeCore('2.0.0', process.pid)
    expect(await backendControl(['endpoint'], { home, coreRunning: async () => false })).toEqual({ answer: { endpoint: { port, token: 't', pid: process.pid, protocolVersion: 1, version: '2.0.0' } } })
  })

  it('says whether node-pty loads, and why not', async () => {
    expect(await backendControl(['check'], { loadPty: async () => ({}) })).toEqual({ answer: { node: process.version, arch: process.arch, pty: true } })
    const failing = await backendControl(['check'], { loadPty: () => Promise.reject(new Error('no binding')), bindingError: () => null })
    expect(failing).toEqual({ answer: { node: process.version, arch: process.arch, pty: 'no binding' } })
  })

  it('gives the binding\'s own error over the last place node-pty looked', async () => {
    const glibc = "/lib/x86_64-linux-gnu/libc.so.6: version `GLIBC_2.42' not found (required by pty.node)"
    const lastPlace = new Error("Failed to load native module: pty.node, checked: build/Release, build/Debug, prebuilds/linux-x64: Error: Cannot find module './prebuilds/linux-x64//pty.node'")
    const failing = await backendControl(['check'], { loadPty: () => Promise.reject(lastPlace), bindingError: () => glibc })
    expect(failing).toEqual({ answer: { node: process.version, arch: process.arch, pty: glibc } })
  })

  it('finds a core of its own folder among the processes', async () => {
    const proc = path.join(home, 'proc')
    const running = async (pid: string, args: string[]) => {
      await mkdir(path.join(proc, pid), { recursive: true })
      await writeFile(path.join(proc, pid, 'cmdline'), `${args.join('\0')}\0`)
    }
    for (const folder of ['1.0.0-aa', '2.0.0-bb']) {
      await mkdir(path.join(home, folder), { recursive: true })
      await writeFile(path.join(home, folder, 'core.mjs'), '')
    }
    const core = path.join(home, '2.0.0-bb', 'core.mjs')
    await running('7', ['node', path.join(home, '1.0.0-aa', 'core.mjs')])
    await mkdir(path.join(proc, 'self'))
    expect(await coreRuns(core, proc)).toBe(false)
    // As launched: the shell first, then the node it execs.
    await running('12', ['/bin/sh', '-c', 'exec "$@"', 'sh', 'core', '/usr/bin/node', core])
    expect(await coreRuns(core, proc)).toBe(true)
    expect(await coreRuns(path.join(home, 'none', 'core.mjs'), proc)).toBe(false)
  })

  it('refuses anything else', async () => {
    for (const args of [[], ['prepare'], ['prepare', ''], ['prepare', '1', '2', '3'], ['prepare', '--keep-newer'], ['endpoint', '--keep-newer'], ['replace-daemon'], ['replace-daemon', '1', '2', '3'], ['finish-core'], ['finish-core', 'build'], ['finish-core', 'build', 'token', 'extra'], ['endpoint', 'x'], ['check', 'x'], ['start']]) {
      expect(await backendControl(args, { home })).toEqual({ usage: BACKEND_CONTROL_USAGE })
    }
  })
})

// As the app will run it, minus wsl.exe: a child on plain Node with the source through tsx.
describe('backend-control process', () => {
  const loader = new URL('../node_modules/tsx/dist/loader.mjs', import.meta.url).href
  const entry = fileURLToPath(new URL('./backend-control-main.ts', import.meta.url))

  async function run(args: string[]): Promise<{ code: number | null; stdout: string; stderr: string }> {
    const child = spawn(process.execPath, ['--import', loader, entry, ...args], { env: { ...process.env, ANTUMI_HOME: home }, stdio: ['ignore', 'pipe', 'pipe'] })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (chunk: Buffer) => (stdout += chunk.toString()))
    child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()))
    const [code] = await once(child, 'close')
    return { code, stdout, stderr }
  }

  it('prints one line of JSON, and what the rules say goes to stderr', async () => {
    const old = spawn(process.execPath, ['-e', "setInterval(() => {}, 1000);process.stdout.write('ready')"], { stdio: ['ignore', 'pipe', 'ignore'] })
    cleanup.push(() => old.kill('SIGKILL'))
    if (old.pid === undefined) throw new Error('child did not start')
    await once(old.stdout, 'data')
    await fakeCore('1.0.0', old.pid)
    const { code, stdout, stderr } = await run(['prepare', '2.0.0'])
    expect(code).toBe(0)
    expect(stdout).toBe('{"start":["daemon","core"]}\n')
    expect(stderr).toContain('[antumi] core 1.0.0 is older than this app (2.0.0); replacing it')
  }, 30_000)

  it('prints no daemon to start while one of this version runs', async () => {
    await fakeDaemon('2.0.0')
    const { code, stdout } = await run(['replace-daemon', '2.0.0'])
    expect(code).toBe(0)
    expect(stdout).toBe('{"start":[]}\n')
  }, 30_000)

  it('reports its Node and whether node-pty loads', async () => {
    const { code, stdout } = await run(['check'])
    expect(code).toBe(0)
    expect(stdout.split('\n')).toHaveLength(2)
    const answer = JSON.parse(stdout)
    expect(answer).toMatchObject({ node: process.version, arch: process.arch })
    expect(answer.pty === true || typeof answer.pty === 'string').toBe(true)
  }, 30_000)

  it('exits 1 with one line on stderr and nothing on stdout for bad usage', async () => {
    const { code, stdout, stderr } = await run(['prepare'])
    expect(code).toBe(1)
    expect(stdout).toBe('')
    expect(stderr).toBe(`[antumi-backend-control] ${BACKEND_CONTROL_USAGE}\n`)
  }, 30_000)
})
