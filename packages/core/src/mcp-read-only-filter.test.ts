import { describe, expect, it } from 'vitest'
import { userMcpServer } from './antumi-mcp-server'
import { ReadOnlyToolFilter } from './mcp-read-only-filter'

const list = (id: number | string, cursor?: string) => ({ jsonrpc: '2.0', id, method: 'tools/list', ...(cursor === undefined ? {} : { params: { cursor } }) })
const call = (id: number, name: string) => ({ jsonrpc: '2.0', id, method: 'tools/call', params: { name } })
const callNotification = (name?: string) => ({ jsonrpc: '2.0', method: 'tools/call', ...(name === undefined ? {} : { params: { name } }) })
const readOnlyTool = (name: string) => ({ name, annotations: { readOnlyHint: true } })
const actingTool = (name: string) => ({ name, annotations: { readOnlyHint: false } })
const pageOf = (id: number | string, tools: unknown[], nextCursor?: string) => ({
  jsonrpc: '2.0', id,
  result: { tools, ...(nextCursor === undefined ? {} : { nextCursor }) }
})
const tools = (id: number | string) => ({
  jsonrpc: '2.0', id,
  result: { tools: [{ name: 'read', annotations: { readOnlyHint: true } }, { name: 'write', annotations: { readOnlyHint: false } }, { name: 'unmarked' }] }
})

