import { describe, expect, it } from 'vitest'
import { McpHttpSession } from './mcp-http'

const request = (id: number | string) => ({ jsonrpc: '2.0', id, method: 'tools/list' })
const jsonResponse = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } })
const failure = (id: unknown, message: unknown) => ({ jsonrpc: '2.0', id, error: { code: -32603, message } })

describe('an MCP session over HTTP', () => {
  it('answers a request whose 200 body is not JSON with an error, and rejects', async () => {
    for (const content of ['bad', '{"jsonrpc":"2.0","id":1,"result":']) {
      const received: unknown[] = []
      const session = new McpHttpSession('https://mcp.example.com/mcp', {}, async () => new Response(content, { status: 200, headers: { 'content-type': 'text/plain' } }))
      await expect(session.send(request(1), (message) => received.push(message))).rejects.toThrow()
      expect(received).toEqual([failure(1, expect.stringContaining('不是合法 JSON'))])
    }
  })

  it('answers a request the server never answers instead of leaving it waiting', async () => {
    const cases: [string, () => Response, string][] = [
      ['empty 200', () => new Response('', { status: 200, headers: { 'content-type': 'application/json' } }), '服务器没有回答这个请求'],
      ['empty 200 without a content type', () => new Response('', { status: 200 }), '服务器没有回答这个请求'],
      ['202', () => new Response(null, { status: 202 }), '服务器没有回答这个请求'],
      ['204', () => new Response(null, { status: 204 }), '服务器没有回答这个请求'],
      ['empty event stream', () => new Response('', { status: 200, headers: { 'content-type': 'text/event-stream' } }), '服务器的事件流没有回答这个请求']
    ]
    for (const [name, response, expected] of cases) {
      const received: unknown[] = []
      const session = new McpHttpSession('https://mcp.example.com/mcp', {}, async () => response())
      await session.send(request(1), (message) => received.push(message))
      expect(received, name).toEqual([failure(1, expected)])
    }

    // A stream that carries only a notification passes it on and is still not an answer.
    const progress = { jsonrpc: '2.0', method: 'notifications/progress' }
    const received: unknown[] = []
    const stream = new McpHttpSession('https://mcp.example.com/mcp', {}, async () => new Response(`data: ${JSON.stringify(progress)}\n\n`, { status: 200, headers: { 'content-type': 'text/event-stream' } }))
    await stream.send(request(1), (message) => received.push(message))
    expect(received).toEqual([progress, failure(1, '服务器的事件流没有回答这个请求')])
  })

  it('forwards a reply for another id without counting it as this request\'s answer', async () => {
    const received: unknown[] = []
    const other = { jsonrpc: '2.0', id: 9, result: { tools: [] } }
    const session = new McpHttpSession('https://mcp.example.com/mcp', {}, async () => jsonResponse(other))
    await session.send(request(1), (message) => received.push(message))
    expect(received).toEqual([other, failure(1, '服务器没有回答这个请求')])
  })

  it('answers a request when reading its answer fails, once, and never again after a reply went through', async () => {
    const encoder = new TextEncoder()
    const failing = (chunks: readonly string[]): typeof fetch => async () => new Response(new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(encoder.encode(chunk))
        setTimeout(() => controller.error(new Error('connection reset')), 0)
      }
    }), { status: 200, headers: { 'content-type': 'text/event-stream' } })

    // The stream breaks before the server says anything.
    const broken = new McpHttpSession('https://mcp.example.com/mcp', {}, failing([`data: ${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/progress' })}\n\n`]))
    const before: unknown[] = []
    await expect(broken.send(request(1), (message) => before.push(message))).rejects.toThrow('connection reset')
    expect(before).toEqual([{ jsonrpc: '2.0', method: 'notifications/progress' }, failure(1, expect.stringContaining('读取服务器的事件流失败'))])

    // The stream breaks after the reply was handed over: no second answer for the same request.
    const reply = { jsonrpc: '2.0', id: 1, result: { tools: [] } }
    const after = new McpHttpSession('https://mcp.example.com/mcp', {}, failing([`data: ${JSON.stringify(reply)}\n\n`]))
    const delivered: unknown[] = []
    await expect(after.send(request(1), (message) => delivered.push(message))).rejects.toThrow('connection reset')
    expect(delivered).toEqual([reply])

    // A JSON body that breaks while being read is answered the same way.
    const body = new McpHttpSession('https://mcp.example.com/mcp', {}, async () => new Response(new ReadableStream<Uint8Array>({
      start(controller) { setTimeout(() => controller.error(new Error('body broke')), 0) }
    }), { status: 200, headers: { 'content-type': 'application/json' } }))
    const unread: unknown[] = []
    await expect(body.send(request(1), (message) => unread.push(message))).rejects.toThrow('body broke')
    expect(unread).toEqual([failure(1, expect.stringContaining('读取服务器的回答失败'))])
  })

  it('forwards valid replies, including a server error, without adding another error', async () => {
    const progress = { jsonrpc: '2.0', method: 'notifications/progress' }
    const listed = { jsonrpc: '2.0', id: 1, result: { tools: [{ name: 'search' }] } }
    const refused = { jsonrpc: '2.0', id: 2, error: { code: -32601, message: 'no such tool' } }
    const fetchImpl: typeof fetch = async (_url, init) => {
      const message = JSON.parse(String(init?.body))
      if (message.id === undefined) return new Response(null, { status: 202 })
      const replies = message.id === 1 ? [progress, listed] : [refused]
      return new Response(replies.map((reply) => `data: ${JSON.stringify(reply)}\n\n`).join(''), { status: 200, headers: { 'content-type': 'text/event-stream' } })
    }
    const session = new McpHttpSession('https://mcp.example.com/mcp', {}, fetchImpl)
    const received: unknown[] = []
    await session.send(request(1), (message) => received.push(message))
    await session.send(request(2), (message) => received.push(message))
    await session.send({ jsonrpc: '2.0', method: 'notifications/initialized' }, (message) => received.push(message))
    expect(received).toEqual([progress, listed, refused])
  })

  it('never answers a notification with an error', async () => {
    const notification = { jsonrpc: '2.0', method: 'notifications/initialized' }
    for (const response of [
      () => new Response(null, { status: 202 }),
      () => new Response('', { status: 200, headers: { 'content-type': 'application/json' } })
    ]) {
      const received: unknown[] = []
      await new McpHttpSession('https://mcp.example.com/mcp', {}, async () => response()).send(notification, (message) => received.push(message))
      expect(received).toEqual([])
    }
    const received: unknown[] = []
    const session = new McpHttpSession('https://mcp.example.com/mcp', {}, async () => new Response('bad', { status: 200, headers: { 'content-type': 'application/json' } }))
    await expect(session.send(notification, (message) => received.push(message))).rejects.toThrow()
    expect(received).toEqual([])
  })

  it('gives two concurrent requests their own answers', async () => {
    const fetchImpl: typeof fetch = async (_url, init) => {
      const message = JSON.parse(String(init?.body))
      return message.id === 1 ? jsonResponse({ jsonrpc: '2.0', id: 1, result: { tools: [] } }) : new Response('bad', { status: 200, headers: { 'content-type': 'text/plain' } })
    }
    const session = new McpHttpSession('https://mcp.example.com/mcp', {}, fetchImpl)
    const received: unknown[] = []
    const first = session.send(request(1), (message) => received.push(message))
    const second = session.send(request(2), (message) => received.push(message))
    await first
    await expect(second).rejects.toThrow()
    expect(received).toEqual(expect.arrayContaining([
      { jsonrpc: '2.0', id: 1, result: { tools: [] } },
      failure(2, expect.stringContaining('不是合法 JSON'))
    ]))
    expect(received).toHaveLength(2)
  })
})
