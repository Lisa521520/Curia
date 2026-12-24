// Modified for Curia; see MODIFICATIONS.md.
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { commandExists, parseWindowsShim, planLaunch, resolveCommand, type LaunchHost } from './command-launch'

// What npm's cmd-shim writes today, for codex.
const NPM_SHIM = [
  '@ECHO off', 'GOTO start', ':find_dp0', 'SET dp0=%~dp0', 'EXIT /b', ':start', 'SETLOCAL', 'CALL :find_dp0', '',
  'IF EXIST "%dp0%\\node.exe" (', '  SET "_prog=%dp0%\\node.exe"', ') ELSE (', '  SET "_prog=node"', '  SET PATHEXT=%PATHEXT:;.JS;=;%', ')', '',
  'endLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%"  "%dp0%\\node_modules\\@openai\\codex\\bin\\codex.js" %*'
].join('\r\n')

// What npm 12 writes (kimi.cmd from @moonshot-ai/kimi-code): PATHEXT is stripped on the last line.
const NPM_12_SHIM = [
  '@ECHO off', 'GOTO start', ':find_dp0', 'SET dp0=%~dp0', 'EXIT /b', ':start', 'SETLOCAL', 'CALL :find_dp0', '',
  'IF EXIST "%dp0%\\node.exe" (', '  SET "_prog=%dp0%\\node.exe"', ') ELSE (', '  SET "_prog=node"', ')', '',
  'endLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & set PATHEXT=%PATHEXT:;.JS;=;% & "%_prog%"  "%dp0%\\node_modules\\@moonshot-ai\\kimi-code\\dist\\main.mjs" %*'
].join('\r\n')

// What pnpm writes for a global install.
const PNPM_SHIM = [
  '@SETLOCAL', '@IF NOT DEFINED NODE_PATH (', '  @SET "NODE_PATH=C:\\pnpm\\global\\5\\.pnpm\\node_modules"', ') ELSE (',
  '  @SET "NODE_PATH=C:\\pnpm\\global\\5\\.pnpm\\node_modules;%NODE_PATH%"', ')', '@IF EXIST "%~dp0\\node.exe" (',
  '  "%~dp0\\node.exe"  "%~dp0\\..\\@anthropic-ai\\claude-code\\cli.js" %*', ') ELSE (', '  @SET PATHEXT=%PATHEXT:;.JS;=;%',
  '  node  "%~dp0\\..\\@anthropic-ai\\claude-code\\cli.js" %*', ')'
].join('\r\n')

// What DeepSeek Harness desktop 0.2.2 ships as its dsh.cmd (Electron as Node with the headless CLI).
const DSH_DESKTOP_SHIM = [
  '@echo off', 'setlocal DisableDelayedExpansion', 'set "ELECTRON_RUN_AS_NODE=1"',
  '"%~dp0..\\..\\..\\..\\DeepSeek Harness.exe" --expose-internals "%~dp0..\\..\\..\\app.asar\\dsh\\node_modules\\@deepseek-ai\\dsh-desktop-host\\lib\\cli.js" %*',
  'exit /b %errorlevel%'
].join('\r\n')

// A Windows machine in memory: a file is its path, with contents.
function windows(files: Record<string, string>): LaunchHost {
  const has = (file: string) => Object.keys(files).some((each) => each.toLowerCase() === file.toLowerCase())
  return { platform: 'win32', isFile: has, isExecutable: has, read: (file) => files[file] ?? null }
}

