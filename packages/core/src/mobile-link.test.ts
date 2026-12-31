import { mkdtempSync, rmSync, statSync } from 'node:fs'
import { createServer } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { PROTOCOL_VERSION, RpcError, base64Url, coreUrl, decodePairingCode, rpcSchemas, type MobilePairingCode, type MobileStatus, type RpcMethod } from '@antumi/protocol'
import { connectMobile, generateKeyPair, keyPairFromPrivate, MobileConnectError, type MobileConnection, type NoiseKeyPair } from '@antumi/protocol/mobile'
import { BridgeServer } from './bridge-server'
import { Gateway, isPrivateAddress } from './gateway'
import type { GatewayLauncher } from './mobile-service'
import { MobileService } from './mobile-service'
import { MobileStore } from './mobile-store'
import { Rejection } from './rejection'
import { startRpcServer, type RpcHandlers, type RpcServer } from './rpc-server'
import { TaskStore } from './task-store'
import { until } from './fake-connection'

// The whole phone link in one process: core's RPC server, the gateway, and a phone using the
// connector the app uses.

const BIG = Array.from({ length: 300 }, (_, index) => `/projects/${index}/${'x'.repeat(1000)}`)

function handlers(mobile: () => MobileService, calls: string[]): RpcHandlers {
  const implemented: Partial<RpcHandlers> = {
    'system.hello': ({ client }, connection) => {
      if (client?.kind === 'mobile') mobile().authorize(connection, client.deviceId)
      return { protocolVersion: PROTOCOL_VERSION, serverVersion: 'test', features: ['mobile'] }
    },
    'conversations.list': () => [],
    'projects.recent': () => BIG,
    'conversations.interrupt': ({ id }) => {
      calls.push(`interrupt ${id}`)
      return { ok: true }
    },
    'conversations.delete': ({ id }) => {
      calls.push(`delete ${id}`)
      return { ok: true }
    },
    'conversations.setArchived': ({ id, archived }) => {
      calls.push(`archive ${id}`)
      return {
        id, title: '', titleLocked: false, agent: 'codex', workspacePath: '/project', projectPaths: [],
        managedWorkspace: false, sessionId: null, createdAt: 0, updatedAt: 0, archivedAt: archived ? 1 : null
      }
    },
    'files.read': () => {
      calls.push('files.read')
      throw new Rejection('unexpected')
    }
  }
  const missing = () => {
    throw new Rejection('not-in-test')
  }
  // Tests only: every other method refuses.
  return Object.fromEntries((Object.keys(rpcSchemas) as RpcMethod[]).map((method) => [method, implemented[method] ?? missing])) as RpcHandlers
}

async function freePort(): Promise<number> {
  const server = createServer()
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => resolve())
  })
  const address = server.address()
  const value = typeof address === 'object' && address ? address.port : 0
  await new Promise<void>((resolve) => server.close(() => resolve()))
  return value
}

// The gateway in this process, on a free loopback port unless the test asks for the real one.
function inProcess(onPort: (port: number) => void, honorConfiguredPort: () => boolean = () => false): GatewayLauncher {
  return (onMessage, onExit) => {
    let gateway: Gateway | null = null
    return {
      send: (message) => {
        if (message.type === 'start') {
          const { config } = message
          gateway = new Gateway({
            port: honorConfiguredPort() ? config.port : 0, host: '127.0.0.1', coreUrl: config.coreUrl, computerName: config.computerName,
            staticKey: keyPairFromPrivate(base64Url.decode(config.privateKey)),
            onPairing: (pairing) => onMessage({ type: 'paired', ...pairing }),
            onPairingClosed: (pairingId) => onMessage({ type: 'pairingClosed', pairingId }),
            onBridge: (state) => onMessage({ type: 'bridge', ...state })
          })
          void gateway.start().then((port) => {
            onPort(port)
            onMessage({ type: 'listening', port })
          })
        } else if (message.type === 'devices') gateway?.setDevices(message.devices)
        else if (message.type === 'hosts') gateway?.setHosts(message.hosts)
        else if (message.type === 'pairing') gateway?.setPairing(message.pairing)
        else if (message.type === 'answer') gateway?.answerPairing(message.pairingId, message.answer)
        else if (message.type === 'bridge') gateway?.setBridge(message.bridge)
        else if (message.type === 'stop') void gateway?.stop(message.reason, message.port).then(onExit)
        else gateway?.revoke(message.deviceId)
      },
      stop: (reason, port) => void gateway?.stop(reason, port).then(onExit)
    }
  }
}

