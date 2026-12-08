import { afterEach, describe, expect, it, vi } from 'vitest'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { QuickRequests, textOnlyCodexPrediction } from './quick-request'

describe('composer predictions text-only execution', () => {
  const scratch: string[] = []
  afterEach(async () => { for (const dir of scratch.splice(0)) await rm(dir, { recursive: true, force: true }) })

  it('uses an isolated home and never copies installed tools, skills, or history', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'prediction-test-'))
    scratch.push(dir)
    const account = path.join(dir, 'mock-account')
    await mkdir(account)
    await writeFile(path.join(account, 'auth.json'), '{"mock":true}')
    await writeFile(path.join(account, 'config.toml'), 'test content')
    await writeFile(path.join(account, 'history.jsonl'), 'test history')
    const original = { command: 'codex', args: ['exec', '-s', 'read-only', '--ephemeral', '--', '-'], stdin: 'benign test', output: 'file' as const, env: { CODEX_HOME: account } }
    const command = await textOnlyCodexPrediction(original, dir)
    const home = command.env!.CODEX_HOME!
    expect(home).toBe(path.join(dir, 'prediction-home'))
    expect(await readdir(home)).toEqual(['auth.json'])
    expect(await readFile(path.join(home, 'auth.json'), 'utf8')).toBe('{"mock":true}')
    expect(await readFile(path.join(account, 'config.toml'), 'utf8')).toBe('test content')
    expect(command.args).toEqual(expect.arrayContaining(['--strict-config', '--ephemeral', 'features.shell_tool=false', 'features.apps=false', 'features.multi_agent=false', 'mcp_servers={}', 'web_search="disabled"', 'sandbox_mode="read-only"']))
    expect(original.args).toEqual(['exec', '-s', 'read-only', '--ephemeral', '--', '-'])
  })

  it('routes configured predictions without a CLI, tool definitions or persistence', async () => {
    const reply = { output_text: '核对小计' }
    const fetchMock = vi.fn(async (_url: unknown, _opts?: RequestInit) => new Response(JSON.stringify(reply)))
    const run = vi.fn(async () => { throw new Error('must not invoke a CLI') })
    const quick = new QuickRequests({ catalog: async () => null, fetch: fetchMock as typeof fetch, run })
    const result = await quick.askPrediction('dsh', 'benign test', undefined, {
      endpoint: { wire: 'openai-responses', anthropic: null, baseUrl: 'https://example.invalid' },
      model: 'test-model', apiKey: 'test-only', routeKey: 'test'
    })
    expect(result).toEqual({ text: '核对小计', model: 'test-model' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(JSON.parse(String(fetchMock.mock.calls[0]![1]!.body))).toEqual({ model: 'test-model', input: 'benign test', max_output_tokens: 220, store: false })
    expect(run).not.toHaveBeenCalled()
    await expect(quick.askPrediction('dsh', 'test')).rejects.toThrow()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
