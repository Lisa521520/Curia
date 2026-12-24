// Modified for Curia; see MODIFICATIONS.md.
import { execFileSync } from 'node:child_process'
import { accessSync, constants, existsSync, readFileSync, readlinkSync, statSync } from 'node:fs'
import path from 'node:path'

// What a launch reads of the machine; tests stand in a Windows one on any OS.
export type LaunchHost = {
  platform: NodeJS.Platform
  isFile(file: string): boolean
  isExecutable(file: string): boolean
  read(file: string): string | null
  codexMsix?: {
    localAppData: string
    readLink(file: string): string | null
    registeredLocation(): string | null
  }
}

function isFile(file: string): boolean {
  try {
    return statSync(file).isFile()
  } catch {
    return false
  }
}

const CODEX_PACKAGE_FAMILY = 'OpenAI.Codex_2p2nqsd0c76g0'
// Only the registered official desktop package under a standard WindowsApps root (Program Files,
// either architecture, or a drive root where Windows can install Store packages), not an arbitrary
// similarly named folder elsewhere.
const CODEX_PACKAGE_DIR = /^([a-z]:\\(?:[^\\]+\\)*WindowsApps)\\OpenAI\.Codex_\d+\.\d+\.\d+\.\d+_(?:x64|arm64|x86)__2p2nqsd0c76g0$/i
const STANDARD_WINDOWS_APPS = /^[a-z]:(?:\\Program Files(?: \(x86\))?)?\\WindowsApps$/i

function officialWindowsApps(root: string): boolean {
  if (STANDARD_WINDOWS_APPS.test(root)) return true
  return ['ProgramFiles', 'ProgramW6432', 'ProgramFiles(x86)'].some((name) => {
    const base = process.env[name]?.trim()
    if (!base || !/^[a-z]:\\/i.test(base)) return false
    return path.win32.normalize(path.win32.join(base, 'WindowsApps')).toLowerCase() === path.win32.normalize(root).toLowerCase()
  })
}

function officialCodexPackageDir(dir: string): boolean {
  const found = CODEX_PACKAGE_DIR.exec(dir)
  return found?.[1] !== undefined && officialWindowsApps(found[1])
}

function registeredCodexBinary(host: LaunchHost): string | null {
  const registered = host.codexMsix?.registeredLocation()
  if (!registered || !officialCodexPackageDir(registered)) return null
  const executable = path.win32.join(registered, 'app', 'resources', 'codex.exe')
  return host.isExecutable(executable) ? executable : null
}

let codexRegistration: { at: number; location: string | null } | undefined

function registeredCodexLocation(): string | null {
  if (process.platform !== 'win32' || !process.env.SystemRoot) return null
  const local = process.env.LOCALAPPDATA
  // Avoid starting PowerShell on every environment check when this machine has never had Codex.
  if (!local || (!existsSync(path.win32.join(local, 'OpenAI', 'Codex')) && !existsSync(path.win32.join(local, 'Packages', CODEX_PACKAGE_FAMILY)))) return null
  const now = Date.now()
  if (codexRegistration && now - codexRegistration.at < 10_000) return codexRegistration.location
  let location: string | null = null
  try {
    const shell = path.win32.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
    location = execFileSync(shell, ['-NoProfile', '-NonInteractive', '-Command',
      `Get-AppxPackage -Name OpenAI.Codex | Where-Object { $_.PackageFamilyName -eq '${CODEX_PACKAGE_FAMILY}' } | Sort-Object Version -Descending | Select-Object -First 1 -ExpandProperty InstallLocation`
    ], { encoding: 'utf8', windowsHide: true, timeout: 5000, maxBuffer: 16 * 1024 }).trim() || null
  } catch {
    location = null
  }
  codexRegistration = { at: now, location }
  return location
}

