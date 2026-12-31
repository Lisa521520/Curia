// Modified for Curia; see MODIFICATIONS.md.
import { WebSocket, WebSocketServer } from 'ws'
import { afterEach, describe, expect, it } from 'vitest'
import { MOBILE_PROTOCOL_VERSION, base64Url, mobilePrologue, type MobileOpening } from '@antumi/protocol'
import { MobileLink, NoiseHandshake, generateKeyPair, mobileDeviceId, type NoiseKeyPair } from '@antumi/protocol/mobile'
import { Gateway, type GatewayOptions } from './gateway'
import { until } from './fake-connection'

// A phone on the encrypted link, speaking JSON-RPC frames raw so the test can send what a broken or
// hostile peer would, without the app's own validation in the way.
type Incoming = string | Uint8Array

function rawPhone(socket: WebSocket, incoming: Incoming[]) {
  const waiters: ((message: Incoming) => void)[] = []
  socket.on('message', (data, isBinary) => {
    const bytes = Buffer.isBuffer(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : new Uint8Array(Buffer.from(data as ArrayBuffer))
    const message: Incoming = isBinary ? bytes : new TextDecoder().decode(bytes)
    const waiter = waiters.shift()
    if (waiter) waiter(message)
    else incoming.push(message)
  })
  return async (): Promise<Incoming> => {
    const ready = incoming.shift()
    if (ready !== undefined) return ready
    return new Promise<Incoming>((resolve) => waiters.push(resolve))
  }
}

const cleanups: (() => Promise<void> | void)[] = []
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup()
})

async function setup(hooks: { onPairing?: GatewayOptions['onPairing']; onPairingClosed?: GatewayOptions['onPairingClosed'] } = {}) {
  const received: string[] = []
  const core = new WebSocketServer({ host: '127.0.0.1', port: 0 })
  await new Promise<void>((resolve, reject) => {
    core.once('listening', () => resolve())
    core.once('error', reject)
  })
  const coreAddress = core.address()
  const corePort = typeof coreAddress === 'object' && coreAddress ? coreAddress.port : 0
  core.on('connection', (socket) => {
    socket.on('message', (data) => {
      const text = data.toString()
      received.push(text)
      let frame: { id?: unknown; method?: unknown }
      try {
        frame = JSON.parse(text) as { id?: unknown; method?: unknown }
      } catch {
        return
      }
      if (frame.method === 'system.hello') {
        socket.send(JSON.stringify({ jsonrpc: '2.0', id: frame.id, result: { serverVersion: 'test', features: ['mobile'] } }))
      }
    })
  })
  cleanups.push(async () => {
    for (const client of core.clients) client.terminate()
    await new Promise<void>((resolve) => core.close(() => resolve()))
  })
  const phone = generateKeyPair()
  const gateway = new Gateway({
    port: 0, host: '127.0.0.1', staticKey: generateKeyPair(), computerName: 'Studio',
    coreUrl: `ws://127.0.0.1:${corePort}/?token=test`,
    onPairing: hooks.onPairing ?? (() => {}),
    ...(hooks.onPairingClosed ? { onPairingClosed: hooks.onPairingClosed } : {})
  })
  const deviceId = mobileDeviceId(phone.publicKey)
  gateway.setDevices([{ id: deviceId, publicKey: base64Url.encode(phone.publicKey), access: 'operate' }])
  const port = await gateway.start()
  cleanups.push(() => gateway.stop())

  const open = async (mode: 'connect' | 'pair', pairing?: { id: string; psk: string }) => {
    const incoming: Incoming[] = []
    const socket = new WebSocket(`ws://127.0.0.1:${port}/`)
    const next = rawPhone(socket, incoming)
    cleanups.push(() => socket.terminate())
    await new Promise<void>((resolve, reject) => {
      socket.once('open', () => resolve())
      socket.once('error', reject)
    })
    const closed = new Promise<number>((resolve) => socket.once('close', (code) => resolve(code)))
    const opening: MobileOpening = { antumi: 'mobile', v: MOBILE_PROTOCOL_VERSION, mode, ...(pairing ? { pairing: pairing.id } : {}) }
    socket.send(JSON.stringify(opening))
    const handshake = new NoiseHandshake({
      pattern: pairing ? 'XXpsk3' : 'XX', initiator: true, prologue: mobilePrologue(opening), staticKey: phone,
      ...(pairing ? { psk: base64Url.decode(pairing.psk) } : {})
    })
    socket.send(handshake.writeMessage())
    handshake.readMessage((await next()) as Uint8Array)
    socket.send(handshake.writeMessage(new TextEncoder().encode(JSON.stringify({ name: 'Pixel', platform: 'android', app: 'test' }))))
    const link = new MobileLink({ send: (data) => socket.send(new Uint8Array(data)), close: () => socket.close() }, handshake.split())
    const receive = async (): Promise<string> => {
      for (;;) {
        const message = await next()
        if (typeof message === 'string') throw new Error('expected an encrypted link frame')
        const text = link.receive(message)
        if (text !== null) return text
      }
    }
    return { socket, link, receive, closed }
  }
  const connect = async () => {
    const opened = await open('connect')
    const welcome = JSON.parse(await opened.receive()) as { mobile?: { type?: string; deviceId?: string } }
    return { ...opened, welcome }
  }
  // A phone scanning a pairing code: the gateway first sends the code to match on both screens.
  const pair = async (pairing: { id: string; psk: string }) => {
    const opened = await open('pair', pairing)
    const control = JSON.parse(await opened.receive()) as { mobile?: { type?: string; state?: string; code?: string; deviceId?: string } }
    return { ...opened, control }
  }
  return { received, connect, pair, deviceId, gateway }
}

