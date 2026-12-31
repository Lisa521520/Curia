// Modified for Curia; see MODIFICATIONS.md.
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { z } from 'zod'
import { CoreEndpoint } from '@antumi/protocol'
import type { LinuxBackendProblem } from '../../shared/backend-location'
import type { LinuxArch } from './bundled-archive'
import type { LinuxResult, LinuxTarget } from './linux-target'
import { findLinuxExecutable, loginEnvironment } from './login-environment'
import { ensureManagedNode, MANAGED_NODE, type FetchNode } from './managed-node'

// Daemon and core running on another Linux machine, for this app to be their client
// (docs/WSL.md 安装和启动, docs/REMOTE.md): the Node it must have, the backend's files put there,
// and the two started the way backend.ts starts them here. Whatever reaches the machine (wsl.exe,
// ssh) is the target's business; this asks it through the target alone.

// The archive pack-linux-backend.mjs made, as the installer carries it, and the manifest beside it.
export type LinuxBackendArchive = { file: string; sha256: string }

// Where the backend runs there: what a later call needs to ask it something or start more.
export type LinuxBackendPlace = { node: string; dir: string; home: string; path: string }

// The Node the backend is built for and tested on: the major Electron runs it with on every other
// platform. An older one lacks what core imports (node:sqlite unflagged, zstd in node:zlib).
const MIN_NODE = [24, 0] as const
// A cold distro boots first, and core loads everything before it listens: on a first start in WSL
// that took over 30s. Only for as long as the core started runs; one that is gone fails at once.
const START_WAIT_MS = 180_000
// From launch until its process shows: wsl.exe or ssh still starting the shell that execs it.
const EXIT_GRACE_MS = 5_000
export const INSTALL_TIMEOUT_MS = 120_000
const CONTROL_TIMEOUT_MS = 30_000
// Each poll is a new WSL command, and on Windows a new SSH connection: look often at first, then
// less, so a slow start does not keep opening connections.
const FIRST_POLL_MS = 500
const MAX_POLL_MS = 2_000

export function nextPollDelayMs(previous: number): number {
  return Math.min(MAX_POLL_MS, previous * 2)
}

export function nodeIsNewEnough(version: string): boolean {
  const match = /^v?(\d+)\.(\d+)\./.exec(version.trim())
  if (!match?.[1] || !match[2]) return false
  const major = Number(match[1])
  return major > MIN_NODE[0] || (major === MIN_NODE[0] && Number(match[2]) >= MIN_NODE[1])
}

export const said = (result: LinuxResult) => (result.stderr.trim() || result.stdout.trim() || `exit ${String(result.code)}`).slice(-600)

// Another app may be installing the same build on a shared machine right now. Its temporary files
// are fresh, so only what an install cut short left behind well past INSTALL_TIMEOUT_MS is swept.
export const STALE_INSTALL_MINUTES = 30

// Writes the archive from stdin, checks it against the manifest, and only then lets the folder be
// found under its name: a folder with .ready in it is whole. $1 is the folder's name, $2 the hash.
export const INSTALL_SCRIPT = [
  'set -e',
  'umask 077',
  'root=$3/backend',
  'name=$1',
  'dir="$root/$name"',
  'tmp="$root/.$name.$$"',
  'mkdir -p "$root"',
  // Its own files go however this shell ends, including inside the folder a concurrent install of
  // the same build may have finished first; a shell killed outright leaves them to the stale sweep.
  'cleanup() { rm -rf "$tmp" "$tmp.tar.gz" "$dir/.$name.$$"; }',
  'trap cleanup EXIT',
  'trap \'exit 1\' HUP INT TERM',
  // What an install that was cut short left behind, never a fresh temporary folder or archive.
  // Sweeping debris is best effort: an entry another install just removed must not stop this one.
  `find "$root" -maxdepth 1 -name ".$name.*" -mmin +${STALE_INSTALL_MINUTES} -exec rm -rf {} + || :`,
  'cat > "$tmp.tar.gz"',
  'echo "$2  $tmp.tar.gz" | sha256sum -c - > /dev/null',
  'mkdir "$tmp"',
  // As root, tar keeps the archive's owner: CI's uid, some other account here, which could then
  // rewrite what root runs.
  'tar -xzf "$tmp.tar.gz" -C "$tmp" --no-same-owner',
  'rm -f "$tmp.tar.gz"',
  ': > "$tmp/.ready"',
  // Another app may have finished this same build while this one was unpacking: keep its folder,
  // which may already be in use, and let the trap remove this one's temporary files.
  'if [ -f "$dir/.ready" ]; then exit 0; fi',
  'rm -rf "$dir"',
  'mv "$tmp" "$dir"'
].join('\n')

