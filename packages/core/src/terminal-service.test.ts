// Modified for Curia; see MODIFICATIONS.md.
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Terminal } from '@antumi/protocol'
import type { DaemonMethod, DaemonParams, DaemonResult } from '@antumi/protocol/node'
import type { SessionHost } from './daemon-client'
import { Rejection } from './rejection'
import { TaskStore } from './task-store'
import { commandShell, plainOutput, TerminalService, userShell, webAddressIn } from './terminal-service'

type Handlers = { [M in DaemonMethod]: (params: DaemonParams<M>) => DaemonResult<M> }

function fakeDaemon(): SessionHost & { features: string[]; spawns: DaemonParams<'spawn'>[]; killed: string[]; kills: DaemonParams<'kill'>[]; released: string[]; buffers: Map<string, string>; exited: Map<string, number> } {
  const features = ['agent-cli-maintenance', 'clean-pipe', 'unset-env']
  const spawns: DaemonParams<'spawn'>[] = []
  const killed: string[] = []
  const kills: DaemonParams<'kill'>[] = []
  const released: string[] = []
  const buffers = new Map<string, string>()
  const exited = new Map<string, number>()
  const handlers: Handlers = {
    spawnCliUpgrade: () => { throw new Error('upgrade not mocked') },
    portsList: () => [],
    portsStop: () => ({ ok: true }),
    processUnder: () => { throw new Error('unused') },
    spawn: (params) => {
      spawns.push(params)
      return { sessionId: `session-${spawns.length}` }
    },
    write: () => ({ ok: true }),
    resize: () => ({ ok: true }),
    kill: (params) => {
      kills.push(params)
      const { sessionId } = params
      killed.push(sessionId)
      return { ok: true }
    },
    attach: ({ sessionId }) => ({ sessionId, buffer: buffers.get(sessionId) ?? '', bufferStart: 0, endOffset: 0, exited: exited.has(sessionId), exitCode: exited.get(sessionId) ?? null }),
    list: () => ({ sessions: [] }),
    spawnPipe: () => { throw new Error('unused') },
    spawnPipeClean: () => { throw new Error('unused') },
    release: ({ sessionId }) => {
      released.push(sessionId)
      return { ok: true }
    },
    awakeSet: () => ({ active: false, supported: true, problem: null }),
    awakeStatus: () => ({ active: false, supported: true, problem: null }),
    info: () => ({ version: '0.0.0', pid: process.pid, features }),
    retire: () => ({ retired: false, live: 0 })
  }
  return { features, spawns, killed, kills, released, buffers, exited, request: async (method, params) => handlers[method](params), onEvent: () => () => {} }
}

// Every INSERT into the terminals table fails, as on a full disk or a closed database.
function rejectTerminalInserts(database: string): DatabaseSync {
  const admin = new DatabaseSync(database)
  admin.exec("CREATE TRIGGER reject_terminal_insert BEFORE INSERT ON terminals BEGIN SELECT RAISE(ABORT, 'terminal insert failed'); END")
  return admin
}

