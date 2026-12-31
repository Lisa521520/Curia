// Modified for Curia; see MODIFICATIONS.md.
import { execFile, fork, type ChildProcess } from 'node:child_process'
import { randomBytes, randomUUID } from 'node:crypto'
import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir, hostname, networkInterfaces, release } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  MOBILE_PROTOCOL_VERSION,
  base64Url,
  encodeChatLink,
  conversationAlert,
  conversationWaiting,
  waitingCount,
  encodePairingCode,
  type Conversation,
  type ConversationAlert,
  type MobileAccess,
  type MobileGatewayState,
  type MobilePairing,
  type MobilePlatform,
  type MobilePushPayload,
  type MobilePushSubscription,
  type MobileRelaySetup,
  type MobileWebPushSubscription,
  type MobileFailurePush,
  type WorkFailureNotice,
  type TaskReviewNotice,
  type MobileTaskReviewPush,
  type MobileStatus
} from '@antumi/protocol'
import { generateKeyPair, keyPairFromPrivate, mobileDeviceId, type NoiseKeyPair } from '@antumi/protocol/mobile'
import { GatewayToCore, type CoreToGateway } from './gateway-ipc'
import { isPrivateAddress } from './gateway'
import { bridgeInstallScript, readBridgeBundle } from './bridge-install'
import { MobileBridgeSettings } from './mobile-bridge'
import { MobileRelay, type RelayDeps } from './mobile-relay'
import type { MobileSettings, MobileStore } from './mobile-store'
import { Rejection } from './rejection'
import { encryptWebPush, generateVapidKey, vapidAuthorization, vapidKeyFromJwk, type VapidKey } from './web-push'
import { harmonyNotifyId, type HarmonyNotice, type HarmonyPushSender } from './harmony-push'
import { redact, withoutMachinePaths } from './channel-output'
import { noticeExcerpt } from './notice-excerpt'
import type { Connection } from './rpc-server'

// The phone link's control side (docs/MOBILE.md): settings, the computer's key, pairing, paired
// devices, and the gateway child that owns the port. Core decides who may do what; the gateway
// only carries phones' requests to it.

const PAIRING_MS = 5 * 60_000
const CONFIRM_MS = 2 * 60_000
const RESTART_DELAYS_MS = [1_000, 5_000, 30_000, 60_000]
const PUSH_GAP_MS = 30_000

// 'disabled' is the user turning phone access off; 'shutdown' is the computer going away for a
// moment. `port` names where a moving gateway will listen when it is back.
export type GatewayStopReason = 'shutdown' | 'disabled'
export type GatewayLink = { send(message: CoreToGateway): void; stop(reason?: GatewayStopReason, port?: number): void }
export type GatewayLauncher = (onMessage: (message: GatewayToCore) => void, onExit: () => void) => GatewayLink

// From source, through the workspace's tsx, as mcp-command does; packaged, the gateway.mjs bundled
// beside core.mjs, on the same binary as plain Node.
export const forkGateway: GatewayLauncher = (onMessage, onExit) => {
  const fromSource = import.meta.url.endsWith('.ts')
  const script = fileURLToPath(new URL(fromSource ? './gateway-main.ts' : './gateway.mjs', import.meta.url))
  const execArgv = fromSource ? ['--import', new URL('../node_modules/tsx/dist/loader.mjs', import.meta.url).href] : []
  const child: ChildProcess = fork(script, [], {
    execArgv,
    stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
    env: { ...process.env, ...(process.versions.electron ? { ELECTRON_RUN_AS_NODE: '1' } : {}) }
  })
  child.on('message', (raw) => {
    const message = GatewayToCore.safeParse(raw)
    if (message.success) onMessage(message.data)
  })
  child.once('exit', onExit)
  return {
    send: (message) => {
      if (child.connected) child.send(message)
    },
    stop: (reason = 'shutdown', port) => {
      // A reason or a new port only the gateway can tell phones, so it closes them and goes itself.
      // SIGTERM cannot carry either, and is the fallback if the child does not leave on its own.
      if (child.connected && (reason === 'disabled' || port !== undefined)) {
        try {
          child.send({ type: 'stop', reason, ...(port !== undefined ? { port } : {}) })
        } catch {
          child.kill('SIGTERM')
          return
        }
        const forced = setTimeout(() => child.kill('SIGTERM'), 500)
        forced.unref()
        child.once('exit', () => clearTimeout(forced))
        return
      }
      child.kill('SIGTERM')
    }
  }
}