describe('the read-only filter of a user\'s MCP server', () => {
  it('lists only the tools marked read-only, and lets through calls to those alone', () => {
    const filter = new ReadOnlyToolFilter()
    expect(filter.fromAgent(call(1, 'read'))).toHaveProperty('reply')
    expect(filter.fromAgent(list(2))).toEqual({ forward: list(2) })
    expect(filter.fromServer(tools(2))).toEqual({ jsonrpc: '2.0', id: 2, result: { tools: [{ name: 'read', annotations: { readOnlyHint: true } }] } })
    expect(filter.fromAgent(call(3, 'read'))).toEqual({ forward: call(3, 'read') })
    for (const name of ['write', 'unmarked']) {
      expect(filter.fromAgent(call(4, name))).toEqual({ reply: { jsonrpc: '2.0', id: 4, error: expect.objectContaining({ code: -32602 }) } })
    }
  })

  it('leaves alone a reply to anything but the agent\'s tool list', () => {
    const filter = new ReadOnlyToolFilter()
    filter.fromAgent(list(1))
    // The same id as a string is another request.
    expect(filter.fromServer(tools('1'))).toEqual(tools('1'))
    expect(filter.fromServer({ jsonrpc: '2.0', id: 1, method: 'sampling/createMessage' })).toEqual({ jsonrpc: '2.0', id: 1, method: 'sampling/createMessage' })
    expect(filter.fromServer(tools(1)).result).toEqual({ tools: [expect.objectContaining({ name: 'read' })] })
    expect(filter.fromServer(tools(1))).toEqual(tools(1))
  })

  it('drops a blocked call even when it carries no id, while allowed calls still pass', () => {
    const filter = new ReadOnlyToolFilter()
    filter.fromAgent(list(1))
    filter.fromServer(tools(1))
    for (const name of ['write', 'unmarked', undefined]) expect(filter.fromAgent(callNotification(name))).toEqual({ drop: true })
    expect(filter.fromAgent(callNotification('read'))).toEqual({ forward: callNotification('read') })
  })

  it('stops allowing a tool the latest list no longer offers', () => {
    const filter = new ReadOnlyToolFilter()
    filter.fromAgent(list(1))
    filter.fromServer(tools(1))
    filter.fromAgent(list(2))
    filter.fromServer({ jsonrpc: '2.0', id: 2, result: { tools: [{ name: 'write', annotations: { readOnlyHint: false } }] } })
    expect(filter.fromAgent(call(3, 'read'))).toEqual({ reply: { jsonrpc: '2.0', id: 3, error: expect.objectContaining({ code: -32602 }) } })
  })

  it('keeps the read-only tools of earlier pages callable while a paginated list arrives', () => {
    const filter = new ReadOnlyToolFilter()
    expect(filter.fromAgent(list(1))).toEqual({ forward: list(1) })
    const first = pageOf(1, [readOnlyTool('readA')], 'p2')
    expect(filter.fromServer(first)).toEqual(first)
    expect(filter.fromAgent(call(2, 'readA'))).toEqual({ forward: call(2, 'readA') })

    expect(filter.fromAgent(list(3, 'p2'))).toEqual({ forward: list(3, 'p2') })
    expect(filter.fromServer(pageOf(3, [readOnlyTool('readB'), actingTool('writeB')], 'p3'))).toEqual({
      jsonrpc: '2.0', id: 3, result: { tools: [readOnlyTool('readB')], nextCursor: 'p3' }
    })
    expect(filter.fromAgent(call(4, 'readA'))).toEqual({ forward: call(4, 'readA') })
    expect(filter.fromAgent(call(5, 'readB'))).toEqual({ forward: call(5, 'readB') })
    expect(filter.fromAgent(call(6, 'writeB'))).toEqual({ reply: { jsonrpc: '2.0', id: 6, error: expect.objectContaining({ code: -32602 }) } })

    expect(filter.fromAgent(list(7, 'p3'))).toEqual({ forward: list(7, 'p3') })
    expect(filter.fromServer(pageOf(7, [readOnlyTool('readC')]))).toEqual({ jsonrpc: '2.0', id: 7, result: { tools: [readOnlyTool('readC')] } })
    for (const name of ['readA', 'readB', 'readC']) expect(filter.fromAgent(call(8, name))).toEqual({ forward: call(8, name) })
  })

  it('replaces the allowed tools when a fresh list starts without a cursor, even after a paginated one', () => {
    const filter = new ReadOnlyToolFilter()
    filter.fromAgent(list(1))
    filter.fromServer(pageOf(1, [readOnlyTool('readA')], 'p2'))
    filter.fromAgent(list(2, 'p2'))
    filter.fromServer(pageOf(2, [readOnlyTool('readB')], 'p3'))
    filter.fromAgent(list(3, 'p3'))
    filter.fromServer(pageOf(3, [readOnlyTool('readC')]))
    for (const name of ['readA', 'readB', 'readC']) expect(filter.fromAgent(call(4, name))).toEqual({ forward: call(4, name) })

    filter.fromAgent(list(7))
    filter.fromServer(pageOf(7, [readOnlyTool('readB')]))
    for (const name of ['readA', 'readC']) {
      expect(filter.fromAgent(call(8, name))).toEqual({ reply: { jsonrpc: '2.0', id: 8, error: expect.objectContaining({ code: -32602 }) } })
    }
    expect(filter.fromAgent(call(9, 'readB'))).toEqual({ forward: call(9, 'readB') })
  })

  it('does not allow a tool a later page explicitly marks as acting', () => {
    const filter = new ReadOnlyToolFilter()
    filter.fromAgent(list(1))
    filter.fromServer(pageOf(1, [readOnlyTool('read')], 'p2'))
    filter.fromAgent(list(2, 'p2'))
    filter.fromServer(pageOf(2, [actingTool('read'), actingTool('write')]))
    for (const name of ['read', 'write']) {
      expect(filter.fromAgent(call(3, name))).toEqual({ reply: { jsonrpc: '2.0', id: 3, error: expect.objectContaining({ code: -32602 }) } })
    }
  })

  it('sends a member even a server the agent would reach itself through the launcher', () => {
    const server = { name: 'docs', enabled: true, agents: ['claude' as const], transport: { type: 'http' as const, url: 'https://mcp.example.com/mcp', headerKeys: [] }, createdAt: 0, updatedAt: 0 }
    expect(userMcpServer('/home', server)).toEqual({ name: 'docs', type: 'http', url: 'https://mcp.example.com/mcp' })
    expect(userMcpServer('/home', server, true)).toMatchObject({ name: 'docs', type: 'stdio', args: expect.arrayContaining(['--run', 'docs', '--read-only']) })
  })
})
