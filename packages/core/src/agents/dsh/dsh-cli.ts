// Modified for Curia; see MODIFICATIONS.md.
import { refreshActiveAgentProxy, buildActiveAgentChildEnv } from '../../agent-proxy'
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { createHash } from 'node:crypto'
import { gte, valid } from 'semver'
import { z } from 'zod'
import { agentDescriptor, DSH_CONFIG_ENV, DSH_PROVIDER_KEY_ENV, type AgentCliInstallation, type ChatCatalog } from '@antumi/protocol'
import { launchFile, nodeLaunchHost, parseWindowsShim, resolveCommand, type Launch, type LaunchHost } from '@antumi/protocol/node'
import { findOnPath } from '../../environment-check'
import { Rejection } from '../../rejection'
import { AcpDriver } from '../acp/acp-driver'
import { probeChatCatalog } from '../../chat-catalog'
import type { AgentDetection, AgentLaunch, AgentStage } from '../agent-adapter'
import { dshDialect } from './dsh-dialect'
import { DSH_PROVIDER_ENV, dshCommand, dshProviderName, personalDshProviders } from './dsh-command'
import { configuredDshHome, rememberDshHome } from './dsh-home'

const execute = promisify(execFile)
const prepares = new Map<string, Promise<void>>()
const installCommand = agentDescriptor('dsh').environment.install
const NpmManifest = z.object({
  name: z.literal('@deepseek-ai/dsh'),
  bin: z.union([z.string(), z.object({ dsh: z.string() })])
})

async function launchOutput(launch: Launch, timeout = 10_000): Promise<string> {
  return (await execute(launch.file, launch.args, { env: launch.env, timeout, windowsHide: true, maxBuffer: 1024 * 1024 })).stdout
}

async function launchText(launch: Launch, timeout = 15_000): Promise<string> {
  try {
    const result = await execute(launch.file, launch.args, { env: launch.env, timeout, windowsHide: true, maxBuffer: 1024 * 1024 })
    return `${result.stdout}\n${result.stderr}`
  } catch {
    return ''
  }
}

const resolvedDshHomes = new Map<string, string>()
const probingDshHomes = new Map<string, Promise<string>>()