describe('the gateway’s phone frames', () => {
  it.each(['null', 'true', '[]', '{', '{"jsonrpc":"2.0","id":{},"method":"x"}'])('closes only the offending session for %s and stays up for the next phone', async (text) => {
    const { received, connect, deviceId } = await setup()
    const first = await connect()
    expect(first.welcome.mobile).toMatchObject({ type: 'welcome', deviceId })
    first.link.send(text)
    const code = await Promise.race([first.closed, new Promise<never>((_, reject) => setTimeout(() => reject(new Error('gateway did not close the session')), 2_000))])
    expect(code).toBeGreaterThanOrEqual(1000)

    // The gateway process (this one) saw no uncaught error, and a new phone still gets through.
    const second = await connect()
    expect(second.welcome.mobile).toMatchObject({ type: 'welcome', deviceId })
    second.link.send(JSON.stringify({ jsonrpc: '2.0', id: 41, method: 'conversations.list', params: {} }))
    const request = await new Promise<string>((resolve, reject) => {
      const deadline = Date.now() + 2_000
      const poll = () => {
        const found = received.find((frame) => frame.includes('"method":"conversations.list"'))
        if (found) resolve(found)
        else if (Date.now() > deadline) reject(new Error(`no forwarded request; saw ${JSON.stringify(received)}`))
        else setTimeout(poll, 10)
      }
      poll()
    })
    expect(JSON.parse(request)).toEqual({ jsonrpc: '2.0', id: 41, method: 'conversations.list', params: {} })
    expect(received.filter((frame) => frame.includes('"method":"conversations.list"'))).toHaveLength(1)
  })
})

describe('the gateway’s pairing', () => {
  const current = () => ({ id: 'pairing-1', psk: base64Url.encode(new Uint8Array(32).fill(7)), expiresAt: Date.now() + 60_000 })

  it('reports the pairing closed once when the phone leaves before the user answers', async () => {
    const closed: string[] = []
    const { pair, gateway } = await setup({ onPairingClosed: (pairingId) => closed.push(pairingId) })
    const pairing = current()
    gateway.setPairing(pairing)
    const phone = await pair(pairing)
    expect(phone.control.mobile).toMatchObject({ type: 'pairing', state: 'confirming' })

    // The phone drops away while the confirmation is still on the computer.
    phone.socket.terminate()
    await until(() => (closed.length > 0 ? true : undefined))
    expect(closed).toEqual([pairing.id])
    // A late answer for the departed phone resolves nothing and reports nothing more.
    gateway.answerPairing(pairing.id, { rejected: 'cancelled' })
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(closed).toEqual([pairing.id])
  })

  it('does not report a pairing closed after it was answered, or when a paired phone leaves', async () => {
    const closed: string[] = []
    const { pair, connect, gateway, deviceId } = await setup({ onPairingClosed: (pairingId) => closed.push(pairingId) })
    const pairing = current()
    gateway.setPairing(pairing)
    const phone = await pair(pairing)
    expect(phone.control.mobile).toMatchObject({ type: 'pairing', state: 'confirming' })
    gateway.answerPairing(pairing.id, { deviceId, access: 'view' })
    const welcome = JSON.parse(await phone.receive()) as { mobile?: { type?: string; deviceId?: string } }
    expect(welcome.mobile).toMatchObject({ type: 'welcome', deviceId })
    phone.socket.close()
    await phone.closed
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(closed).toEqual([])

    // A refusal closes the phone's socket too, and is still not the phone leaving on its own.
    const refused = { ...current(), id: 'pairing-2' }
    gateway.setPairing(refused)
    const refusedPhone = await pair(refused)
    expect(refusedPhone.control.mobile).toMatchObject({ type: 'pairing', state: 'confirming' })
    gateway.answerPairing(refused.id, { rejected: 'refused' })
    await refusedPhone.closed
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(closed).toEqual([])

    // A phone that was already paired and simply disconnects is not a pairing.
    const known = await connect()
    expect(known.welcome.mobile).toMatchObject({ type: 'welcome', deviceId })
    known.socket.close()
    await known.closed
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(closed).toEqual([])
  })
})