type OpenPairing = {
  id: string
  psk: string
  expiresAt: number
  uri: string
  request: { name: string; platform: MobilePlatform; code: string; publicKey: string } | null
  timer: NodeJS.Timeout
}

export type MobileServiceOptions = {
  // Where the computer's key lives (<home>/mobile).
  dir: string
  connections: () => Iterable<Connection>
  changed: (status: MobileStatus) => void
  launch?: GatewayLauncher
  now?: () => number
  computerName?: string
  // Interfaces' private addresses, and Tailscale's name for this computer if it has one.
  addresses?: () => Promise<string[]>
  // click: what tapping the push opens on the phone, when phone access has a key.
  post?: (url: string, body: string, click: string | null) => Promise<void>
  // An encrypted push to a phone's own endpoint; the push service's HTTP status.
  webPush?: (endpoint: string, headers: Record<string, string>, body: Uint8Array) => Promise<number>
  // Pushes to HarmonyOS phones through Huawei, when the user gave core a service account for it.
  harmonyPush?: HarmonyPushSender | null
  // What the agent said last in a turn that ended, for the HarmonyOS notice; empty when nothing.
  turnReply?: (conversationId: string, turn: { stageId: string; id: string }) => string
  relay?: Partial<RelayDeps>
}

export class MobileService {
  private settings: MobileSettings
  private state: MobileGatewayState = 'off'
  private error: string | null = null
  private link: GatewayLink | null = null
  // Every gateway forked, so stop/shutdown ends them all, not only the last one assigned.
  private readonly links = new Set<GatewayLink>()
  // Launches run one after another; a stop or shutdown bumps the generation to cancel one mid-key-load.
  private launching: Promise<void> = Promise.resolve()
  private generation = 0
  // Each launched gateway gets a token; messages and exits from any other are ignored.
  private gatewaySeq = 0
  private stopping = false
  private attempts = 0
  private restartTimer: NodeJS.Timeout | null = null
  private key: NoiseKeyPair | null = null
  private vapid: VapidKey | null = null
  private vapidLoading: Promise<VapidKey> | null = null
  private pairing: OpenPairing | null = null
  private coreUrl: string | null = null
  private known: string[] = []
  private readonly now: () => number
  private readonly seen = new Map<string, Conversation>()
  private readonly pushed = new Map<string, number>()
  private readonly pushedNotices = new Set<string>()
  private readonly relay: MobileRelay
  private readonly bridge: MobileBridgeSettings

  constructor(private readonly store: MobileStore, private readonly options: MobileServiceOptions) {
    this.settings = store.settings()
    this.now = options.now ?? Date.now
    this.bridge = new MobileBridgeSettings(options.dir)
    this.relay = new MobileRelay({ dir: options.dir, changed: () => this.notify(), now: this.now, ...(options.relay ? { deps: options.relay } : {}) })
  }

  // Once core's own server is up: the gateway connects to it for each phone.
  async start(coreUrl: string): Promise<void> {
    this.coreUrl = coreUrl
    void this.refreshAddresses()
    if (this.settings.enabled) await this.launch()
  }

  stop(): void {
    this.stopping = true
    this.generation += 1
    if (this.restartTimer) clearTimeout(this.restartTimer)
    this.closePairing('shutdown')
    this.stopLinks()
    this.relay.stop()
  }

  // Every gateway this service forked goes, not only the last: a launch that raced must leave none.
  private stopLinks(reason: GatewayStopReason = 'shutdown', port?: number): void {
    // Old children may still deliver IPC that was queued before they were stopped.
    this.gatewaySeq += 1
    for (const link of this.links) link.stop(reason, port)
    this.links.clear()
    this.link = null
  }

  status(): MobileStatus {
    const online = new Set([...this.options.connections()].flatMap((connection) => (connection.mobile ? [connection.mobile.deviceId] : [])))
    const pairing: MobilePairing | null = this.pairing
      ? { id: this.pairing.id, uri: this.pairing.uri, expiresAt: this.pairing.expiresAt, request: this.pairing.request ? { name: this.pairing.request.name, platform: this.pairing.request.platform, code: this.pairing.request.code } : null }
      : null
    return {
      enabled: this.settings.enabled,
      port: this.settings.port,
      state: this.state,
      error: this.error,
      addresses: this.hosts(),
      pairing,
      devices: this.store.devices().map(({ publicKey: _key, ...device }) => ({ ...device, online: online.has(device.id), push: device.id in this.settings.subscriptions })),
      pushUrl: this.settings.pushUrl,
      extraHosts: this.settings.extraHosts,
      relay: this.relay.status(),
      bridge: this.bridge.status()
    }
  }

