import { EventEmitter } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  packaged: true,
  version: '0.0.0-test',
  home: '',
  start: [] as ('daemon' | 'core')[],
  daemonToStart: false,
  coreRunning: async () => true,
  spawn: vi.fn(),
  loginShellPath: async () => 'C:\\Windows\\System32'
}))

vi.mock('electron', () => ({
  app: {
    get isPackaged() { return state.packaged },
    getVersion: () => state.version
  }
}))
vi.mock('@antumi/protocol/node', () => ({
  antumiPaths: () => ({ home: state.home }),
  backendToStart: async () => state.start,
  daemonToStart: async () => state.daemonToStart,
  runningCore: () => state.coreRunning(),
  stopBackendForInstall: async () => ({ stopped: true })
}))
vi.mock('./login-shell-path', () => ({ loginShellPath: () => state.loginShellPath() }))
vi.mock('node:child_process', () => ({ spawn: state.spawn }))

import { ensureBackend, replaceOldDaemon } from './backend'

function fakeChild(start: 'spawn' | Error) {
  const child = new EventEmitter() as EventEmitter & { unref: ReturnType<typeof vi.fn> }
  child.unref = vi.fn()
  queueMicrotask(() => {
    if (start === 'spawn') child.emit('spawn')
    else child.emit('error', start)
  })
  return child
}

describe('backend launching', () => {
  let resources: PropertyDescriptor | undefined

  beforeEach(() => {
    resources = Object.getOwnPropertyDescriptor(process, 'resourcesPath')
    state.home = mkdtempSync(path.join(os.tmpdir(), 'curia-backend-'))
    Object.defineProperty(process, 'resourcesPath', { value: path.join(state.home, 'resources'), configurable: true, writable: true })
    state.start = []
    state.daemonToStart = false
    state.coreRunning = async () => true
    state.spawn.mockReset()
  })

  afterEach(() => {
    if (resources) Object.defineProperty(process, 'resourcesPath', resources)
    else Reflect.deleteProperty(process, 'resourcesPath')
    rmSync(state.home, { recursive: true, force: true })
    vi.restoreAllMocks()
  })

  it('reports a daemon that cannot be spawned through ensureBackend', async () => {
    state.start = ['daemon']
    state.spawn.mockImplementation(() => fakeChild(new Error('spawn ENOENT')))
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(ensureBackend()).rejects.toThrow(/could not start daemon: spawn ENOENT; see .*daemon\.log/)
    expect(state.spawn).toHaveBeenCalledTimes(1)
    expect(state.spawn.mock.calls[0]?.[0]).toBe(process.execPath)
    expect(state.spawn.mock.calls[0]?.[1]).toEqual([path.join(state.home, 'resources', 'backend', 'daemon.mjs')])
    expect(logged).toHaveBeenCalledWith(expect.stringContaining('the backend could not be started'))
  })

  it('reports a core that cannot be spawned through ensureBackend', async () => {
    state.start = ['daemon', 'core']
    let calls = 0
    state.spawn.mockImplementation(() => (++calls === 1 ? fakeChild('spawn') : fakeChild(new Error('spawn EACCES'))))
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(ensureBackend()).rejects.toThrow(/could not start core: spawn EACCES; see .*core\.log/)
    expect(state.spawn).toHaveBeenCalledTimes(2)
    expect(state.spawn.mock.calls[1]?.[1]).toEqual([path.join(state.home, 'resources', 'backend', 'core.mjs')])
    expect(logged).toHaveBeenCalledWith(expect.stringContaining('the backend could not be started'))
  })

  it('launches daemon and core and returns once core answers', async () => {
    state.start = ['daemon', 'core']
    state.spawn.mockImplementation(() => fakeChild('spawn'))
    await expect(ensureBackend()).resolves.toBeUndefined()
    expect(state.spawn).toHaveBeenCalledTimes(2)
    expect(state.spawn.mock.calls.map((call) => call[1])).toEqual([
      [path.join(state.home, 'resources', 'backend', 'daemon.mjs')],
      [path.join(state.home, 'resources', 'backend', 'core.mjs')]
    ])
  })

  it('reports a daemon that cannot be spawned through replaceOldDaemon', async () => {
    state.daemonToStart = true
    state.spawn.mockImplementation(() => fakeChild(new Error('spawn EACCES')))
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(replaceOldDaemon()).rejects.toThrow(/could not start daemon: spawn EACCES; see .*daemon\.log/)
    expect(state.spawn).toHaveBeenCalledTimes(1)
    expect(logged).toHaveBeenCalledWith(expect.stringContaining('the daemon could not be started'))
  })

  it('handles an error a running child reports later instead of throwing uncaught', async () => {
    state.start = ['daemon']
    let child: ReturnType<typeof fakeChild> | undefined
    state.spawn.mockImplementation(() => {
      child = fakeChild('spawn')
      return child
    })
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(ensureBackend()).resolves.toBeUndefined()
    child?.emit('error', new Error('kill EPERM'))
    expect(logged).toHaveBeenCalledWith('[antumi] the daemon process failed', expect.any(Error))
  })
})
