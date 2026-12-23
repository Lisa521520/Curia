import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { link, mkdir, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { CoreEndpoint } from '@antumi/protocol'
import { antumiPaths, backendToStart, daemonToStart, runningCore, type ReplaceRule } from '@antumi/protocol/node'
import { z } from 'zod'

// The daemon depends on node-pty, core does not: a specifier held in a variable is one TypeScript
// does not resolve and esbuild leaves alone, so at run time it is found in the node_modules beside
// the bundle, as the daemon's own import is.
const NODE_PTY = 'node-pty'

export type BackendControlAnswer =
  | { start: ('daemon' | 'core')[]; leaseToken?: string; coreStarting?: boolean }
  // With no endpoint yet, whether the core beside this program runs: still loading, or gone.
  | { endpoint: CoreEndpoint } | { endpoint: null; coreRunning: boolean }
  | { node: string; arch: string; pty: true | string }
  | { finished: boolean }

export type BackendControlOptions = {
  home?: string
  loadPty?: () => Promise<unknown>
  // Why node-pty's Linux binding itself does not load; null when it does or is not there.
  bindingError?: () => string | null
  coreRunning?: () => Promise<boolean>
  now?: () => number
  leaseTtlMs?: number
}

export const BACKEND_CONTROL_USAGE = 'usage: backend-control prepare <version> [buildId] [--keep-newer] | replace-daemon <version> [buildId] [--keep-newer] | finish-core <buildId> <token> | endpoint | check'

// One command of backend-control (backend-control-main.ts): the answer to print, or why the
// arguments make no command.
export async function backendControl(args: string[], options: BackendControlOptions = {}): Promise<{ answer: BackendControlAnswer } | { usage: string }> {
  const [command, ...given] = args
  // On a server several computers reach, a newer backend than the asking app's stays.
  const keepNewer = (command === 'prepare' || command === 'replace-daemon') && given.at(-1) === '--keep-newer'
  const rest = keepNewer ? given.slice(0, -1) : given
  const rule = { keepNewer }
  if (command === 'prepare' && (rest.length === 1 || rest.length === 2) && rest[0] && (rest.length === 1 || rest[1])) {
    if (rest[1]) return { answer: await prepareTarget(rest[0], rest[1], rule, options) }
    return { answer: { start: await backendToStart(rest[0], options.home, rule) } }
  }
  // As replaceOldDaemon in the desktop app: a daemon to start once an older one left, or none runs.
  if (command === 'replace-daemon' && (rest.length === 1 || rest.length === 2) && rest[0] && (rest.length === 1 || rest[1])) {
    const target = rest[1] ? { ...rule, buildId: rest[1] } : rule
    return { answer: { start: (await daemonToStart(rest[0], options.home, target)) ? ['daemon'] : [] } }
  }
  if (command === 'finish-core' && rest.length === 2 && rest[0] && rest[1]) {
    return { answer: { finished: await finishCoreLease(rest[0], rest[1], options.home) } }
  }
  if (command === 'endpoint' && rest.length === 0) {
    const endpoint = await runningCore(options.home)
    return { answer: endpoint ? { endpoint } : { endpoint: null, coreRunning: await (options.coreRunning ?? coreBesideRuns)() } }
  }
  if (command === 'check' && rest.length === 0) return { answer: { node: process.version, arch: process.arch, pty: await ptyLoads(options.loadPty, options.bindingError) } }
  return { usage: BACKEND_CONTROL_USAGE }
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error))

const CORE_START_LEASE_TTL_MS = 60_000
const CoreStartLease = z.object({ buildId: z.string().min(1), token: z.string().min(1), at: z.number().finite() })
type CoreStartLease = z.infer<typeof CoreStartLease>