  async setEnabled(enabled: boolean): Promise<MobileStatus> {
    this.save({ ...this.settings, enabled })
    if (enabled) await this.launch()
    else this.shutdown('disabled')
    return this.notify()
  }

  async setPort(port: number): Promise<MobileStatus> {
    this.save({ ...this.settings, port })
    if (this.settings.enabled) {
      this.shutdown('shutdown', port)
      await this.launch()
    }
    return this.notify()
  }

  setPushUrl(url: string | null): MobileStatus {
    this.save({ ...this.settings, pushUrl: url })
    return this.notify()
  }

  setExtraHosts(hosts: readonly string[]): MobileStatus {
    this.save({ ...this.settings, extraHosts: [...new Set(hosts)] })
    this.link?.send({ type: 'hosts', hosts: this.hosts() })
    return this.notify()
  }

  async setRelay(server: string, port: number, bandwidth: number | null = null): Promise<MobileStatus> {
    await this.relay.configure(server, port, bandwidth)
    if (this.link) {
      this.relay.stop()
      // The gateway starts the tunnel again once it is listening.
      if (this.state === 'running') this.relay.start(this.settings.port)
    }
    this.link?.send({ type: 'hosts', hosts: this.hosts() })
    return this.notify()
  }

  async removeRelay(): Promise<MobileStatus> {
    await this.relay.remove()
    this.link?.send({ type: 'hosts', hosts: this.hosts() })
    return this.notify()
  }

  async setBridge(address: string): Promise<MobileStatus> {
    await this.bridge.configure(address)
    if (this.link) this.bridge.setState('connecting', null)
    this.link?.send({ type: 'bridge', bridge: this.bridge.gatewayConfig() })
    return this.notify()
  }

  async removeBridge(): Promise<MobileStatus> {
    await this.bridge.remove()
    this.link?.send({ type: 'bridge', bridge: null })
    return this.notify()
  }

  async bridgeInstallScript(): Promise<{ script: string }> {
    let bundle: Uint8Array
    try {
      bundle = await readBridgeBundle()
    } catch {
      throw new Rejection('mobile-bridge-unbuilt', 'the bridge is not bundled: run pnpm build')
    }
    return { script: bridgeInstallScript(bundle) }
  }

  relaySetup(): MobileRelaySetup {
    const setup = this.relay.setup()
    if (!setup) throw new Rejection('mobile-relay-unset', 'set up the relay first')
    return setup
  }

  async beginPairing(): Promise<MobilePairing> {
    if (this.state !== 'running' || !this.key) throw new Rejection('mobile-not-running', 'turn on phone access first')
    this.closePairing('replaced')
    await this.refreshAddresses()
    const id = randomUUID()
    const psk = base64Url.encode(randomBytes(32))
    const expiresAt = this.now() + PAIRING_MS
    const uri = encodePairingCode({
      v: MOBILE_PROTOCOL_VERSION, name: this.computerName(), key: base64Url.encode(this.key.publicKey),
      pairing: id, psk, port: this.settings.port, hosts: this.hosts(), bridges: this.bridge.phoneUrls()
    })
    const timer = setTimeout(() => this.closePairing('expired'), PAIRING_MS)
    timer.unref()
    this.pairing = { id, psk, expiresAt, uri, request: null, timer }
    this.link?.send({ type: 'pairing', pairing: { id, psk, expiresAt } })
    this.notify()
    return { id, uri, expiresAt, request: null }
  }

  cancelPairing(): MobileStatus {
    this.closePairing('cancelled')
    return this.notify()
  }

  confirmPairing(pairingId: string, access: MobileAccess | null): MobileStatus {
    const pairing = this.pairing
    if (!pairing || pairing.id !== pairingId || !pairing.request) throw new Rejection('mobile-pairing-gone', 'this pairing is no longer open')
    const { request } = pairing
    if (access) {
      const deviceId = mobileDeviceId(base64Url.decode(request.publicKey))
      this.store.add({ id: deviceId, name: request.name, platform: request.platform, publicKey: request.publicKey, access, pairedAt: this.now() })
      this.sendDevices()
      this.link?.send({ type: 'answer', pairingId, answer: { deviceId, access } })
      clearTimeout(pairing.timer)
      this.pairing = null
      this.link?.send({ type: 'pairing', pairing: null })
    } else {
      this.closePairing('refused')
    }
    return this.notify()
  }