function resolveStaleCodexLink(file: string, host: LaunchHost): string | null {
  const msix = host.codexMsix
  if (!msix?.localAppData || !path.win32.isAbsolute(msix.localAppData)) return null
  const knownLink = path.win32.join(msix.localAppData, 'Microsoft', 'WinGet', 'Links', 'codex.exe')
  if (path.win32.normalize(file).toLowerCase() !== knownLink.toLowerCase()) return null
  const old = msix.readLink(file)
  if (!old) return null
  const resources = path.win32.dirname(old)
  const packageDir = path.win32.dirname(path.win32.dirname(resources))
  if (path.win32.join(packageDir, 'app', 'resources', 'codex.exe').toLowerCase() !== old.toLowerCase() ||
    !officialCodexPackageDir(packageDir) || host.isExecutable(old)) return null
  const registered = msix.registeredLocation()
  if (!registered || !officialCodexPackageDir(registered)) return null
  const executable = path.win32.join(registered, 'app', 'resources', 'codex.exe')
  return host.isExecutable(executable) ? executable : null
}

export const nodeLaunchHost: LaunchHost = {
  platform: process.platform,
  ...(process.platform === 'win32' && process.env.LOCALAPPDATA ? {
    codexMsix: {
      localAppData: process.env.LOCALAPPDATA,
      readLink(file: string) { try { return readlinkSync(file) } catch { return null } },
      registeredLocation: registeredCodexLocation
    }
  } : {}),
  isFile,
  isExecutable(file) {
    if (!isFile(file)) return false
    if (process.platform === 'win32') return true
    try {
      accessSync(file, constants.X_OK)
      return true
    } catch {
      return false
    }
  },
  read(file) {
    try {
      // Real shims are under 2KB; anything much larger is not one.
      return statSync(file).size > 64 * 1024 ? null : readFileSync(file, 'utf8')
    } catch {
      return null
    }
  }
}

export type Launch = { file: string; args: string[]; env: NodeJS.ProcessEnv }

const pathOf = (platform: NodeJS.Platform) => (platform === 'win32' ? path.win32 : path.posix)

// Windows reads environment names in any case (Path, PATHEXT); a JS object does not.
export function envValue(env: NodeJS.ProcessEnv, name: string, platform: NodeJS.Platform = process.platform): string | undefined {
  if (platform !== 'win32') return env[name]
  const lower = name.toLowerCase()
  const key = Object.keys(env).find((each) => each.toLowerCase() === lower && env[each] !== undefined)
  return key === undefined ? undefined : env[key]
}

const DEFAULT_PATHEXT = '.COM;.EXE;.BAT;.CMD'

function pathExtensions(env: NodeJS.ProcessEnv): string[] {
  return (envValue(env, 'PATHEXT', 'win32') || DEFAULT_PATHEXT).split(';').map((each) => each.trim().toLowerCase()).filter((each) => each.startsWith('.'))
}

// The file a command runs, or null. On Windows a bare name is tried with each PATHEXT extension,
// never as it is: npm puts an extensionless sh script beside every `.cmd` it writes.
export function resolveCommand(command: string, cwd: string, env: NodeJS.ProcessEnv, host: LaunchHost = nodeLaunchHost): string | null {
  const windows = host.platform === 'win32'
  const paths = pathOf(host.platform)
  const extensions = windows ? pathExtensions(env) : []
  const spellings = windows && !extensions.includes(paths.extname(command).toLowerCase()) ? extensions.map((extension) => command + extension) : [command]
  if (command.includes('/') || (windows && command.includes('\\'))) {
    return spellings.map((each) => paths.resolve(cwd, each)).find((file) => host.isExecutable(file)) ?? null
  }
  const dirs = (envValue(env, 'PATH', host.platform) ?? '').split(windows ? ';' : ':').filter(Boolean)
  for (const dir of dirs) {
    for (const spelling of spellings) {
      const file = paths.join(dir, spelling)
      if (host.isExecutable(file)) return file
    }
  }
  // A Windows desktop update can leave the user's WinGet link dangling, and the Store app may not
  // leave a link at all. Prefer every regular PATH candidate; then recover the verified dangling
  // link; finally use the registered official package's bundled CLI, never a different command.
  if (windows && /^(?:codex|codex\.exe)$/i.test(command) && spellings.some((name) => name.toLowerCase() === 'codex.exe')) {
    for (const dir of dirs) {
      const recovered = resolveStaleCodexLink(paths.join(dir, 'codex.exe'), host)
      if (recovered) return recovered
    }
    return registeredCodexBinary(host)
  }
  return null
}