describe('TerminalService', () => {
  let root: string
  let database: string
  let tasks: TaskStore
  let daemon: ReturnType<typeof fakeDaemon>
  let emitted: Terminal[][]
  let service: TerminalService

  beforeEach(() => {
    root = mkdtempSync(path.join(os.tmpdir(), 'antumi-terminals-'))
    database = path.join(root, 'antumi.db')
    tasks = new TaskStore(database)
    daemon = fakeDaemon()
    emitted = []
    service = new TerminalService(database, daemon, (list) => emitted.push(list))
  })

  afterEach(() => {
    service.close()
    tasks.close()
    rmSync(root, { recursive: true, force: true })
  })

  it('requires unset-env support before signing in with environment isolation', async () => {
    const argv = { command: 'agy', args: ['login'] }
    const terminal = await service.signIn(argv, {}, 'Antigravity login', 'antigravity', root, ['GOOGLE_API_KEY'])
    expect(terminal.sessionId).toBe('session-1')
    expect(daemon.spawns).toMatchObject([{ unsetEnv: ['GOOGLE_API_KEY'] }])
    daemon.features.splice(daemon.features.indexOf('unset-env'), 1)
    await expect(service.signIn(argv, {}, 'Antigravity login', 'antigravity', root, ['GOOGLE_API_KEY']))
      .rejects.toMatchObject({ reason: 'daemon-outdated' })
    expect(daemon.spawns).toHaveLength(1)
    expect(service.list()).toHaveLength(1)
  })

  it('blanks proxy variables on a daemon that cannot unset them, rather than refusing', async () => {
    daemon.features.splice(daemon.features.indexOf('unset-env'), 1)
    await service.signIn({ command: 'claude', args: ['login'] }, { HTTPS_PROXY: 'http://proxy:7897' }, 'Claude login', 'claude', root, ['HTTPS_PROXY', 'http_proxy'])
    expect(daemon.spawns[0]?.unsetEnv).toBeUndefined()
    expect(daemon.spawns[0]?.env).toMatchObject({ HTTPS_PROXY: 'http://proxy:7897', ...(process.platform === 'win32' ? { HTTP_PROXY: '' } : { http_proxy: '' }) })
  })

  it('opens the user\'s shell in the folder asked for, or home when that is not a folder', async () => {
    const opened = await service.open(root)
    expect(opened).toMatchObject({ cwd: root, title: path.basename(root), sessionId: 'session-1' })
    expect(daemon.spawns[0]).toMatchObject({ ...userShell(), cwd: root })
    // What it starts carries the tab, to find a server the shell outlives.
    expect(daemon.spawns[0]?.env).toMatchObject({ ANTUMI_OWNER: `terminal:${opened.id}` })
    expect((await service.open(path.join(root, 'missing'))).cwd).toBe(os.homedir())
    expect((await service.open('relative/dir')).cwd).toBe(os.homedir())
    expect(emitted.at(-1)).toHaveLength(3)
  })

  it('says the terminal takes colour, and asks for a prompt in colour only when the client does', async () => {
    const prompt = { env: async () => ({ ZDOTDIR: '/antumi/shell/zsh' }) }
    service.close()
    service = new TerminalService(database, daemon, () => {}, Date.now, prompt)
    await service.open(root)
    await service.open(root, true)
    expect(daemon.spawns[0]?.env).toMatchObject({ COLORTERM: 'truecolor', TERM_PROGRAM: 'Curia' })
    expect(daemon.spawns[0]?.env).not.toHaveProperty('ZDOTDIR')
    expect(daemon.spawns[1]?.env).toMatchObject({ COLORTERM: 'truecolor', ZDOTDIR: '/antumi/shell/zsh' })
  })

  it('keeps its terminals across a core restart', async () => {
    await service.open(root)
    const restarted = new TerminalService(database, daemon, () => {})
    expect(restarted.list()).toHaveLength(1)
    restarted.close()
  })

  it('drops a terminal when it is closed, when its shell exits, or when the daemon lost it', async () => {
    const first = await service.open(root)
    const second = await service.open(root)
    const third = await service.open(root)
    daemon.exited.set(first.sessionId, 0)
    await service.kill(first.id)
    expect(daemon.killed).toEqual([first.sessionId])
    service.handleExit(second.sessionId)
    expect(service.list().map((terminal) => terminal.id)).toEqual([third.id])
    service.reconcile([{ sessionId: third.sessionId, exited: true, exitCode: 0 }])
    expect(service.list()).toEqual([])
    expect(emitted.at(-1)).toEqual([])
    // The daemon keeps an exited session until it is told to forget it.
    expect(daemon.released).toEqual([first.sessionId, second.sessionId, third.sessionId])
  })

  it('never releases a session this service did not start', () => {
    service.handleExit('someone-elses-session', 0)
    expect(daemon.released).toEqual([])
    expect(service.list()).toEqual([])
  })

  it('runs an agent\'s command in a tab of its own, which outlives the command, saying how it ended', async () => {
    const run = await service.run('conv-1', root, 'pnpm dev')
    expect(run).toMatchObject({ conversationId: 'conv-1', command: 'pnpm dev', title: 'pnpm dev', cwd: root, exited: false })
    expect(daemon.spawns[0]).toMatchObject({ ...commandShell('pnpm dev'), cwd: root })
    expect(daemon.spawns[0]?.env).toMatchObject({ ANTUMI_OWNER: 'conversation:conv-1' })
    daemon.buffers.set(run.sessionId, '\x1b[32mready\x1b[0m on http://localhost:5173\r\n')
    expect(await service.read('conv-1', run.id)).toMatchObject({ command: 'pnpm dev', output: 'ready on http://localhost:5173', running: true, exitCode: null })
    service.handleExit(run.sessionId, 130)
    expect(service.list()).toEqual([expect.objectContaining({ id: run.id, exited: true, exitCode: 130 })])
    expect(await service.read('conv-1', run.id)).toMatchObject({ running: false, exitCode: 130 })
    // Closing it then lets the daemon forget what it printed.
    await service.kill(run.id)
    expect(daemon.released).toEqual([run.sessionId])
    expect(service.list()).toEqual([])
  })

  it('reports a daemon or transport failure instead of taking a running command for ended', async () => {
    const run = await service.run('conv-1', root, 'pnpm dev')
    daemon.buffers.set(run.sessionId, 'still building')
    vi.spyOn(daemon, 'request').mockRejectedValueOnce(new Rejection('daemon-unavailable', 'daemon disconnected'))
    await expect(service.read('conv-1', run.id)).rejects.toMatchObject({ reason: 'daemon-unavailable' })
    vi.spyOn(daemon, 'request').mockRejectedValueOnce(new Error('socket closed'))
    await expect(service.read('conv-1', run.id)).rejects.toThrow('socket closed')
    // Only the daemon no longer having the session says it ended.
    vi.spyOn(daemon, 'request').mockRejectedValueOnce(new Rejection('session-not-found'))
    expect(await service.read('conv-1', run.id)).toMatchObject({ output: '', running: false, exitCode: null })
    // Reaching the daemon again shows the command as it was, and a real exit still says so.
    expect(await service.read('conv-1', run.id)).toMatchObject({ output: 'still building', running: true, exitCode: null })
    daemon.exited.set(run.sessionId, 7)
    expect(await service.read('conv-1', run.id)).toMatchObject({ output: 'still building', running: false, exitCode: 7 })
  })

  it('takes a sign-in address only from a daemon that answered, not from a failed request', async () => {
    const run = await service.run('conv-1', root, 'claude login')
    daemon.buffers.set(run.sessionId, 'open https://a.test/signin\r\n')
    expect(await service.firstWebAddress(run.id)).toBe('https://a.test/signin')
    vi.spyOn(daemon, 'request').mockRejectedValueOnce(new Rejection('daemon-unavailable', 'daemon disconnected'))
    await expect(service.firstWebAddress(run.id)).rejects.toMatchObject({ reason: 'daemon-unavailable' })
    vi.spyOn(daemon, 'request').mockRejectedValueOnce(new Error('session-not-found'))
    expect(await service.firstWebAddress(run.id)).toBeNull()
  })

  it('runs a project command with its own title and environment, and says when it ends', async () => {
    const run = await service.run('conv-1', root, 'pnpm install', { title: 'setup · app', env: { ANTUMI_ROOT_PATH: '/code/app' }, purpose: 'setup' })
    expect(run).toMatchObject({ title: 'setup · app', purpose: 'setup' })
    expect(daemon.spawns[0]?.env).toMatchObject({ ANTUMI_ROOT_PATH: '/code/app' })
    const ended = service.waitForExit(run.id)
    service.handleExit(run.sessionId, 1)
    expect(await ended).toBe(1)
    expect(await service.waitForExit(run.id)).toBe(1)

    // A tab closed while its command runs ends the wait too.
    const closed = await service.run('conv-1', root, 'pnpm test', { purpose: 'check' })
    const waiting = service.waitForExit(closed.id)
    daemon.exited.set(closed.sessionId, 0)
    await service.kill(closed.id)
    expect(await waiting).toBe(0)
  })

  it('lets a conversation reach only the terminals it opened', async () => {
    const mine = await service.run('conv-1', root, 'pnpm dev')
    const shell = await service.open(root)
    await expect(service.read('conv-2', mine.id)).rejects.toMatchObject({ reason: 'terminal-not-found' })
    await expect(service.stop('conv-1', shell.id)).rejects.toMatchObject({ reason: 'terminal-not-found' })
    await service.stop('conv-1', mine.id)
    expect(daemon.killed).toEqual([mine.sessionId])
    expect(service.list().map((terminal) => terminal.id)).toContain(mine.id)
  })

  it('stops and closes only the requesting conversation\'s tab', async () => {
    const mine = await service.run('conv-1', root, 'pnpm dev')
    const other = await service.run('conv-2', root, 'pnpm dev')
    const shell = await service.open(root)
    await expect(service.stop('conv-1', other.id, true)).rejects.toMatchObject({ reason: 'terminal-not-found' })
    await expect(service.stop('conv-1', shell.id, true)).rejects.toMatchObject({ reason: 'terminal-not-found' })
    await service.stop('conv-1', mine.id, true)
    expect(daemon.killed).toEqual([mine.sessionId])
    expect(service.list().map((terminal) => terminal.id)).toEqual([other.id, shell.id])
    expect(emitted.at(-1)?.map((terminal) => terminal.id)).toEqual([other.id, shell.id])
    await expect(service.read('conv-1', mine.id)).rejects.toMatchObject({ reason: 'terminal-not-found' })
  })

  it('closes an already finished agent tab and releases its output without killing again', async () => {
    const mine = await service.run('conv-1', root, 'pnpm dev')
    service.handleExit(mine.sessionId, 1)
    await service.stop('conv-1', mine.id, true)
    expect(daemon.killed).toEqual([])
    expect(daemon.released).toEqual([mine.sessionId])
    expect(service.list()).toEqual([])
    expect(emitted.at(-1)).toEqual([])
  })

  it('keeps the tab when stopping its process fails', async () => {
    const mine = await service.run('conv-1', root, 'pnpm dev')
    vi.spyOn(daemon, 'request').mockRejectedValueOnce(new Error('daemon unavailable'))
    await expect(service.stop('conv-1', mine.id, true)).rejects.toThrow('daemon unavailable')
    expect(service.list().map((terminal) => terminal.id)).toEqual([mine.id])
    expect(daemon.released).toEqual([])
  })

  it('keeps a user shell when close fails, then closes it after a confirmed retry', async () => {
    const terminal = await service.open(root)
    vi.spyOn(daemon, 'request').mockRejectedValueOnce(new Error('daemon unavailable'))
    await expect(service.kill(terminal.id)).rejects.toMatchObject({
      reason: 'terminal-close-failed',
      message: expect.stringContaining('daemon unavailable')
    })
    expect(service.list().map((each) => each.id)).toEqual([terminal.id])

    daemon.exited.set(terminal.sessionId, 0)
    await service.kill(terminal.id)
    expect(daemon.killed).toEqual([terminal.sessionId])
    expect(service.list()).toEqual([])
    expect(daemon.released).toEqual([terminal.sessionId])
  })

  it('closes a user shell when the daemon says its session no longer exists', async () => {
    const terminal = await service.open(root)
    vi.spyOn(daemon, 'request').mockRejectedValueOnce(new Error('session-not-found'))
    await service.kill(terminal.id)
    expect(service.list()).toEqual([])
  })


  it('shares a pending kill and waits for attach to confirm setup has exited', async () => {
    const run = await service.run('conv-1', root, 'pnpm install', { purpose: 'setup' })
    let acknowledge = () => {}
    const kill = new Promise<{ ok: true }>((resolve) => { acknowledge = () => resolve({ ok: true }) })
    const requests = vi.spyOn(daemon, 'request').mockImplementationOnce(() => kill)
    const didExit = vi.fn()
    const didStop = vi.fn()
    const exit = service.waitForExit(run.id).then(didExit)
    const stopping = service.stop('conv-1', run.id)
    const stoppingConversation = service.stopForConversation('conv-1').then(didStop)

    expect(requests.mock.calls).toEqual([['kill', { sessionId: run.sessionId }]])
    expect(service.list()).toMatchObject([{ id: run.id, exited: false }])
    expect(didExit).not.toHaveBeenCalled()
    acknowledge()
    await stopping
    await expect.poll(() => requests.mock.calls.some(([method]) => method === 'attach')).toBe(true)
    expect(didStop).not.toHaveBeenCalled()
    expect(didExit).not.toHaveBeenCalled()
    expect(service.list()).toMatchObject([{ id: run.id, exited: false }])

    daemon.exited.set(run.sessionId, 130)
    await Promise.all([stoppingConversation, exit])
    expect(didExit).toHaveBeenCalledWith(130)
    expect(didStop).toHaveBeenCalledOnce()
    expect(service.list()).toMatchObject([{ id: run.id, exited: true, exitCode: 130 }])
  })

  it('waits for daemon exit after stop closes an active command tab', async () => {
    const run = await service.run('conv-1', root, 'pnpm install')
    let acknowledge = () => {}
    const kill = new Promise<{ ok: true }>((resolve) => { acknowledge = () => resolve({ ok: true }) })
    const requests = vi.spyOn(daemon, 'request').mockImplementationOnce(() => kill)
    const closing = service.stop('conv-1', run.id, true)
    const stopped = vi.fn()
    const stopping = service.stopForConversation('conv-1').then(stopped)
    acknowledge()
    await closing
    expect(service.list()).toEqual([])

    const stoppingAfterClose = service.stopForConversation('conv-1').then(stopped)
    await expect.poll(() => requests.mock.calls.some(([method]) => method === 'attach')).toBe(true)
    expect(stopped).not.toHaveBeenCalled()
    expect(requests.mock.calls.filter(([method]) => method === 'kill')).toEqual([['kill', { sessionId: run.sessionId }]])

    daemon.exited.set(run.sessionId, 130)
    await Promise.all([stopping, stoppingAfterClose])
    expect(stopped).toHaveBeenCalledTimes(2)
  })

  it('keeps an active command until close confirms its exit', async () => {
    const run = await service.run('conv-1', root, 'pnpm install')
    let acknowledge = () => {}
    const kill = new Promise<{ ok: true }>((resolve) => { acknowledge = () => resolve({ ok: true }) })
    vi.spyOn(daemon, 'request').mockImplementationOnce(() => kill)
    const closing = service.kill(run.id)
    acknowledge()
    await Promise.resolve()
    expect(service.list()).toMatchObject([{ id: run.id, exited: false }])

    daemon.exited.set(run.sessionId, 0)
    await closing
    expect(service.list()).toEqual([])
    expect(daemon.released).toEqual([run.sessionId])
  })

  it('keeps a closed tab\'s running command unreleased until its exit confirms it', async () => {
    const run = await service.run('conv-1', root, 'pnpm dev')
    await service.stop('conv-1', run.id, true)
    expect(service.list()).toEqual([])
    expect(daemon.released).toEqual([])
    service.handleExit(run.sessionId, 0)
    expect(daemon.released).toEqual([run.sessionId])
  })

  it('waits for an in-flight command spawn and confirms the resulting terminal has exited', async () => {
    const sessionId = 'held-spawn'
    let acknowledge = () => {}
    const spawn = new Promise<{ sessionId: string }>((resolve) => { acknowledge = () => resolve({ sessionId }) })
    const requests = vi.spyOn(daemon, 'request').mockImplementationOnce(() => spawn)
    const running = service.run('conv-1', root, 'pnpm install')
    await expect.poll(() => requests.mock.calls[0]?.[0]).toBe('spawn')
    const stopped = vi.fn()
    const stopping = service.stopForConversation('conv-1').then(stopped)
    await Promise.resolve()
    expect(stopped).not.toHaveBeenCalled()

    acknowledge()
    const run = await running
    await expect.poll(() => daemon.killed).toEqual([sessionId])
    expect(stopped).not.toHaveBeenCalled()

    daemon.exited.set(sessionId, 130)
    await stopping
    expect(service.list()).toMatchObject([{ id: run.id, exited: true, exitCode: 130 }])
  })

  it('propagates a shared kill failure and leaves the command available for another stop', async () => {
    const run = await service.run('conv-1', root, 'pnpm install', { purpose: 'setup' })
    const requests = vi.spyOn(daemon, 'request').mockRejectedValueOnce(new Error('kill failed'))
    const didExit = vi.fn()
    const exit = service.waitForExit(run.id).then(didExit)
    const stopping = service.stop('conv-1', run.id)
    await Promise.all([
      expect(stopping).rejects.toThrow('kill failed'),
      expect(service.stopForConversation('conv-1')).rejects.toThrow('kill failed')
    ])
    expect(requests.mock.calls).toEqual([['kill', { sessionId: run.sessionId }]])
    expect(service.list()).toMatchObject([{ id: run.id, exited: false }])
    expect(didExit).not.toHaveBeenCalled()

    daemon.exited.set(run.sessionId, 130)
    await service.stopForConversation('conv-1')
    await exit
    expect(daemon.killed).toEqual([run.sessionId])
    expect(didExit).toHaveBeenCalledWith(130)
  })

  it('keeps an agent\'s finished command while the daemon still holds it', async () => {
    const run = await service.run('conv-1', root, 'pnpm test')
    service.reconcile([{ sessionId: run.sessionId, exited: true, exitCode: 1 }])
    expect(service.list()).toEqual([expect.objectContaining({ id: run.id, exited: true, exitCode: 1 })])
    service.reconcile([])
    expect(service.list()).toEqual([])
  })

  it('forgets a closed command the daemon lost or reports exited, freeing its worktree', async () => {
    const worktree = path.join(root, 'worktree')
    mkdirSync(worktree)
    const gone = await service.run('c1', worktree, 'pnpm dev', { purpose: 'setup' })
    const ended = await service.run('c2', worktree, 'pnpm test', { purpose: 'check' })
    await service.stop('c1', gone.id, true)
    await service.stop('c2', ended.id, true)
    expect(service.list()).toEqual([])
    expect(service.runningIn(worktree)).toBe(true)
    expect([...service.runningConversations()].sort()).toEqual(['c1', 'c2'])
    // Still running when the daemon is asked: both stay in use.
    service.reconcile([
      { sessionId: gone.sessionId, exited: false, exitCode: null },
      { sessionId: ended.sessionId, exited: false, exitCode: null }
    ])
    expect(service.runningIn(worktree)).toBe(true)
    expect([...service.runningConversations()].sort()).toEqual(['c1', 'c2'])
    expect(daemon.released).toEqual([])

    // One ended while core was offline, though the daemon still lists it as exited.
    service.reconcile([
      { sessionId: gone.sessionId, exited: false, exitCode: null },
      { sessionId: ended.sessionId, exited: true, exitCode: 130 }
    ])
    expect([...service.runningConversations()]).toEqual(['c1'])
    expect(service.runningIn(worktree)).toBe(true)
    expect(daemon.released).toEqual([ended.sessionId])
    // The other's daemon kept no record of it at all (a daemon restart).
    service.reconcile([])
    expect([...service.runningConversations()]).toEqual([])
    expect(service.runningIn(worktree)).toBe(false)
    expect(daemon.released).toEqual([ended.sessionId, gone.sessionId])
  })

  it('kills a shell whose tab could not be recorded, leaving no row and no orphan', async () => {
    const admin = rejectTerminalInserts(database)
    try {
      await expect(service.open(root)).rejects.toThrow('terminal insert failed')
    } finally {
      admin.exec('DROP TRIGGER reject_terminal_insert')
      admin.close()
    }
    expect(daemon.kills).toEqual([{ sessionId: 'session-1', force: true }])
    expect(daemon.released).toEqual(['session-1'])
    expect(service.list()).toEqual([])
    expect(emitted.flat()).toEqual([])
    // The failed spawn was forgotten, not released a second time when its exit arrives.
    service.handleExit('session-1', 0)
    expect(daemon.released).toEqual(['session-1'])
    // The next shell opens normally.
    expect((await service.open(root)).sessionId).toBe('session-2')
    expect(service.list().map((terminal) => terminal.sessionId)).toEqual(['session-2'])
  })

  it('kills a conversation command whose tab could not be recorded', async () => {
    const admin = rejectTerminalInserts(database)
    try {
      await expect(service.run('conv-1', root, 'pnpm install')).rejects.toThrow('terminal insert failed')
    } finally {
      admin.close()
    }
    expect(daemon.kills).toEqual([{ sessionId: 'session-1', force: true }])
    expect(daemon.released).toEqual(['session-1'])
    expect(service.list()).toEqual([])
    expect([...service.runningConversations()]).toEqual([])
    expect(service.runningIn(root)).toBe(false)
    service.handleExit('session-1', 130)
    expect(daemon.released).toEqual(['session-1'])
  })

  it('kills a finite command or adopted upgrade whose tab could not be recorded', async () => {
    const admin = rejectTerminalInserts(database)
    try {
      await expect(service.signIn({ command: 'claude', args: ['login'] }, {}, 'Claude login', 'claude', root)).rejects.toThrow('terminal insert failed')
      await expect(service.adoptUpgrade('claude', '00000000-0000-4000-8000-000000000009', 'upgrade-session', 'claude update')).rejects.toThrow('terminal insert failed')
    } finally {
      admin.close()
    }
    expect(daemon.kills).toEqual([
      { sessionId: 'session-1', force: true },
      { sessionId: 'upgrade-session', force: true }
    ])
    expect(daemon.released).toEqual(['session-1', 'upgrade-session'])
    expect(service.list()).toEqual([])
    service.handleExit('session-1', 0)
    service.handleExit('upgrade-session', 0)
    expect(daemon.released).toEqual(['session-1', 'upgrade-session'])
  })

  it.each(['bash', 'powershell'] as const)('keeps a user installer in its own %s tab across exit and core restart', async (shell) => {
    const command = shell === 'bash' ? 'curl https://cursor.com/install -fsS | bash' : "irm 'https://cursor.com/install?win32=true' | iex"
    const run = await service.installCli({ agent: 'cursor', shell, command })
    expect(daemon.spawns[0]).toMatchObject(shell === 'bash'
      ? { command: '/bin/bash', args: ['-o', 'pipefail', '-c', command] }
      : { command: 'powershell.exe', args: ['-NoLogo', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', `$ErrorActionPreference = 'Stop'; ${command}`] })
    expect(run).toMatchObject({ command, title: '安装 Cursor CLI', conversationId: null, exited: false })
    await expect(service.read('conv-1', run.id)).rejects.toMatchObject({ reason: 'terminal-not-found' })
    const restarted = new TerminalService(database, daemon, () => {})
    restarted.reconcile([{ sessionId: run.sessionId, exited: true, exitCode: 7 }])
    expect(restarted.list()).toEqual([expect.objectContaining({ id: run.id, command, exited: true, exitCode: 7 })])
    await restarted.kill(run.id)
    expect(daemon.released).toEqual([run.sessionId])
    restarted.close()
  })

  it('retains an installer that already failed before its spawn reply instead of leaving it running', async () => {
    daemon.exited.set('session-1', 127)
    const run = await service.installCli({ agent: 'cursor', shell: 'bash', command: 'curl https://cursor.com/install -fsS | bash' })
    expect(run).toMatchObject({ exited: true, exitCode: 127 })
    expect(service.list()).toEqual([run])
  })

  it('reads output as plain text, a redrawn line as it last stood', () => {
    expect(plainOutput('\x1b]0;title\x07\x1b[1mbold\x1b[22m\r\nstep 1\rstep 2\rdone\n')).toBe('bold\ndone\n')
  })

  it('takes the first web address a terminal printed whole, with Unix or Windows line endings and colour codes around it', () => {
    const url = 'https://www.trae.ai/authorization?login_version=1&auth_from=trae&client_id=abc&redirect=0&state=xyz'
    // macOS and Linux: lines end in \n.
    expect(webAddressIn(`Opening personal sign-in in your browser. If it did not open, visit:\n\n${url}\n\nAfter signing in...\n`)).toBe(url)
    // Windows: ConPTY ends lines in \r\n, and the address is not part of a line wrapped at the terminal's width.
    expect(webAddressIn(`Opening personal sign-in...\r\n\r\n${url}\r\n\r\nAfter signing in\r\n`)).toBe(url)
    // A colour or a link-escape around it is not part of it.
    expect(webAddressIn(`\x1b[36m${url}\x1b[0m\r\n`)).toBe(url)
    expect(webAddressIn(`\x1b]8;;${url}\x07${url}\x1b]8;;\x07\r\n`)).toBe(url)
  })

  it('leaves a sentence\'s end off an address, takes the first of several, and gives none where there is none', () => {
    expect(webAddressIn('see https://a.test/x. Then https://b.test/y')).toBe('https://a.test/x')
    // A bracket around the address is not its own; one the address opened is.
    expect(webAddressIn('(https://a.test/x)\n')).toBe('https://a.test/x')
    expect(webAddressIn('https://a.test/wiki/Foo_(bar)\n')).toBe('https://a.test/wiki/Foo_(bar)')
    expect(webAddressIn('<https://a.test/x> and "https://b.test/y"')).toBe('https://a.test/x')
    expect(webAddressIn('')).toBeNull()
    expect(webAddressIn('no address here\r\nftp://x.test is not web\r\nhttps:// alone')).toBeNull()
  })

  it('starts a login shell, falling back to sh', () => {
    if (process.platform === 'win32') return
    expect(userShell({ SHELL: '/bin/zsh' })).toEqual({ command: '/bin/zsh', args: ['-l'] })
    expect(userShell({})).toEqual({ command: '/bin/sh', args: ['-l'] })
    // Windows: PowerShell 7 where it is installed, else the Windows PowerShell every Windows has.
    const windows = (files: string[]) => ({ platform: 'win32' as const, isFile: (file: string) => files.includes(file), isExecutable: (file: string) => files.includes(file), read: () => null })
    expect(userShell({ Path: 'C:\\Program Files\\PowerShell\\7' }, windows(['C:\\Program Files\\PowerShell\\7\\pwsh.exe'])))
      .toEqual({ command: 'C:\\Program Files\\PowerShell\\7\\pwsh.exe', args: ['-NoLogo', '-ExecutionPolicy', 'Bypass'] })
    expect(userShell({ Path: 'C:\\Windows' }, windows([]))).toEqual({ command: 'powershell.exe', args: ['-NoLogo', '-ExecutionPolicy', 'Bypass'] })
  })

  it('says which conversations still run a command and where, a closed tab included', async () => {
    const worktree = path.join(root, 'worktree')
    mkdirSync(worktree)
    const server = await service.run('c1', worktree, 'pnpm dev', { purpose: 'setup' })
    await service.run('c2', root, 'pnpm test')
    expect([...service.runningConversations()].sort()).toEqual(['c1', 'c2'])
    expect(service.runningIn(worktree)).toBe(true)
    expect(service.runningIn(root)).toBe(true)
    expect(service.runningIn(path.join(root, 'elsewhere'))).toBe(false)
    // A finished command no longer counts.
    service.handleExit('session-2', 0)
    expect([...service.runningConversations()]).toEqual(['c1'])
    // Closing the tab while its command runs keeps it counted until the command ends.
    await service.stop('c1', server.id, true)
    expect([...service.runningConversations()]).toEqual(['c1'])
    expect(service.runningIn(worktree)).toBe(true)
    service.handleExit(server.sessionId, 0)
    expect([...service.runningConversations()]).toEqual([])
    expect(service.runningIn(worktree)).toBe(false)
  })
})