  setAccess(deviceId: string, access: MobileAccess): MobileStatus {
    if (!this.store.setAccess(deviceId, access)) throw new Rejection('mobile-device-unknown', `no device ${deviceId}`)
    for (const connection of this.options.connections()) {
      if (connection.mobile?.deviceId === deviceId) connection.mobile.access = access
    }
    this.sendDevices()
    return this.notify()
  }

  revoke(deviceId: string): MobileStatus {
    if (!this.store.remove(deviceId)) throw new Rejection('mobile-device-unknown', `no device ${deviceId}`)
    this.dropSubscription(deviceId)
    this.link?.send({ type: 'revoke', deviceId })
    this.sendDevices()
    for (const connection of this.options.connections()) {
      if (connection.mobile?.deviceId === deviceId) connection.close?.()
    }
    return this.notify()
  }

  // Whether a HarmonyOS phone may hand in its Push Kit token (the mobile-push-harmony feature).
  pushesToHarmony(): boolean {
    return Boolean(this.options.harmonyPush)
  }

  // A phone's own pushes: the key its endpoint is registered with, then the endpoint itself.
  async pushKey(connection: Connection): Promise<{ key: string }> {
    if (!connection.mobile) throw new Rejection('mobile-only', 'only a phone registers for pushes')
    return { key: (await this.loadVapid()).publicKey }
  }

  setPush(connection: Connection, subscription: MobilePushSubscription | null): void {
    const deviceId = connection.mobile?.deviceId
    if (!deviceId) throw new Rejection('mobile-only', 'only a phone registers for pushes')
    if (subscription && 'harmony' in subscription && !this.options.harmonyPush) throw new Rejection('mobile-push-unsupported', 'this computer has no Huawei push account')
    if (subscription) this.save({ ...this.settings, subscriptions: { ...this.settings.subscriptions, [deviceId]: subscription } })
    else this.dropSubscription(deviceId)
    this.notify()
  }

  private dropSubscription(deviceId: string): void {
    if (!(deviceId in this.settings.subscriptions)) return
    const { [deviceId]: _gone, ...rest } = this.settings.subscriptions
    this.save({ ...this.settings, subscriptions: rest })
  }

  // system.hello from the gateway, for one phone: from here on core holds the connection to what
  // that device may do. A device revoked meanwhile is refused, and the gateway closes the link.
  authorize(connection: Connection, deviceId: string): void {
    // The authenticated gateway fixes a connection's device identity for its lifetime.
    if (connection.mobile) {
      if (connection.mobile.deviceId !== deviceId) throw new Rejection('mobile-not-allowed', 'device identity is fixed for this connection')
      return
    }
    if (!this.settings.enabled) throw new Rejection('mobile-not-running')
    const device = this.store.device(deviceId)
    if (!device) throw new Rejection('mobile-device-unknown', `no device ${deviceId}`)
    connection.mobile = { deviceId, access: device.access }
    this.store.seen(deviceId, this.now())
    connection.onClose(() => {
      this.store.seen(deviceId, this.now())
      this.notify()
    })
    this.notify()
  }

  // Every conversation change: a push for what the desktop would tell of, when a push address is
  // set. First call per conversation only records it; at start, those already waiting are told of.
  conversationChanged(conversation: Conversation, inSquad: (taskId: string) => boolean): void {
    const before = this.seen.get(conversation.id)
    this.seen.set(conversation.id, conversation)
    const alert = conversationAlert(before, conversation, inSquad)
    if (alert) this.push(conversation, alert)
  }

  seed(conversations: readonly Conversation[]): void {
    // All of them first: a HarmonyOS push counts every conversation waiting for the app's icon.
    for (const conversation of conversations) this.seen.set(conversation.id, conversation)
    for (const conversation of conversations) {
      if (conversationWaiting(conversation)) this.push(conversation, 'waiting')
    }
  }

  conversationDeleted(id: string): void {
    this.seen.delete(id)
  }

  pushWorkFailure(notice: WorkFailureNotice): void {
    if (!this.key || !this.rememberNotice(notice.id)) return
    const payload: MobileFailurePush = {
      v: 2, c: base64Url.encode(this.key.publicKey), id: notice.conversationId, eventId: notice.id,
      kind: notice.kind, reason: notice.reason
    }
    for (const [deviceId, subscription] of Object.entries(this.settings.subscriptions)) {
      if (!('endpoint' in subscription) || subscription.failurePayloadVersion !== payload.v || !this.store.device(deviceId)) continue
      void this.webPush(deviceId, subscription, payload)
    }
  }

