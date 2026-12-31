// Modified for Curia; see MODIFICATIONS.md.
import { execFileSync, spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path, { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DOWNLOAD_TIMEOUT_MS, INSTALL_SCRIPT, MANAGED_NODE, STALE_INSTALL_MINUTES } from './managed-node'

const NAME = MANAGED_NODE.files.x64.name
const TOP = NAME.replace(/\.tar\.gz$/, '')
const OLD_MS = 40 * 60_000
const READY_CHECK = 'if [ -f "$dir/.ready" ] && [ -x "$dir/node" ]; then echo "$dir/node"; exit 0; fi'

// Git for Windows brings the POSIX sh, tar and find the remote script is written for; elsewhere
// /bin/sh has them. The shell tests are skipped only where neither is available.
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

// MSYS tools read a Windows path with forward slashes as it is; tar alone reads a drive letter as
// a remote host, so a path handed to the script is /c/... there, as on Linux.
const shellPath = (file: string) => (process.platform === 'win32' ? file.replaceAll('\\', '/') : file)

function serverPath(file: string): string {
  const posix = shellPath(file)
  const drive = /^([A-Za-z]):\/(.*)$/.exec(posix)
  const letter = drive?.[1]
  const rest = drive?.[2]
  return letter !== undefined && rest !== undefined ? `/${letter.toLowerCase()}/${rest}` : posix
}

// A home whose path has a space: the script has to quote every path it builds.
function scratch() {
  const base = mkdtempSync(join(tmpdir(), 'antumi-node-race-'))
  const home = join(base, 'home with space')
  const dir = join(home, '.antumi-lite', 'node', MANAGED_NODE.version)
  mkdirSync(dir, { recursive: true })
  return { base, dir }
}

// A node archive as nodejs.org ships one, carrying a runnable stand-in for bin/node.
function packedArchive(base: string, payload: string, label: string) {
  const staging = join(base, `staging-${label}`)
  const bin = join(staging, TOP, 'bin')
  mkdirSync(bin, { recursive: true })
  const node = join(bin, 'node')
  writeFileSync(node, payload)
  if (process.platform !== 'win32') chmodSync(node, 0o755)
  execFileSync(SHELL ?? 'sh', ['-c', 'tar -czf "$1" "$2"', 'sh', `../${label}.tar.gz`, TOP], { cwd: staging })
  const bytes = readFileSync(join(base, `${label}.tar.gz`))
  return { bytes, sha256: createHash('sha256').update(bytes).digest('hex') }
}

const nodePath = (dir: string) => serverPath(join(dir, 'node'))
const entries = (dir: string) => readdirSync(dir).sort()

// The script runs on the target, where node must be executable; on Windows sh -x only sees it exists.
function executable(dir: string) {
  return spawnSync(SHELL ?? 'sh', ['-c', '[ -x "$1" ]', 'sh', nodePath(dir)], { encoding: 'utf8' })
}

function stale(file: string): void {
  const old = new Date(Date.now() - OLD_MS)
  utimesSync(file, old, old)
}

// An install that runs with another `tar` first on PATH: it leaves a marker, waits for a gate when
// one is given, then runs the real tar. This fixes the order of two installs' unpacking.
const SHIMMED = 'ORIG_PATH=$PATH; PATH=$1:$PATH; export ORIG_PATH PATH; shift; exec sh "$@"'

function writeShim(base: string) {
  const shimDir = join(base, 'path shim')
  mkdirSync(shimDir, { recursive: true })
  const tar = join(shimDir, 'tar')
  writeFileSync(
    tar,
    [
      '#!/bin/sh',
      ': > "$NODE_SHIM_MARK"',
      'if [ -n "$NODE_SHIM_GATE" ]; then',
      '  while [ ! -e "$NODE_SHIM_GATE" ]; do sleep 0.05; done',
      'fi',
      'PATH="$ORIG_PATH" exec tar "$@"'
    ].join('\n') + '\n'
  )
  if (process.platform !== 'win32') chmodSync(tar, 0o755)
  const scriptFile = join(base, 'install.sh')
  writeFileSync(scriptFile, `${INSTALL_SCRIPT}\n`)
  return { shimDir, scriptFile }
}

function shimArgs(shim: { shimDir: string; scriptFile: string }, dir: string, archive: { sha256: string }) {
  return ['-c', SHIMMED, 'sh', serverPath(shim.shimDir), serverPath(shim.scriptFile), serverPath(dir), NAME, archive.sha256, '-']
}

function runInstall(dir: string, archive: { bytes: Buffer; sha256: string }, env: NodeJS.ProcessEnv = process.env) {
  return spawnSync(SHELL ?? 'sh', ['-c', INSTALL_SCRIPT, 'sh', serverPath(dir), NAME, archive.sha256, '-'], { input: archive.bytes, encoding: 'utf8', env })
}

function runShimmed(shim: { shimDir: string; scriptFile: string }, dir: string, archive: { bytes: Buffer; sha256: string }, env: NodeJS.ProcessEnv) {
  return spawnSync(SHELL ?? 'sh', shimArgs(shim, dir, archive), { input: archive.bytes, encoding: 'utf8', env })
}

function spawnShimmed(shim: { shimDir: string; scriptFile: string }, dir: string, archive: { sha256: string }, env: NodeJS.ProcessEnv) {
  return spawn(SHELL ?? 'sh', shimArgs(shim, dir, archive), { stdio: ['pipe', 'pipe', 'pipe'], env })
}

function capture(child: ChildProcess) {
  const output = { stdout: '', stderr: '' }
  child.stdout?.on('data', (chunk: Buffer) => { output.stdout += chunk.toString() })
  child.stderr?.on('data', (chunk: Buffer) => { output.stderr += chunk.toString() })
  const done = new Promise<{ code: number | null; output: typeof output }>((resolve, reject) => {
    child.once('error', reject)
    child.once('close', (code) => resolve({ code, output }))
  })
  return { output, done }
}

async function waitFor(check: () => boolean, what: string, timeoutMs = 10_000): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (!check()) {
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`)
    await new Promise((resolve) => setTimeout(resolve, 25))
  }
}

describe('INSTALL_SCRIPT', () => {
  it('unpacks into a private folder and renames node into place, cleaning up on every exit', () => {
    expect(INSTALL_SCRIPT).toContain('trap cleanup EXIT')
    expect(INSTALL_SCRIPT).toContain('cleanup() { rm -rf "$tmp" "$unpack" "$ready"; }')
    expect(INSTALL_SCRIPT.indexOf('sha256sum -c')).toBeLessThan(INSTALL_SCRIPT.indexOf('tar -xzf'))
    expect(INSTALL_SCRIPT).toContain('tar -xzf "$tmp" -C "$unpack" --no-same-owner --strip-components=2 "${file%.tar.gz}/bin/node"')
    expect(INSTALL_SCRIPT).not.toContain('-C "$dir"')
    expect(INSTALL_SCRIPT).toContain('mv -f "$unpack/node" "$dir/node"')
    expect(INSTALL_SCRIPT).toContain(': > "$ready" && mv -f "$ready" "$dir/.ready"')
    expect(INSTALL_SCRIPT.indexOf('mv -f "$unpack/node" "$dir/node"')).toBeLessThan(INSTALL_SCRIPT.indexOf('mv -f "$ready" "$dir/.ready"'))
  })

  it('checks for a finished install before downloading and again before unpacking', () => {
    expect(INSTALL_SCRIPT.split(READY_CHECK)).toHaveLength(3)
    const second = INSTALL_SCRIPT.lastIndexOf(READY_CHECK)
    expect(INSTALL_SCRIPT.indexOf('\ndone\n')).toBeLessThan(second)
    expect(second).toBeLessThan(INSTALL_SCRIPT.indexOf('mkdir "$unpack"'))
  })

  it('sweeps only stale temporary files of this Node, never fresh ones', () => {
    expect(INSTALL_SCRIPT).toContain(
      `find "$dir" -maxdepth 1 \\( -name ".archive.*" -o -name ".node.*" -o -name ".ready.*" \\) -mmin +${STALE_INSTALL_MINUTES} -exec rm -rf {} + || :`
    )
    expect(INSTALL_SCRIPT).not.toContain('rm -rf "$dir/.node.*"')
    expect(STALE_INSTALL_MINUTES * 60_000).toBeGreaterThan(DOWNLOAD_TIMEOUT_MS)
  })
})

describe.skipIf(!SHELL)('INSTALL_SCRIPT under a real sh', () => {
  it('installs node from the archive, leaving it complete and executable with no temporary files', () => {
    const { base, dir } = scratch()
    const archive = packedArchive(base, '#!/bin/sh\necho installed\n', 'one')
    const ran = runInstall(dir, archive)
    expect(ran.status, ran.stderr).toBe(0)
    expect(ran.stdout.trim().split('\n').at(-1)).toBe(nodePath(dir))
    expect(readFileSync(join(dir, 'node'), 'utf8')).toBe('#!/bin/sh\necho installed\n')
    expect(existsSync(join(dir, '.ready'))).toBe(true)
    expect(entries(dir)).toEqual(['.ready', 'node'])
    const check = executable(dir)
    expect(check.status, check.stderr).toBe(0)
  })

  it('does not unpack again when node is already ready', () => {
    const { base, dir } = scratch()
    const first = packedArchive(base, '#!/bin/sh\necho first\n', 'first')
    const second = packedArchive(base, '#!/bin/sh\necho second\n', 'second')
    expect(runInstall(dir, first).status).toBe(0)
    const shim = writeShim(base)
    const marker = join(base, 'tar-ran')
    const ran = runShimmed(shim, dir, second, { ...process.env, NODE_SHIM_MARK: serverPath(marker) })
    expect(ran.status, ran.stderr).toBe(0)
    expect(ran.stdout.trim().split('\n').at(-1)).toBe(nodePath(dir))
    expect(existsSync(marker)).toBe(false)
    expect(readFileSync(join(dir, 'node'), 'utf8')).toBe('#!/bin/sh\necho first\n')
    expect(entries(dir)).toEqual(['.ready', 'node'])
  })

  it('uses the node another app finished while this one was still downloading', async () => {
    const { base, dir } = scratch()
    const a = packedArchive(base, '#!/bin/sh\necho from-a\n', 'a')
    const b = packedArchive(base, '#!/bin/sh\necho from-b\n', 'b')
    const shim = writeShim(base)
    const marker = join(base, 'b-tar-ran')
    const child = spawnShimmed(shim, dir, b, { ...process.env, NODE_SHIM_MARK: serverPath(marker) })
    const { output, done } = capture(child)
    // B has checked for .ready, is downloading, and holds its archive partway.
    await waitFor(() => entries(dir).some((entry) => entry.startsWith('.archive.')), 'the second install to start downloading')
    expect(existsSync(join(dir, '.ready'))).toBe(false)

    const installed = runInstall(dir, a)
    expect(installed.status, installed.stderr).toBe(0)
    expect(readFileSync(join(dir, 'node'), 'utf8')).toBe('#!/bin/sh\necho from-a\n')

    child.stdin?.write(b.bytes)
    child.stdin?.end()
    const finished = await done
    expect(finished.code, finished.output.stderr || output.stderr).toBe(0)
    expect(output.stdout.trim().split('\n').at(-1)).toBe(nodePath(dir))
    // B found A's finished install after its download, so it unpacked nothing and left A's node.
    expect(existsSync(marker)).toBe(false)
    expect(readFileSync(join(dir, 'node'), 'utf8')).toBe('#!/bin/sh\necho from-a\n')
    expect(entries(dir)).toEqual(['.ready', 'node'])
  })

  it('renames its node over a concurrently used install instead of unpacking over the running file', async () => {
    const { base, dir } = scratch()
    // The stand-in node stays in its own process, so killing it ends the sleep it execs.
    const a = packedArchive(base, '#!/bin/sh\necho from-a\nexec sleep 30\n', 'a')
    const b = packedArchive(base, '#!/bin/sh\necho from-b\n', 'b')
    const shim = writeShim(base)
    const marker = join(base, 'b-at-tar')
    const gate = join(base, 'b-may-unpack')
    const child = spawnShimmed(shim, dir, b, {
      ...process.env,
      NODE_SHIM_MARK: serverPath(marker),
      NODE_SHIM_GATE: serverPath(gate)
    })
    const { output, done } = capture(child)
    child.stdin?.write(b.bytes)
    child.stdin?.end()
    // B passed both .ready checks while there was nothing, and now waits inside its own tar.
    await waitFor(() => existsSync(marker), 'the second install to reach tar')
    expect(existsSync(join(dir, 'node'))).toBe(false)

    const installed = runInstall(dir, a)
    expect(installed.status, installed.stderr).toBe(0)
    expect(readFileSync(join(dir, 'node'), 'utf8')).toBe('#!/bin/sh\necho from-a\nexec sleep 30\n')

    // On POSIX the installed node runs while B replaces it, as the backend would: the old code's
    // in-place tar fails here with ETXTBSY.
    let running: ChildProcess | null = null
    let ran = ''
    if (process.platform !== 'win32') {
      running = spawn(join(dir, 'node'), [], { stdio: ['ignore', 'pipe', 'pipe'] })
      running.stdout?.on('data', (chunk: Buffer) => { ran += chunk.toString() })
      await waitFor(() => ran.includes('from-a'), 'the first install to start running')
    }

    writeFileSync(gate, '')
    const finished = await done
    expect(finished.code, finished.output.stderr || output.stderr).toBe(0)
    expect(output.stdout.trim().split('\n').at(-1)).toBe(nodePath(dir))
    // Both installs succeeded; the last rename left a whole node, and the running one kept its inode.
    expect(readFileSync(join(dir, 'node'), 'utf8')).toBe('#!/bin/sh\necho from-b\n')
    expect(existsSync(join(dir, '.ready'))).toBe(true)
    expect(entries(dir)).toEqual(['.ready', 'node'])
    const check = executable(dir)
    expect(check.status, check.stderr).toBe(0)
    if (running) {
      expect(running.exitCode).toBeNull()
      running.kill()
      await new Promise<void>((resolve) => running?.once('close', () => resolve()))
    }
  })

  it('sweeps stale debris but leaves fresh temporary files of other installs alone', () => {
    const { base, dir } = scratch()
    const staleNode = join(dir, '.node.111')
    const staleArchive = join(dir, '.archive.112')
    const staleReady = join(dir, '.ready.113')
    const freshNode = join(dir, '.node.222')
    const freshArchive = join(dir, '.archive.223')
    const freshReady = join(dir, '.ready.224')
    mkdirSync(staleNode)
    writeFileSync(join(staleNode, 'node'), 'interrupted\n')
    writeFileSync(staleArchive, 'interrupted\n')
    writeFileSync(staleReady, '')
    mkdirSync(freshNode)
    writeFileSync(join(freshNode, 'node'), 'being unpacked now\n')
    writeFileSync(freshArchive, 'being downloaded now\n')
    writeFileSync(freshReady, '')
    for (const entry of [staleNode, staleArchive, staleReady]) stale(entry)

    const archive = packedArchive(base, '#!/bin/sh\necho installed\n', 'one')
    const ran = runInstall(dir, archive)
    expect(ran.status, ran.stderr).toBe(0)
    expect(entries(dir)).toEqual(['.archive.223', '.node.222', '.ready', '.ready.224', 'node'])
    expect(readFileSync(join(freshNode, 'node'), 'utf8')).toBe('being unpacked now\n')
    expect(readFileSync(join(freshArchive), 'utf8')).toBe('being downloaded now\n')
  })

  it('leaves an existing node alone and cleans up when unpacking fails', () => {
    const { base, dir } = scratch()
    writeFileSync(join(dir, 'node'), 'old node\n')
    const bad = Buffer.from('not a tar.gz')
    const archive = { bytes: bad, sha256: createHash('sha256').update(bad).digest('hex') }
    const ran = runInstall(dir, archive)
    expect(ran.status).not.toBe(0)
    expect(readFileSync(join(dir, 'node'), 'utf8')).toBe('old node\n')
    expect(existsSync(join(dir, '.ready'))).toBe(false)
    expect(entries(dir)).toEqual(['node'])
  })
})
