// Drives smoke-dsh-catalog.mjs against a fake DSH CLI: no installed DSH, real profile or network.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'

const repo = fileURLToPath(new URL('../', import.meta.url))
const smoke = path.join(repo, 'scripts/smoke-dsh-catalog.mjs')
const fixtures = []

const FAKE_DSH = [
  "import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'",
  "import path from 'node:path'",
  "import { createInterface } from 'node:readline'",
  '',
  'const argv = process.argv.slice(2)',
  'const flag = (name) => { const index = argv.indexOf(name); return index === -1 ? undefined : argv[index + 1] }',
  "const log = (entry) => { if (process.env.CATALOG_TEST_LOG) appendFileSync(process.env.CATALOG_TEST_LOG, JSON.stringify(entry) + '\\n') }",
  'const home = process.env.DSH_HOME',
  "if (!home) { process.stderr.write('fake dsh: DSH_HOME is required\\n'); process.exit(1) }",
  "const profile = flag('--profile')",
  '',
  "if (argv[0] === 'plugin') {",
  "  if (!profile) { process.stderr.write('fake dsh: missing --profile\\n'); process.exit(1) }",
  "  mkdirSync(path.join(home, 'profiles', profile), { recursive: true })",
  "  log({ mode: 'plugin', profile, args: argv })",
  '  process.exit(0)',
  '}',
  '',
  "if (!profile || !existsSync(path.join(home, 'profiles', profile))) {",
  "  process.stderr.write('dsh: profile \"' + profile + '\" does not exist\\n')",
  '  process.exit(1)',
  '}',
  "const patchFile = path.join(home, 'profiles', profile, 'cordis.patch.yml')",
  "const native = existsSync(patchFile) ? JSON.parse(readFileSync(patchFile, 'utf8'))[0].config.providers : {}",
  'const routed = process.env.ANTUMI_DSH_PROVIDER ? JSON.parse(process.env.ANTUMI_DSH_PROVIDER) : null',
  "log({ mode: 'boot', profile, patch: flag('--patch') ?? null, hasNativePatch: existsSync(patchFile), providerKeys: routed ? Object.keys(routed) : [] })",
  'const values = (providers) => Object.entries(providers).flatMap(([provider, config]) => config.models.map((model) => JSON.stringify([provider, model.id])))',
  "createInterface({ input: process.stdin }).on('line', (line) => {",
  '  if (!line.trim()) return',
  '  const frame = JSON.parse(line)',
  '  if (frame.id === undefined) return',
  '  let result',
  "  if (frame.method === 'initialize') result = { protocolVersion: 1, _meta: { antumiDshRuntime: 3 } }",
  "  else if (frame.method === '_antumi/models') result = { models: values(routed ?? native).map((value) => ({ value })) }",
  "  else if (frame.method === 'session/new') result = { sessionId: 'fake-session' }",
  "  else { process.stderr.write('fake dsh: unexpected method ' + frame.method + '\\n'); process.exit(1) }",
  "  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: frame.id, result }) + '\\n')",
  '})'
].join('\n')

function fixture(prefix) {
  const dir = mkdtempSync(path.join(tmpdir(), prefix))
  fixtures.push(dir)
  return dir
}

function runSmoke() {
  const root = fixture('curia-catalog-test-')
  const cli = path.join(root, 'fake-dsh.mjs')
  writeFileSync(cli, FAKE_DSH)
  const home = path.join(root, 'developer-home')
  const desktop = path.join(home, '.dsh', 'profiles', 'desktop')
  mkdirSync(desktop, { recursive: true })
  // A stand-in for the developer's real desktop profile: the smoke run must neither read this
  // provider into the isolated home nor modify the file.
  const decoy = JSON.stringify([{ id: 'llm-pi-ai', config: { providers: { 'leaked-fixture': {
    api: 'openai-completions', apiKeyEnv: 'LEAKED_FIXTURE_KEY', baseURL: 'http://127.0.0.1:1/v1',
    models: [{ id: 'leaked-model', name: 'Leaked Fixture', input: ['text'], contextWindow: 16_000, maxTokens: 2048 }]
  } } } }])
  const decoyFile = path.join(desktop, 'cordis.patch.yml')
  writeFileSync(decoyFile, decoy)
  const logFile = path.join(root, 'fake-dsh.log')
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(DSH_|ANTUMI_|CURIA_|CATALOG_TEST_LOG)/i.test(key)))
  const result = spawnSync(process.execPath, ['--import', 'tsx', smoke, cli], {
    cwd: repo,
    encoding: 'utf8',
    timeout: 120_000,
    env: { ...env, HOME: home, USERPROFILE: home, CATALOG_TEST_LOG: logFile }
  })
  const entries = existsSync(logFile) ? readFileSync(logFile, 'utf8').trim().split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line)) : []
  return { result, entries, decoy, decoyNow: readFileSync(decoyFile, 'utf8') }
}

afterAll(() => {
  for (const dir of fixtures) rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 })
})

describe('smoke-dsh-catalog profile contract', () => {
  it('installs and launches the same antumi-lite profile without touching real-home config', () => {
    const { result, entries, decoy, decoyNow } = runSmoke()
    expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0)
    expect(result.stdout).toContain('PASS catalog from a clean installed profile')
    expect(result.stdout).toContain('PASS native session with the Curia overlay')
    expect(result.stdout).toContain('PASS session routed through an Curia provider')

    const plugins = entries.filter((entry) => entry.mode === 'plugin')
    expect(plugins).toHaveLength(1)
    expect(plugins[0].profile).toBe('antumi-lite')
    expect(plugins[0].args).toContain('add')

    const boots = entries.filter((entry) => entry.mode === 'boot')
    expect(boots).toHaveLength(3)
    expect(boots.every((entry) => entry.profile === 'antumi-lite')).toBe(true)
    expect(boots[0]).toMatchObject({ patch: null, hasNativePatch: true, providerKeys: [] })
    expect(typeof boots[1].patch).toBe('string')
    expect(boots[1]).toMatchObject({ hasNativePatch: true, providerKeys: [] })
    expect(typeof boots[2].patch).toBe('string')
    expect(boots[2].providerKeys).toEqual(['antumi-fixture'])
    expect(decoyNow).toBe(decoy)
  })
})
