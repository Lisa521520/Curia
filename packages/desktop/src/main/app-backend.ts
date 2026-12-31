import type { SpawnOptions } from 'node:child_process'
import { join } from 'node:path'
import { compareVersions, type CoreEndpoint } from '@antumi/protocol'
import { antumiPaths, readCoreEndpoint } from '@antumi/protocol/node'
import type { BackendAccess, BackendLocation, BackendLocationState, BackendProblem } from '../shared/backend-location'
import { ensureBackend, replaceOldDaemon } from './backend'
import { readBackendLocation, writeBackendLocation } from './backend-location'
import { backendAccess, type BackendElsewhere, type BackendFiles } from './linux-backend/backend-elsewhere'
import { bundledLinuxBackend, type LinuxArch } from './linux-backend/bundled-archive'
import type { LinuxBackendArchive } from './linux-backend/linux-backend'
import { fetchNodeInto } from './linux-backend/managed-node'
import { nodeSshHost, sshExecutable } from './ssh/ssh-command'
import { SshSession } from './ssh/ssh-session'
import { listDistros } from './wsl/wsl-distros'
import { WslSession } from './wsl/wsl-session'

// The backend this app talks to, wherever the user chose to run it: on this machine as ever, in a
// WSL distro (docs/WSL.md) or on a server over SSH (docs/REMOTE.md), with this machine's as what it
// falls back to when the chosen one will not start. The rest of main asks here what the backend
// can do (BackendElsewhere), never which kind it is.

export type AppBackendOptions = {
  // The user's choice, beside the app's other preferences.
  locationFile: string
  // The browser host's file when core is not on this machine to read the usual one.
  privateHostFile: string
  version: string
  packaged: boolean
  platform: NodeJS.Platform
  resources: string
  // Where the Linux archives are in a build that does not carry them: one made from source, pointed
  // at pack-linux-backend's output to try a remote backend.
  linuxBackendFolder?: string
  // An ssh config in place of ~/.ssh/config, from source only: to reach a throwaway server.
  sshConfig?: string
  // Where Node archives fetched for a machine that cannot download them itself are kept.
  nodeCache: string
}


export class AppBackend {
  private chosen: BackendLocation = { kind: 'local' }
  private session: BackendElsewhere | null = null
  private problem: BackendProblem | null = null
  private decided: Promise<void> | null = null
  private started: Promise<void> | null = null

  constructor(private readonly options: AppBackendOptions) {}

  // The archive a Linux machine of this architecture takes, where the installer put it; null in a
  // build without it.
  private linuxArchive(arch: LinuxArch): Promise<LinuxBackendArchive | null> {
    if (this.options.packaged) return bundledLinuxBackend(this.options.resources, arch)
    const folder = this.options.linuxBackendFolder
    return folder ? bundledLinuxBackend(folder, arch, '') : Promise.resolve(null)
  }

  // The archive a WSL distro takes; null off Windows or in a build without it.
  private archive(): Promise<LinuxBackendArchive | null> {
    return this.options.platform === 'win32' ? this.linuxArchive('x64') : Promise.resolve(null)
  }

  private async sshSupported(): Promise<boolean> {
    if (!sshExecutable(nodeSshHost(null))) return false
    return (await this.linuxArchive('x64')) !== null || (await this.linuxArchive('arm64')) !== null
  }

  // Starts the backend where the user chose, once. One in WSL that will not start leaves the app
  // on this machine's, and `state` saying why.
  start(): Promise<void> {
    this.started ??= this.decide().then(() => (this.session ? undefined : ensureBackend())).catch((error: unknown) => {
      // A failed launch is not the final word: a later mount or retry may start it after all.
      this.started = null
      throw error
    })
    return this.started
  }

  // Which backend this is: the one in WSL once it runs, else this machine's. A decision that threw
  // is not kept: the next start or state asks again, so a failed launch can retry, fall back to
  // this machine, or both. Callers while a decision is in flight share it and start nothing twice.
  private decide(): Promise<void> {
    if (this.decided) return this.decided
    const deciding = this.startChosen().catch((error: unknown) => {
      // The next caller may try again as soon as this rejection is seen; nothing was decided.
      this.decided = null
      throw error
    })
    this.decided = deciding
    return deciding
  }

