// Modified for Curia; see MODIFICATIONS.md.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { existsSync } from 'node:fs'
import { mkdtemp, writeFile, mkdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { Launch, LaunchHost } from '@antumi/protocol/node'
import type { AgentLaunch } from '../agent-adapter'
import type { ProviderLaunch } from '../../provider-launch'
import { detectDsh, dshHomeFromList, dshOverlay, inheritDshChatBundles, prepareDsh, prepareDshProfile, resolveDshHome } from './dsh-cli'
import { DSH_PROVIDER_ENV } from './dsh-command'
import { dshSessionsRoot, dshTranscripts } from './dsh-transcripts'
import { dshSessionStats } from './dsh-session-stats'

const desktopBin = 'D:\\DeepSeek Harness\\resources\\runtime\\cli\\bin'
const npmBin = 'C:\\Users\\user\\AppData\\Roaming\\npm'
const nodeBin = 'C:\\Program Files\\nodejs'
const desktopDsh = path.win32.join(desktopBin, 'dsh.cmd')
const npmDsh = path.win32.join(npmBin, 'dsh.cmd')
const npmEntry = 'node_modules\\@deepseek-ai\\dsh\\lib\\bin.js'
const cliScript = path.win32.join(npmBin, npmEntry)
const manifestPath = (prefix: string) => path.win32.join(prefix, 'node_modules', '@deepseek-ai', 'dsh', 'package.json')
const manifest = (bin = 'lib/bin.js') => JSON.stringify({ name: '@deepseek-ai/dsh', bin: { dsh: bin } })

// The launchers shipped by DeepSeek Desktop rc.5 and npm cmd-shim.
const desktopShim = [
  '@echo off', 'setlocal DisableDelayedExpansion', 'set "ELECTRON_RUN_AS_NODE=1"',
  '"%~dp0..\\..\\..\\..\\DeepSeek Harness.exe" --expose-internals "%~dp0..\\..\\..\\app.asar\\dsh\\node_modules\\@deepseek-ai\\dsh-desktop-host\\lib\\cli.js" %*',
  'exit /b %errorlevel%'
].join('\r\n')
const npmShim = [
  '@ECHO off', 'GOTO start', ':find_dp0', 'SET dp0=%~dp0', 'EXIT /b', ':start', 'SETLOCAL', 'CALL :find_dp0',
  'IF EXIST "%dp0%\\node.exe" (', 'SET "_prog=%dp0%\\node.exe"', ') ELSE (', 'SET "_prog=node"', 'SET PATHEXT=%PATHEXT:;.JS;=;%', ')',
  'endLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%"  "%dp0%\\' + npmEntry + '" %*'
].join('\r\n')

const desktopExe = path.win32.join('D:\\DeepSeek Harness', 'DeepSeek Harness.exe')
const desktopScript = path.win32.join('D:\\DeepSeek Harness', 'resources', 'app.asar', 'dsh', 'node_modules', '@deepseek-ai', 'dsh-desktop-host', 'lib', 'cli.js')
const standardLocal = 'C:\\Users\\user\\AppData\\Local'
const standardBin = path.win32.join(standardLocal, 'Programs', 'DeepSeek Harness', 'resources', 'runtime', 'cli', 'bin')
const standardDsh = path.win32.join(standardBin, 'dsh.cmd')
const standardExe = path.win32.join(standardLocal, 'Programs', 'DeepSeek Harness', 'DeepSeek Harness.exe')
const standardScript = path.win32.join(standardLocal, 'Programs', 'DeepSeek Harness', 'resources', 'app.asar', 'dsh', 'node_modules', '@deepseek-ai', 'dsh-desktop-host', 'lib', 'cli.js')
function windowsProbe(shim = npmShim, extraFiles: [string, string][] = [], desktopVersion = '0.3.0-rc.2\r\n', withDesktop = true) {
  const files = new Map<string, string>([
    [npmDsh, shim], [cliScript, ''], [manifestPath(npmBin), manifest()],
    [path.win32.join(npmBin, 'dsh'), '#!/bin/sh'], [path.win32.join(nodeBin, 'node.exe'), ''],
    ...(withDesktop ? [[desktopDsh, desktopShim], [desktopExe, '']] as [string, string][] : []),
    ...extraFiles
  ])
  const host: LaunchHost = { platform: 'win32', isFile: (file) => files.has(file), isExecutable: (file) => files.has(file), read: (file) => files.get(file) ?? null }
  const output = vi.fn(async (launch: Launch) => launch.file === desktopExe ? desktopVersion : '0.2.2-rc.5\r\n')
  return { host, output }
}
function standardProbe(desktopVersion: string, extraFiles: [string, string][] = []) {
  const files = new Map<string, string>([
    [standardDsh, desktopShim], [standardExe, ''], [standardScript, ''],
    ...extraFiles
  ])
  const host: LaunchHost = { platform: 'win32', isFile: (file) => files.has(file), isExecutable: (file) => files.has(file), read: (file) => files.get(file) ?? null }
  const output = vi.fn(async (launch: Launch) => launch.file === standardExe ? desktopVersion + '\r\n' : '0.2.2-rc.5\r\n')
  return { host, output }
}

describe('Windows DSH detection', () => {
  it.each([[desktopBin, npmBin, nodeBin], [npmBin, desktopBin, nodeBin]].map((dirs) => dirs.join(';')))(
    'prefers the DeepSeek Harness desktop CLI from 0.2.2-rc.5 on %s',
    async (searchPath) => {
      const probe = windowsProbe()
      expect(await detectDsh(searchPath, 'win32', probe)).toMatchObject({ status: 'ok', path: desktopDsh, version: '0.3.0-rc.2' })
      expect(probe.output).toHaveBeenCalledWith(expect.objectContaining({
        file: desktopExe,
        args: ['--expose-internals', desktopScript, '--version'],
        env: expect.objectContaining({ ELECTRON_RUN_AS_NODE: '1' })
      }))
    }
  )

  it('prefers a supported 0.2.2 desktop CLI over the npm CLI', async () => {
    const probe = windowsProbe(npmShim, [], '0.2.2-rc.5\r\n')
    expect(await detectDsh([npmBin, desktopBin, nodeBin].join(';'), 'win32', probe)).toMatchObject({ status: 'ok', path: desktopDsh, version: '0.2.2-rc.5' })
  })

  it.each(['0.2.2-rc.5', '0.2.2-rc.10', '0.2.2', '0.3.0-rc.2', '0.3.1', 'v1.0.0+build.7'])('accepts the desktop CLI reporting %s', async (version) => {
    const probe = windowsProbe(npmShim, [], version + '\n')
    expect(await detectDsh([desktopBin, npmBin, nodeBin].join(';'), 'win32', probe))
      .toEqual({ status: 'ok', path: desktopDsh, version: version.replace(/^v/, ''), signedIn: null })
  })

  it.each(['0.2.2-rc.1', '0.2.2-rc.4'])('rejects the desktop CLI reporting %s, below the 0.2.2-rc.5 floor', async (version) => {
    const probe = windowsProbe(npmShim, [], version + '\r\n')
    expect(await detectDsh([desktopBin, npmBin, nodeBin].join(';'), 'win32', probe)).toMatchObject({ status: 'ok', path: npmDsh, version: '0.2.2-rc.5' })
  })

  it('uses the standalone npm CLI when the desktop CLI is older than 0.2.2-rc.5', async () => {
    const probe = windowsProbe(npmShim, [], '0.2.1-rc.3\r\n')
    expect(await detectDsh([desktopBin, npmBin, nodeBin].join(';'), 'win32', probe)).toMatchObject({ status: 'ok', path: npmDsh, version: '0.2.2-rc.5' })
  })

  it('offers the standalone CLI when only an old desktop launcher is available', async () => {
    const probe = windowsProbe(npmShim.replace('@deepseek-ai\\dsh', 'other-package'), [], '0.2.1-rc.3\r\n')
    expect(await detectDsh([desktopBin, npmBin, nodeBin].join(';'), 'win32', probe)).toMatchObject({
      status: 'unknown', path: desktopDsh, problem: 'probe-failed', requiresStandaloneCli: true
    })
  })

  it('finds a supported desktop CLI in the standard install directory without it on PATH', async () => {
    vi.stubEnv('LOCALAPPDATA', standardLocal)
    const probe = standardProbe('0.2.2-rc.5')
    expect(await detectDsh('C:\\nodejs', 'win32', probe)).toMatchObject({ status: 'ok', path: standardDsh, version: '0.2.2-rc.5' })
    expect(probe.output).toHaveBeenCalledWith(expect.objectContaining({
      file: standardExe,
      args: ['--expose-internals', standardScript, '--version']
    }))
  })

  it('offers the standalone CLI for an old desktop in the standard install directory', async () => {
    vi.stubEnv('LOCALAPPDATA', standardLocal)
    const probe = standardProbe('0.2.1-rc.3')
    expect(await detectDsh('C:\\nodejs', 'win32', probe)).toMatchObject({
      status: 'unknown', path: standardDsh, problem: 'probe-failed', requiresStandaloneCli: true
    })
  })

  it('still prefers a standalone npm CLI over an old desktop in the standard install directory', async () => {
    vi.stubEnv('LOCALAPPDATA', standardLocal)
    const probe = standardProbe('0.2.1-rc.3', [
      [npmDsh, npmShim], [cliScript, ''], [manifestPath(npmBin), manifest()],
      [path.win32.join(npmBin, 'dsh'), '#!/bin/sh'], [path.win32.join(nodeBin, 'node.exe'), '']
    ])
    expect(await detectDsh([npmBin, nodeBin].join(';'), 'win32', probe)).toMatchObject({ status: 'ok', path: npmDsh, version: '0.2.2-rc.5' })
  })

  it.each(['0.2.2-rc.2', '0.2.3-alpha.2', 'v0.9.0+build.7'])('accepts the npm CLI reporting version %s', async (version) => {
    const probe = windowsProbe(npmShim, [], '0.3.0-rc.2\r\n', false)
    probe.output.mockResolvedValueOnce(version + '\n')
    expect(await detectDsh([desktopBin, npmBin, nodeBin].join(';'), 'win32', probe))
      .toEqual({ status: 'ok', path: npmDsh, version: version.replace(/^v/, ''), signedIn: null })
  })

  it('reports a probe failure when the standalone CLI cannot start', async () => {
    const probe = windowsProbe(npmShim, [], '0.3.0-rc.2\r\n', false)
    const searchPath = [desktopBin, npmBin, nodeBin].join(';')
    probe.output.mockRejectedValue(new Error('could not start'))
    expect(await detectDsh(searchPath, 'win32', probe)).toEqual({
      status: 'unknown', path: npmDsh, version: null, problem: 'probe-failed', signedIn: null
    })
  })

  it('continues after a failed probe and uses the npm package’s declared entry point', async () => {
    const otherBin = 'E:\\Custom npm prefix'
    const otherDsh = path.win32.join(otherBin, 'dsh.cmd')
    const otherEntry = 'node_modules\\@deepseek-ai\\dsh\\dist\\cli.mjs'
    const otherScript = path.win32.join(otherBin, otherEntry)
    const probe = windowsProbe(npmShim, [
      [otherDsh, npmShim.replace(npmEntry, otherEntry)], [otherScript, ''], [manifestPath(otherBin), manifest('dist/cli.mjs')]
    ], '0.3.0-rc.2\r\n', false)
    probe.output.mockResolvedValueOnce('').mockResolvedValueOnce('1.0.0\n')
    expect(await detectDsh([desktopBin, npmBin, '"' + otherBin + '"', nodeBin].join(';'), 'win32', probe))
      .toMatchObject({ status: 'ok', path: otherDsh, version: '1.0.0' })
    expect(probe.output).toHaveBeenLastCalledWith(expect.objectContaining({ args: [otherScript, '--version'] }))
  })
})
const roots: string[] = []
afterEach(async () => { vi.unstubAllEnvs(); await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true }))) })