  pushTaskReview(notice: TaskReviewNotice): void {
    if (!this.key || !this.rememberNotice(notice.id)) return
    const c = base64Url.encode(this.key.publicKey)
    for (const [deviceId, subscription] of Object.entries(this.settings.subscriptions)) {
      if (!('endpoint' in subscription) || subscription.taskReviewPairedAt === undefined || !this.store.device(deviceId)) continue
      void this.webPush(deviceId, subscription, { v: 3, c, id: notice.taskId, eventId: notice.id, pairedAt: subscription.taskReviewPairedAt })
    }
  }

  private rememberNotice(id: string): boolean {
    if (!this.settings.enabled || this.pushedNotices.has(id)) return false
    this.pushedNotices.add(id)
    if (this.pushedNotices.size > 500) this.pushedNotices.delete(this.pushedNotices.values().next().value!)
    return true
  }

  private push(conversation: Conversation, alert: ConversationAlert): void {
    if (!this.settings.enabled) return
    const url = this.settings.pushUrl
    const phones = Object.entries(this.settings.subscriptions)
    if (!url && !phones.length) return
    // Each crash transition is a separate process exit, even after a failed turn or recent exit.
    if (alert !== 'crashed') {
      const turn = alert === 'finished' || alert === 'finishedAsking' ? conversation.lastTurn : null
      const key = turn
        ? `${conversation.id}:turn:${turn.stageId}:${turn.id}`
        : `${conversation.id}:${alert}:${conversation.chat?.request?.requestId ?? ''}`
      const last = this.pushed.get(key)
      if (last !== undefined && (turn || this.now() - last < PUSH_GAP_MS)) return
      this.pushed.set(key, this.now())
      if (this.pushed.size > 500) this.pushed.delete(this.pushed.keys().next().value!)
    }
    // Only that something happened: an ntfy topic may be read by its server, so no titles or text.
    // The tap target names the conversation by its random ID alone.
    const click = this.key ? encodeChatLink({ computer: base64Url.encode(this.key.publicKey), conversation: conversation.id }) : null
    const body = alert === 'waiting' ? '有会话在等你确认或回答' : alert === 'crashed' ? '有会话的 Agent 意外退出了' : alert === 'finishedAsking' ? '有会话本轮结束，并留了一个问题' : '有会话本轮结束了'
    if (url) {
      const post = this.options.post ?? defaultPost
      void post(url, body, click).catch((error: unknown) => console.error('[antumi-core] phone push failed:', error instanceof Error ? error.message : error))
    }
    // A phone's own endpoint gets the title as well: only that phone can read it.
    if (this.key && phones.length) {
      const payload: MobilePushPayload = { v: 1, c: base64Url.encode(this.key.publicKey), id: conversation.id, alert, title: conversation.title.slice(0, 200) }
      const harmony: HarmonyNotice | null = this.options.harmonyPush && phones.some(([, subscription]) => 'harmony' in subscription)
        ? { title: payload.title || 'Antumi', body: this.harmonyBody(conversation, alert), open: click, replaces: harmonyNotifyId(conversation.id), badge: waitingCount(this.seen.values()) }
        : null
      for (const [deviceId, subscription] of phones) {
        if (!('harmony' in subscription)) void this.webPush(deviceId, subscription, payload)
        else if (harmony) void this.harmonyPush(deviceId, subscription.harmony, harmony)
      }
    }
  }

  // Huawei shows the notice itself, so it carries the words, in Chinese: what the agent said last,
  // or the question it asks, as a chat app's notice would. An approval's command stays on the
  // computer. Huawei's servers see the title and this text, as with any app's push through it.
  private harmonyBody(conversation: Conversation, alert: ConversationAlert): string {
    const request = conversation.chat?.request
    const question = () => (request?.kind === 'question' ? this.quoted(conversation, request.title) : '')
    switch (alert) {
      case 'crashed':
        return 'Agent 意外退出了'
      case 'waiting': {
        const asked = question()
        return asked ? `等你回答：${asked}` : '在等你确认或回答'
      }
      case 'finishedAsking': {
        const asked = question()
        return asked ? `留了一个问题：${asked}` : '本轮结束，留了一个问题'
      }
      case 'finished': {
        const turn = conversation.lastTurn
        const reply = turn ? this.options.turnReply?.(conversation.id, turn) : ''
        return (reply && this.quoted(conversation, reply)) || '本轮结束了'
      }
    }
  }

  // Without anything that looks like a secret, or where things are on this computer.
  private quoted(conversation: Conversation, text: string): string {
    const roots = conversation.projectPaths.map((root) => ({ root, name: path.basename(root) }))
    return noticeExcerpt(redact(withoutMachinePaths(text, homedir(), roots)).text)
  }

