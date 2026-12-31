import { spawn } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import { cleanEnv, envValue, planLaunch, withoutEnv, type DaemonParsedParams } from '@antumi/protocol/node'
import type { HostedProcess, ProcessEvents } from './session-host'
import { readProcessTable, type ProcessIdentity } from './listening-processes'
import { runsUnder } from './process-lineage'

const ignore = () => {}

// Output already written may still be in the pipes when the process exits; a grandchild holding
// them open must not delay the exit beyond this grace.
const EXIT_FLUSH_MS = 1_000
// taskkill may neither fail nor finish on a restrictive host; the session must still end.
const KILL_WATCHDOG_MS = 5_000

// A shell reports a process killed by a signal as 128 plus the signal's number.
function signalExitCode(signal: NodeJS.Signals | null): number {
  return signal ? 128 + (os.constants.signals[signal] ?? 0) : -1
}

function killWindowsTree(child: ReturnType<typeof spawn>, pid: number): void {
  const root = envValue(process.env, 'SystemRoot', 'win32') ?? 'C:\\Windows'
  let forced = false
  const fallback = () => {
    if (forced) return
    forced = true
    // Restrictive hosts may forbid process enumeration, which taskkill /T requires.
    // At least stop the process we own, without looking up another process by PID.
    if (!child.killed && child.exitCode === null && child.signalCode === null) child.kill()
    void stopWindowsDescendants(pid, Date.now())
  }
  const killer = spawn(path.win32.join(root, 'System32', 'taskkill.exe'), ['/pid', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true })
  killer.once('error', fallback)
  killer.once('close', (code) => { if (code !== 0) fallback() })
  // A killer that hangs must not leave the session running forever.
  const watchdog = setTimeout(() => {
    killer.kill()
    fallback()
  }, KILL_WATCHDOG_MS)
  watchdog.unref()
  killer.once('close', () => clearTimeout(watchdog))
}

// taskkill could not take the tree: stop what the process table still names under the root.
// The root is already gone from the table, so its orphans are what was born under it before the
// kill; a pid reused since cannot claim children born after. Deeper descendants still chain
// through living processes.
async function stopWindowsDescendants(rootPid: number, killedAt: number): Promise<void> {
  let table: ProcessIdentity[]
  try {
    table = await readProcessTable('win32')
  } catch {
    // Enumeration refused: the root is already stopped, and nothing else is safe to aim at.
    return
  }
  const orphans = table
    .filter((each) => each.pid !== rootPid && each.parentPid === rootPid && Date.parse(each.startedAt) <= killedAt)
    .map((each) => each.pid)
  for (const each of table) {
    if (each.pid !== rootPid && runsUnder(each.pid, orphans, table)) {
      try { process.kill(each.pid) } catch { /* already gone */ }
    }
  }
}

// clean: the daemon's own environment is cut down to what any process needs (cleanEnv).
export function startPipe({ command, args, cwd, env, unsetEnv }: DaemonParsedParams<'spawnPipe'>, events: ProcessEvents, clean = false): HostedProcess {
  // Agent argv never goes through a shell: a Windows .cmd shim is read for what it runs.
  const inherited = withoutEnv(clean ? cleanEnv(process.env) : process.env, unsetEnv)
  const launch = planLaunch(command, args, cwd, { ...inherited, ...env })
  // Its own process group on POSIX, so a kill also reaches what the agent started (a background shell).
  const group = process.platform !== 'win32'
  const child = spawn(launch.file, launch.args, { cwd, env: launch.env, stdio: 'pipe', detached: group, windowsHide: true })
  // The child cannot take input any more. Set as soon as it exits, before the output drain ends:
  // a write racing an exit must fail, not vanish into a pipe nobody reads.
  let dead = false
  let stdinClosed = false
  let exited = false
  let flushTimer: ReturnType<typeof setTimeout> | undefined
  let wake: (() => void) | undefined
  // Output after the session's exit has been reported is not its output: a background child that
  // inherited the pipes may keep writing, and nothing may be appended or emitted for it.
  const forwardOutput = (data: string) => { if (!exited) events.output(data) }
  const forwardError = (data: string) => { if (!exited) events.errorOutput(data) }
  const finish = (exitCode: number) => {
    if (exited) return
    dead = true
    exited = true
    if (flushTimer) clearTimeout(flushTimer)
    child.stdout.off('data', forwardOutput)
    child.stderr.off('data', forwardError)
    if (wake) {
      child.stdout.off('end', wake)
      child.stderr.off('end', wake)
      wake = undefined
    }
    events.exit(exitCode)
  }
  // Decoded as a stream, so a character split across chunks is not garbled.
  child.stdout.setEncoding('utf8')
  child.stderr.setEncoding('utf8')
  child.stdout.on('data', forwardOutput)
  child.stderr.on('data', forwardError)
  // A write racing the exit fails with EPIPE; unhandled, it would take the daemon and every PTY with it.
  child.stdin.on('error', () => { stdinClosed = true })
  child.stdin.on('close', () => { stdinClosed = true })
  child.stdout.on('error', ignore)
  child.stderr.on('error', ignore)
  // Without a pid the spawn itself failed (EACCES, say), and nothing else will report it.
  child.on('error', () => {
    if (child.pid === undefined) finish(-1)
  })
  // exit decides the end, not close: a grandchild holding the pipes open would otherwise keep
  // the session "running" forever, blocking retire and upgrades. Output already on its way gets
  // a bounded grace to drain, so the last lines still arrive before the exit is reported.
  child.on('exit', (code, signal) => {
    dead = true
    const exitCode = code ?? signalExitCode(signal)
    const drained = () => child.stdout.readableEnded && child.stderr.readableEnded
    if (drained()) {
      finish(exitCode)
      return
    }
    flushTimer = setTimeout(() => finish(exitCode), EXIT_FLUSH_MS)
    flushTimer.unref()
    wake = () => { if (drained()) finish(exitCode) }
    child.stdout.once('end', wake)
    child.stderr.once('end', wake)
  })
  // close only flushes what is left; after exit it can add nothing.
  child.on('close', (code, signal) => finish(code ?? signalExitCode(signal)))

  return {
    get pid() { return child.exitCode === null && child.signalCode === null ? child.pid : undefined },
    write(data) {
      if (dead || exited || child.exitCode !== null || child.signalCode !== null) throw new Error('session-exited')
      if (stdinClosed || !child.stdin.writable) throw new Error('session-not-writable')
      child.stdin.write(data)
    },
    resize() {},
    kill(force) {
      if (child.pid === undefined || child.exitCode !== null || child.signalCode !== null) return
      if (process.platform === 'win32') {
        // Windows has no polite signal to send; /T takes the agent's own children with it.
        killWindowsTree(child, child.pid)
        return
      }
      try {
        process.kill(-child.pid, force ? 'SIGKILL' : 'SIGTERM')
      } catch {
        // The group is already gone.
      }
    }
  }
}