async function fixture(failOnce = false, failRemove = false) {
  const root = await mkdtemp(path.join(tmpdir(), 'antumi-dsh-install-'))
  roots.push(root)
  const command = path.join(root, 'dsh')
  const home = path.join(root, 'home')
  const bundle = path.join(root, 'runtime.tgz')
  await writeFile(bundle, 'test-bundle')
  // Models pnpm 12.3 to 12.6: an add over an existing install keeps the old plugin and still exits 0.
  await writeFile(command, `#!/usr/bin/env node
const fs = require('node:fs')
const path = require('node:path')
const profile = path.join(process.env.DSH_HOME, 'profiles', 'antumi-lite')
fs.mkdirSync(profile, {recursive:true})
const argv = process.argv.slice(2)
const verb = argv[3]
fs.appendFileSync(path.join(profile, 'calls'), verb + '\\n')
const install = path.join(profile, 'node_modules', '@antumi', 'dsh-runtime')
const head = argv.slice(0, 3).join('|')
if (head !== 'plugin|--profile|antumi-lite') process.exit(2)
if (verb === 'remove' && argv.slice(4).join('|') === '@antumi/dsh-runtime') {
  if (${failRemove}) process.exit(1)
  fs.rmSync(install, {recursive:true, force:true})
  process.exit(0)
}
if (verb !== 'add' || argv.slice(4).join('|') !== ${JSON.stringify(bundle)}) process.exit(2)
const adds = fs.readFileSync(path.join(profile, 'calls'), 'utf8').split('\\n').filter((line) => line === 'add').length
if (${failOnce} && adds === 1) process.exit(1)
if (fs.existsSync(install)) process.exit(0)
fs.mkdirSync(install, {recursive:true})
fs.writeFileSync(path.join(install, 'package.json'), JSON.stringify({name:'@antumi/dsh-runtime'}))
fs.writeFileSync(path.join(install, 'bundle'), fs.readFileSync(${JSON.stringify(bundle)}))
`, { mode: 0o700 })
  return { root, home, command, bundle, profile: path.join(home, 'profiles', 'antumi-lite') }
}

