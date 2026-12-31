import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { takeImageMarkers } from '@antumi/protocol'
import { AttachmentStore } from './attachment-store'
import { pngBytes } from './image-fixtures'
import { checkPreviewFile, conversationReadOnly, conversationToolLimits, createMcpHandler, storingPreview } from './mcp-server'

const frame = (method: string, params?: unknown) => JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
const notification = (method: string) => JSON.stringify({ jsonrpc: '2.0', method })
// The text of a tool call's result.
const resultText = (response: unknown): string => {
  const result = typeof response === 'object' && response !== null && 'result' in response ? response.result : null
  const content = typeof result === 'object' && result !== null && 'content' in result && Array.isArray(result.content) ? result.content : []
  const first: unknown = content[0]
  return typeof first === 'object' && first !== null && 'text' in first && typeof first.text === 'string' ? first.text : ''
}

describe('antumi MCP server', () => {
  const handle = createMcpHandler({ preview: checkPreviewFile })

  it('acknowledges startup only after initialize and restricts a planning server to read-only tools', async () => {
    let initialized = false
    const readOnly = createMcpHandler({
      preview: checkPreviewFile, planOnly: true,
      initialized: async () => { initialized = true },
      browser: { call: async () => ({ text: 'read' }) },
      terminal: { call: async () => ({ text: 'read' }) }
    })
    const listed = await readOnly(frame('tools/list'))
    expect(initialized).toBe(false)
    expect(listed?.result).toMatchObject({ tools: expect.arrayContaining([expect.objectContaining({ name: 'show_preview' }), expect.objectContaining({ name: 'terminal_read' })]) })
    const names = (listed?.result as { tools: { name: string }[] }).tools.map((tool) => tool.name)
    expect(names).toEqual(expect.arrayContaining(['browser_snapshot', 'terminal_read']))
    for (const name of ['terminal_run', 'terminal_stop', 'browser_navigate', 'browser_click', 'browser_type', 'browser_tabs']) {
      expect(names).not.toContain(name)
    }
    for (const name of ['terminal_run', 'terminal_stop', 'browser_navigate', 'browser_click', 'browser_type']) {
      expect((await readOnly(frame('tools/call', { name, arguments: {} })))?.error?.code).toBe(-32602)
    }
    await readOnly(frame('initialize'))
    expect(initialized).toBe(true)
  })

  it('reports the tools listed, for an agent that offers them only once it has listed them', async () => {
    let listed = 0
    const server = createMcpHandler({ preview: checkPreviewFile, listed: async () => { listed++ } })
    await server(frame('initialize'))
    expect(listed).toBe(0)
    expect((await server(frame('tools/list')))?.result).toMatchObject({ tools: expect.any(Array) })
    expect(listed).toBe(1)
  })

  it('gives a group chat member only read-only tools and no to-dos', () => {
    expect(conversationToolLimits({ discussionId: 'group' })).toEqual({ readOnly: true, todos: false })
    expect(conversationToolLimits({ workspaceReadOnly: true })).toEqual({ readOnly: true, todos: true })
    expect(conversationToolLimits({})).toEqual({ readOnly: false, todos: true })
  })

  it('treats a chat set to plan or read-only as read-only, without taking away its to-dos', () => {
    for (const permissionMode of ['plan', 'readOnly']) {
      expect(conversationToolLimits({ chatOptions: { permissionMode } })).toEqual({ readOnly: true, todos: true })
      expect(conversationReadOnly({ chatOptions: { permissionMode } })).toBe(true)
    }
    for (const permissionMode of ['ask', 'auto', 'acceptEdits', 'bypass', null]) {
      expect(conversationToolLimits({ chatOptions: { permissionMode } })).toEqual({ readOnly: false, todos: true })
      expect(conversationReadOnly({ chatOptions: { permissionMode } })).toBe(false)
    }
    expect(conversationReadOnly({ planOnly: true })).toBe(true)
    expect(conversationReadOnly({ discussionId: 'group' })).toBe(true)
    expect(conversationReadOnly({ workspaceReadOnly: true })).toBe(true)
    expect(conversationReadOnly({})).toBe(false)
  })

  it('blocks browser and terminal actions once a running chat turns to plan or read-only, while read-only tools keep working', async () => {
    const calls: Array<[string, string]> = []
    let restricted = true
    let checks = 0
    const server = createMcpHandler({
      preview: checkPreviewFile,
      restricted: async () => {
        checks++
        return restricted
      },
      browser: { call: async (kind) => { calls.push(['browser', kind]); return { text: `did ${kind}` } } },
      terminal: { call: async (kind) => { calls.push(['terminal', kind]); return { text: `did ${kind}` } } }
    })
    // The chat was writable when the server started, so its acting tools are registered.
    const listed = (await server(frame('tools/list')))?.result as { tools: { name: string }[] }
    expect(listed.tools.map((tool) => tool.name)).toEqual(expect.arrayContaining(['browser_navigate', 'browser_click', 'browser_tabs', 'terminal_run', 'terminal_stop']))
    const blocked: Array<[string, Record<string, unknown>]> = [
      ['browser_navigate', { url: 'https://example.test/' }],
      ['browser_click', { ref: 'e1' }],
      // Opening, switching or closing a tab acts, so the specs do not mark browser_tabs read-only.
      ['browser_tabs', { action: 'new', url: 'https://example.test/' }],
      ['terminal_run', { command: 'rm -rf build' }],
      ['terminal_stop', { id: '11111111-1111-4111-8111-111111111111' }]
    ]
    for (const [name, args] of blocked) {
      const response = await server(frame('tools/call', { name, arguments: args }))
      expect(response?.result).toEqual({ content: [{ type: 'text', text: expect.stringContaining('规划或只读模式') }], isError: true })
    }
    expect(calls).toEqual([])
    expect(checks).toBe(blocked.length)
    // Tools the specs mark read-only neither consult the restriction nor fail.
    const snapshot = await server(frame('tools/call', { name: 'browser_snapshot', arguments: {} }))
    expect(snapshot?.result).toEqual({ content: [{ type: 'text', text: 'did snapshot' }], isError: false })
    const read = await server(frame('tools/call', { name: 'terminal_read', arguments: { id: '11111111-1111-4111-8111-111111111111' } }))
    expect(read?.result).toEqual({ content: [{ type: 'text', text: 'did read' }], isError: false })
    expect(checks).toBe(blocked.length)
    expect(calls).toEqual([['browser', 'snapshot'], ['terminal', 'read']])
    // Back in a writable mode the same tools act again.
    restricted = false
    const run = await server(frame('tools/call', { name: 'terminal_run', arguments: { command: 'npm test' } }))
    expect(run?.result).toEqual({ content: [{ type: 'text', text: 'did run' }], isError: false })
    const navigate = await server(frame('tools/call', { name: 'browser_navigate', arguments: { url: 'https://example.test/' } }))
    expect(navigate?.result).toEqual({ content: [{ type: 'text', text: 'did navigate' }], isError: false })
    expect(calls).toEqual([['browser', 'snapshot'], ['terminal', 'read'], ['terminal', 'run'], ['browser', 'navigate']])
    // A check that cannot reach core blocks the action instead of letting it through.
    const failing = createMcpHandler({
      preview: checkPreviewFile,
      restricted: async () => { throw new Error('core unavailable') },
      terminal: { call: async () => ({ text: 'must not run' }) }
    })
    const refused = await failing(frame('tools/call', { name: 'terminal_run', arguments: { command: 'npm test' } }))
    expect(refused?.result).toMatchObject({ isError: true, content: [{ text: expect.stringContaining('规划或只读模式') }] })
  })

  it('answers the handshake with the client version and a tools capability', async () => {
    const response = await handle(frame('initialize', { protocolVersion: '2025-03-26', capabilities: {} }))
    expect(response?.result).toMatchObject({ protocolVersion: '2025-03-26', capabilities: { tools: {} } })
    expect(await handle(notification('notifications/initialized'))).toBeNull()
  })

  it('lists the preview tool alone without a conversation', async () => {
    const response = await handle(frame('tools/list'))
    expect(response?.result).toEqual({ tools: [expect.objectContaining({ name: 'show_preview', annotations: expect.objectContaining({ readOnlyHint: true }) })] })
  })

  it('adds the browser tools for a conversation, checks their arguments, and passes a screenshot through', async () => {
    const called: Array<[string, unknown]> = []
    const chat = createMcpHandler({
      preview: checkPreviewFile,
      browser: {
        call: async (kind, args) => {
          called.push([kind, args])
          return kind === 'screenshot' ? { text: '截图已保存', image: { data: 'AAAA', mimeType: 'image/jpeg' } } : { text: `did ${kind}` }
        }
      }
    })
    const listed = (await chat(frame('tools/list')))?.result as { tools: { name: string; annotations: { readOnlyHint: boolean } }[] }
    expect(listed.tools.map((tool) => tool.name)).toEqual(['show_preview', 'browser_navigate', 'browser_snapshot', 'browser_screenshot', 'browser_click', 'browser_type', 'browser_press', 'browser_hover', 'browser_scroll', 'browser_select', 'browser_wait', 'browser_tabs', 'browser_console', 'browser_upload', 'browser_downloads'])
    expect(listed.tools.find((tool) => tool.name === 'browser_snapshot')?.annotations.readOnlyHint).toBe(true)
    const bad = await chat(frame('tools/call', { name: 'browser_click', arguments: { ref: 'nope' } }))
    expect(bad?.result).toMatchObject({ isError: true, content: [{ text: expect.stringContaining('参数不对') }] })
    expect(called).toEqual([])
    const shot = await chat(frame('tools/call', { name: 'browser_screenshot', arguments: { fullPage: true } }))
    expect(shot?.result).toEqual({ content: [{ type: 'image', data: 'AAAA', mimeType: 'image/jpeg' }, { type: 'text', text: '截图已保存' }], isError: false })
    expect(called).toEqual([['screenshot', { fullPage: true }]])
    const unknown = await chat(frame('tools/call', { name: 'browser_fly', arguments: {} }))
    expect(unknown?.error?.code).toBe(-32602)
  })

  it('stores a picture it shows, so a client without the file can show it, and stores no page', async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'antumi-preview-'))
    try {
      // Made by core at its start, before any agent runs.
      mkdirSync(path.join(dir, 'attachments'))
      const store = new AttachmentStore(path.join(dir, 'attachments'))
      const stored = createMcpHandler({ preview: storingPreview(store) })
      const shot = path.join(dir, 'shot.png')
      writeFileSync(shot, pngBytes(4, 3))
      const page = path.join(dir, 'index.html')
      writeFileSync(page, '<h1>hi</h1>')
      const one = await stored(frame('tools/call', { name: 'show_preview', arguments: { path: shot } }))
      const text = resultText(one)
      const { images } = takeImageMarkers(text)
      expect(images).toEqual([{ id: expect.stringMatching(/^[0-9a-f]{64}\.png$/), width: 4, height: 3 }])
      expect(await store.info(images[0]!.id)).toMatchObject({ width: 4, height: 3 })
      const set = await stored(frame('tools/call', { name: 'show_preview', arguments: { files: [{ path: page }, { path: shot }] } }))
      expect(takeImageMarkers(resultText(set)).images).toHaveLength(1)
      // Not an image the store can read: shown from its path all the same.
      writeFileSync(shot, 'png bytes')
      const unreadable = await stored(frame('tools/call', { name: 'show_preview', arguments: { path: shot } }))
      expect(unreadable?.result).toMatchObject({ isError: false })
      expect(takeImageMarkers(resultText(unreadable)).images).toEqual([])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('shows an HTML file or a picture that exists, and refuses anything else', async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'antumi-preview-'))
    try {
      const page = path.join(dir, 'index.html')
      writeFileSync(page, '<h1>hi</h1>')
      const ok = await handle(frame('tools/call', { name: 'show_preview', arguments: { path: page } }))
      expect(ok?.result).toMatchObject({ isError: false, content: [{ text: expect.stringContaining('页面') }] })
      const shot = path.join(dir, 'Shot.PNG')
      writeFileSync(shot, 'png bytes')
      const picture = await handle(frame('tools/call', { name: 'show_preview', arguments: { path: shot } }))
      expect(picture?.result).toMatchObject({ isError: false, content: [{ text: expect.stringContaining('图片') }] })
      const missing = await handle(frame('tools/call', { name: 'show_preview', arguments: { path: path.join(dir, 'gone.html') } }))
      expect(missing?.result).toMatchObject({ isError: true, content: [{ text: expect.stringContaining('文件不存在') }] })
      const other = await handle(frame('tools/call', { name: 'show_preview', arguments: { path: path.join(dir, 'notes.md') } }))
      expect(other?.result).toMatchObject({ isError: true, content: [{ text: expect.stringContaining('.png') }] })
      const relative = await handle(frame('tools/call', { name: 'show_preview', arguments: { path: 'index.html' } }))
      expect(relative?.result).toMatchObject({ isError: true })
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('shows a set of files at once, laid out where they fit, or none if one is missing', async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'antumi-preview-'))
    try {
      const before = path.join(dir, 'before.png')
      const after = path.join(dir, 'after.png')
      const page = path.join(dir, 'page.html')
      for (const file of [before, after, page]) writeFileSync(file, 'x')
      const call = (args: object) => handle(frame('tools/call', { name: 'show_preview', arguments: args }))
      const pair = await call({ title: '改动前后', files: [{ path: before, title: '前' }, { path: after, title: '后' }] })
      expect(pair?.result).toMatchObject({ isError: false, content: [{ text: expect.stringContaining('2 个文件，并排') }] })
      const mixed = await call({ files: [{ path: before }, { path: page }], layout: 'grid' })
      expect(mixed?.result).toMatchObject({ isError: false, content: [{ text: expect.stringContaining('改成了页签') }] })
      const missing = await call({ files: [{ path: before }, { path: path.join(dir, 'gone.png') }] })
      expect(missing?.result).toMatchObject({ isError: true, content: [{ text: expect.stringContaining('gone.png') }] })
      expect((await call({ path: before, files: [{ path: after }] }))?.result).toMatchObject({ isError: true, content: [{ text: expect.stringContaining('二选一') }] })
      expect((await call({}))?.result).toMatchObject({ isError: true })
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('rejects unknown tools, unknown methods and garbage', async () => {
    expect((await handle(frame('tools/call', { name: 'rm_rf' })))?.error?.code).toBe(-32602)
    expect((await handle(frame('resources/list')))?.error?.code).toBe(-32601)
    expect((await handle('{oops'))?.error?.code).toBe(-32700)
  })
})