  private async startChosen(): Promise<void> {
    this.chosen = await readBackendLocation(this.options.locationFile)
    const chosen = this.chosen
    let session: BackendElsewhere
    if (chosen.kind === 'wsl') {
      const archive = await this.archive()
      if (!archive) {
        // The user chose WSL, but this build carries no Linux archive to run there: say so instead
        // of silently looking like nothing happened, and let the local backend below take over.
        this.problem = { kind: 'install', detail: 'No Linux backend archive is available for WSL in this build.' }
        console.error(`[antumi] the backend at ${JSON.stringify(chosen)} did not start: ${JSON.stringify(this.problem)}`)
        return
      }
      session = new WslSession({ distro: chosen.distro, version: this.options.version, archive, fetchNode: fetchNodeInto(this.options.nodeCache) })
    } else if (chosen.kind === 'ssh') {
      const real = nodeSshHost(join(antumiPaths().home, 'ssh'))
      const config = this.options.packaged ? undefined : this.options.sshConfig
      const host = config ? { ...real, spawn: (file: string, args: string[], spawnOptions: SpawnOptions) => real.spawn(file, ['-F', config, ...args], spawnOptions) } : real
      session = new SshSession({ destination: chosen.host, version: this.options.version, archive: (arch) => this.linuxArchive(arch), host, fetchNode: fetchNodeInto(this.options.nodeCache) })
    } else {
      return
    }
    try {
      this.problem = await session.start()
    } catch (error) {
      // A launch that threw may have left a session half-started; let go of it just as when it
      // reported a problem, and let the failure reach the caller so the next attempt can run.
      this.stopSession(session)
      console.error(`[antumi] the backend at ${JSON.stringify(chosen)} did not start: ${error instanceof Error ? error.message : String(error)}`)
      throw error
    }
    if (!this.problem) {
      this.session = session
      return
    }
    console.error(`[antumi] the backend at ${JSON.stringify(chosen)} did not start: ${JSON.stringify(this.problem)}`)
    this.stopSession(session)
  }

  // A session that did not start is let go of; a failure to stop it must not hide why it did not
  // start, nor leave a decision cached.
  private stopSession(session: BackendElsewhere): void {
    try {
      session.stop()
    } catch (error) {
      console.error(`[antumi] the backend that did not start could not be stopped: ${String(error)}`)
    }
  }

  // Re-read on every call: core rewrites its endpoint with a new port/token on restart. Nothing
  // until it is known which backend this is: the renderer must not find this machine's core while
  // the chosen one is still starting.
  async coreEndpoint(): Promise<CoreEndpoint | null> {
    await this.decide()
    return this.session ? this.session.endpoint() : readCoreEndpoint()
  }

  async replaceOldDaemon(): Promise<void> {
    await this.decide()
    await (this.session ? this.session.replaceOldDaemon() : replaceOldDaemon())
  }

  // Where the browser host says it listens. Core elsewhere is told through the tunnel instead, and
  // a core of this machine, left running from before, must not find the host as its own.
  browserHostFile(): string {
    return this.session ? this.options.privateHostFile : antumiPaths().browserHostFile
  }

  browserHostStarted(host: { port: number; token: string }): void {
    this.session?.setBrowserHost(host)
  }

  // Where the backend runs, and whether this machine reaches its files, for the renderer.
  access(): BackendAccess {
    return backendAccess(this.session)
  }

  // A path chosen on this machine as core names it; null for one core cannot reach.
  toBackendPath(path: string): string | null {
    return this.session ? this.session.toBackendPath(path) : path
  }

  // A path core named as this machine opens it; null for one with no spelling here.
  fromBackendPath(path: string): string | null {
    return this.session ? this.session.fromBackendPath(path) : path
  }

  // Where a folder dialog opens when the renderer names no place; the system's own choice when
  // undefined.
  dialogStart(): string | undefined {
    return this.session?.dialogStart()
  }

  // The backend's files where this machine has no path to them, read and put through its way
  // there; null where it opens them by path (this machine, WSL).
  files(): BackendFiles | null {
    return this.session?.files() ?? null
  }

  // The proxy the built-in browser goes out through, so a page reaches what the backend's machine
  // does (a dev server on its localhost); null where it goes out from here.
  async browserProxy(): Promise<string | null> {
    await this.decide()
    const port = this.session ? await this.session.socksPort() : null
    return port === null ? null : `socks5://127.0.0.1:${port}`
  }

  async state(): Promise<BackendLocationState> {
    await this.decide()
    const wsl = (await this.archive()) !== null
    const listed = wsl ? await listDistros() : null
    return {
      wsl,
      ssh: await this.sshSupported(),
      chosen: this.chosen,
      running: this.session?.where.kind ?? 'local',
      newerBackend: this.newerBackend(),
      distros: listed?.status === 'ok' ? listed.distros.map(({ name, version, isDefault }) => ({ name, version, isDefault })) : wsl ? null : [],
      problem: this.problem
    }
  }

  // The version of a backend newer than this app, which a server several apps reach keeps.
  private newerBackend(): string | null {
    const version = this.session?.coreVersion() ?? null
    return version && compareVersions(version, this.options.version) > 0 ? version : null
  }

  // Kept for the next start: the app talks to one backend for as long as it runs.
  async choose(location: BackendLocation): Promise<void> {
    await writeBackendLocation(this.options.locationFile, location)
    this.chosen = location
  }

  // Lets go of the tunnel to a backend elsewhere; daemon and core run on wherever they are.
  stop(): void {
    this.session?.stop()
  }
}