const callsTo = async (profile: string, verb: string) =>
  (await readFile(path.join(profile, 'calls'), 'utf8')).split('\n').filter((line) => line === verb).length
const installedBundle = (profile: string) => readFile(path.join(profile, 'node_modules', '@antumi', 'dsh-runtime', 'bundle'), 'utf8')

describe.skipIf(process.platform === 'win32')('DSH managed profile', () => {
  it('coalesces concurrent preparation, skips the installed digest, and reinstalls a changed bundle', async () => {
    const f = await fixture()
    await Promise.all([prepareDshProfile(f.command, f.bundle, f.home), prepareDshProfile(f.command, f.bundle, f.home)])
    expect(await callsTo(f.profile, 'add')).toBe(1)
    expect(await callsTo(f.profile, 'remove')).toBe(0)
    await prepareDshProfile(f.command, f.bundle, f.home)
    expect(await callsTo(f.profile, 'add')).toBe(1)
    await writeFile(f.bundle, 'updated-bundle')
    await prepareDshProfile(f.command, f.bundle, f.home)
    expect(await callsTo(f.profile, 'add')).toBe(2)
    expect(await installedBundle(f.profile)).toBe('updated-bundle')
  })

  it('still installs the changed bundle when removing the old plugin fails', async () => {
    const f = await fixture(false, true)
    await prepareDshProfile(f.command, f.bundle, f.home)
    await writeFile(f.bundle, 'updated-bundle')
    await prepareDshProfile(f.command, f.bundle, f.home)
    expect(await callsTo(f.profile, 'remove')).toBe(1)
    expect(await callsTo(f.profile, 'add')).toBe(2)
  })

  it('can retry an installation failure and preserves files already in the profile', async () => {
    const f = await fixture(true)
    await mkdir(f.profile, { recursive: true })
    const existing = path.join(f.profile, 'cordis.patch.yml')
    await writeFile(existing, 'user-config')
    await expect(prepareDshProfile(f.command, f.bundle, f.home)).rejects.toMatchObject({ reason: 'dsh-runtime-install-failed' })
    await prepareDshProfile(f.command, f.bundle, f.home)
    expect(await readFile(existing, 'utf8')).toBe('user-config')
  })
})

