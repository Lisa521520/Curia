// Modified for Curia; see MODIFICATIONS.md.
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { listenWebLoopback } from '@antumi/protocol/node'
import { probeMcpServer } from './mcp-probe'

// A server that answers as an MCP server does, and says on stderr which token it was given.
const SERVER = `
const readline = require('node:readline')
console.error('token ' + process.env.TOKEN)
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  const m = JSON.parse(line)
  const out = (result) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: m.id, result }) + '\\n')
  if (m.method === 'initialize') out({ protocolVersion: m.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'fixture', version: '1' } })
  else if (m.method === 'tools/list' && !m.params.cursor) out({ tools: [{ name: 'search', description: 'Searches the docs' }], nextCursor: 'p2' })
  else if (m.method === 'tools/list') out({ tools: [{ name: 'read' }] })
})
`

let http: Server | null = null
const scratch: string[] = []
const strays: number[] = []
afterEach(() => {
  http?.closeAllConnections()
  http?.close()
  http = null
  for (const pid of strays.splice(0)) {
    try { process.kill(pid, 'SIGKILL') } catch { /* Already exited. */ }
  }
  for (const dir of scratch.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function pidFile(): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'antumi-mcp-tree-'))
  scratch.push(dir)
  return path.join(dir, 'grandchild.pid')
}

function readPid(file: string): number | undefined {
  if (!existsSync(file)) return undefined
  const pid = Number(readFileSync(file, 'utf8').trim())
  return Number.isInteger(pid) && pid > 0 ? pid : undefined
}

async function waitForPid(file: string): Promise<number> {
  const deadline = Date.now() + 5000
  for (;;) {
    const pid = readPid(file)
    if (pid) return pid
    if (Date.now() >= deadline) throw new Error('the grandchild never wrote its pid')
    await new Promise((resolve) => setTimeout(resolve, 25))
  }
}

async function waitUntilGone(pid: number, timeoutMs = 5000): Promise<void> {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    try {
      process.kill(pid, 0)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ESRCH') return
      throw error
    }
    if (Date.now() >= deadline) throw new Error(`the grandchild (${pid}) is still running`)
    await new Promise((resolve) => setTimeout(resolve, 25))
  }
}

// Starts a grandchild the way npx starts the real server, and writes its pid down.
const TREE = `
const { spawn } = require('node:child_process')
const fs = require('node:fs')
const grandchild = spawn(process.execPath, ['-e', 'setTimeout(() => process.exit(0), 20000); setInterval(() => {}, 1000)'], { stdio: 'ignore' })
fs.writeFileSync(process.env.PID_FILE, String(grandchild.pid))
setTimeout(() => process.exit(0), 20000)
`
const ANSWER = `
const readline = require('node:readline')
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  const m = JSON.parse(line)
  const out = (result) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: m.id, result }) + '\\n')
  if (m.method === 'initialize') out({ protocolVersion: m.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'fixture', version: '1' } })
  else if (m.method === 'tools/list') out({ tools: [{ name: 'search' }] })
})
`

