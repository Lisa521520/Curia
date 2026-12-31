// The client side of MCP's streamable HTTP transport: each JSON-RPC message is POSTed to the
// server's one address, and what comes back, a JSON body or an event stream, is the server's
// messages. The session the server names at initialize goes on every later request.

const SESSION_HEADER = 'mcp-session-id'
const VERSION_HEADER = 'mcp-protocol-version'

type Message = Record<string, unknown>

const isRequest = (message: Message) => typeof message.method === 'string' && message.id !== undefined

export class McpHttpSession {
  private session: string | null = null
  private version: string | null = null

  constructor(
    private readonly url: string,
    private readonly headers: Record<string, string>,
    private readonly fetchImpl: typeof fetch = fetch
  ) {}

  // Sends one message, handing each message the server answers with to `received`; resolves once
  // the server has answered a request, or said all it will for a notification. A server may keep
  // its event stream open after its answer to push notifications: the exchange ends with the
  // answer and the POST is aborted, so that stream does not hold the request or its socket open.
  // A request the server fails, or never answers, is answered with an error here, so whoever sent
  // it is not left waiting; aborting through `signal` cancels the exchange instead of inventing
  // an answer.
  async send(message: Message, received: (message: Message) => void, signal?: AbortSignal): Promise<void> {
    const request = isRequest(message)
    let answered = false
    let cancelled = false
    // A request that has not been answered yet is failed once, whatever went wrong. A caller
    // cancelling the exchange gets no invented answer.
    const fail = (text: string) => {
      if (!request || answered || cancelled) return
      answered = true
      received(failure(message, text))
    }
    // One controller for this exchange: the caller's signal cancels it, and it cancels the POST
    // once the exchange is over, including for a stream the server would otherwise keep open.
    const controller = new AbortController()
    const cancel = () => {
      cancelled = true
      controller.abort(signal?.reason)
    }
    if (signal) {
      if (signal.aborted) cancel()
      else signal.addEventListener('abort', cancel, { once: true })
    }
    try {
      let response: Response
      try {
        response = await this.fetchImpl(this.url, {
          method: 'POST',
          headers: this.requestHeaders({ 'content-type': 'application/json', accept: 'application/json, text/event-stream' }),
          body: JSON.stringify(message),
          signal: controller.signal
        })
      } catch (error) {
        fail(`连不上 ${this.url}：${reason(error)}`)
        throw error
      }
      const session = response.headers.get(SESSION_HEADER)
      if (session) this.session = session
      if (!response.ok) {
        const text = (await response.text().catch(() => '')).slice(0, 500)
        const error = new Error(`HTTP ${response.status}${text ? `：${text}` : ''}`)
        fail(error.message)
        throw error
      }
      const take = (reply: Message) => {
        // Later requests state the revision the server agreed to.
        const result = reply.result
        if (message.method === 'initialize' && result && typeof result === 'object' && 'protocolVersion' in result && typeof result.protocolVersion === 'string') {
          this.version = result.protocolVersion
        }
        if (request && reply.id === message.id) answered = true
        received(reply)
      }
      const type = response.headers.get('content-type') ?? ''
      if (response.status === 202 || !response.body) {
        fail('服务器没有回答这个请求')
        return
      }
      if (type.includes('text/event-stream')) {
        let broken: { error: unknown } | null = null
        let stopped = false
        try {
          for await (const data of events(response.body)) {
            const parsed = parseMessage(data)
            if (!parsed) continue
            take(parsed)
            // The answer is in hand, so this exchange is over: whatever the server sends next on
            // this stream is not something to wait for.
            if (answered) {
              stopped = true
              break
            }
          }
        } catch (error) {
          broken = { error }
        }
        if (stopped) return
        if (broken) {
          fail(`读取服务器的事件流失败：${reason(broken.error)}`)
          throw broken.error
        }
        fail('服务器的事件流没有回答这个请求')
        return
      }
      let text: string
      try {
        text = await response.text()
      } catch (error) {
        fail(`读取服务器的回答失败：${reason(error)}`)
        throw error
      }
      if (!text.trim()) {
        fail('服务器没有回答这个请求')
        return
      }
      let body: unknown
      try {
        body = JSON.parse(text)
      } catch (error) {
        fail(`服务器返回的不是合法 JSON：${reason(error)}`)
        throw error
      }
      for (const reply of Array.isArray(body) ? body : [body]) {
        if (reply && typeof reply === 'object') take(reply)
      }
      fail('服务器没有回答这个请求')
    } finally {
      // Release the response body and its socket, whether the server had more to say or not.
      controller.abort()
      signal?.removeEventListener('abort', cancel)
    }
  }

  // Ends the session on the server, where it keeps one; a server that does not answers 405.
  async close(): Promise<void> {
    if (!this.session) return
    await this.fetchImpl(this.url, { method: 'DELETE', headers: this.requestHeaders({}) }).catch(() => {})
  }

  private requestHeaders(base: Record<string, string>): Record<string, string> {
    return {
      ...this.headers,
      ...base,
      ...(this.session ? { [SESSION_HEADER]: this.session } : {}),
      ...(this.version ? { [VERSION_HEADER]: this.version } : {})
    }
  }
}

function failure(request: Message, text: string): Message {
  return { jsonrpc: '2.0', id: request.id, error: { code: -32603, message: text } }
}

function reason(error: unknown): string {
  const cause = error instanceof Error && error.cause instanceof Error ? `（${error.cause.message}）` : ''
  return `${error instanceof Error ? error.message : String(error)}${cause}`
}

function parseMessage(text: string): Message | null {
  try {
    const parsed: unknown = JSON.parse(text)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? Object.fromEntries(Object.entries(parsed)) : null
  } catch {
    return null
  }
}

// The data of each server-sent event: its `data:` lines joined, an event being ended by a blank line.
export async function* events(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const decoder = new TextDecoder()
  let buffer = ''
  let data: string[] = []
  for await (const chunk of body) {
    buffer += decoder.decode(chunk, { stream: true })
    let newline = buffer.indexOf('\n')
    while (newline !== -1) {
      const line = buffer.slice(0, newline).replace(/\r$/, '')
      buffer = buffer.slice(newline + 1)
      if (line === '') {
        if (data.length) yield data.join('\n')
        data = []
      } else if (line.startsWith('data:')) {
        data.push(line.slice(5).replace(/^ /, ''))
      }
      newline = buffer.indexOf('\n')
    }
  }
  if (data.length) yield data.join('\n')
}