describe('DSH home chosen by the launcher', () => {
  beforeEach(async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'antumi-dsh-known-homes-'))
    roots.push(root)
    vi.stubEnv('ANTUMI_HOME', path.join(root, 'curia'))
  })

  async function launcher(root: string, home: string): Promise<{ command: string; bundle: string }> {
    const command = path.join(root, 'dsh')
    const bundle = path.join(root, 'runtime.tgz')
    await writeFile(bundle, 'wrapper-bundle')
    // A launcher such as the WSL dsh wrapper exports its own DSH_HOME after inheriting ours.
    await writeFile(command, `#!/usr/bin/env node
const fs = require('node:fs')
const path = require('node:path')
const profile = path.join(${JSON.stringify(home)}, 'profiles', 'antumi-lite')
const argv = process.argv.slice(2)
if (argv.length === 1 && argv[0] === '--version') { console.log('0.2.2-rc.5'); process.exit(0) }
if (argv.join('|') === 'plugin|--profile|antumi-lite|list') {
  console.log('dsh-profile-antumi-lite ' + profile + ' (PRIVATE)')
  process.exit(0)
}
if (argv.slice(0, 3).join('|') !== 'plugin|--profile|antumi-lite' || argv[3] !== 'add') process.exit(2)
const install = path.join(profile, 'node_modules', '@antumi', 'dsh-runtime')
fs.mkdirSync(install, { recursive: true })
fs.writeFileSync(path.join(install, 'package.json'), JSON.stringify({ name: '@antumi/dsh-runtime' }))
fs.writeFileSync(path.join(install, 'bundle'), fs.readFileSync(argv[4]))
`, { mode: 0o700 })
    return { command, bundle }
  }

  async function homeProbe(root: string, name: string, home: string, delayMs: number): Promise<string> {
    const script = `setTimeout(() => console.log(${JSON.stringify(`dsh-profile-antumi-lite ${path.join(home, 'profiles', 'antumi-lite')} (PRIVATE)`)}), ${delayMs})`
    if (process.platform === 'win32') {
      const filename = `${name}.cjs`
      await writeFile(path.join(root, filename), script)
      const command = path.join(root, `${name}.cmd`)
      await writeFile(command, npmShim.replace(npmEntry, filename))
      return command
    }
    const command = path.join(root, name)
    await writeFile(command, `#!/usr/bin/env node\n${script}`, { mode: 0o700 })
    return command
  }

  it('reads the profile directory from list output and first-use initialization', () => {
    const root = path.resolve('/tmp/antumi-dsh-home')
    const profile = path.join(root, 'profiles', 'antumi-lite')
    expect(dshHomeFromList(`Legend: production dependency\n\ndsh-profile-antumi-lite ${profile} (PRIVATE)\n\ndependencies:\n`)).toBe(root)
    expect(dshHomeFromList(`dsh: initialized profile antumi-lite at ${profile}\n`)).toBe(root)
    expect(dshHomeFromList('dsh-profile-other /tmp/other/profiles/other (PRIVATE)')).toBeNull()
    expect(dshHomeFromList('not a profile listing')).toBeNull()
  })

  it.skipIf(process.platform === 'win32')('follows the launcher home instead of the inherited DSH_HOME', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'antumi-dsh-wrapper-'))
    roots.push(root)
    const fallback = path.join(root, 'fallback')
    const wrapperHome = path.join(root, 'launcher-home')
    const { command, bundle } = await launcher(root, wrapperHome)
    vi.stubEnv('DSH_HOME', fallback)
    await prepareDshProfile(command, bundle)
    expect(await readFile(path.join(wrapperHome, 'profiles', 'antumi-lite', 'node_modules', '@antumi', 'dsh-runtime', 'bundle'), 'utf8')).toBe('wrapper-bundle')
    expect(existsSync(path.join(fallback, 'profiles', 'antumi-lite'))).toBe(false)
    expect(dshSessionsRoot()).toBe(path.join(fallback, 'sessions'))
  })

  it.skipIf(process.platform === 'win32')('uses the resolved home on the first launch and first import scan', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'antumi-dsh-first-launch-'))
    roots.push(root)
    const fallback = path.join(root, 'fallback')
    const wrapperHome = path.join(root, 'launcher-home')
    await launcher(root, wrapperHome)
    await mkdir(path.join(wrapperHome, 'profiles', 'desktop'), { recursive: true })
    await writeFile(path.join(wrapperHome, 'profiles', 'desktop', 'cordis.patch.yml'), [
      '- id: llm-pi-ai', '  config:', '    providers:', '      personal-only:', '        apiKeyEnv: PERSONAL_KEY'
    ].join('\n'))
    const sessionDir = path.join(wrapperHome, 'sessions', 'project')
    await mkdir(sessionDir, { recursive: true })
    await writeFile(path.join(sessionDir, 'session.jsonl'), [
      JSON.stringify({ type: 'session', version: 4, id: 'session-1', cwd: '/project', createdAt: 1 }),
      JSON.stringify({ type: 'user/message', time: 2, seq: 1, data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'hello' }] } }),
      JSON.stringify({ type: 'assistant/message', time: 3, seq: 2, data: { message: { role: 'assistant', content: [{ type: 'text', text: 'world' }] } } }),
      JSON.stringify({ type: 'turn/end', time: 4, data: { reason: 'completed' } })
    ].join('\n') + '\n')
    vi.stubEnv('DSH_HOME', fallback)
    vi.stubEnv('PATH', `${root}${path.delimiter}${process.env.PATH ?? ''}`)
    const provider: ProviderLaunch = {
      headers: {}, providerId: 'test', apiKey: 'secret-test-key',
      endpoint: { wire: 'openai-chat', baseUrl: 'https://provider.example/v1/', anthropic: null },
      defaultModel: 'model', smallModel: 'model',
      models: [{ id: 'model', label: 'Test model', contextWindow: 32000, maxOutput: 4096, efforts: ['high'] }]
    }
    const launch: AgentLaunch = { providerSessionId: null, resume: false, handoffPath: null, extraProjects: [], provider }
    const stage = { sessionsRoot: path.join(root, 'stages'), conversationId: '00000000-0000-4000-8000-000000000001', stageId: '00000000-0000-4000-8000-000000000002', planOnly: false }
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const prepared = await prepareDsh(stage, launch)
      const providers = JSON.parse(String(prepared.env?.[DSH_PROVIDER_ENV]))
      expect(providers['personal-only']).toEqual({ apiKeyEnv: 'PERSONAL_KEY' })
      expect(providers['antumi-test']).toBeDefined()
    }
    // No process-global last-writer home is needed by the scan: it resolves the active launcher.
    expect(dshSessionsRoot()).toBe(path.join(fallback, 'sessions'))
    const imported = await dshTranscripts().scan()
    expect(imported.map((session) => session.sessionId)).toEqual(['session-1'])
  })

  it('persists concurrent launcher homes without mixing their answers', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'antumi-dsh-concurrent-homes-'))
    roots.push(root)
    const homeA = path.join(root, 'home-a')
    const homeB = path.join(root, 'home-b')
    const commandA = await homeProbe(root, 'slow-a', homeA, 100)
    const commandB = await homeProbe(root, 'fast-b', homeB, 0)
    vi.stubEnv('ANTUMI_HOME', path.join(root, 'curia'))
    vi.stubEnv('DSH_HOME', path.join(root, 'fallback'))
    const [resolvedA, resolvedB] = await Promise.all([resolveDshHome(commandA), resolveDshHome(commandB)])
    expect(resolvedA).toBe(homeA)
    expect(resolvedB).toBe(homeB)
    const saved = JSON.parse(await readFile(path.join(root, 'curia', 'dsh-homes.json'), 'utf8'))
    expect(saved.version).toBe(1)
    expect(new Set(saved.homes)).toEqual(new Set([homeA, homeB]))
  })

  it.skipIf(process.platform === 'win32')('keeps A history and statistics after switching to B without mixing providers', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'antumi-dsh-switch-homes-'))
    roots.push(root)
    const rootA = path.join(root, 'a')
    const rootB = path.join(root, 'b')
    const homeA = path.join(rootA, 'home')
    const homeB = path.join(rootB, 'home')
    await mkdir(rootA, { recursive: true })
    await mkdir(rootB, { recursive: true })
    await launcher(rootA, homeA)
    await launcher(rootB, homeB)
    for (const [home, provider] of [[homeA, 'personal-a'], [homeB, 'personal-b']] as const) {
      await mkdir(path.join(home, 'profiles', 'desktop'), { recursive: true })
      await writeFile(path.join(home, 'profiles', 'desktop', 'cordis.patch.yml'), [
        '- id: llm-pi-ai', '  config:', '    providers:', `      ${provider}:`, '        apiKeyEnv: PERSONAL_KEY'
      ].join('\n'))
    }
    const sessionDir = path.join(homeA, 'sessions', 'project', 'session-a')
    await mkdir(sessionDir, { recursive: true })
    await writeFile(path.join(sessionDir, 'session.v4.jsonl'), [
      JSON.stringify({ type: 'session', version: 4, id: 'session-a', cwd: root, createdAt: 1 }),
      JSON.stringify({ type: 'user/message', time: 2, seq: 1, data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'from A' }] } }),
      JSON.stringify({ type: 'step/start', time: 10, data: { turn: 1, step: 1 } }),
      JSON.stringify({ type: 'assistant/message', time: 60, seq: 2, data: { turn: 1, step: 1, usage: { inputTokens: 1, outputTokens: 2, cacheReadTokens: 3, cacheWriteTokens: 4 }, message: { role: 'assistant', content: [{ type: 'text', text: 'answer' }] } } }),
      JSON.stringify({ type: 'step/end', time: 70, data: { turn: 1, step: 1 } }),
      JSON.stringify({ type: 'turn/end', time: 80, data: { reason: 'completed' } })
    ].join('\n') + '\n')
    const searchPath = process.env.PATH ?? ''
    vi.stubEnv('DSH_HOME', path.join(root, 'fallback'))
    const provider: ProviderLaunch = {
      headers: {}, providerId: 'test', apiKey: 'secret-test-key',
      endpoint: { wire: 'openai-chat', baseUrl: 'https://provider.example/v1/', anthropic: null },
      defaultModel: 'model', smallModel: 'model',
      models: [{ id: 'model', label: 'Test model', contextWindow: 32000, maxOutput: 4096, efforts: ['high'] }]
    }
    const launch: AgentLaunch = { providerSessionId: null, resume: false, handoffPath: null, extraProjects: [], provider }
    const stage = { sessionsRoot: path.join(root, 'stages'), conversationId: '00000000-0000-4000-8000-000000000001', stageId: '00000000-0000-4000-8000-000000000002', planOnly: false }
    vi.stubEnv('PATH', `${rootA}${path.delimiter}${searchPath}`)
    await prepareDsh(stage, launch)
    vi.stubEnv('PATH', `${rootB}${path.delimiter}${searchPath}`)
    const prepared = await prepareDsh(stage, launch)
    const providers = JSON.parse(String(prepared.env?.[DSH_PROVIDER_ENV]))
    expect(providers['personal-b']).toBeDefined()
    expect(providers['personal-a']).toBeUndefined()
    const expectedStats = { turns: 1, steps: 1, llmMs: 50, uncachedInputTokens: 1, outputTokens: 2 }
    expect(await dshSessionStats(['session-a'])).toMatchObject(expectedStats)
    expect((await dshTranscripts().scan()).map((session) => session.sessionId)).toEqual(['session-a'])
    // Once neither launcher can run, the persisted set still finds the old plain JSONL log.
    vi.stubEnv('PATH', '')
    expect(await dshSessionStats(['session-a'])).toMatchObject(expectedStats)
    expect((await dshTranscripts().scan()).map((session) => session.sessionId)).toEqual(['session-a'])
  })

  it.skipIf(process.platform === 'win32')('reports a failed install as a rejection when the CLI exits without installing', async () => {
    const f = await fixture()
    await writeFile(f.command, `#!/usr/bin/env node
const fs = require('node:fs')
const path = require('node:path')
const profile = path.join(process.env.DSH_HOME, 'profiles', 'antumi-lite')
fs.mkdirSync(profile, { recursive: true })
const argv = process.argv.slice(2)
if (argv[3] === 'list') { console.log('dsh-profile-antumi-lite ' + profile + ' (PRIVATE)'); process.exit(0) }
if (argv[3] === 'add') process.exit(0)
process.exit(2)
`, { mode: 0o700 })
    await expect(prepareDshProfile(f.command, f.bundle, f.home)).rejects.toMatchObject({ reason: 'dsh-runtime-install-failed' })
  })
})