  private async harmonyPush(deviceId: string, token: string, notice: HarmonyNotice): Promise<void> {
    const send = this.options.harmonyPush
    if (!send || !this.settings.enabled) return
    try {
      const result = await send(token, notice)
      if (result === 'gone') {
        const current = this.settings.subscriptions[deviceId]
        if (current && 'harmony' in current && current.harmony === token) {
          this.dropSubscription(deviceId)
          this.notify()
        }
      }
    } catch (error) {
      console.error('[antumi-core] phone push failed:', error instanceof Error ? error.message : error)
    }
  }

  private async webPush(deviceId: string, subscription: MobileWebPushSubscription, payload: MobilePushPayload | MobileFailurePush | MobileTaskReviewPush): Promise<void> {
    try {
      const vapid = await this.loadVapid()
      // The service may have been turned off while the key was being prepared.
      if (!this.settings.enabled || !this.store.device(deviceId)) return
      const body = encryptWebPush(new TextEncoder().encode(JSON.stringify(payload)), subscription.p256dh, subscription.auth)
      const headers = { 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'high', Authorization: vapidAuthorization(subscription.endpoint, vapid, this.now()) }
      const status = await (this.options.webPush ?? defaultWebPush)(subscription.endpoint, headers, body)
      // Gone for good: the phone unregistered, or its distributor dropped the endpoint.
      if (status === 404 || status === 410) {
        const current = this.settings.subscriptions[deviceId]
        if (current && 'endpoint' in current && current.endpoint === subscription.endpoint) {
          this.dropSubscription(deviceId)
          this.notify()
        }
      } else if (status >= 400) {
        console.error(`[antumi-core] phone push failed: HTTP ${status}`)
      }
    } catch (error) {
      console.error('[antumi-core] phone push failed:', error instanceof Error ? error.message : error)
    }
  }

  private async loadVapid(): Promise<VapidKey> {
    if (this.vapid) return this.vapid
    // One load for every caller: two concurrent first pushes must agree on the key the phone
    // registered, not each make their own and let the later write win.
    this.vapidLoading ??= this.loadOrCreateVapid().finally(() => { this.vapidLoading = null })
    return this.vapidLoading
  }

  private async loadOrCreateVapid(): Promise<VapidKey> {
    await mkdir(this.options.dir, { recursive: true, mode: 0o700 })
    const file = path.join(this.options.dir, 'vapid.json')
    try {
      const key = vapidKeyFromJwk(JSON.parse(await readFile(file, 'utf8')))
      if (key) return (this.vapid = key)
    } catch {
      // None yet: made below. Phones registered with a lost key register again when they connect.
    }
    const jwk = generateVapidKey()
    await writeFile(file, JSON.stringify(jwk), { mode: 0o600 })
    await chmod(file, 0o600)
    const made = vapidKeyFromJwk(jwk)
    if (!made) throw new Error('could not make a VAPID key')
    this.vapid = made
    return made
  }

  private save(settings: MobileSettings): void {
    this.settings = settings
    this.store.saveSettings(settings)
  }

  private notify(): MobileStatus {
    const status = this.status()
    this.options.changed(status)
    return status
  }

  private computerName(): string {
    return this.options.computerName ?? hostname().replace(/\.local$/, '')
  }

  // What phones are told to try, at most 16: the interfaces' addresses, then the relay's and the
  // user's own, which keep their place however many the interfaces have.
  private hosts(): string[] {
    // A failed tunnel is not an address a phone can use; neither is one behind a failed gateway.
    const relayStatus = this.relay.status()
    const relay = this.state !== 'failed' && relayStatus !== null && relayStatus.state !== 'failed' ? this.relay.address() : null
    const added = [...new Set([...(relay ? [relay] : []), ...this.settings.extraHosts])]
    const own = this.known.filter((host) => !added.includes(host)).slice(0, Math.max(0, 16 - added.length))
    return [...own, ...added].slice(0, 16)
  }

  private async refreshAddresses(): Promise<void> {
    try {
      this.known = await (this.options.addresses ?? localAddresses)()
      this.link?.send({ type: 'hosts', hosts: this.hosts() })
    } catch {
      // Keep what was known.
    }
  }

