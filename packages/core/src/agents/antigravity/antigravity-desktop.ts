// The Antigravity desktop app signs in for itself and keeps its Google credential in Windows'
// Credential Manager under `gemini:antigravity`. Its shape is the same token agy's CLI keeps, so a
// Curia ACP login can adopt it instead of asking the user to authorize the same Google account a
// second time. Reading is best-effort: a missing desktop, credential or PowerShell yields null.
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)
const TARGET = 'gemini:antigravity'
const CACHE_MS = 5_000

// CredRead is the only way to read a generic Windows credential; the helper prints its JSON blob
// (the token itself never appears in a command line or log) and nothing else.
const READ_SCRIPT = [
  "$ErrorActionPreference = 'Stop'",
  "Add-Type @'",
  'using System;',
  'using System.Runtime.InteropServices;',
  'public static class AntigravityDesktopCredential {',
  '  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]',
  '  public struct CREDENTIAL { public int Flags; public int Type; public string TargetName; public string Comment; public System.Runtime.InteropServices.ComTypes.FILETIME LastWritten; public int CredentialBlobSize; public IntPtr CredentialBlob; public int Persist; public int AttributeCount; public IntPtr Attributes; public string TargetAlias; public string UserName; }',
  '  [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)] public static extern bool CredRead(string target, int type, int reservedFlag, out IntPtr credentialPtr);',
  '  [DllImport("advapi32.dll", SetLastError = true)] public static extern bool CredFree(IntPtr cred);',
  '}',
  "'@",
  "$ptr = [IntPtr]::Zero",
  `if (-not [AntigravityDesktopCredential]::CredRead('${TARGET}', 1, 0, [ref]$ptr)) { [Console]::Out.Write('MISSING'); exit 0 }`,
  '$cred = [System.Runtime.InteropServices.Marshal]::PtrToStructure($ptr, [type][AntigravityDesktopCredential+CREDENTIAL])',
  '$bytes = New-Object byte[] $cred.CredentialBlobSize',
  '[System.Runtime.InteropServices.Marshal]::Copy($cred.CredentialBlob, $bytes, 0, $cred.CredentialBlobSize)',
  '[Console]::Out.Write([System.Text.Encoding]::UTF8.GetString($bytes))',
  '[void][AntigravityDesktopCredential]::CredFree($ptr)'
].join('\n')

let cached: { at: number; value: unknown | null } | null = null
let installed: boolean | null = null

export async function antigravityDesktopInstalled(): Promise<boolean> {
  if (process.platform !== 'win32') return false
  if (installed !== null) return installed
  const local = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local')
  // Check a real file, not app.asar: Electron's patched fs treats a path ending in .asar as an
  // archive and reports it missing when this code runs under ELECTRON_RUN_AS_NODE.
  const candidates = [
    path.join(local, 'Programs', 'antigravity', 'resources', 'bin', 'language_server.exe'),
    path.join(local, 'Programs', 'Antigravity', 'resources', 'bin', 'language_server.exe'),
    path.join(local, 'Antigravity-Native-i18n', 'App', 'resources', 'bin', 'language_server.exe')
  ]
  installed = candidates.some((file) => existsSync(file))
  return installed
}

export async function readAntigravityDesktopCredential(): Promise<unknown | null> {
  if (process.platform !== 'win32') return null
  if (!await antigravityDesktopInstalled()) return null
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.value
  // The packaged app's child env can lack SystemRoot/PATH entries, so name PowerShell by absolute
  // path first and restore SystemRoot for it when it is missing.
  const windows = process.env.SystemRoot || process.env.windir || 'C:\\Windows'
  const shell = [
    path.join(windows, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
    'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe'
  ].find(existsSync) ?? 'powershell.exe'
  let value: unknown | null = null
  try {
    const encoded = Buffer.from(READ_SCRIPT, 'utf16le').toString('base64')
    const { stdout } = await run(shell, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded], {
      windowsHide: true, timeout: 10_000, maxBuffer: 1024 * 1024, encoding: 'utf8',
      env: { ...process.env, SystemRoot: windows, windir: windows }
    })
    const text = stdout.trim()
    if (text && text !== 'MISSING') value = JSON.parse(text)
  } catch {
    value = null
  }
  cached = { at: Date.now(), value }
  return value
}