// Removes the folders of other builds, but for one a process still runs from: a daemon kept for
// the sessions it runs, or an MCP server an agent started from it. Likewise the Node versions
// Curia installed for other builds. $1 is this build's folder, $2 the Node version it installs.
const TIDY_SCRIPT = [
  'tidy() {',
  '  root=$1',
  '  for dir in "$root"/*/; do',
  '    dir=${dir%/}',
  '    [ -d "$dir" ] || continue',
  '    [ "$dir" = "$root/$2" ] && continue',
  '    grep -q -a -F -- "$dir/" /proc/[0-9]*/cmdline 2>/dev/null && continue',
  '    rm -rf "$dir"',
  '  done',
  '}',
  'tidy "$3/backend" "$1"',
  'tidy "$3/node" "$2"'
].join('\n')

const Started = z.object({ start: z.array(z.enum(['daemon', 'core'])), leaseToken: z.string().optional(), coreStarting: z.boolean().optional() })
const Finished = z.object({ finished: z.boolean() })
const Endpoint = z.object({ endpoint: CoreEndpoint.nullable(), coreRunning: z.boolean().optional() })
const Check = z.object({ node: z.string(), arch: z.string(), pty: z.union([z.literal(true), z.string()]) })

// One of backend-control's answers: the last line it printed, as JSON. Null when it gave none.
async function control<T>(target: LinuxTarget, place: LinuxBackendPlace, schema: z.ZodType<T>, command: string[]): Promise<{ answer: T | null; result: LinuxResult }> {
  const result = await target.run([place.node, `${place.dir}/backend-control.mjs`, ...command], { env: { PATH: place.path, ANTUMI_HOME: `${place.home}/.antumi-lite` }, timeoutMs: CONTROL_TIMEOUT_MS })
  const line = result.stdout.trim().split('\n').at(-1) ?? ''
  let parsed: unknown = null
  try {
    parsed = JSON.parse(line)
  } catch {
    return { answer: null, result }
  }
  const answer = schema.safeParse(parsed)
  return { answer: answer.success ? answer.data : null, result }
}

export type FindNodeOptions = {
  // The login PATH as the search should see it: WSL leaves out the Windows one under /mnt.
  searchPath?: (path: string) => string
  // The machine's architecture, for the Node installed where it has none new enough; without it
  // such a machine is a problem to report.
  arch?: LinuxArch
  // This app's way to that Node when the machine cannot download it.
  fetchNode?: FetchNode | null
  // How long the first look at the machine may take: a WSL distro booting cold answers its login
  // shell far slower than one already running, and the default here is for a machine up already.
  probeTimeoutMs?: number
}