  private async loadKey(): Promise<NoiseKeyPair> {
    if (this.key) return this.key
    await mkdir(this.options.dir, { recursive: true, mode: 0o700 })
    const file = path.join(this.options.dir, 'key.json')
    try {
      const saved: unknown = JSON.parse(await readFile(file, 'utf8'))
      if (typeof saved === 'object' && saved !== null && 'privateKey' in saved && typeof saved.privateKey === 'string') {
        this.key = keyPairFromPrivate(base64Url.decode(saved.privateKey))
        return this.key
      }
    } catch {
      // None yet: made below. A key that cannot be read is replaced, and phones pair again.
    }
    const key = generateKeyPair()
    await writeFile(file, JSON.stringify({ privateKey: base64Url.encode(key.privateKey) }), { mode: 0o600 })
    await chmod(file, 0o600)
    this.key = key
    return key
  }

  // Serialized: concurrent turns-on (or a port change mid-launch) queue behind the in-flight launch
  // instead of each forking a gateway of its own and orphaning the earlier one.
  private launch(): Promise<void> {
    this.stopping = false
    this.launching = this.launching.then(() => this.doLaunch(), () => this.doLaunch())
    return this.launching
  }

  private async doLaunch(): Promise<void> {
    if (this.link || !this.coreUrl) return
    const generation = this.generation
    const key = await this.loadKey()
    // A stop or shutdown during the key load must not fork; a later queued launch re-checks afresh.
    if (generation !== this.generation || this.stopping || !this.settings.enabled || this.link || !this.coreUrl) return
    this.state = 'starting'
    this.error = null
    // A stopped or replaced gateway can still deliver IPC it queued; only this launch may act on it.
    const token = ++this.gatewaySeq
    const launcher = this.options.launch ?? forkGateway
    const link: GatewayLink = launcher((message) => {
      if (this.link !== link || this.gatewaySeq !== token) return
      this.onGateway(message)
    }, () => {
      if (this.link !== link || this.gatewaySeq !== token) return
      this.gatewaySeq += 1
      this.links.delete(link)
      this.link = null
      this.relay.stop()
      this.closePairing('shutdown')
      this.resetBridge()
      if (this.stopping || !this.settings.enabled) {
        this.state = 'off'
      } else if (this.state !== 'failed' || this.error !== 'port-in-use') {
        // It went away by itself: try again, more slowly each time.
        this.state = 'starting'
        const delay = RESTART_DELAYS_MS[Math.min(this.attempts, RESTART_DELAYS_MS.length - 1)]!
        this.attempts += 1
        this.restartTimer = setTimeout(() => void this.launch(), delay)
        this.restartTimer.unref()
      }
      this.notify()
    })
    this.links.add(link)
    this.link = link
    link.send({ type: 'start', config: { port: this.settings.port, privateKey: base64Url.encode(key.privateKey), coreUrl: this.coreUrl, computerName: this.computerName() } })
    this.sendDevices()
    link.send({ type: 'hosts', hosts: this.hosts() })
    link.send({ type: 'bridge', bridge: this.bridge.gatewayConfig() })
    if (this.bridge.gatewayConfig()) this.bridge.setState('connecting', null)
    this.notify()
  }

  private shutdown(reason: GatewayStopReason = 'shutdown', port?: number): void {
    this.stopping = true
    if (this.restartTimer) clearTimeout(this.restartTimer)
    this.closePairing('shutdown')
    this.stopLinks(reason, port)
    this.relay.stop()
    this.bridge.setState('off', null)
    this.state = 'off'
    this.error = null
  }

  private onGateway(message: GatewayToCore): void {
    if (message.type === 'listening') {
      this.state = 'running'
      this.error = null
      this.attempts = 0
      this.relay.start(this.settings.port)
    } else if (message.type === 'failed') {
      this.relay.stop()
      // The gateway never reached the bridge: it is not still connecting.
      this.resetBridge()
      this.state = 'failed'
      this.error = message.reason === 'port-in-use' ? 'port-in-use' : message.message
    } else if (message.type === 'bridge') {
      this.bridge.setState(message.state, message.error)
    } else if (message.type === 'pairingClosed') {
      this.pairingClosed(message)
      return
    } else {
      this.paired(message)
      return
    }
    this.notify()
  }

  // A bridge no gateway carries: off rather than the connecting state set before the launch.
  private resetBridge(): void {
    if (this.bridge.gatewayConfig()) this.bridge.setState('off', null)
  }