// node-pty on macOS and Linux reports a missing program only as exit code 1 with no output,
// so a spawn looks the command up first.
export function commandExists(command: string, cwd: string, env: NodeJS.ProcessEnv, host: LaunchHost = nodeLaunchHost): boolean {
  return resolveCommand(command, cwd, env, host) !== null
}

// How to start `command` without a shell: child_process runs a Windows .cmd or .bat only through
// cmd.exe, which re-splits the arguments it is given, so a shim npm or pnpm wrote is read for the
// program it would run instead. Throws `command-not-found`, or `command-needs-shell` for a batch
// file that cannot be read that way.
export function planLaunch(command: string, args: readonly string[], cwd: string, env: NodeJS.ProcessEnv, host: LaunchHost = nodeLaunchHost): Launch {
  const file = resolveCommand(command, cwd, env, host)
  if (!file) throw new Error('command-not-found')
  return launchFile(file, args, env, host)
}

// The same for a file already found.
export function launchFile(file: string, args: readonly string[], env: NodeJS.ProcessEnv, host: LaunchHost = nodeLaunchHost): Launch {
  if (host.platform !== 'win32' || !/\.(cmd|bat)$/i.test(file)) return { file, args: [...args], env }
  const launch = resolveWindowsShim(file, args, env, host)
  if (!launch) throw new Error('command-needs-shell')
  return launch
}

// ---------------------------------------------------------------------------------------------
// Windows command shims, in the shapes Orca's windows-cmd-shim-resolution.ts (MIT) recognises.
// All or nothing: a file that does not match a known generator exactly, or whose target is not on
// disk, is refused, since running the wrong program or dropping arguments is worse than not starting.

const DP0 = String.raw`(?:%~dp0|%dp0%)\\?`
const DP0_NODE_EXE = `"${DP0}node\\.exe"`
const dp0Path = (group: string): string => `"${DP0}(?<${group}>[^"\\r\\n]+)"`
const ECHO_OFF = String.raw`@echo off\n`
// npm's cmd-shim finds its own folder through a subroutine.
const FIND_DP0 = String.raw`GOTO start\n:find_dp0\nSET dp0=%~dp0\nEXIT /b\n:start\nSETLOCAL\nCALL :find_dp0\n`
// pnpm prepends its virtual store, so the script resolves its dependencies.
const NODE_PATH_BLOCK = String.raw`(?:@IF NOT DEFINED NODE_PATH \(\n@SET "NODE_PATH=(?<nodePath>[^"\r\n]*)"\n\) ELSE \(\n@SET "NODE_PATH=(?<nodePathElse>[^"\r\n]*)"\n\)\n)?`
const PATHEXT_STRIP = String.raw`SET PATHEXT=%PATHEXT:;\.JS;=;%`

// Current cmd-shim (codex.cmd): the interpreter goes into %_prog%, run from one trailing line.
const NPM_PROG_NODE_SHIM = new RegExp(String.raw`^${ECHO_OFF}${FIND_DP0}IF EXIST ${DP0_NODE_EXE} \(\nSET "_prog=${DP0}node\.exe"\n\) ELSE \(\nSET "_prog=node"\n${PATHEXT_STRIP}\n\)\nendLocal & goto #_undefined_# 2>NUL \|\| title %COMSPEC% & "%_prog%" +${dp0Path('script')} +%\*$`, 'i')
// npm 12 (kimi.cmd): PATHEXT is stripped on the trailing line instead of inside the ELSE block.
const NPM_PROG_NODE_SHIM_12 = new RegExp(String.raw`^${ECHO_OFF}${FIND_DP0}IF EXIST ${DP0_NODE_EXE} \(\nSET "_prog=${DP0}node\.exe"\n\) ELSE \(\nSET "_prog=node"\n\)\nendLocal & goto #_undefined_# 2>NUL \|\| title %COMSPEC% & ${PATHEXT_STRIP} & "%_prog%" +${dp0Path('script')} +%\*$`, 'i')
// Older cmd-shim and pnpm's: the script spelled once per interpreter branch.
const BRANCHED_NODE_SHIM = new RegExp(String.raw`^(?:@SETLOCAL\n)?${NODE_PATH_BLOCK}@?IF EXIST ${DP0_NODE_EXE} \(\n${DP0_NODE_EXE} +${dp0Path('script')} +%\*\n\) ELSE \(\n(?:@?SETLOCAL\n)?@?${PATHEXT_STRIP}\nnode +${dp0Path('scriptElse')} +%\*\n\)$`, 'i')
// A target that needs no interpreter (a bundled .exe), from npm and from pnpm.
const NPM_DIRECT_SHIM = new RegExp(String.raw`^${ECHO_OFF}(?:${FIND_DP0})?${dp0Path('target')} +%\*$`, 'i')
const PNPM_DIRECT_SHIM = new RegExp(String.raw`^(?:@SETLOCAL\n)?@?${dp0Path('target')} +%\*$`, 'i')

