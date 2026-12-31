// Modified for Curia; see MODIFICATIONS.md.
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path, { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { INSTALL_SCRIPT, INSTALL_TIMEOUT_MS, STALE_INSTALL_MINUTES } from './linux-backend'

const FOLDER = '1.2.3-abcdef123456'
const OTHER_BUILD = '1.2.4-abcdef123456'
const OLD_MS = 40 * 60_000

// Git for Windows brings the POSIX sh, tar and find the remote script is written for; elsewhere
// /bin/sh has them. The shell test is skipped only where neither is available.
function testShell(): string | null {
  if (process.platform !== 'win32') return existsSync('/bin/sh') ? '/bin/sh' : null
  try {
    const gitExecPath = execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim()
    return ['sh.exe', 'bash.exe'].map((shell) => path.resolve(gitExecPath, '../../../bin', shell)).find((shell) => existsSync(shell)) ?? null
  } catch {
    return null
  }
}

const SHELL = testShell()

// sh tools here are MSYS programs: a Windows path with forward slashes reaches them as it is.
const shellPath = (file: string) => (process.platform === 'win32' ? file.replaceAll('\\', '/') : file)

// MSYS tar reads a drive letter as a remote host: the script gets /c/... there, as on Linux.
function serverPath(file: string): string {
  const posix = shellPath(file)
  const drive = /^([A-Za-z]):\/(.*)$/.exec(posix)
  const letter = drive?.[1]
  const rest = drive?.[2]
  return letter !== undefined && rest !== undefined ? `/${letter.toLowerCase()}/${rest}` : posix
}

// A home whose path has a space: the script has to quote every path it builds.
function scratch() {
  const base = mkdtempSync(join(tmpdir(), 'antumi-install-race-'))
  const home = join(base, 'home with space')
  const root = join(home, '.antumi-lite', 'backend')
  mkdirSync(root, { recursive: true })
  return { base, home, root }
}

// An install cut short long ago: the sweep may remove it. 40 minutes is well past the 30 it waits.
function stale(file: string): void {
  const old = new Date(Date.now() - OLD_MS)
  utimesSync(file, old, old)
}

const entries = (root: string) => readdirSync(root).sort()

function sweepCommand(): string {
  const line = INSTALL_SCRIPT.split('\n').find((each) => each.startsWith('find "$root"'))
  if (!line) throw new Error('the install script no longer sweeps stale temporary files')
  return line
}

// A valid backend archive, as pack-linux-backend.mjs makes one; relative names because GNU tar
// reads a drive letter as a remote host.
function packedArchive(base: string) {
  const staging = join(base, 'staging')
  mkdirSync(staging)
  writeFileSync(join(staging, 'daemon.mjs'), 'this install\n')
  writeFileSync(join(staging, 'core.mjs'), 'this install\n')
  execFileSync(SHELL ?? 'sh', ['-c', 'tar -czf "$1" -C "$2" .', 'sh', 'backend-linux-x64.tar.gz', 'staging'], { cwd: base })
  const bytes = readFileSync(join(base, 'backend-linux-x64.tar.gz'))
  return { bytes, sha256: createHash('sha256').update(bytes).digest('hex') }
}

describe('INSTALL_SCRIPT', () => {
  it('sweeps only stale temporary files of this build, not those of a concurrent install', () => {
    expect(INSTALL_SCRIPT).toContain(`find "$root" -maxdepth 1 -name ".$name.*" -mmin +${STALE_INSTALL_MINUTES} -exec rm -rf {} + || :`)
    expect(INSTALL_SCRIPT).not.toContain('rm -rf "$root/.$1".*')
    expect(STALE_INSTALL_MINUTES * 60_000).toBeGreaterThan(INSTALL_TIMEOUT_MS)
  })

  it('removes its own files on every exit and still checks the archive before unpacking', () => {
    expect(INSTALL_SCRIPT).toContain('trap cleanup EXIT')
    expect(INSTALL_SCRIPT).toContain('cleanup() { rm -rf "$tmp" "$tmp.tar.gz" "$dir/.$name.$$"; }')
    expect(INSTALL_SCRIPT.indexOf('sha256sum -c')).toBeLessThan(INSTALL_SCRIPT.indexOf('tar -xzf'))
    expect(INSTALL_SCRIPT).toContain('tar -xzf "$tmp.tar.gz" -C "$tmp" --no-same-owner')
    expect(INSTALL_SCRIPT).toContain('mv "$tmp" "$dir"')
    // A folder another app finished first is kept rather than replaced; only a stale one is removed.
    expect(INSTALL_SCRIPT).toContain('if [ -f "$dir/.ready" ]; then exit 0; fi')
    expect(INSTALL_SCRIPT.indexOf('if [ -f "$dir/.ready" ]; then exit 0; fi')).toBeLessThan(INSTALL_SCRIPT.indexOf('rm -rf "$dir"'))
  })
})

describe.skipIf(!SHELL)('INSTALL_SCRIPT under a real sh', () => {
  it('sweeps stale debris of this build and leaves fresh, running and other builds alone', () => {
    const { home, root } = scratch()
    const fresh = join(root, `.${FOLDER}.111`)
    const freshTar = join(root, `.${FOLDER}.112.tar.gz`)
    const oldDir = join(root, `.${FOLDER}.222`)
    const oldTar = join(root, `.${FOLDER}.223.tar.gz`)
    const otherBuild = join(root, `.${OTHER_BUILD}.222`)
    const running = join(root, FOLDER)
    mkdirSync(fresh)
    writeFileSync(join(fresh, 'daemon.mjs'), 'being unpacked now\n')
    writeFileSync(freshTar, 'being uploaded now\n')
    mkdirSync(oldDir)
    writeFileSync(join(oldDir, 'daemon.mjs'), 'interrupted\n')
    writeFileSync(oldTar, 'interrupted\n')
    mkdirSync(otherBuild)
    mkdirSync(running)
    writeFileSync(join(running, '.ready'), '')
    stale(join(oldDir, 'daemon.mjs'))
    stale(oldDir)
    stale(oldTar)
    stale(otherBuild)

    const ran = spawnSync(SHELL ?? 'sh', ['-c', `root=$3/backend\nname=$1\n${sweepCommand()}`, 'sh', FOLDER, '', serverPath(join(home, '.antumi-lite'))], { encoding: 'utf8' })
    expect(ran.status, ran.stderr).toBe(0)
    expect(entries(root)).toEqual([`.${FOLDER}.111`, `.${FOLDER}.112.tar.gz`, FOLDER, `.${OTHER_BUILD}.222`].sort())
    expect(readFileSync(join(fresh, 'daemon.mjs'), 'utf8')).toBe('being unpacked now\n')
    expect(existsSync(oldDir)).toBe(false)
    expect(existsSync(oldTar)).toBe(false)
    expect(existsSync(join(running, '.ready'))).toBe(true)
  })

  it('installs next to a concurrent install of the same build without deleting its fresh files', () => {
    const { base, home, root } = scratch()
    const fresh = join(root, `.${FOLDER}.111`)
    const freshTar = join(root, `.${FOLDER}.112.tar.gz`)
    const oldDir = join(root, `.${FOLDER}.222`)
    const oldTar = join(root, `.${FOLDER}.223.tar.gz`)
    const otherBuild = join(root, `.${OTHER_BUILD}.222`)
    mkdirSync(fresh)
    writeFileSync(join(fresh, 'daemon.mjs'), 'the other app is still unpacking\n')
    writeFileSync(freshTar, 'the other app is still uploading\n')
    mkdirSync(oldDir)
    writeFileSync(join(oldDir, 'daemon.mjs'), 'interrupted\n')
    writeFileSync(oldTar, 'interrupted\n')
    mkdirSync(otherBuild)
    stale(oldDir)
    stale(oldTar)
    stale(otherBuild)

    const { bytes, sha256 } = packedArchive(base)

    const ran = spawnSync(SHELL ?? 'sh', ['-c', INSTALL_SCRIPT, 'sh', FOLDER, sha256, serverPath(join(home, '.antumi-lite'))], { input: bytes, encoding: 'utf8' })
    expect(ran.status, ran.stderr).toBe(0)
    // Its own temporary folder became this build's folder; the other app's fresh files are intact.
    expect(entries(root)).toEqual([`.${FOLDER}.111`, `.${FOLDER}.112.tar.gz`, FOLDER, `.${OTHER_BUILD}.222`].sort())
    expect(readFileSync(join(root, FOLDER, 'daemon.mjs'), 'utf8')).toBe('this install\n')
    expect(existsSync(join(root, FOLDER, '.ready'))).toBe(true)
    expect(readFileSync(join(fresh, 'daemon.mjs'), 'utf8')).toBe('the other app is still unpacking\n')
    expect(existsSync(oldDir)).toBe(false)
    expect(existsSync(oldTar)).toBe(false)
  })

  it('keeps a folder another app finished first instead of replacing it', () => {
    const { base, home, root } = scratch()
    const finished = join(root, FOLDER)
    const fresh = join(root, `.${FOLDER}.111`)
    mkdirSync(finished)
    writeFileSync(join(finished, '.ready'), '')
    writeFileSync(join(finished, 'installed-by'), 'the other app\n')
    mkdirSync(fresh)
    writeFileSync(join(fresh, 'daemon.mjs'), 'the other app is still unpacking\n')
    const { bytes, sha256 } = packedArchive(base)

    const ran = spawnSync(SHELL ?? 'sh', ['-c', INSTALL_SCRIPT, 'sh', FOLDER, sha256, serverPath(join(home, '.antumi-lite'))], { input: bytes, encoding: 'utf8' })
    expect(ran.status, ran.stderr).toBe(0)
    // The finished folder and the other app's fresh files are untouched; this install's own are gone.
    expect(entries(root)).toEqual([`.${FOLDER}.111`, FOLDER].sort())
    expect(readFileSync(join(finished, 'installed-by'), 'utf8')).toBe('the other app\n')
    expect(readFileSync(join(fresh, 'daemon.mjs'), 'utf8')).toBe('the other app is still unpacking\n')
  })

  it('leaves nothing of its own behind when the archive does not match or cannot be unpacked', () => {
    const { home, root } = scratch()
    const fresh = join(root, `.${FOLDER}.111`)
    mkdirSync(fresh)
    const run = (input: string, sha256: string) => spawnSync(SHELL ?? 'sh', ['-c', INSTALL_SCRIPT, 'sh', FOLDER, sha256, serverPath(join(home, '.antumi-lite'))], { input, encoding: 'utf8' })

    // The checksum catches a truncated upload before anything is unpacked.
    const mismatched = run('truncated', 'a'.repeat(64))
    expect(mismatched.status).not.toBe(0)
    expect(entries(root)).toEqual([`.${FOLDER}.111`])

    // A checksummed archive that tar rejects still takes its temporary folder with it.
    const bad = run('not a tar.gz', createHash('sha256').update('not a tar.gz').digest('hex'))
    expect(bad.status).not.toBe(0)
    expect(entries(root)).toEqual([`.${FOLDER}.111`])
  })

  it('removes a temporary folder that a concurrent install moved inside the finished folder', () => {
    const { home, root } = scratch()
    const finished = join(root, FOLDER)
    mkdirSync(finished)
    writeFileSync(join(finished, '.ready'), '')
    const cleanup = INSTALL_SCRIPT.split('\n').find((each) => each.startsWith('cleanup()'))
    if (!cleanup) throw new Error('the install script no longer cleans up after itself')
    // cleanup() runs with no positional arguments of its own: it has to name this build another way.
    const script = ['name=$1', 'root=$3/backend', 'dir="$root/$name"', 'tmp="$root/.$name.$$"', cleanup, 'mkdir -p "$dir/.$name.$$" "$tmp"', ': > "$tmp.tar.gz"', 'cleanup'].join('\n')
    const ran = spawnSync(SHELL ?? 'sh', ['-c', script, 'sh', FOLDER, '', serverPath(join(home, '.antumi-lite'))], { encoding: 'utf8' })
    expect(ran.status, ran.stderr).toBe(0)
    expect(entries(root)).toEqual([FOLDER])
    expect(readdirSync(finished)).toEqual(['.ready'])
  })
})