  // A phone completed the handshake with the open pairing's code: the user confirms on this
  // computer, comparing the code both screens show. The code is spent whatever they answer.
  private paired(message: Extract<GatewayToCore, { type: 'paired' }>): void {
    const pairing = this.pairing
    if (!pairing || pairing.id !== message.pairingId || pairing.request || pairing.expiresAt <= this.now()) {
      this.link?.send({ type: 'answer', pairingId: message.pairingId, answer: { rejected: 'expired' } })
      return
    }
    pairing.request = { name: message.hello.name, platform: message.hello.platform, code: message.code, publicKey: message.publicKey }
    clearTimeout(pairing.timer)
    pairing.timer = setTimeout(() => this.closePairing('timeout'), CONFIRM_MS)
    pairing.timer.unref()
    this.link?.send({ type: 'pairing', pairing: null })
    this.notify()
  }

  // The phone waiting for confirmation dropped its connection: the pairing is spent, so the
  // confirmation goes and the desktop cannot then pair a phone that is no longer there.
  private pairingClosed(message: Extract<GatewayToCore, { type: 'pairingClosed' }>): void {
    const pairing = this.pairing
    // A late report for an earlier pairing must not clear the code the user has opened since.
    if (!pairing || pairing.id !== message.pairingId) return
    this.closePairing('cancelled')
    this.notify()
  }

  private closePairing(reason: string): void {
    const pairing = this.pairing
    if (!pairing) return
    clearTimeout(pairing.timer)
    this.pairing = null
    if (pairing.request) this.link?.send({ type: 'answer', pairingId: pairing.id, answer: { rejected: reason } })
    this.link?.send({ type: 'pairing', pairing: null })
    if (reason === 'expired' || reason === 'timeout') this.notify()
  }

  private sendDevices(): void {
    this.link?.send({ type: 'devices', devices: this.store.devices().map(({ id, publicKey, access }) => ({ id, publicKey, access })) })
  }
}

async function defaultPost(url: string, body: string, click: string | null): Promise<void> {
  // ntfy opens Click on a tap; services without it ignore the header.
  const headers: Record<string, string> = { Title: 'Antumi', Tags: 'antumi', ...(click ? { Click: click } : {}) }
  const response = await fetch(url, { method: 'POST', body, headers, signal: AbortSignal.timeout(10_000) })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
}

async function defaultWebPush(endpoint: string, headers: Record<string, string>, body: Uint8Array): Promise<number> {
  const response = await fetch(endpoint, { method: 'POST', headers, body, signal: AbortSignal.timeout(10_000) })
  return response.status
}

// Whether this process is a Linux backend inside WSL. WSL1 shares the Windows network; WSL2's
// default NAT addresses belong to the distro and are not reachable from a phone on the computer's
// LAN (mirrored networking exposes the host's own addresses and stays usable).
function isWsl(): boolean {
  return process.platform === 'linux' && (process.env.WSL_DISTRO_NAME !== undefined || release().toLowerCase().includes('microsoft'))
}

// This machine's private IPv4 addresses, Wi-Fi and Ethernet before the rest, then Tailscale's DNS
// name for it, which keeps working when the addresses change.
export async function localAddresses(): Promise<string[]> {
  const found: { address: string; rank: number }[] = []
  const wsl = isWsl()
  for (const [name, entries] of Object.entries(networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.internal || entry.family !== 'IPv4' || !isPrivateAddress(entry.address) || entry.address.startsWith('169.254.')) continue
      const tailscale = entry.address.startsWith('100.')
      if (wsl && !tailscale && entry.address.startsWith('172.')) continue
      found.push({ address: entry.address, rank: tailscale ? 2 : /^(en|eth|wl|wi)/i.test(name) ? 0 : 1 })
    }
  }
  const addresses = found.sort((a, b) => a.rank - b.rank).map((each) => each.address)
  const name = await tailscaleName()
  return [...new Set(name ? [...addresses, name] : addresses)]
}

function tailscaleName(): Promise<string | null> {
  const candidates = process.platform === 'darwin' ? ['tailscale', '/Applications/Tailscale.app/Contents/MacOS/Tailscale'] : ['tailscale']
  const attempt = (index: number): Promise<string | null> => {
    const command = candidates[index]
    if (!command) return Promise.resolve(null)
    return new Promise((resolve) => {
      execFile(command, ['status', '--json'], { timeout: 2_000, windowsHide: true }, (error, stdout) => {
        if (error) {
          resolve(attempt(index + 1))
          return
        }
        try {
          const status: unknown = JSON.parse(stdout)
          const self = typeof status === 'object' && status !== null && 'Self' in status ? status.Self : null
          const dns = typeof self === 'object' && self !== null && 'DNSName' in self && typeof self.DNSName === 'string' ? self.DNSName.replace(/\.$/, '') : ''
          resolve(dns || null)
        } catch {
          resolve(null)
        }
      })
    })
  }
  return attempt(0)
}