function parseCoreStartLease(raw: string): CoreStartLease | null {
  try {
    const parsed = CoreStartLease.safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

async function prepareTarget(version: string, buildId: string, rule: ReplaceRule, options: BackendControlOptions): Promise<BackendControlAnswer> {
  const start = await backendToStart(version, options.home, { ...rule, buildId })
  if (!start.includes('core')) return { start }
  const waiting = { start: start.filter((name) => name !== 'core'), coreStarting: true }
  // core.json is written only after all imports load. The process beside this backend is enough
  // to keep another prepare from starting the same build again during that window.
  if (await (options.coreRunning ?? coreBesideRuns)()) return waiting
  const leaseToken = await acquireCoreLease(buildId, options.home, options.now ?? Date.now, options.leaseTtlMs ?? CORE_START_LEASE_TTL_MS)
  return leaseToken === null ? waiting : { start, leaseToken }
}

// A hard link publishes the complete record atomically and fails if another prepare won first.
// Writing the lease file directly would expose an empty or half-written record to its competitors.
async function acquireCoreLease(buildId: string, home: string | undefined, now: () => number, ttlMs: number): Promise<string | null> {
  const root = antumiPaths(home).home
  await mkdir(root, { recursive: true, mode: 0o700 })
  const file = path.join(root, 'core-start.json')
  const token = randomUUID()
  const temporary = `${file}.${token}.tmp`
  const lease: CoreStartLease = { buildId, token, at: now() }
  await writeFile(temporary, JSON.stringify(lease), { flag: 'wx', mode: 0o600 })
  try {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        await link(temporary, file)
        return token
      } catch (error) {
        if (!(error instanceof Error && 'code' in error && error.code === 'EEXIST')) throw error
      }
      let raw: string
      try {
        raw = await readFile(file, 'utf8')
      } catch (error) {
        if (error instanceof Error && 'code' in error && error.code === 'ENOENT') continue
        throw error
      }
      const existing = parseCoreStartLease(raw)
      if (existing) {
        // Another attempt may have written its later timestamp after this one began. A future
        // timestamp is not evidence of expiry; only a measured age past the TTL permits takeover.
        const age = now() - existing.at
        if (age < ttlMs) return null
      }
      // A dead launcher leaves no process of its own here: prepare is short-lived and returns
      // before the desktop starts core. The bounded TTL makes that abandoned claim recoverable.
      await rm(file, { force: true })
    }
    // Repeated changes mean another preparer is active; waiting is safer than a duplicate core.
    return null
  } finally {
    await rm(temporary, { force: true })
  }
}

async function finishCoreLease(buildId: string, token: string, home?: string): Promise<boolean> {
  const file = path.join(antumiPaths(home).home, 'core-start.json')
  let lease: CoreStartLease
  try {
    const parsed = parseCoreStartLease(await readFile(file, 'utf8'))
    if (!parsed) return false
    lease = parsed
  } catch {
    return false
  }
  if (lease.buildId !== buildId || lease.token !== token) return false
  await rm(file, { force: true })
  return true
}

async function ptyLoads(load: () => Promise<unknown> = () => import(NODE_PTY), bindingError: () => string | null = linuxBindingError): Promise<true | string> {
  try {
    await load()
    return true
  } catch (error) {
    // node-pty tries each place its binding may be and keeps only the last error, a prebuild
    // folder Linux never has: the binding's own error says why it did not load, a glibc too old.
    return bindingError() ?? message(error)
  }
}

function linuxBindingError(): string | null {
  try {
    const require = createRequire(import.meta.url)
    const binding = path.join(path.dirname(require.resolve(`${NODE_PTY}/package.json`)), 'build/Release/pty.node')
    if (!existsSync(binding)) return null
    require(binding)
    return null
  } catch (error) {
    return message(error)
  }
}

// Core writes its endpoint only once it has loaded everything, which a cold machine takes its time
// over: a core.mjs of this backend's folder in some process's arguments is one on its way. Linux
// only, as /proc is; the shell that execs it counts too.
const coreBesideRuns = () => coreRuns(path.join(path.dirname(fileURLToPath(import.meta.url)), 'core.mjs'))

export async function coreRuns(coreFile: string, proc = '/proc'): Promise<boolean> {
  const core = await realpath(coreFile).catch(() => null)
  if (!core) return false
  for (const pid of await readdir(proc).catch(() => [])) {
    if (!/^\d+$/.test(pid)) continue
    const args = (await readFile(path.join(proc, pid, 'cmdline'), 'utf8').catch(() => '')).split('\0')
    for (const arg of args) {
      if (path.isAbsolute(arg) && path.basename(arg) === 'core.mjs' && (await realpath(arg).catch(() => null)) === core) return true
    }
  }
  return false
}
