import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => {
  const launches: Array<() => Promise<unknown>> = []
  const sessions: Array<{
    where: { kind: 'wsl'; distro: string } | { kind: 'ssh'; host: string }
    start: ReturnType<typeof vi.fn>
    stop: ReturnType<typeof vi.fn>
    coreVersion: ReturnType<typeof vi.fn>
    socksPort: ReturnType<typeof vi.fn>
  }> = []
  function session(where: { kind: 'wsl'; distro: string } | { kind: 'ssh'; host: string }) {
    const made = {
      where,
      start: vi.fn(async () => {
        const next = launches.shift()
        return next ? next() : null
      }),
      stop: vi.fn(),
      coreVersion: vi.fn(() => null),
      // A WSL distro is reached through Windows' own network; a server is reached through its tunnel.
      socksPort: vi.fn(async () => (where.kind === 'ssh' ? 41000 : null))
    }
    sessions.push(made)
    return made
  }
  return {
    ensure: vi.fn(),
    replace: vi.fn(),
    launches,
    sessions,
    session,
    distros: { status: 'ok' as const, distros: [{ name: 'Ubuntu', isDefault: true, state: 'Running', version: 2 as const }] }
  }
})

vi.mock('./backend', () => ({ ensureBackend: state.ensure, replaceOldDaemon: state.replace }))
vi.mock('./wsl/wsl-distros', () => ({ listDistros: async () => state.distros }))
vi.mock('./wsl/wsl-session', () => ({
  WslSession: class {
    constructor(options: { distro: string }) {
      Object.assign(this, state.session({ kind: 'wsl', distro: options.distro }))
    }
  }
}))
vi.mock('./ssh/ssh-session', () => ({
  SshSession: class {
    constructor(options: { destination: string }) {
      Object.assign(this, state.session({ kind: 'ssh', host: options.destination }))
    }
  }
}))

import { AppBackend, type AppBackendOptions } from './app-backend'

let root: string
let resources: string
let locationFile: string

beforeEach(async () => {
  state.ensure.mockReset()
  state.replace.mockReset()
  state.launches.length = 0
  state.sessions.length = 0
  root = await mkdtemp(join(tmpdir(), 'antumi-app-backend-'))
  resources = join(root, 'resources')
  await mkdir(resources)
  locationFile = join(root, 'backend.json')
})

afterEach(async () => { await rm(root, { recursive: true, force: true }) })

function make(over: Partial<AppBackendOptions> = {}): AppBackend {
  return new AppBackend({
    locationFile,
    privateHostFile: join(root, 'browser-host.json'),
    version: '0.0.0-test',
    packaged: false,
    platform: 'win32',
    resources,
    nodeCache: join(root, 'node-cache'),
    ...over
  })
}

async function choose(location: unknown): Promise<void> {
  await writeFile(locationFile, JSON.stringify(location))
}

// What the installer puts under resources: a manifest and an archive of the size it names.
async function addLinuxArchive(): Promise<void> {
  const folder = join(resources, 'linux-backend')
  const file = 'backend-linux-x64.tar.gz'
  await mkdir(folder, { recursive: true })
  await writeFile(join(folder, file), 'tar')
  await writeFile(join(folder, 'backend-linux-x64.json'), JSON.stringify({ product: 'Curia', arch: 'x64', file, sha256: 'a'.repeat(64), size: 3 }))
}