describe('parseWindowsShim', () => {
  it('reads the script an npm or pnpm shim runs with node', () => {
    expect(parseWindowsShim(NPM_SHIM)).toEqual({ kind: 'node', script: 'node_modules\\@openai\\codex\\bin\\codex.js' })
    expect(parseWindowsShim(NPM_12_SHIM)).toEqual({ kind: 'node', script: 'node_modules\\@moonshot-ai\\kimi-code\\dist\\main.mjs' })
    expect(parseWindowsShim(PNPM_SHIM)).toEqual({ kind: 'node', script: '..\\@anthropic-ai\\claude-code\\cli.js', nodePath: 'C:\\pnpm\\global\\5\\.pnpm\\node_modules' })
  })

  it('reads a shim that runs an exe directly', () => {
    expect(parseWindowsShim('@ECHO off\r\n"%~dp0\\bin\\tool.exe"   %*\r\n')).toEqual({ kind: 'direct', target: 'bin\\tool.exe' })
  })

  it('reads the DeepSeek Harness desktop launcher that runs its CLI with Electron as Node', () => {
    expect(parseWindowsShim(DSH_DESKTOP_SHIM)).toEqual({
      kind: 'dsh-desktop', exe: '..\\..\\..\\..\\DeepSeek Harness.exe', script: '..\\..\\..\\app.asar\\dsh\\node_modules\\@deepseek-ai\\dsh-desktop-host\\lib\\cli.js'
    })
  })

  it('refuses anything it does not recognise exactly', () => {
    expect(parseWindowsShim('@echo off\r\n')).toBeNull()
    expect(parseWindowsShim('@ECHO off\r\n"%~dp0\\%OTHER%\\tool.exe" %*')).toBeNull()
    expect(parseWindowsShim('@ECHO off\r\n"%~dp0\\D:evil.exe" %*')).toBeNull()
    expect(parseWindowsShim(NPM_SHIM.replace('codex.js" %*', 'codex.js" %* & calc'))).toBeNull()
    expect(parseWindowsShim(DSH_DESKTOP_SHIM.replace('exit /b %errorlevel%', 'exit /b %errorlevel% & calc'))).toBeNull()
    expect(parseWindowsShim(DSH_DESKTOP_SHIM.replace('ELECTRON_RUN_AS_NODE=1', 'ELECTRON_RUN_AS_NODE=0'))).toBeNull()
  })
})