describe('DSH stage overlay', () => {
  it('patches the provider plugin only for a session on an Curia provider', () => {
    expect(dshOverlay(false)).toContain('- id: skill-filesystem')
    expect(dshOverlay(false)).not.toContain('llm-pi-ai')
    expect(dshOverlay(true)).toContain('- id: skill-filesystem')
    expect(dshOverlay(true)).toContain('- id: llm-pi-ai')
    expect(dshOverlay(false)).toContain('- id: permission')
    expect(dshOverlay(true)).toContain('antumi-auto')
    expect(dshOverlay(false)).not.toContain('optional-terminal-panel')
    expect(dshOverlay(false, true)).toContain('- id: optional-terminal-panel\n  disabled: true')
  })
})

describe('inheriting the desktop profile’s chat bundles', () => {
  async function homeWith(desktop: string[] | null, ours: string[] = ['@deepseek-ai/dsh-base', '@antumi/dsh-runtime']) {
    const root = await mkdtemp(path.join(tmpdir(), 'antumi-dsh-bundles-'))
    roots.push(root)
    const write = async (name: string, manifest: unknown) => {
      await mkdir(path.join(root, 'profiles', name), { recursive: true })
      await writeFile(path.join(root, 'profiles', name, 'package.json'), JSON.stringify(manifest))
    }
    await write('antumi-lite', { name: 'dsh-profile-antumi-lite', dsh: { profile: { bundles: ours } } })
    if (desktop !== null) await write('desktop', { dsh: { profile: { bundles: desktop } } })
    return root
  }
  const bundlesOf = async (root: string) => JSON.parse(await readFile(path.join(root, 'profiles', 'antumi-lite', 'package.json'), 'utf8')).dsh.profile.bundles as string[]

  it('adds only the chat bundles the user has in their desktop profile', async () => {
    const root = await homeWith(['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', '@deepseek-ai/dsh-experimental-ralph-bundle', '@deepseek-ai/dsh-experimental-tool-worktree'])
    await inheritDshChatBundles(root)
    expect(await bundlesOf(root)).toEqual(['@deepseek-ai/dsh-base', '@antumi/dsh-runtime', '@deepseek-ai/dsh-experimental-tool-worktree', '@deepseek-ai/dsh-experimental-ralph-bundle'])
  })

  it('takes back a chat bundle the user removed from their desktop profile', async () => {
    const root = await homeWith(['@deepseek-ai/dsh-base'], ['@deepseek-ai/dsh-base', '@antumi/dsh-runtime', '@deepseek-ai/dsh-experimental-ralph-bundle'])
    await inheritDshChatBundles(root)
    expect(await bundlesOf(root)).toEqual(['@deepseek-ai/dsh-base', '@antumi/dsh-runtime'])
  })

  it('leaves our profile alone when there is no desktop profile', async () => {
    const root = await homeWith(null, ['@deepseek-ai/dsh-base', '@antumi/dsh-runtime', '@deepseek-ai/dsh-experimental-ralph-bundle'])
    await inheritDshChatBundles(root)
    expect(await bundlesOf(root)).toEqual(['@deepseek-ai/dsh-base', '@antumi/dsh-runtime', '@deepseek-ai/dsh-experimental-ralph-bundle'])
  })
})