describe('probing an MCP server', () => {
  it('starts a command with its env and lists every page of its tools', async () => {
    const probe = await probeMcpServer({ name: 'docs', transport: { type: 'stdio', command: process.execPath, args: ['-e', SERVER], cwd: null, env: { TOKEN: 'abc' } } }, () => 1)
    expect(probe).toEqual({ ok: true, tools: [{ name: 'search', description: 'Searches the docs' }, { name: 'read', description: '' }], error: null, stderr: 'token abc', at: 1 })
  })

  it('says why a command could not be reached, with what it printed', async () => {
    const exits = await probeMcpServer({ name: 'broken', transport: { type: 'stdio', command: process.execPath, args: ['-e', 'console.error("missing GITHUB_TOKEN"); process.exit(3)'], cwd: null, env: {} } })
    expect(exits).toMatchObject({ ok: false, error: expect.stringContaining('进程退出了（3）'), stderr: 'missing GITHUB_TOKEN' })
    const missing = await probeMcpServer({ name: 'none', transport: { type: 'stdio', command: '/no/such/command', args: [], cwd: null, env: {} } })
    expect(missing).toMatchObject({ ok: false, error: expect.stringContaining('启动不了 /no/such/command') })
    const silent = await probeMcpServer({ name: 'silent', transport: { type: 'stdio', command: process.execPath, args: ['-e', 'setInterval(() => {}, 1000)'], cwd: null, env: {} } }, Date.now, 300)
    expect(silent).toMatchObject({ ok: false, error: '0 秒内没有回应' })
  })

  it('reaches a server over HTTP with its headers', async () => {
    http = createServer((request, response) => {
      let body = ''
      request.on('data', (chunk: Buffer) => { body += chunk.toString() })
      request.on('end', () => {
        if (request.headers.authorization !== 'Bearer t') return response.writeHead(401).end('no token')
        const message = JSON.parse(body)
        if (message.id === undefined) return response.writeHead(202).end()
        const result = message.method === 'initialize' ? { protocolVersion: '2025-06-18', capabilities: {} } : { tools: [{ name: 'fetch', description: 'Fetches a page' }] }
        response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ jsonrpc: '2.0', id: message.id, result }))
      })
    })
    const port = await listenWebLoopback(http)
    const url = `http://127.0.0.1:${port}/mcp`
    expect(await probeMcpServer({ name: 'web', transport: { type: 'http', url, headers: { authorization: 'Bearer t' } } })).toMatchObject({ ok: true, tools: [{ name: 'fetch' }] })
    expect(await probeMcpServer({ name: 'web', transport: { type: 'http', url, headers: {} } })).toMatchObject({ ok: false, error: '初始化失败：HTTP 401：no token' })
  })

  it('kills the whole process tree a command started, after an answer or a timeout', async () => {
    const answered = pidFile()
    const probe = await probeMcpServer({ name: 'tree', transport: { type: 'stdio', command: process.execPath, args: ['-e', TREE + ANSWER], cwd: null, env: { PID_FILE: answered } } })
    expect(probe).toMatchObject({ ok: true, tools: [{ name: 'search' }] })
    const answeredPid = await waitForPid(answered)
    strays.push(answeredPid)
    await waitUntilGone(answeredPid)

    const silent = pidFile()
    const timedOut = await probeMcpServer({ name: 'tree', transport: { type: 'stdio', command: process.execPath, args: ['-e', TREE], cwd: null, env: { PID_FILE: silent } } }, Date.now, 500)
    expect(timedOut).toMatchObject({ ok: false })
    const silentPid = await waitForPid(silent)
    strays.push(silentPid)
    await waitUntilGone(silentPid)
  })

  it('accepts an answer from a server that keeps its event stream open', async () => {
    http = createServer((request, response) => {
      let body = ''
      request.on('data', (chunk: Buffer) => { body += chunk.toString() })
      request.on('end', () => {
        const message = JSON.parse(body)
        if (message.id === undefined) return response.writeHead(202).end()
        const result = message.method === 'initialize' ? { protocolVersion: '2025-06-18', capabilities: {} } : { tools: [{ name: 'fetch', description: 'Fetches a page' }] }
        response.writeHead(200, { 'content-type': 'text/event-stream' })
        response.write(`event: message\ndata: ${JSON.stringify({ jsonrpc: '2.0', id: message.id, result })}\n\n`)
        // The answer is in; the server keeps the stream open for notifications, as MCP allows.
      })
    })
    const port = await listenWebLoopback(http)
    const probe = await probeMcpServer({ name: 'sse', transport: { type: 'http', url: `http://127.0.0.1:${port}/mcp`, headers: {} } }, Date.now, 500)
    expect(probe).toMatchObject({ ok: true, tools: [{ name: 'fetch', description: 'Fetches a page' }] })
  })

  it('stops a request the server never answers when the probe times out', async () => {
    let closed: (() => void) | undefined
    const requestClosed = new Promise<void>((resolve) => { closed = resolve })
    http = createServer((request, response) => {
      request.resume()
      response.on('close', () => closed?.())
    })
    const port = await listenWebLoopback(http)
    const probe = await probeMcpServer({ name: 'hung', transport: { type: 'http', url: `http://127.0.0.1:${port}/mcp`, headers: {} } }, Date.now, 300)
    expect(probe).toMatchObject({ ok: false, error: '0 秒内没有回应' })
    const socketClosed = await new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => resolve(false), 2000)
      void requestClosed.then(() => { clearTimeout(timer); resolve(true) })
    })
    expect(socketClosed).toBe(true)
  })
})