// A dsh launcher may choose a home of its own (a wrapper that exports DSH_HOME, or a newer default)
// instead of the ~/.dsh Curia assumes. Ask the CLI where the profile actually lives: pnpm's list
// header names the profile directory, and initializing a profile names it on stderr. Without a
// usable answer, keep the old default.
export function dshHomeFromList(output: string): string | null {
  const plain = output.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '')
  for (const raw of plain.split(/\r?\n/)) {
    const line = raw.trim()
    for (const pattern of [
      /^dsh: initialized profile antumi-lite at (.+)$/,
      /^dsh-profile-antumi-lite\s+(.+?)\s+\((?:PRIVATE|PUBLIC)\)$/
    ]) {
      const match = pattern.exec(line)
      if (!match) continue
      const rawProfile = match[1]
      if (!rawProfile) continue
      const profile = rawProfile.trim().replace(/^(['"])(.*)\1$/, '$2')
      if (path.basename(profile) !== 'antumi-lite') continue
      return path.dirname(path.dirname(profile))
    }
  }
  return null
}

export async function resolveDshHome(command: string): Promise<string> {
  const fallback = configuredDshHome()
  const key = `${command}\0${process.env.DSH_HOME ?? ''}\0${homedir()}`
  const known = resolvedDshHomes.get(key)
  if (known) return known
  const running = probingDshHomes.get(key)
  if (running) return running
  const probing = (async () => {
    let found: string | null = null
    try {
      await refreshActiveAgentProxy()
      // No DSH_HOME override here: the launcher's own choice is exactly what we need to learn.
      found = dshHomeFromList(await launchText(launchFile(command, ['plugin', '--profile', 'antumi-lite', 'list'], buildActiveAgentChildEnv('dsh', {}))))
    } catch {
      found = null
    }
    if (found) {
      const home = path.resolve(found)
      resolvedDshHomes.set(key, home)
      await rememberDshHome(home)
      return home
    }
    return fallback
  })()
  probingDshHomes.set(key, probing)
  try {
    return await probing
  } finally {
    probingDshHomes.delete(key)
  }
}

type DshProbe = { host: LaunchHost; output(launch: Launch): Promise<string> }

async function versionOf(command: string, env: NodeJS.ProcessEnv, probe: DshProbe): Promise<string | null> {
  let printed: string
  try {
    await refreshActiveAgentProxy()
    printed = (await probe.output(launchFile(command, ['--version'], buildActiveAgentChildEnv('dsh', {}, [], env), probe.host))).trim()
  } catch {
    return null
  }
  return /^v?\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?$/.test(printed) ? printed.replace(/^v/, '') : null
}

function checkedDsh(command: string, version: string | null): AgentDetection {
  return {
    status: version === null ? 'unknown' : 'ok', version, path: command, signedIn: null,
    ...(version === null ? { problem: 'probe-failed' as const } : {})
  }
}

function isNpmDsh(candidate: string, host: LaunchHost): boolean {
  const contents = host.read(candidate)
  const shim = contents === null ? null : parseWindowsShim(contents)
  if (shim?.kind !== 'node') return false
  const dir = path.win32.dirname(candidate)
  const root = path.win32.join(dir, 'node_modules', '@deepseek-ai', 'dsh')
  try {
    const manifest = NpmManifest.safeParse(JSON.parse(host.read(path.win32.join(root, 'package.json')) ?? 'null'))
    if (!manifest.success) return false
    const bin = manifest.data.bin
    const entry = path.win32.resolve(root, typeof bin === 'string' ? bin : bin.dsh).toLowerCase()
    return entry.startsWith(root.toLowerCase() + '\\') && entry === path.win32.resolve(dir, shim.script).toLowerCase()
  } catch {
    return false
  }
}

function isDesktopCli(candidate: string, host: LaunchHost): boolean {
  return probeRead(host, candidate)?.toLowerCase().includes('\\@deepseek-ai\\dsh-desktop-host\\lib\\cli.js') ?? false
}
function probeRead(host: LaunchHost, file: string): string | null { return host.read(file) }
// The desktop's bundled CLI boots a profile headlessly from 0.2.2-rc.5 on, as the standalone one does.
const DESKTOP_CLI_FLOOR = '0.2.2-rc.5'
function desktopCliSupported(version: string | null): boolean {
  return version !== null && valid(version) !== null && gte(version, DESKTOP_CLI_FLOOR)
}

async function detectWindowsDsh(pathEnv: string, probe: DshProbe): Promise<AgentDetection> {
  const dirs = pathEnv.split(';').map((dir) => dir.trim().replace(/^"(.*)"$/, '$1')).filter(Boolean)
  const env: NodeJS.ProcessEnv = {
    ...Object.fromEntries(Object.entries(process.env).filter(([name]) => name.toUpperCase() !== 'PATH')),
    PATH: dirs.join(';')
  }
  // From 0.2.2-rc.5 the DSH desktop app ships a full CLI in its resources (never on PATH). It runs the
  // same Harness the user updated, with their settings and accounts, so prefer it when it can host our profile.
  const local = env.LOCALAPPDATA?.trim() || (env.USERPROFILE?.trim() ? path.win32.join(env.USERPROFILE.trim(), 'AppData', 'Local') : '')
  const installed = [
    local ? path.win32.join(local, 'Programs', 'DeepSeek Harness', 'resources', 'runtime', 'cli', 'bin') : '',
    path.win32.join(env.ProgramFiles?.trim() || 'C:\\Program Files', 'DeepSeek Harness', 'resources', 'runtime', 'cli', 'bin')
  ]
  const seen = new Set<string>()
  let legacyDesktop: string | undefined
  for (const dir of [...installed, ...dirs]) {
    if (!dir || !path.win32.isAbsolute(dir) || seen.has(dir.toLowerCase())) continue
    seen.add(dir.toLowerCase())
    const candidate = path.win32.join(dir, 'dsh.cmd')
    if (!isDesktopCli(candidate, probe.host)) continue
    const version = await versionOf(candidate, env, probe)
    if (desktopCliSupported(version)) return checkedDsh(candidate, version)
    // A desktop launcher older than the floor, or one whose version cannot be read, cannot host our
    // profile. Keep it so a machine with no standalone CLI still gets the install guidance.
    legacyDesktop ??= candidate
  }

  // Standalone npm CLIs on PATH, as before.
  let failed: AgentDetection | undefined
  for (const dir of dirs) {
    if (!path.win32.isAbsolute(dir)) continue
    const candidate = path.win32.join(dir, 'dsh.cmd')
    if (!isNpmDsh(candidate, probe.host)) continue
    const check = checkedDsh(candidate, await versionOf(candidate, env, probe))
    if (check.status === 'ok') return check
    failed ??= check
  }
  const command = resolveCommand('dsh', process.cwd(), { PATH: env.PATH, PATHEXT: '.EXE;.CMD;.BAT;.PS1' }, probe.host)
  if (!command) {
    if (failed) return failed
    return legacyDesktop
      ? { ...checkedDsh(legacyDesktop, null), requiresStandaloneCli: true }
      : { status: 'missing', version: null, path: null, signedIn: null }
  }
  const desktop = isDesktopCli(command, probe.host)
  if (!desktop) return failed ?? checkedDsh(command, await versionOf(command, env, probe))
  // A registered Desktop launcher can hide a global npm install further down PATH if it is older
  // than the floor, or its version could not be probed; it cannot host our profile then.
  return failed ?? { ...checkedDsh(command, null), requiresStandaloneCli: true }
}

export async function detectDsh(pathEnv: string, platform: NodeJS.Platform, probe: DshProbe = { host: { ...nodeLaunchHost, platform }, output: launchOutput }): Promise<AgentDetection> {
  if (platform === 'win32') return detectWindowsDsh(pathEnv, probe)
  const command = await findOnPath('dsh', pathEnv, platform)
  return command
    ? checkedDsh(command, await versionOf(command, process.env, probe))
    : { status: 'missing', version: null, path: null, signedIn: null }
}

export async function requireDsh(): Promise<string> {
  const check = await detectDsh(process.env.PATH ?? '', process.platform)
  if (check.path === null) throw new Rejection('dsh-cli-missing', '未找到 DeepSeek Harness，请安装后重新检测')
  if (check.requiresStandaloneCli) throw new Rejection('dsh-standalone-cli-required', `检测到 DeepSeek Harness 桌面版，请运行 ${installCommand}`)
  if (check.problem === 'probe-failed') throw new Rejection('dsh-version-probe-failed', '无法检测 DeepSeek Harness 版本，请检查 CLI 能否正常启动')
  return check.path
}

export function dshInstallation(platform: NodeJS.Platform): AgentCliInstallation | null {
  return platform === 'win32' || platform === 'darwin' || platform === 'linux'
    ? { agent: 'dsh', shell: platform === 'win32' ? 'powershell' : 'bash', command: installCommand } : null
}

export function bundledDsh(): string {
  const packaged = fileURLToPath(new URL('./plugins/dsh/runtime.tgz', import.meta.url))
  return existsSync(packaged) ? packaged : fileURLToPath(new URL('../../../../dsh-runtime/dist/runtime.tgz', import.meta.url))
}

export async function prepareDshProfile(command: string, bundle = bundledDsh(), home?: string): Promise<void> {
  const root = home ?? await resolveDshHome(command)
  const hash = createHash('sha256').update(await readFile(bundle).catch(() => { throw new Rejection('dsh-runtime-missing', 'DeepSeek Harness 运行时插件缺失，请重新构建或安装 Curia') })).digest('hex')
  const key = `${root}:${hash}`
  const pending = prepares.get(key)
  if (pending) return pending
  const preparation = (async () => {
    const profile = path.join(root, 'profiles', 'antumi-lite')
    const marker = path.join(profile, '.antumi-runtime')
    const installed = path.join(profile, 'node_modules', '@antumi', 'dsh-runtime', 'package.json')
    if ((await readFile(marker, 'utf8').catch(() => '')) === hash && existsSync(installed)) { await inheritDshChatBundles(root); return }
    const run = async (...args: string[]) => {
      await refreshActiveAgentProxy()
      return launchOutput(launchFile(command, ['plugin', '--profile', 'antumi-lite', ...args], buildActiveAgentChildEnv('dsh', { DSH_HOME: root })), 180_000)
    }
    // Some pnpm releases keep the tarball they already resolved at this path, so drop the old plugin first.
    if (existsSync(installed)) await run('remove', '@antumi/dsh-runtime').catch(() => {})
    try {
      await run('add', bundle)
    } catch {
      throw new Rejection('dsh-runtime-install-failed', 'DeepSeek Harness 运行时准备失败，请检查网络和 pnpm 后重试；已有配置已保留')
    }
    let parsed: unknown
    try {
      parsed = JSON.parse(await readFile(installed, 'utf8'))
    } catch {
      throw new Rejection('dsh-runtime-install-failed', 'DeepSeek Harness 运行时没有装进当前配置目录；请检查 dsh 使用的 DSH_HOME 和网络后重试')
    }
    const manifest = z.looseObject({ name: z.literal('@antumi/dsh-runtime') }).safeParse(parsed)
    if (!manifest.success) throw new Rejection('dsh-runtime-install-failed', 'DeepSeek Harness 未能安装 Curia 运行时插件，请重试')
    await writeFile(marker, hash, { mode: 0o600 })
    await inheritDshChatBundles(root)
  })()
  prepares.set(key, preparation)
  try { await preparation } finally { prepares.delete(key) }
}

const DSH_SKILLS_OVERLAY = `- id: skill-filesystem
  config:
    customSkillDirs: !!js JSON.parse(process.env.${DSH_CONFIG_ENV} || '{}').skills || []
`
// The user's own providers share this env var with Curia's, and their literal Authorization header
// belongs to their gateway. Only the provider Curia injected, named by id and carrying Curia's key
// env, may have its bearer placeholder expanded from the key env; everything else passes through.
export function dshProviderOverlayScript(antumiProvider: string | null): string {
  const placeholder = `Bearer \${${DSH_PROVIDER_KEY_ENV}}`
  return `(() => { const providers = JSON.parse(process.env.${DSH_PROVIDER_ENV} || '{}'); if (!providers || typeof providers !== 'object' || Array.isArray(providers)) return providers; const id = ${JSON.stringify(antumiProvider)}; const key = 'Bearer ' + (process.env.${DSH_PROVIDER_KEY_ENV} || ''); const placeholder = ${JSON.stringify(placeholder)}; for (const [name, provider] of Object.entries(providers)) { if (name !== id || !provider || typeof provider !== 'object' || Array.isArray(provider)) continue; if (provider.apiKeyEnv !== ${JSON.stringify(DSH_PROVIDER_KEY_ENV)}) continue; const headers = provider.headers; if (!headers || typeof headers !== 'object' || Array.isArray(headers)) continue; for (const header of Object.keys(headers)) { if (header.toLowerCase() === 'authorization' && headers[header] === placeholder) headers[header] = key; } } return providers; })()`
}

function providerOverlay(antumiProvider: string | null): string {
  return `- id: llm-pi-ai
  config:
    providers: !!js ${JSON.stringify(dshProviderOverlayScript(antumiProvider))}
`
}

// Curia's runtime drives permission modes through its own presets (antumi-auto …). A patch replaces
// a row's whole config, so restate them after the user's own layer, which may prefer other presets.
const DSH_PERMISSION_OVERLAY = `- id: permission
  config:
    defaultPreset: workspace-write
    presets:
      read-only: { sandbox: read-only, approval: never }
      workspace-write: { sandbox: workspace-write, approval: ask }
      antumi-auto: { sandbox: workspace-write, approval: never }
      danger-full-access: { sandbox: danger-full-access, approval: never }
`

// The inherited terminal bundle also inserts a panel that only the DSH window can host (its
// terminalController service lives there). In Curia's headless chat it would never activate and DSH
// prints a warning on every start; the terminal tools themselves stay. Only patched when present.
const DSH_TERMINAL_PANEL_OVERLAY = `- id: optional-terminal-panel
  disabled: true
`

export function dshOverlay(useAntumiProvider: boolean, inheritedTerminal = false, antumiProvider: string | null = null): string {
  // A DSH patch replaces the whole config, so native sessions must not patch llm-pi-ai.
  return (inheritedTerminal ? DSH_TERMINAL_PANEL_OVERLAY : '') + DSH_PERMISSION_OVERLAY + (useAntumiProvider ? DSH_SKILLS_OVERLAY + providerOverlay(antumiProvider) : DSH_SKILLS_OVERLAY)
}

// The user's own DSH desktop profile config: default model, their providers (Kimi, Qwen …), web
// tools and so on. Rows that only exist in their desktop profile are ignored by DSH for this profile.
export function personalDshPatch(home = configuredDshHome()): string | null {
  const file = path.join(home, 'profiles', 'desktop', 'cordis.patch.yml')
  return existsSync(file) ? file : null
}

// The DSH desktop profile's feature bundles that also make sense inside a Curia chat: tools and
// skills (auto review, session search, persistent terminals, worktrees, ralph, the badge skill).
// Window-only bundles (web app, desktop host, palette, notifications …) stay out: they belong to
// the DSH window, not to an ACP host. Bundles the user removed from their desktop profile are not
// added, and ones we added before are taken back out.
const DSH_CHAT_BUNDLES = [
  '@deepseek-ai/dsh-experimental-auto-review',
  '@deepseek-ai/dsh-experimental-session-search',
  '@deepseek-ai/dsh-experimental-terminal-bundle',
  '@deepseek-ai/dsh-experimental-tool-worktree',
  '@deepseek-ai/dsh-experimental-ralph-bundle',
  '@deepseek-ai/dsh-experimental-badge-skill-bundle'
]

type DshProfileManifest = { dsh?: { profile?: { bundles?: string[] } }; [key: string]: unknown }

export async function inheritDshChatBundles(home = configuredDshHome()): Promise<void> {
  const manifestPath = path.join(home, 'profiles', 'antumi-lite', 'package.json')
  let manifest: DshProfileManifest
  let text: string
  try { text = await readFile(manifestPath, 'utf8'); manifest = JSON.parse(text) } catch { return }
  const bundles = manifest.dsh?.profile?.bundles
  if (!Array.isArray(bundles)) return
  const desktop = await readFile(path.join(home, 'profiles', 'desktop', 'package.json'), 'utf8').catch(() => null)
  // Their manifest is theirs: without a readable one, leave our profile as it is.
  if (desktop === null) return
  let theirs: unknown
  try { theirs = (JSON.parse(desktop) as DshProfileManifest).dsh?.profile?.bundles } catch { return }
  if (!Array.isArray(theirs)) return
  const wanted = DSH_CHAT_BUNDLES.filter((name) => theirs.includes(name))
  const next = bundles.filter((name) => !DSH_CHAT_BUNDLES.includes(name) || wanted.includes(name))
  for (const name of wanted) if (!next.includes(name)) next.push(name)
  if (next.length === bundles.length && next.every((name, index) => name === bundles[index])) return
  manifest.dsh!.profile!.bundles = next
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
}

export async function prepareDsh(stage: AgentStage, launch: AgentLaunch): Promise<{ command: string; args: string[]; env: ReturnType<typeof dshCommand>['env'] }> {
  const command = await requireDsh()
  const home = await resolveDshHome(command)
  await prepareDshProfile(command, undefined, home)
  await inheritDshChatBundles(home)
  let inheritedTerminal = false
  try {
    const manifest = JSON.parse(await readFile(path.join(home, 'profiles', 'antumi-lite', 'package.json'), 'utf8')) as DshProfileManifest
    inheritedTerminal = manifest.dsh?.profile?.bundles?.includes('@deepseek-ai/dsh-experimental-terminal-bundle') ?? false
  } catch { /* no manifest, no inherited terminal panel */ }
  const directory = path.join(stage.sessionsRoot, stage.conversationId, 'dsh')
  await mkdir(directory, { recursive: true, mode: 0o700 })
  const overlay = path.join(directory, `overlay-${stage.stageId}.yml`)
  await writeFile(overlay, dshOverlay(launch.provider !== undefined, inheritedTerminal, launch.provider ? dshProviderName(launch.provider.providerId) : null), { mode: 0o600 })
  // The user's DSH config comes first; Curia's overlay is applied after it and keeps what Curia needs.
  const personal = personalDshPatch(home)
  // command() ran before this asynchronous home probe. Rebuild its environment with the resolved
  // home so the first launch, not only later ones, inherits the user's own providers.
  const prepared = dshCommand(launch, personalDshProviders(home))
  return { command, args: [...(personal ? ['--patch', personal] : []), '--patch', overlay], env: prepared.env }
}

export async function dshCatalog(cwd: string): Promise<ChatCatalog | null> {
  const command = await requireDsh()
  const home = await resolveDshHome(command)
  await prepareDshProfile(command, undefined, home)
  const launch = dshCommand({ providerSessionId: null, resume: false, handoffPath: null, extraProjects: [] }, personalDshProviders(home))
  // Read the catalog from session/new's configOptions (the native models the user's DSH offers,
  // with their groups), not from the runtime's _antumi/models listing: that listing stopped
  // answering within the probe timeout after the DSH runtime/plugin changed. Pass the user's own
  // DSH desktop patch so its personal providers (Kimi, Qwen ...) appear too.
  const personal = personalDshPatch(home)
  const { models: _listing, ...dialect } = dshDialect
  return probeChatCatalog(new AcpDriver(dialect, 'catalog', { cwd, extraDirs: [], resume: null }, true),
    { ...launch, command, args: [...launch.args, ...(personal ? ['--patch', personal] : [])] }, cwd, 30_000, 'dsh')
}