// The machine's login shell, and a Node new enough to run the backend from `folder`: the one on
// its PATH, else one installed for it. Nothing of the backend is installed or started by asking.
export async function findLinuxBackendPlace(target: LinuxTarget, folder: string, options: FindNodeOptions = {}): Promise<{ ok: true; place: LinuxBackendPlace } | { ok: false; problem: LinuxBackendProblem }> {
  const problem = (found: LinuxBackendProblem) => ({ ok: false as const, problem: found })
  const timeout = options.probeTimeoutMs === undefined ? {} : { timeoutMs: options.probeTimeoutMs }
  const login = await loginEnvironment(target, timeout)
  if (!login) return problem({ kind: 'login-environment' })
  const node = await findLinuxExecutable(target, 'node', options.searchPath ? options.searchPath(login.path) : login.path, timeout)
  if (node.status === 'unknown') return problem({ kind: 'start', detail: 'could not look for node' })
  const version = node.status === 'found' ? (await target.run([node.path, '--version'], timeout)).stdout.trim() : null
  const place = (found: string) => ({ ok: true as const, place: { node: found, dir: `${login.home}/.antumi-lite/backend/${folder}`, home: login.home, path: login.path } })
  if (node.status === 'found' && version !== null && nodeIsNewEnough(version)) return place(node.path)
  if (options.arch) {
    const managed = await ensureManagedNode(target, login.home, options.arch, options.fetchNode ?? null)
    return managed.ok ? place(managed.node) : problem({ kind: 'node-download', detail: managed.detail })
  }
  return problem(node.status === 'found' ? { kind: 'node-old', version: version ?? '', path: node.path } : { kind: 'node-missing' })
}

// A rebuilt archive of the same version is another folder, so it is installed too.
export const backendFolder = (version: string, archive: LinuxBackendArchive) => `${version}-${archive.sha256.slice(0, 12)}`

async function install(target: LinuxTarget, place: LinuxBackendPlace, folder: string, archive: LinuxBackendArchive): Promise<LinuxBackendProblem | null> {
  const ready = await target.run(['/bin/sh', '-c', 'test -f "$1"', 'sh', `${place.dir}/.ready`])
  if (ready.code === 0) return null
  if (ready.code !== 1) return { kind: 'install', detail: said(ready) }
  let bytes: Buffer
  try {
    bytes = await readFile(archive.file)
  } catch (error) {
    return { kind: 'install', detail: String(error) }
  }
  if (createHash('sha256').update(bytes).digest('hex') !== archive.sha256) return { kind: 'install', detail: 'Linux backend archive checksum mismatch' }
  const done = await target.run(['/bin/sh', '-c', INSTALL_SCRIPT, 'sh', folder, archive.sha256, `${place.home}/.antumi-lite`], { input: bytes, timeoutMs: INSTALL_TIMEOUT_MS })
  return done.code === 0 ? null : { kind: 'install', detail: done.timedOut ? 'timed out' : said(done) }
}

// Starts one of them the way launch() in backend.ts does: so that quitting the app never touches it.
export async function launchLinuxBackend(target: LinuxTarget, place: LinuxBackendPlace, name: 'daemon' | 'core', buildId?: string): Promise<void> {
  await target.launch(name, [place.node, `${place.dir}/${name}.mjs`], { PATH: place.path, ANTUMI_HOME: `${place.home}/.antumi-lite`, ANTUMI_MCP_JS: `${place.dir}/mcp.mjs`, ...(buildId ? { ANTUMI_BACKEND_BUILD: buildId } : {}) })
}

// The core serving that machine's home, if one answers there. Null when none does or it could not
// be asked.
export async function linuxCoreEndpoint(target: LinuxTarget, place: LinuxBackendPlace): Promise<CoreEndpoint | null> {
  return (await control(target, place, Endpoint, ['endpoint'])).answer?.endpoint ?? null
}