// DeepSeek Harness desktop is an Electron app that also runs its headless CLI with Node's internals:
// ELECTRON_RUN_AS_NODE, its own exe four folders above the bin folder, `--expose-internals <cli.js>`.
const DSH_DESKTOP_SHIM = new RegExp(String.raw`^@echo off\n(?:setlocal(?: DisableDelayedExpansion)?\n)?set "ELECTRON_RUN_AS_NODE=1"\n"%~dp0(?<exe>[^"\r\n]+)" --expose-internals "%~dp0(?<script>[^"\r\n]+)" %\*\nexit /b %errorlevel%$`, 'i')

// `%` is an unexpanded variable and the rest are cmd operators: a path holding one was misread.
// `:` also rules out `D:x`, which win32.resolve would take outside the shim's folder.
const UNSAFE_SHIM_PATH = /[%^&|<>":\r\n]/

export type WindowsShim = { kind: 'node'; script: string; nodePath?: string } | { kind: 'direct'; target: string } | { kind: 'dsh-desktop'; exe: string; script: string }

// Generated shims legitimately use `..` (pnpm's `..\@scope\pkg\...` and the DSH desktop launcher's
// `..\..\..\..\DeepSeek Harness.exe`), so only known shim shapes and the DSH layout are accepted.
const plainRelative = (spelled: string) => !UNSAFE_SHIM_PATH.test(spelled) && !path.win32.isAbsolute(spelled)

// What a generated shim runs, with paths as it spells them (relative to its own folder); null
// for anything else.
export function parseWindowsShim(contents: string): WindowsShim | null {
  const canonical = contents.replace(/^\uFEFF/, '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean).join('\n')
  const prog = NPM_PROG_NODE_SHIM.exec(canonical)?.groups ?? NPM_PROG_NODE_SHIM_12.exec(canonical)?.groups
  if (prog?.script) return plainRelative(prog.script) ? { kind: 'node', script: prog.script } : null
  const branched = BRANCHED_NODE_SHIM.exec(canonical)?.groups
  if (branched?.script) {
    // Both branches must run the same script, or this only looks like a shim.
    if (branched.script !== branched.scriptElse || !plainRelative(branched.script)) return null
    if (branched.nodePath === undefined) return { kind: 'node', script: branched.script }
    if (branched.nodePath.includes('%') || branched.nodePathElse !== `${branched.nodePath};%NODE_PATH%`) return null
    return { kind: 'node', script: branched.script, nodePath: branched.nodePath }
  }
  for (const pattern of [NPM_DIRECT_SHIM, PNPM_DIRECT_SHIM]) {
    const target = pattern.exec(canonical)?.groups?.target
    if (target) return plainRelative(target) ? { kind: 'direct', target } : null
  }
  const desktop = DSH_DESKTOP_SHIM.exec(canonical)?.groups
  if (desktop?.exe && desktop.script && plainRelative(desktop.exe) && plainRelative(desktop.script)
      && /\.exe$/i.test(desktop.exe) && /\.m?js$/i.test(desktop.script)) {
    return { kind: 'dsh-desktop', exe: desktop.exe, script: desktop.script }
  }
  return null
}

// The node the shim would pick: one beside it, else the first PATH folder holding any PATHEXT
// spelling of `node`. Only a node.exe there can be started directly; a node.cmd earlier on PATH
// is what cmd would run, so a node.exe further down is never taken in its place.
function shimNode(dir: string, env: NodeJS.ProcessEnv, host: LaunchHost): string | null {
  const sibling = path.win32.join(dir, 'node.exe')
  if (host.isFile(sibling)) return sibling
  const extensions = pathExtensions(env)
  for (const entry of (envValue(env, 'PATH', 'win32') ?? '').split(';')) {
    const folder = entry.trim().replace(/^"(.*)"$/, '$1')
    if (!folder || !path.win32.isAbsolute(folder)) continue
    for (const extension of extensions) {
      const candidate = path.win32.join(folder, `node${extension}`)
      if (host.isFile(candidate)) return extension === '.exe' ? candidate : null
    }
  }
  return null
}

function powershell(env: NodeJS.ProcessEnv, host: LaunchHost): string | null {
  for (const name of ['pwsh', 'powershell']) {
    const found = resolveCommand(name, '.', { ...env, PATHEXT: '.EXE' }, host)
    if (found) return found
  }
  const root = envValue(env, 'SystemRoot', 'win32') ?? 'C:\\Windows'
  const system = path.win32.join(root, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  return host.isFile(system) ? system : null
}

function resolveWindowsShim(file: string, args: readonly string[], env: NodeJS.ProcessEnv, host: LaunchHost): Launch | null {
  const dir = path.win32.dirname(file)
  const contents = host.read(file)
  const shim = contents === null ? null : parseWindowsShim(contents)
  if (shim?.kind === 'direct') {
    const target = path.win32.resolve(dir, shim.target)
    return /\.(exe|com)$/i.test(target) && host.isFile(target) ? { file: target, args: [...args], env } : null
  }
  if (shim?.kind === 'dsh-desktop') {
    const exe = path.win32.resolve(dir, shim.exe)
    const script = path.win32.resolve(dir, shim.script)
    // The launcher's `..` segments are the DSH install layout: the app exe is four levels above
    // resources/runtime/cli/bin, and the CLI script is three levels above it inside app.asar.
    // Anchor both paths to that layout so a crafted shim cannot point them elsewhere.
    const app = path.win32.resolve(dir, '..', '..', '..', '..')
    const expectedExe = path.win32.join(app, 'DeepSeek Harness.exe')
    const expectedScript = path.win32.join(app, 'resources', 'app.asar', 'dsh', 'node_modules', '@deepseek-ai', 'dsh-desktop-host', 'lib', 'cli.js')
    const same = (left: string, right: string) => path.win32.normalize(left).toLowerCase() === path.win32.normalize(right).toLowerCase()
    // The CLI script sits inside the desktop app's app.asar, which plain Node cannot stat.
    // The shim itself names it and the app executable is the real launch target.
    return same(exe, expectedExe) && same(script, expectedScript) && host.isFile(exe)
      ? { file: exe, args: ['--expose-internals', script, ...args], env: { ...env, ELECTRON_RUN_AS_NODE: '1' } }
      : null
  }
  if (shim?.kind === 'node') {
    const script = path.win32.resolve(dir, shim.script)
    const node = host.isFile(script) ? shimNode(dir, env, host) : null
    if (!node) return null
    if (!shim.nodePath) return { file: node, args: [script, ...args], env }
    const key = Object.keys(env).find((each) => each.toLowerCase() === 'node_path') ?? 'NODE_PATH'
    const existing = env[key]
    return { file: node, args: [script, ...args], env: { ...env, [key]: existing ? `${shim.nodePath};${existing}` : shim.nodePath } }
  }
  // Installers that are not npm's (Cursor's) put a PowerShell script beside the .cmd, which runs
  // it. -File passes each argument as it is, except that Windows PowerShell drops embedded quotes.
  const script = file.replace(/\.(cmd|bat)$/i, '.ps1')
  if (!host.isFile(script) || args.some((arg) => arg.includes('"'))) return null
  const shell = powershell(env, host)
  return shell ? { file: shell, args: ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, ...args], env } : null
}
