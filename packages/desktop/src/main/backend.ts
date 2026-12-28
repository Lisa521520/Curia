// Modified for Curia; see MODIFICATIONS.md.
import { spawn, type ChildProcess } from 'node:child_process'
import { closeSync, mkdirSync, openSync } from 'node:fs'
import { join } from 'node:path'
import { app } from 'electron'
import {
  antumiPaths,
  backendToStart,
  daemonToStart,
  runningCore,
  stopBackendForInstall as stopBackendForInstallAt,
  type BackendStop,
  type InstallBlocker
} from '@antumi/protocol/node'
import { loginShellPath } from './login-shell-path'

const START_WAIT_MS = 15_000

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export type { BackendStop, InstallBlocker }

// The rules themselves are in backend-lifecycle, which a backend inside WSL runs too.
export function stopBackendForInstall(): Promise<BackendStop> {
  return stopBackendForInstallAt(app.getVersion())
}

function launchOne(name: 'daemon' | 'core', script: string, logFile: string, env: NodeJS.ProcessEnv): Promise<void> {
  const log = openSync(logFile, 'a')
  let child: ChildProcess
  try {
    child = spawn(process.execPath, [script], {
      env,
      detached: true,
      // Detached on Windows means a console of its own, which would stay open on screen.
      windowsHide: true,
      stdio: ['ignore', log, log]
    })
  } catch (error) {
    closeSync(log)
    throw new Error(`could not start ${name}: ${error instanceof Error ? error.message : String(error)}; see ${logFile}`)
  }
  child.unref()
  // The child holds its own copy of the fd; the parent's would otherwise leak for its lifetime.
  closeSync(log)
  return new Promise<void>((resolve, reject) => {
    let started = false
    // A failed spawn must become a reported backend failure, never an uncaught 'error' event.
    child.on('error', (error) => {
      if (started) {
        console.error(`[antumi] the ${name} process failed`, error)
        return
      }
      reject(new Error(`could not start ${name}: ${error.message}; see ${logFile}`))
    })
    child.once('spawn', () => {
      started = true
      resolve()
    })
  })
}

async function launch(names: ('daemon' | 'core')[]): Promise<void> {
  const logs = join(antumiPaths().home, 'logs')
  mkdirSync(logs, { recursive: true, mode: 0o700 })
  const backend = join(process.resourcesPath, 'backend')
  const env = {
    // Without Windows' own Path, which a PATH beside it would leave the children to pick between.
    ...Object.fromEntries(Object.entries(process.env).filter(([key]) => key.toUpperCase() !== 'PATH')),
    PATH: await loginShellPath(),
    // The Electron binary doubles as the Node that runs them; each strips or scopes the flag
    // before anything of the user's inherits it.
    ELECTRON_RUN_AS_NODE: '1',
    ANTUMI_MCP_JS: join(backend, 'mcp.mjs')
  }
  for (const name of names) {
    await launchOne(name, join(backend, `${name}.mjs`), join(logs, `${name}.log`), env)
  }
}

// One at a time: a check that overlapped a start could launch a second daemon beside it.
let backendWork: Promise<void> = Promise.resolve()
function serialized(work: () => Promise<void>): Promise<void> {
  backendWork = backendWork.then(work, work)
  return backendWork
}

// Starts daemon and core from the app's bundled copies when none serve this home yet, or when
// the ones that do are of another build: an app updated in place would otherwise keep talking to
// what it found, and lack whatever the update put there. The daemon only goes when it runs nothing. Both are detached with their own
// logs: closing the window or quitting the app never touches them, exactly as when they run from
// source. Do not launch a second daemon while the existing one still serves its sessions.
export function ensureBackend(): Promise<void> {
  if (!app.isPackaged) return Promise.resolve()
  return serialized(async () => {
    const names = await backendToStart(app.getVersion())
    if (names.length === 0) return
    try {
      await launch(names)
    } catch (error) {
      console.error(`[antumi] the backend could not be started: ${error instanceof Error ? error.message : String(error)}`)
      throw error
    }
    // The renderer retries on its own; waiting here only surfaces a start that never lands.
    const until = Date.now() + START_WAIT_MS
    while (Date.now() < until) {
      if (await runningCore()) return
      await sleep(300)
    }
    console.error(`[antumi] core did not come up; see ${join(antumiPaths().home, 'logs', 'core.log')}`)
  })
}

// A daemon an update left running still runs from the old bundle, which a macOS update renamed
// and then trashed: it asks for folder access again under that name, and the old code keeps serving. Busy
// at launch, it is asked again while the app runs, and replaced once it runs nothing. A daemon that
// is gone altogether (it crashed, or was killed) is started again too. Core reconnects to the new
// one by itself.
export function replaceOldDaemon(): Promise<void> {
  if (!app.isPackaged) return Promise.resolve()
  return serialized(async () => {
    if (!await daemonToStart(app.getVersion())) return
    try {
      await launch(['daemon'])
    } catch (error) {
      console.error(`[antumi] the daemon could not be started: ${error instanceof Error ? error.message : String(error)}`)
      throw error
    }
  })
}