describe('the phone link', () => {
  let dir: string
  let tasks: TaskStore
  let store: MobileStore
  let server: RpcServer
  let mobile: MobileService
  let port = 0
  let honorConfiguredPort = false
  let statuses: MobileStatus[]
  let calls: string[]
  const open: MobileConnection[] = []

  beforeEach(async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'antumi-mobile-'))
    tasks = new TaskStore(path.join(dir, 'antumi.db'))
    store = new MobileStore(path.join(dir, 'antumi.db'))
    statuses = []
    calls = []
    honorConfiguredPort = false
    const token = 'test-token'
    server = await startRpcServer({ port: 0, token, handlers: handlers(() => mobile, calls) })
    mobile = new MobileService(store, {
      dir: path.join(dir, 'mobile'),
      connections: () => server.connections,
      changed: (status) => statuses.push(status),
      launch: inProcess((value) => (port = value), () => honorConfiguredPort),
      computerName: 'Studio',
      addresses: async () => ['127.0.0.1']
    })
    await mobile.start(coreUrl({ port: server.port, token }))
    await mobile.setEnabled(true)
    await until(() => (mobile.status().state === 'running' ? true : undefined))
  })

  afterEach(async () => {
    open.splice(0).forEach((connection) => connection.close())
    mobile.stop()
    await server.close()
    // Each connection records when its phone was last seen as it closes.
    await until(() => (server.connections.size === 0 ? true : undefined))
    await new Promise((resolve) => setTimeout(resolve, 20))
    store.close()
    tasks.close()
    rmSync(dir, { recursive: true, force: true })
  })

  const url = () => [`ws://127.0.0.1:${port}/`]

  async function pair(phone: NoiseKeyPair, access: 'view' | 'operate' | null = 'view', urlsOf: (code: MobilePairingCode) => string[] = url) {
    const pairing = await mobile.beginPairing()
    const code = decodePairingCode(pairing.uri)!
    let shown = ''
    const connecting = connectMobile({
      urls: urlsOf(code), mode: 'pair', staticKey: phone, computerKey: base64Url.decode(code.key),
      pairing: { id: code.pairing, psk: base64Url.decode(code.psk) }, hello: { name: 'Pixel', platform: 'android', app: 'test' },
      onPairingCode: (value) => (shown = value)
    })
    const request = await until(() => mobile.status().pairing?.request ?? undefined)
    // The code both screens show is the same.
    expect(request).toMatchObject({ name: 'Pixel', platform: 'android', code: shown })
    mobile.confirmPairing(pairing.id, access)
    const connection = await connecting
    open.push(connection)
    return { connection, computerKey: base64Url.decode(code.key) }
  }

  it('pairs a phone after the user confirms, keeping the computer key private on disk', async () => {
    const { connection } = await pair(generateKeyPair())
    expect(connection.welcome).toMatchObject({ type: 'welcome', access: 'view', computer: 'Studio', serverVersion: 'test' })
    expect(mobile.status().devices).toMatchObject([{ name: 'Pixel', platform: 'android', access: 'view', online: true }])
    expect(mobile.status().pairing).toBeNull()
    if (process.platform !== 'win32') expect(statSync(path.join(dir, 'mobile', 'key.json')).mode & 0o777).toBe(0o600)
  })

  it('holds a phone to its access, before any handler runs, and sends it only its notifications', async () => {
    const phone = generateKeyPair()
    const { connection, computerKey } = await pair(phone)
    expect(await connection.call('conversations.list', {})).toEqual([])
    await expect(connection.call('conversations.interrupt', { id: '00000000-0000-4000-8000-000000000000' })).rejects.toMatchObject({ reason: 'mobile-not-allowed' })
    await expect(connection.call('conversations.delete', { id: '00000000-0000-4000-8000-000000000000' })).rejects.toMatchObject({ reason: 'mobile-not-allowed' })
    await expect(connection.call('conversations.setArchived', { id: '00000000-0000-4000-8000-000000000000', archived: true })).rejects.toMatchObject({ reason: 'mobile-not-allowed' })
    await expect(connection.call('files.read', { roots: ['/'], path: '/etc/hosts' })).rejects.toBeInstanceOf(RpcError)
    expect(calls).toEqual([])

    const seen: string[] = []
    connection.on('conversations.deleted', ({ id }) => seen.push(`deleted ${id}`))
    connection.on('git.changed', () => seen.push('git'))
    connection.on('tasks.reviewReady', ({ id, taskId }) => seen.push(`review ${id} ${taskId}`))
    server.broadcast('git.changed', {})
    server.broadcast('conversations.deleted', { id: '11111111-1111-4111-8111-111111111111' })
    const delivery = { id: '21d98f36-e912-44ca-b990-bbac0f48895b', taskId: '7504e048-33ca-4672-8c77-75ad298eec6c' }
    server.broadcast('tasks.reviewReady', delivery)
    await until(() => (seen.length >= 2 ? true : undefined))
    expect(seen).toEqual(['deleted 11111111-1111-4111-8111-111111111111', `review ${delivery.id} ${delivery.taskId}`])
    await expect(connection.call('tasks.move', { id: delivery.taskId, status: 'done' })).rejects.toMatchObject({ reason: 'mobile-not-allowed' })

    mobile.setAccess(connection.welcome.deviceId, 'operate')
    expect(await connection.closed).toBe('replaced')
    const operate = await connectMobile({ urls: url(), mode: 'connect', staticKey: phone, computerKey, hello: { name: 'Pixel', platform: 'android', app: 'test' } })
    open.push(operate)
    expect(operate.welcome.access).toBe('operate')
    expect(await operate.call('conversations.interrupt', { id: '00000000-0000-4000-8000-000000000000' })).toEqual({ ok: true })
    expect(calls).toEqual(['interrupt 00000000-0000-4000-8000-000000000000'])
    expect(await operate.call('conversations.setArchived', { id: '00000000-0000-4000-8000-000000000000', archived: true })).toMatchObject({ archivedAt: 1 })
    expect(await operate.call('conversations.delete', { id: '00000000-0000-4000-8000-000000000000' })).toEqual({ ok: true })
    expect(calls.slice(1)).toEqual(['archive 00000000-0000-4000-8000-000000000000', 'delete 00000000-0000-4000-8000-000000000000'])
    mobile.setAccess(operate.welcome.deviceId, 'view')
    expect(await operate.closed).toBe('replaced')
    const view = await connectMobile({ urls: url(), mode: 'connect', staticKey: phone, computerKey, hello: { name: 'Pixel', platform: 'android', app: 'test' } })
    open.push(view)
    expect(view.welcome.access).toBe('view')
    await expect(view.call('conversations.delete', { id: '00000000-0000-4000-8000-000000000000' })).rejects.toMatchObject({ reason: 'mobile-not-allowed' })
    expect(calls).toHaveLength(3)
  })

  it('does not wait out an address that never answers before trying the next', async () => {
    // Accepts the connection and never answers it, like a home address tried from outside.
    const silent = createServer(() => {})
    await new Promise<void>((resolve) => silent.listen(0, '127.0.0.1', resolve))
    const address = silent.address()
    const silentPort = typeof address === 'object' && address ? address.port : 0
    try {
      const phone = generateKeyPair()
      const { connection, computerKey } = await pair(phone)
      connection.close()
      const startedAt = Date.now()
      const again = await connectMobile({ urls: [`ws://127.0.0.1:${silentPort}/`, ...url()], mode: 'connect', staticKey: phone, computerKey, hello: { name: 'Pixel', platform: 'android', app: 'test' } })
      open.push(again)
      expect(again.url).toBe(url()[0])
      expect(Date.now() - startedAt).toBeLessThan(2_000)
      await expect(connectMobile({ urls: [`ws://127.0.0.1:${silentPort}/`], mode: 'connect', staticKey: phone, computerKey, hello: { name: 'Pixel', platform: 'android', app: 'test' }, connectTimeoutMs: 300 }))
        .rejects.toMatchObject({ reason: 'unreachable' })
    } finally {
      silent.close()
    }
  })

  it('pairs and serves a phone through a bridge alone, and tells it where the bridge is', async () => {
    const bridge = new BridgeServer({ port: 0, host: '127.0.0.1' })
    const bridgePort = await bridge.start()
    try {
      await mobile.setBridge(`127.0.0.1:${bridgePort}`)
      await until(() => (mobile.status().bridge?.state === 'connected' ? true : undefined))
      const { connection } = await pair(generateKeyPair(), 'operate', (code) => code.bridges ?? [])
      expect(connection.url).toContain(`ws://127.0.0.1:${bridgePort}/v1/phone/`)
      expect(connection.welcome.bridges).toEqual([connection.url])
      expect(await connection.call('conversations.interrupt', { id: '00000000-0000-4000-8000-000000000000' })).toEqual({ ok: true })
      expect(await connection.call('projects.recent', {})).toEqual(BIG)
    } finally {
      await bridge.stop()
    }
  })

  it('carries a frame far over one Noise message both ways', async () => {
    const { connection } = await pair(generateKeyPair())
    expect(await connection.call('projects.recent', {})).toEqual(BIG)
  })

  it('reconnects a paired phone, and refuses an unknown key or a computer with another key', async () => {
    const phone = generateKeyPair()
    const { connection, computerKey } = await pair(phone)
    connection.close()
    const again = await connectMobile({ urls: url(), mode: 'connect', staticKey: phone, computerKey, hello: { name: 'Pixel', platform: 'android', app: 'test' } })
    open.push(again)
    expect(again.welcome.deviceId).toBe(connection.welcome.deviceId)
    await expect(connectMobile({ urls: url(), mode: 'connect', staticKey: generateKeyPair(), computerKey, hello: { name: 'X', platform: 'android', app: '' } }))
      .rejects.toMatchObject({ reason: 'rejected' })
    await expect(connectMobile({ urls: url(), mode: 'connect', staticKey: phone, computerKey: generateKeyPair().publicKey, hello: { name: 'X', platform: 'android', app: '' } }))
      .rejects.toMatchObject({ reason: 'wrong-computer' })
  })

  it('tries the next address when one is another computer', async () => {
    const phone = generateKeyPair()
    const { connection, computerKey } = await pair(phone)
    connection.close()
    const other = new Gateway({
      port: 0, host: '127.0.0.1', staticKey: generateKeyPair(), computerName: 'Other',
      coreUrl: 'ws://127.0.0.1:1/?token=none', onPairing: () => {}
    })
    const otherPort = await other.start()
    try {
      const again = await connectMobile({
        urls: [`ws://127.0.0.1:${otherPort}/`, ...url()], mode: 'connect', staticKey: phone, computerKey,
        hello: { name: 'Pixel', platform: 'android', app: 'test' }
      })
      open.push(again)
      expect(again.url).toBe(url()[0])
    } finally {
      await other.stop()
    }
  })

  it('keeps the code for the right phone when another tries a wrong secret, and spends it once used', async () => {
    const pairing = await mobile.beginPairing()
    const code = decodePairingCode(pairing.uri)!
    const options = (psk: Uint8Array) => ({
      urls: url(), mode: 'pair' as const, staticKey: generateKeyPair(), computerKey: base64Url.decode(code.key),
      pairing: { id: code.pairing, psk }, hello: { name: 'Pixel', platform: 'android' as const, app: '' }
    })
    await expect(connectMobile(options(new Uint8Array(32).fill(1)))).rejects.toBeInstanceOf(MobileConnectError)
    const right = connectMobile(options(base64Url.decode(code.psk)))
    await until(() => mobile.status().pairing?.request ?? undefined)
    await expect(connectMobile(options(base64Url.decode(code.psk)))).rejects.toBeInstanceOf(MobileConnectError)
    mobile.confirmPairing(pairing.id, 'operate')
    open.push(await right)
  })

  it('tells a phone it was refused, and closes a revoked one', async () => {
    await expect(pair(generateKeyPair(), null)).rejects.toMatchObject({ reason: 'rejected' })
    expect(mobile.status().devices).toEqual([])
    const { connection } = await pair(generateKeyPair())
    mobile.revoke(connection.welcome.deviceId)
    expect(await connection.closed).toBe('revoked')
    expect(mobile.status().devices).toEqual([])
  })

  it('tells a phone phone access is off, and only then, when the user turns it off', async () => {
    const { connection } = await pair(generateKeyPair())
    const closed = connection.closed
    await mobile.setEnabled(false)
    expect(await closed).toBe('disabled')
    expect(connection.movedTo).toBeNull()
    expect(mobile.status()).toMatchObject({ enabled: false, state: 'off' })
    await until(() => (server.connections.size === 0 ? true : undefined))
  })

  it('closes phones as a restart, not as phone access off, when the service stops', async () => {
    const { connection } = await pair(generateKeyPair())
    const closed = connection.closed
    mobile.stop()
    expect(await closed).toBe('shutdown')
    expect(connection.movedTo).toBeNull()
  })

  it('closes a phone as a restart when its core loopback link goes away', async () => {
    const { connection } = await pair(generateKeyPair())
    const closed = connection.closed
    await server.close()
    expect(await closed).toBe('shutdown')
    expect(connection.movedTo).toBeNull()
  })

  it('tells a connected phone the new port when the computer moves, so it reconnects there', async () => {
    const phone = generateKeyPair()
    const { connection, computerKey } = await pair(phone)
    expect(connection.welcome.port).toBe(port)
    const nextPort = await freePort()
    honorConfiguredPort = true
    const closed = connection.closed
    await mobile.setPort(nextPort)
    expect(await closed).toBe('shutdown')
    expect(connection.movedTo).toBe(nextPort)
    await until(() => (port === nextPort && mobile.status().state === 'running' ? true : undefined))

    const again = await connectMobile({ urls: [`ws://127.0.0.1:${nextPort}/`], mode: 'connect', staticKey: phone, computerKey, hello: { name: 'Pixel', platform: 'android', app: 'test' } })
    open.push(again)
    expect(again.welcome.port).toBe(nextPort)
    await until(() => (mobile.status().devices[0]?.online ? true : undefined))
  })

  it('drops the confirmation and pairs nothing when the phone leaves before the user answers', async () => {
    const pairing = await mobile.beginPairing()
    const code = decodePairingCode(pairing.uri)!
    const abort = new AbortController()
    const connecting = connectMobile({
      urls: url(), mode: 'pair', staticKey: generateKeyPair(), computerKey: base64Url.decode(code.key),
      pairing: { id: code.pairing, psk: base64Url.decode(code.psk) }, hello: { name: 'Pixel', platform: 'android', app: 'test' },
      signal: abort.signal
    })
    const request = await until(() => mobile.status().pairing?.request ?? undefined)
    expect(request).toMatchObject({ name: 'Pixel', platform: 'android' })

    // The phone drops away before the user answers on the computer.
    abort.abort()
    await expect(connecting).rejects.toMatchObject({ reason: 'unreachable' })
    await until(() => (mobile.status().pairing === null ? true : undefined))
    expect(mobile.status().devices).toEqual([])
    // The user's click arrives after the confirmation is gone: nothing is paired.
    expect(() => mobile.confirmPairing(pairing.id, 'view')).toThrow(expect.objectContaining({ reason: 'mobile-pairing-gone' }))
    expect(mobile.status().devices).toEqual([])

    // A new code opens and pairs normally.
    const next = await mobile.beginPairing()
    const nextCode = decodePairingCode(next.uri)!
    let shown = ''
    const again = connectMobile({
      urls: url(), mode: 'pair', staticKey: generateKeyPair(), computerKey: base64Url.decode(nextCode.key),
      pairing: { id: nextCode.pairing, psk: base64Url.decode(nextCode.psk) }, hello: { name: 'Pixel', platform: 'android', app: 'test' },
      onPairingCode: (value) => (shown = value)
    })
    const nextRequest = await until(() => mobile.status().pairing?.request ?? undefined)
    expect(nextRequest).toMatchObject({ name: 'Pixel', code: shown })
    mobile.confirmPairing(next.id, 'view')
    const connection = await again
    open.push(connection)
    expect(connection.welcome.access).toBe('view')
    expect(mobile.status().devices).toHaveLength(1)
  })
})

describe('isPrivateAddress', () => {
  it('lets through private, CGNAT, link-local and ULA addresses, and nothing public', () => {
    for (const address of ['10.1.2.3', '172.20.0.1', '192.168.1.5', '100.101.102.103', '127.0.0.1', '::ffff:192.168.1.5', '::1', 'fd7a:115c:a1e0::1', 'fe80::1%en0']) {
      expect(isPrivateAddress(address)).toBe(true)
    }
    for (const address of ['8.8.8.8', '172.32.0.1', '100.128.0.1', '::ffff:8.8.8.8', '2001:4860:4860::8888', undefined]) {
      expect(isPrivateAddress(address)).toBe(false)
    }
  })
})