// The daemon of another build, replaced once it runs nothing: replaceOldDaemon() for that machine.
// `keepNewer` for a machine several apps reach, whose newer daemon stays (docs/REMOTE.md 版本).
export async function replaceOldLinuxDaemon(target: LinuxTarget, place: LinuxBackendPlace, version: string, keepNewer = false, buildId?: string): Promise<void> {
  const { answer } = await control(target, place, Started, ['replace-daemon', version, ...(buildId ? [buildId] : []), ...(keepNewer ? ['--keep-newer'] : [])])
  for (const name of answer?.start ?? []) await launchLinuxBackend(target, place, name, buildId)
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export type LinuxBackendOptions = {
  target: LinuxTarget
  place: LinuxBackendPlace
  // The app's version: the backend of any other is asked to leave, as backend.ts does here.
  version: string
  archive: LinuxBackendArchive
  // Names the machine after the log's path when core does not come up: " in Ubuntu".
  where?: string
  // A machine several apps reach keeps a backend newer than this app's (docs/REMOTE.md 版本).
  keepNewer?: boolean
  startWaitMs?: number
  exitGraceMs?: number
}

// ensureBackend() for that machine: installs this build's backend if it is not there, asks an
// older one to leave under the same rules, starts what is missing and waits for core to answer.
export async function ensureLinuxBackend(options: LinuxBackendOptions): Promise<{ ok: true; endpoint: CoreEndpoint } | { ok: false; problem: LinuxBackendProblem }> {
  const { target, place } = options
  const folder = backendFolder(options.version, options.archive)
  const failed = await install(target, place, folder, options.archive)
  if (failed) return { ok: false, problem: failed }

  const check = await control(target, place, Check, ['check'])
  if (!check.answer) return { ok: false, problem: { kind: 'start', detail: said(check.result) } }
  if (check.answer.pty !== true) return { ok: false, problem: { kind: 'pty', detail: check.answer.pty } }

  const prepared = await control(target, place, Started, ['prepare', options.version, options.archive.sha256, ...(options.keepNewer ? ['--keep-newer'] : [])])
  if (!prepared.answer) return { ok: false, problem: { kind: 'start', detail: said(prepared.result) } }
  const leaseToken = prepared.answer.leaseToken
  try {
    try {
      for (const name of prepared.answer.start) await launchLinuxBackend(target, place, name, options.archive.sha256)
    } catch (error) {
      return { ok: false, problem: { kind: 'start', detail: String(error) } }
    }

    const launched = Date.now()
    const until = launched + (options.startWaitMs ?? START_WAIT_MS)
    const log = `${place.home}/.antumi-lite/logs/core.log${options.where ?? ''}`
    let pollMs = FIRST_POLL_MS
    for (;;) {
      const { answer } = await control(target, place, Endpoint, ['endpoint'])
      if (answer?.endpoint) {
        if (answer.endpoint.buildId === options.archive.sha256) {
          // After the start, so what was just asked to leave has left; nothing depends on it.
          await target.run(['/bin/sh', '-c', TIDY_SCRIPT, 'sh', folder, MANAGED_NODE.version, `${place.home}/.antumi-lite`])
          return { ok: true, endpoint: answer.endpoint }
        }
        // prepare may have failed to retire an older core, or could not identify it. That core is
        // not this archive's endpoint: reusing it would strand the app on the old backend forever.
        if (!prepared.answer.start.includes('core')) {
          return { ok: false, problem: { kind: 'start', detail: `running core is not backend ${options.archive.sha256.slice(0, 12)} and was not replaced; see ${log}` } }
        }
      }
      // Only the core started here: one left running from before may be another build's.
      const gone = prepared.answer.start.includes('core') && answer?.coreRunning === false && Date.now() - launched >= (options.exitGraceMs ?? EXIT_GRACE_MS)
      if (gone) return { ok: false, problem: { kind: 'start', detail: `core exited before it listened; see ${log}` } }
      if (Date.now() >= until) return { ok: false, problem: { kind: 'start', detail: `core did not come up; see ${log}` } }
      await sleep(pollMs)
      pollMs = nextPollDelayMs(pollMs)
    }
  } finally {
    // A waiter never receives the owner's token and therefore cannot release its lease. Failure
    // to contact the control process is left to the lease TTL rather than masking this result.
    if (leaseToken) await control(target, place, Finished, ['finish-core', options.archive.sha256, leaseToken]).catch(() => null)
  }
}