describe('planLaunch on Windows', () => {
  const env = { Path: 'C:\\npm;C:\\Program Files\\nodejs', PATHEXT: '.COM;.EXE;.BAT;.CMD' }

  it('runs the DeepSeek Harness desktop CLI through its own exe with ELECTRON_RUN_AS_NODE', () => {
    const host = windows({
      'C:\\DSH\\resources\\runtime\\cli\\bin\\dsh.cmd': DSH_DESKTOP_SHIM,
      'C:\\DSH\\DeepSeek Harness.exe': ''
    })
    expect(planLaunch('C:\\DSH\\resources\\runtime\\cli\\bin\\dsh.cmd', ['--version'], 'C:\\work', env, host)).toEqual({
      file: 'C:\\DSH\\DeepSeek Harness.exe',
      args: ['--expose-internals', 'C:\\DSH\\resources\\app.asar\\dsh\\node_modules\\@deepseek-ai\\dsh-desktop-host\\lib\\cli.js', '--version'],
      env: { ...env, ELECTRON_RUN_AS_NODE: '1' }
    })
  })

  it.each([
    ['exe', DSH_DESKTOP_SHIM.replace('..\\..\\..\\..\\DeepSeek Harness.exe', '..\\..\\..\\..\\Windows\\System32\\cmd.exe'), 'C:\\DSH\\Windows\\System32\\cmd.exe'],
    ['script', DSH_DESKTOP_SHIM.replace('..\\..\\..\\app.asar\\dsh\\node_modules\\@deepseek-ai\\dsh-desktop-host\\lib\\cli.js', '..\\..\\..\\app.asar\\..\\evil.js'), 'C:\\DSH\\resources\\evil.js']
  ])('refuses a DeepSeek Harness launcher whose %s points outside the app layout', (_, shim, target) => {
    const host = windows({
      'C:\\DSH\\resources\\runtime\\cli\\bin\\dsh.cmd': shim,
      'C:\\DSH\\DeepSeek Harness.exe': '',
      [target]: ''
    })
    expect(() => planLaunch('C:\\DSH\\resources\\runtime\\cli\\bin\\dsh.cmd', [], 'C:\\work', env, host)).toThrow('command-needs-shell')
  })

  it('runs an npm shim through node, without cmd', () => {
    const host = windows({
      'C:\\npm\\codex': '#!/bin/sh',
      'C:\\npm\\codex.cmd': NPM_SHIM,
      'C:\\npm\\node_modules\\@openai\\codex\\bin\\codex.js': '',
      'C:\\Program Files\\nodejs\\node.exe': ''
    })
    expect(planLaunch('codex', ['app-server', 'a "quoted"\nprompt'], 'C:\\work', env, host)).toEqual({
      file: 'C:\\Program Files\\nodejs\\node.exe',
      args: ['C:\\npm\\node_modules\\@openai\\codex\\bin\\codex.js', 'app-server', 'a "quoted"\nprompt'],
      env
    })
  })

  it('prefers the node beside the shim, and adds what pnpm prepends to NODE_PATH', () => {
    const host = windows({
      'C:\\pnpm\\claude.cmd': PNPM_SHIM,
      'C:\\pnpm\\node.exe': '',
      'C:\\@anthropic-ai\\claude-code\\cli.js': ''
    })
    const launch = planLaunch('claude', ['-p'], 'C:\\', { Path: 'C:\\pnpm', NODE_PATH: 'C:\\mine' }, host)
    expect(launch.file).toBe('C:\\pnpm\\node.exe')
    expect(launch.args).toEqual(['C:\\@anthropic-ai\\claude-code\\cli.js', '-p'])
    expect(launch.env.NODE_PATH).toBe('C:\\pnpm\\global\\5\\.pnpm\\node_modules;C:\\mine')
  })

  it('does not run a node.exe that a node.cmd earlier on PATH would shadow', () => {
    const host = windows({
      'C:\\npm\\codex.cmd': NPM_SHIM,
      'C:\\npm\\node_modules\\@openai\\codex\\bin\\codex.js': '',
      'C:\\npm\\node.cmd': '',
      'C:\\Program Files\\nodejs\\node.exe': ''
    })
    expect(() => planLaunch('codex', [], 'C:\\', env, host)).toThrow('command-needs-shell')
  })

  it('runs a .cmd that has a PowerShell script beside it through -File', () => {
    const host = windows({
      'C:\\npm\\cursor-agent.cmd': '@echo off\r\npowershell -File "%~dp0cursor-agent.ps1" %*',
      'C:\\npm\\cursor-agent.ps1': '',
      'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe': ''
    })
    expect(planLaunch('cursor-agent', ['acp'], 'C:\\', { ...env, SystemRoot: 'C:\\Windows' }, host)).toMatchObject({
      file: 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe',
      args: ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'C:\\npm\\cursor-agent.ps1', 'acp']
    })
    // Windows PowerShell would drop the quotes.
    expect(() => planLaunch('cursor-agent', ['say "hi"'], 'C:\\', { ...env, SystemRoot: 'C:\\Windows' }, host)).toThrow('command-needs-shell')
  })

  it('refuses a shim it cannot read, and reports a missing command', () => {
    const host = windows({ 'C:\\npm\\tool.bat': '@echo off\r\nset X=1\r\ntool.exe %*' })
    expect(() => planLaunch('tool', [], 'C:\\', env, host)).toThrow('command-needs-shell')
    expect(() => planLaunch('missing', [], 'C:\\', env, host)).toThrow('command-not-found')
  })

  it('starts an exe as it is, found by PATHEXT or by an explicit path', () => {
    const host = windows({ 'C:\\Program Files\\nodejs\\node.exe': '', 'C:\\work\\bin\\tool.exe': '' })
    expect(planLaunch('node', ['-v'], 'C:\\', env, host)).toEqual({ file: 'C:\\Program Files\\nodejs\\node.exe', args: ['-v'], env })
    expect(resolveCommand('bin\\tool', 'C:\\work', env, host)).toBe('C:\\work\\bin\\tool.exe')
    expect(resolveCommand('node.exe', 'C:\\', env, host)).toBe('C:\\Program Files\\nodejs\\node.exe')
  })
})