describe('AppBackend', () => {
  it('tries the local backend again after a launch it could not start', async () => {
    state.ensure.mockRejectedValueOnce(new Error('could not start daemon: spawn ENOENT')).mockResolvedValueOnce(undefined)
    const backend = make()
    await expect(backend.start()).rejects.toThrow('could not start daemon')
    await expect(backend.start()).resolves.toBeUndefined()
    expect(state.ensure).toHaveBeenCalledTimes(2)
  })

  it('asks again after a chosen backend launch threw, instead of keeping the failure', async () => {
    await choose({ kind: 'wsl', distro: 'Ubuntu' })
    await addLinuxArchive()
    state.launches.push(
      () => Promise.reject(new Error('could not fetch node')),
      () => Promise.reject(new Error('could not reach the distro')),
      () => Promise.resolve(null)
    )
    const backend = make({ packaged: true })

    await expect(backend.start()).rejects.toThrow('could not fetch node')
    expect(state.sessions).toHaveLength(1)
    expect(state.sessions[0]?.stop).toHaveBeenCalledTimes(1)
    expect(state.ensure).not.toHaveBeenCalled()

    await expect(backend.state()).rejects.toThrow('could not reach the distro')
    expect(state.sessions).toHaveLength(2)
    expect(state.sessions[1]?.stop).toHaveBeenCalledTimes(1)

    await expect(backend.state()).resolves.toMatchObject({ chosen: { kind: 'wsl', distro: 'Ubuntu' }, running: 'wsl', problem: null })
    expect(state.sessions).toHaveLength(3)
    expect(state.sessions[2]?.start).toHaveBeenCalledTimes(1)
    expect(state.sessions[2]?.stop).not.toHaveBeenCalled()
    expect(state.ensure).not.toHaveBeenCalled()
  })

  it('falls back to this machine when the retried chosen backend reports a problem', async () => {
    await choose({ kind: 'wsl', distro: 'Ubuntu' })
    await addLinuxArchive()
    state.launches.push(
      () => Promise.reject(new Error('could not fetch node')),
      () => Promise.resolve({ kind: 'start', detail: 'core did not come up' })
    )
    const backend = make({ packaged: true })

    await expect(backend.start()).rejects.toThrow('could not fetch node')
    await expect(backend.start()).resolves.toBeUndefined()
    expect(state.ensure).toHaveBeenCalledTimes(1)
    expect(state.sessions).toHaveLength(2)
    expect(state.sessions[1]?.stop).toHaveBeenCalledTimes(1)

    await expect(backend.state()).resolves.toMatchObject({
      chosen: { kind: 'wsl', distro: 'Ubuntu' },
      running: 'local',
      problem: { kind: 'start', detail: 'core did not come up' }
    })
  })

  it('starts the chosen backend once for callers asking at the same time', async () => {
    await choose({ kind: 'wsl', distro: 'Ubuntu' })
    await addLinuxArchive()
    let release: () => void = () => {}
    const gate = new Promise<void>((resolve) => { release = resolve })
    state.launches.push(async () => {
      await gate
      return null
    })
    const backend = make({ packaged: true })

    const calls = Promise.all([backend.start(), backend.start(), backend.state()])
    await vi.waitFor(() => expect(state.sessions).toHaveLength(1))
    release()
    await calls
    expect(state.sessions).toHaveLength(1)
    expect(state.sessions[0]?.start).toHaveBeenCalledTimes(1)
    expect(state.ensure).not.toHaveBeenCalled()
  })

  it('falls back to this machine and says why when WSL is chosen but this build carries no archive', async () => {
    await choose({ kind: 'wsl', distro: 'Ubuntu' })
    const backend = make({ packaged: true })

    const before = await backend.state()
    expect(before).toMatchObject({
      chosen: { kind: 'wsl', distro: 'Ubuntu' },
      running: 'local',
      wsl: false,
      problem: { kind: 'install', detail: expect.stringMatching(/archive/i) }
    })
    expect(state.sessions).toHaveLength(0)
    expect(state.ensure).not.toHaveBeenCalled()

    await expect(backend.start()).resolves.toBeUndefined()
    expect(state.ensure).toHaveBeenCalledTimes(1)
    const after = await backend.state()
    expect(after).toMatchObject({ chosen: { kind: 'wsl', distro: 'Ubuntu' }, running: 'local', problem: { kind: 'install' } })
    expect(state.sessions).toHaveLength(0)
  })

  it('gives the built-in browser a proxy through the server over SSH, and none in WSL', async () => {
    await choose({ kind: 'wsl', distro: 'Ubuntu' })
    await addLinuxArchive()
    state.launches.push(() => Promise.resolve(null))
    const wsl = make({ packaged: true })
    await wsl.start()
    expect(await wsl.browserProxy()).toBeNull()
    expect(state.sessions[0]?.socksPort).toHaveBeenCalledTimes(1)

    await choose({ kind: 'ssh', host: 'dev@box' })
    state.launches.push(() => Promise.resolve(null))
    const ssh = make({ packaged: true })
    await ssh.start()
    expect(await ssh.browserProxy()).toBe('socks5://127.0.0.1:41000')
  })
})
