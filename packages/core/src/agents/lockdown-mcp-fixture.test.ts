import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'
import { CHANNEL_TOOL_NAMES } from '../channel-tools'

it('starts the optional CLI fixture and serves only scoped project tools without a CLI or account', () => {
  const base = mkdtempSync(path.join(os.tmpdir(), 'curia 工具 '))
  try {
    const root = path.join(base, 'project')
    const ready = path.join(base, 'ready.json')
    mkdirSync(root)
    writeFileSync(path.join(root, 'answer.ts'), 'export const answer = 42\n')
    writeFileSync(path.join(base, 'outside.txt'), 'outside fixture data')
    execFileSync('git', ['init', '-q', root])
    execFileSync('git', ['-C', root, 'add', 'answer.ts'])
    const loader = new URL('../../node_modules/tsx/dist/loader.mjs', import.meta.url).href
    const script = fileURLToPath(new URL('./lockdown-mcp-fixture.ts', import.meta.url))
    const run = (messages: object[]) => execFileSync(process.execPath, ['--import', loader, script, root, '--ready-file', ready], {
      input: messages.map((m) => JSON.stringify({ jsonrpc: '2.0', ...m })).join('\n') + '\n',
      encoding: 'utf8', timeout: 15_000, windowsHide: true
    }).trim().split('\n').map((line) => JSON.parse(line))
    const init = { id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } }
    const notification = { method: 'notifications/initialized' }
    expect(run([init, notification])).toMatchObject([{ id: 1, result: { protocolVersion: '2025-06-18' } }])
    expect(existsSync(ready)).toBe(false)
    const replies = run([init, notification, { id: 2, method: 'tools/list' },
      { id: 3, method: 'tools/call', params: { name: 'project_read', arguments: { path: 'project/answer.ts' } } },
      { id: 4, method: 'tools/call', params: { name: 'project_read', arguments: { path: 'project/../outside.txt' } } },
      { id: 5, method: 'tools/call', params: { name: 'preview', arguments: {} } }
    ])
    expect(JSON.parse(readFileSync(ready, 'utf8'))).toEqual({ ready: true })
    expect(replies.map((r) => r.id)).toEqual([1, 2, 3, 4, 5])
    expect(replies[1].result.tools.map((tool: { name: string }) => tool.name)).toEqual(CHANNEL_TOOL_NAMES)
    expect(replies[2].result).toMatchObject({ isError: false, content: [{ type: 'text', text: expect.stringContaining('export const answer = 42') }] })
    expect(replies[3].result.isError).toBe(true)
    expect(replies[4].result.isError).toBe(true)
    expect(JSON.stringify(replies)).not.toContain('outside fixture data')
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})