describe('Windows Codex desktop update', () => {
  const localAppData = 'C:\\Users\\me\\AppData\\Local'
  const links = localAppData + '\\Microsoft\\WinGet\\Links'
  const old = 'C:\\Program Files\\WindowsApps\\OpenAI.Codex_26.1123.13983.0_x64__2p2nqsd0c76g0\\app\\resources\\codex.exe'
  const current = 'C:\\Program Files\\WindowsApps\\OpenAI.Codex_26.1201.5006.0_x64__2p2nqsd0c76g0'
  const executable = current + '\\app\\resources\\codex.exe'
  const env = { PATH: links + ';C:\\npm' }
  function machine(files: Record<string, string> = { [executable]: '' }, target: string | null = old, registered: string | null = current) {
    return {
      ...windows(files),
      codexMsix: {
        localAppData,
        readLink: vi.fn(() => target),
        registeredLocation: vi.fn(() => registered)
      }
    }
  }

  it('recovers only the verified dangling desktop link when no ordinary executable is found', () => {
    const host = machine()
    expect(planLaunch('codex', ['app-server'], 'C:\\work', env, host)).toEqual({
      file: executable, args: ['app-server'], env
    })
    expect(host.codexMsix.readLink).toHaveBeenCalledWith(links + '\\codex.exe')
    expect(host.codexMsix.registeredLocation).toHaveBeenCalledOnce()
  })

  it('prefers a valid PATH command, even after the stale desktop link', () => {
    const host = machine({ [executable]: '', 'C:\\npm\\codex.exe': '' })
    expect(resolveCommand('codex', 'C:\\work', env, host)).toBe('C:\\npm\\codex.exe')
    expect(host.codexMsix.registeredLocation).not.toHaveBeenCalled()
  })

  it('does not substitute another command or an arbitrary explicit path', () => {
    const host = machine()
    for (const command of ['claude', links + '\\codex.exe']) {
      expect(resolveCommand(command, 'C:\\work', env, host)).toBeNull()
    }
    expect(host.codexMsix.registeredLocation).not.toHaveBeenCalled()
  })

  it('finds the registered Codex desktop CLI when no codex is on PATH', () => {
    const host = machine()
    expect(resolveCommand('codex', 'C:\\work', { PATH: 'C:\\elsewhere' }, host)).toBe(executable)
    expect(host.codexMsix.registeredLocation).toHaveBeenCalledOnce()
  })

  it('accepts registered Store packages under Program Files and drive-root WindowsApps', () => {
    for (const dir of [
      'C:\\Program Files\\WindowsApps\\OpenAI.Codex_1.2.3.4_x64__2p2nqsd0c76g0',
      'C:\\Program Files (x86)\\WindowsApps\\OpenAI.Codex_1.2.3.4_x64__2p2nqsd0c76g0',
      'C:\\WindowsApps\\OpenAI.Codex_1.2.3.4_x64__2p2nqsd0c76g0',
      'D:\\WindowsApps\\OpenAI.Codex_1.2.3.4_x64__2p2nqsd0c76g0'
    ]) {
      const installed = dir + '\\app\\resources\\codex.exe'
      expect(resolveCommand('codex', 'C:\\work', { PATH: 'C:\\elsewhere' }, machine({ [installed]: '' }, null, dir))).toBe(installed)
    }
  })

  it('uses only a real executable from an official registered Codex package as fallback', () => {
    for (const host of [
      machine({}, null, null),
      machine({}, null, 'C:\\untrusted'),
      machine({}, null, current)
    ]) expect(resolveCommand('codex', 'C:\\work', { PATH: 'C:\\elsewhere' }, host)).toBeNull()
  })

  it('refuses a package under a decoy WindowsApps folder outside an official root', () => {
    const decoy = 'C:\\Temp\\WindowsApps\\OpenAI.Codex_1.2.3.4_x64__2p2nqsd0c76g0'
    const decoyExe = decoy + '\\app\\resources\\codex.exe'
    expect(resolveCommand('codex', 'C:\\work', { PATH: 'C:\\elsewhere' }, machine({ [decoyExe]: '' }, null, decoy))).toBeNull()
    // A decoy link target is skipped; the verified registered package is used instead.
    expect(resolveCommand('codex', 'C:\\work', env, machine({ [executable]: '', [decoyExe]: '' }, decoyExe, current))).toBe(executable)
  })
})

describe.skipIf(process.platform === 'win32')('commandExists', () => {
  let dir: string
  afterEach(() => rmSync(dir, { recursive: true, force: true }))

  it('finds only an executable file on PATH', () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'antumi-command-'))
    const file = path.join(dir, 'agent')
    writeFileSync(file, '#!/bin/sh\n')
    const env = { PATH: `/nowhere${path.delimiter}${dir}` }
    expect(commandExists('agent', '/', env)).toBe(false)
    chmodSync(file, 0o755)
    expect(commandExists('agent', '/', env)).toBe(true)
    expect(commandExists('claude-not-installed', '/', env)).toBe(false)
  })

  it('checks a path as it is, relative to the working directory', () => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'antumi-command-'))
    expect(commandExists(process.execPath, '/', {})).toBe(true)
    expect(commandExists('./missing', dir, {})).toBe(false)
  })
})
