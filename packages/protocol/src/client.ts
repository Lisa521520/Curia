// Modified for Curia; see MODIFICATIONS.md.
import {
  PROTOCOL_VERSION,
  RpcFrame,
  isRpcNotificationName,
  rpcNotificationSchemas,
  rpcSchemas,
  type RpcMethod,
  type RpcNotificationName,
  type RpcNotificationParams,
  type RpcParams,
  type RpcResult
} from './rpc'

export class RpcError extends Error {
  constructor(
    message: string,
    readonly code: number,
    readonly reason: string | null
  ) {
    super(message)
    this.name = 'RpcError'
  }
}

type Pending = { resolve: (value: unknown) => void; reject: (error: Error) => void }
type Listener = (params: unknown) => void

export type RpcClient = {
  call<M extends RpcMethod>(method: M, params: RpcParams<M>): Promise<RpcResult<M>>
  on<N extends RpcNotificationName>(
    name: N,
    listener: (params: RpcNotificationParams<N>) => void
  ): () => void
  receive(frame: string): void
  failAll(error: Error): void
}

// Transport-agnostic so browser, Electron renderer and Node CLI share one client.
export function createRpcClient(send: (frame: string) => void): RpcClient {
  let nextId = 1
  const pending = new Map<number, Pending>()
  const listeners = new Map<RpcNotificationName, Set<Listener>>()

  return {
    async call(method, params) {
      const id = nextId++
      const raw = await new Promise<unknown>((resolve, reject) => {
        pending.set(id, { resolve, reject })
        send(JSON.stringify({ jsonrpc: '2.0', id, method, params }))
      })
      // Validating results keeps a newer/older core from silently corrupting UI state.
      return rpcSchemas[method].result.parse(raw)
    },
    on(name, listener) {
      const schema = rpcNotificationSchemas[name]
      const wrapped: Listener = (params) => listener(schema.parse(params))
      const set = listeners.get(name) ?? new Set()
      set.add(wrapped)
      listeners.set(name, set)
      return () => set.delete(wrapped)
    },
    receive(text) {
      let json: unknown
      try {
        json = JSON.parse(text)
      } catch {
        return
      }
      const frame = RpcFrame.safeParse(json)
      if (!frame.success) {
        return
      }
      const msg = frame.data
      if ('result' in msg) {
        pending.get(msg.id)?.resolve(msg.result)
        pending.delete(msg.id)
      } else if ('error' in msg) {
        if (msg.id === null) {
          return
        }
        const { message, code, data } = msg.error
        pending.get(msg.id)?.reject(new RpcError(message, code, data?.reason ?? null))
        pending.delete(msg.id)
      } else if (!('id' in msg) && isRpcNotificationName(msg.method)) {
        // Unknown notifications are dropped so an older client survives a newer core.
        listeners.get(msg.method)?.forEach((listener) => listener(msg.params))
      }
    },
    failAll(error) {
      pending.forEach((p) => p.reject(error))
      pending.clear()
    }
  }
}

export type RpcConnection = RpcClient & {
  close(): void
  closed: Promise<void>
  // What the core said it supports beyond the protocol version (see CORE_FEATURES).
  features: readonly string[]
  // Core's home folder, where core said (see system.hello).
  home?: { path: string; windows: boolean }
  // Where worktrees go unless the user picked a folder (see system.hello).
  worktreesDefault?: string
}

// client: what the connection is to be held to from its first call on (see system.hello).
const DEFAULT_CONNECT_TIMEOUT_MS = 10_000

export function connectRpc(
  url: string, client?: RpcParams<'system.hello'>['client'], options?: Pick<RpcParams<'system.hello'>, 'historyDesktop'> & { signal?: AbortSignal; timeoutMs?: number }
): Promise<RpcConnection> {
  return new Promise((resolve, reject) => {
    const signal = options?.signal
    const timeoutMs = options?.timeoutMs ?? DEFAULT_CONNECT_TIMEOUT_MS
    signal?.throwIfAborted()
    const socket = new WebSocket(url)
    const rpc = createRpcClient((frame) => socket.send(frame))
    let markClosed: () => void = () => {}
    const closed = new Promise<void>((r) => (markClosed = r))
    let opened = false
    let settled = false
    let attemptTimer: ReturnType<typeof setTimeout> | undefined
    const clearAttemptTimer = () => {
      if (attemptTimer !== undefined) clearTimeout(attemptTimer)
      attemptTimer = undefined
    }
    const closeSocket = () => {
      try { socket.close() } catch { /* already closed */ }
    }
    const abort = () => {
      clearAttemptTimer()
      signal?.removeEventListener('abort', abort)
      if (!settled) {
        settled = true
        const reason = signal?.reason
        rpc.failAll(reason instanceof Error ? reason : new Error(String(reason)))
        reject(reason)
      }
      closeSocket()
    }
    signal?.addEventListener('abort', abort, { once: true })
    // One budget covers both opening the socket and validating system.hello.
    attemptTimer = setTimeout(() => {
      if (settled) return
      settled = true
      clearAttemptTimer()
      signal?.removeEventListener('abort', abort)
      const error = new Error(`Curia core connection timed out after ${timeoutMs} ms`)
      rpc.failAll(error)
      reject(error)
      closeSocket()
    }, timeoutMs)

    socket.onmessage = (event) => rpc.receive(String(event.data))
    socket.onclose = () => {
      clearAttemptTimer()
      signal?.removeEventListener('abort', abort)
      rpc.failAll(new Error('connection closed'))
      markClosed()
      if (!opened && !settled) {
        settled = true
        reject(new Error(`cannot connect to Curia core`))
      }
    }
    socket.onopen = async () => {
      if (settled) return
      opened = true
      try {
        const hello = await rpc.call('system.hello', { protocolVersion: PROTOCOL_VERSION, ...(client ? { client } : {}), ...(options?.historyDesktop ? { historyDesktop: options.historyDesktop } : {}) })
        if (settled) return
        if (hello.protocolVersion !== PROTOCOL_VERSION) {
          throw new Error(
            `protocol mismatch: client ${PROTOCOL_VERSION}, core ${hello.protocolVersion}`
          )
        }
        settled = true
        clearAttemptTimer()
        resolve({ ...rpc, close: () => socket.close(), closed, features: hello.features ?? [], ...(hello.home ? { home: hello.home } : {}), ...(hello.worktreesDefault ? { worktreesDefault: hello.worktreesDefault } : {}) })
      } catch (error) {
        if (settled) return
        settled = true
        clearAttemptTimer()
        signal?.removeEventListener('abort', abort)
        closeSocket()
        reject(error instanceof Error ? error : new Error(String(error)))
      }
    }
  })
}
