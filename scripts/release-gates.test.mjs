// Release gate tests: run the real scripts against throwaway fixture repos in tmpdir.
// Fixture leak strings are split or escaped so this test file itself passes the privacy gate.
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'
import { EXPECTED_PAYLOAD_FILES, appVersion, releaseVersionProblem } from './release-policy.mjs'

const repo = fileURLToPath(new URL('../', import.meta.url))
const version = appVersion()
const fixtures = []

function tmpFixture(prefix) {
  const dir = mkdtempSync(path.join(tmpdir(), prefix))
  fixtures.push(dir)
  return dir
}

// A minimal repo the scripts can run in: real script copies, package manifests,
// and a stub electron-builder so no real packaging toolchain is ever invoked.
function fixtureRepo() {
  const dir = tmpFixture('curia-release-repo-')
  mkdirSync(path.join(dir, 'scripts'), { recursive: true })
  copyFileSync(path.join(repo, 'scripts/check-release-privacy.mjs'), path.join(dir, 'scripts/check-release-privacy.mjs'))
  copyFileSync(path.join(repo, 'scripts/package-windows.mjs'), path.join(dir, 'scripts/package-windows.mjs'))
  for (const name of ['release-policy.mjs', 'check-release-versions.mjs']) {
    copyFileSync(path.join(repo, 'scripts', name), path.join(dir, 'scripts', name))
  }
  // dist/ stays ignored so builder output from one run does not dirty the next run's checkout.
  writeFileSync(path.join(dir, '.gitignore'), 'node_modules/\ndist/\n')
  for (const name of ['core', 'daemon', 'protocol']) {
    mkdirSync(path.join(dir, 'packages', name), { recursive: true })
    writeFileSync(path.join(dir, 'packages', name, 'package.json'), JSON.stringify({ name: `@antumi/${name}`, version }))
  }
  mkdirSync(path.join(dir, 'packages/desktop'), { recursive: true })
  writeFileSync(path.join(dir, 'packages/desktop/package.json'), JSON.stringify({ name: '@antumi/desktop', productName: 'Curia', version }))
  const builderDir = path.join(dir, 'packages/desktop/node_modules/electron-builder')
  mkdirSync(builderDir, { recursive: true })
  writeFileSync(path.join(builderDir, 'package.json'), JSON.stringify({ name: 'electron-builder', version: '0.0.0', bin: { 'electron-builder': 'stub.mjs' } }))
  writeFileSync(path.join(builderDir, 'stub.mjs'), [
    "import { mkdirSync, writeFileSync } from 'node:fs'",
    "import path from 'node:path'",
    `const version = ${JSON.stringify(version)}`,
    "const dist = path.join(process.cwd(), 'dist')",
    "mkdirSync(dist, { recursive: true })",
    "writeFileSync(path.join(dist, `Curia-${version}-windows-x64.exe`), 'stub installer')",
  ].join('\n'))
  return dir
}

function gitCommitAll(dir) {
  const git = (args) => execFileSync('git', ['-c', 'user.email=test@example.com', '-c', 'user.name=Release Test', ...args], { cwd: dir, stdio: 'ignore' })
  git(['init', '-b', 'main'])
  git(['add', '-A'])
  git(['commit', '-m', 'fixture'])
  return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: dir, encoding: 'utf8' }).trim()
}

// Minimal ASAR container: size pickle, header pickle (payload length, string length, JSON), file data.
function makeAsar(entries) {
  const files = {}
  const chunks = []
  let offset = 0
  for (const [name, content] of Object.entries(entries)) {
    const bytes = Buffer.from(content)
    files[name] = { size: bytes.length, offset: String(offset) }
    chunks.push(bytes)
    offset += bytes.length
  }
  const jsonBytes = Buffer.from(JSON.stringify({ files }))
  const pad = (4 - (jsonBytes.length % 4)) % 4
  const payloadLength = 4 + jsonBytes.length + pad
  const header = Buffer.alloc(8 + payloadLength)
  header.writeUInt32LE(payloadLength, 0)
  header.writeUInt32LE(jsonBytes.length, 4)
  jsonBytes.copy(header, 8)
  const size = Buffer.alloc(8)
  size.writeUInt32LE(4, 0)
  size.writeUInt32LE(header.length, 4)
  return Buffer.concat([size, header, ...chunks])
}

function makePayload({ sourceCommit = '0'.repeat(40), cleanCheckout = true, localCandidate = false, archiveVersion = version, tamper, arches = ['x64', 'arm64'], asarVersion = version, omit } = {}) {
  const payload = tmpFixture('curia-release-payload-')
  for (const file of EXPECTED_PAYLOAD_FILES) {
    if (file === omit) continue
    const target = path.join(payload, file)
    mkdirSync(path.dirname(target), { recursive: true })
    writeFileSync(target, 'fixture')
  }
  writeFileSync(path.join(payload, 'resources/app.asar'), makeAsar({ 'package.json': JSON.stringify({ name: '@antumi/desktop', productName: 'Curia', version: asarVersion }) }))
  const linux = path.join(payload, 'resources/linux-backend')
  mkdirSync(linux, { recursive: true })
  for (const arch of arches) {
    const name = `backend-linux-${arch}`
    const bytes = Buffer.from(`linux backend fixture ${arch}`)
    writeFileSync(path.join(linux, `${name}.tar.gz`), bytes)
    const manifest = {
      product: 'Curia', arch, file: `${name}.tar.gz`, version: archiveVersion, sourceCommit,
      localCandidate, cleanCheckout, size: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex')
    }
    if (tamper === 'sha256') manifest.sha256 = 'f'.repeat(64)
    if (tamper === 'size') manifest.size += 1
    writeFileSync(path.join(linux, `${name}.json`), JSON.stringify(manifest))
  }
  return payload
}

function runScript(dir, script, args = []) {
  const result = spawnSync(process.execPath, [path.join(dir, 'scripts', script), ...args], { cwd: dir, encoding: 'utf8', timeout: 120_000 })
  return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '' }
}

const readManifest = (dir) => JSON.parse(readFileSync(path.join(dir, 'packages/desktop/dist/release-manifest.json'), 'utf8'))

afterAll(() => {
  for (const dir of fixtures) rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 })
})

describe('check-release-privacy', () => {
  it('warns on binary and oversized files instead of silently skipping them', () => {
    const dir = fixtureRepo()
    writeFileSync(path.join(dir, 'binary.bin'), Buffer.from([0x50, 0x4b, 0x00, 0x01, 0x02]))
    writeFileSync(path.join(dir, 'huge.txt'), 'a'.repeat(20 * 1024 * 1024 + 1))
    writeFileSync(path.join(dir, 'clean.txt'), 'hello release')
    // Vendored dependencies stay excluded even without git.
    mkdirSync(path.join(dir, 'node_modules/pkg'), { recursive: true })
    writeFileSync(path.join(dir, 'node_modules/pkg/secret.txt'), 'ghp_' + 'A'.repeat(30))
    const run = runScript(dir, 'check-release-privacy.mjs')
    expect(run.status).toBe(0)
    expect(run.stderr).toContain('Git unavailable')
    expect(run.stderr).toContain('binary.bin · binary file; content not scanned')
    expect(run.stderr).toContain('huge.txt · oversized file (>20 MiB); content not scanned')
    expect(run.stderr).toContain('review them manually before release')
    expect(run.stderr).not.toContain('node_modules')
    expect(run.stdout).toContain('Release privacy check PASS')
    expect(run.stdout).toContain('2 warnings')
  })

  it('flags concrete personal workspace paths across drives, separators and platforms', () => {
    const dir = fixtureRepo()
    const leaks = {
      'win-desktop.txt': 'C:\\Users\\alice\\Desktop\\notes.txt',
      'win-other-drive.txt': 'D:\\Users\\bob\\projects\\app',
      'win-forward-slash.txt': 'E:/Users/carol/' + 'projects/app',
      'wsl-other-drive.txt': '/mnt/d/Users/dave/' + 'Desktop/x',
      'linux-source-repos.txt': '/home/erin/' + 'source/repos/app',
      'macos-projects.txt': '/Users/frank/' + 'projects/app',
      'linux-workspace.txt': '/home/gina/' + 'workspaces/app',
      'win-documents-codex.txt': 'F:\\Users\\hank\\Documents\\Codex\\session'
    }
    for (const [name, text] of Object.entries(leaks)) writeFileSync(path.join(dir, name), text)
    writeFileSync(path.join(dir, 'generic.txt'), 'C:\\path\\to\\project and /home/user/example and /path/to/projects/')
    const run = runScript(dir, 'check-release-privacy.mjs')
    expect(run.status).toBe(1)
    for (const name of Object.keys(leaks)) expect(run.stderr).toContain(`${name} · concrete local workspace path`)
    expect(run.stderr).not.toContain('generic.txt')
    expect(run.stderr).toContain('Release privacy check FAILED')
  })

  it('keeps the strict git-based scan when git is available', () => {
    const dir = fixtureRepo()
    writeFileSync(path.join(dir, 'secret.txt'), 'ghp_' + 'B'.repeat(30))
    gitCommitAll(dir)
    const run = runScript(dir, 'check-release-privacy.mjs')
    expect(run.status).toBe(1)
    expect(run.stderr).toContain('secret.txt · unreviewed credential-shaped text')
    expect(run.stderr).not.toContain('Git unavailable')
  })
})

// package-windows only runs on native Windows x64. The Ubuntu verify job skips these tests;
// the Windows build job runs this file again with `pnpm test:release-gates`.
describe.runIf(process.platform === 'win32')('package-windows --prepackaged', () => {
  it('requires the runtime modules and helper binaries the app launches', () => {
    for (const file of [
      'resources/backend/mcp.mjs', 'resources/backend/usage-scan-worker.mjs', 'resources/backend/codearts-bridge.mjs',
      'resources/curia-glass-window.exe', 'resources/icons/icon-win.ico', 'resources/icons/icon-win.png',
      'resources/backend/node_modules/node-pty/prebuilds/win32-x64/winpty-agent.exe',
      'resources/backend/node_modules/node-pty/prebuilds/win32-x64/winpty.dll',
      'resources/backend/node_modules/node-pty/prebuilds/win32-x64/conpty.node',
      'resources/backend/node_modules/node-pty/prebuilds/win32-x64/conpty/conpty.dll',
      'resources/backend/node_modules/node-pty/prebuilds/win32-x64/conpty/OpenConsole.exe'
    ]) expect(EXPECTED_PAYLOAD_FILES).toContain(file)
  })

  it('rejects a payload missing a runtime module', () => {
    const dir = fixtureRepo()
    const payload = makePayload({ omit: 'resources/backend/mcp.mjs' })
    const run = runScript(dir, 'package-windows.mjs', ['--prepackaged', payload])
    expect(run.status).toBe(1)
    expect(run.stderr).toContain('Missing required packaged resource: resources/backend/mcp.mjs')
  })

  it('verifies a payload without git and never claims a source commit', () => {
    const dir = fixtureRepo()
    // Deliberately wrong commit/cleanliness values: without git they cannot be checked.
    const payload = makePayload({ sourceCommit: '0'.repeat(40), cleanCheckout: false })
    const run = runScript(dir, 'package-windows.mjs', ['--prepackaged', payload])
    expect(run.status).toBe(0)
    expect(run.stderr).toContain('Git unavailable; skipping sourceCommit/cleanCheckout equality checks')
    expect(run.stdout).toContain('Windows payload verified')
    expect(run.stdout).toContain(`Created Curia-${version}-windows-x64.exe`)
    const manifest = readManifest(dir)
    expect(manifest.checkoutCommit).toBeNull()
    expect(manifest.cleanCheckout).toBe(false)
    expect(manifest.sourceCommit).toBeNull()
    expect(manifest.buildMode).toBe('verified-prepackaged')
    expect(manifest.version).toBe(version)
  })

  it('still rejects tampered archives without git', () => {
    for (const tamper of ['sha256', 'size']) {
      const dir = fixtureRepo()
      const payload = makePayload({ tamper })
      const run = runScript(dir, 'package-windows.mjs', ['--prepackaged', payload])
      expect(run.status).toBe(1)
      expect(run.stderr).toContain('Invalid Linux backend archive')
    }
    const dir = fixtureRepo()
    const payload = makePayload({ archiveVersion: '0.0.0' })
    const run = runScript(dir, 'package-windows.mjs', ['--prepackaged', payload])
    expect(run.status).toBe(1)
    expect(run.stderr).toContain('Invalid Linux backend archive')
  })

  it('keeps strict commit and cleanliness verification when git is available', () => {
    const dir = fixtureRepo()
    writeFileSync(path.join(dir, 'source.txt'), 'fixture source')
    const head = gitCommitAll(dir)
    const good = runScript(dir, 'package-windows.mjs', ['--prepackaged', makePayload({ sourceCommit: head, cleanCheckout: true })])
    expect(good.status).toBe(0)
    const manifest = readManifest(dir)
    expect(manifest.checkoutCommit).toBe(head)
    expect(manifest.cleanCheckout).toBe(true)
    // A prepackaged payload never claims the wrapping checkout's commit as its source.
    expect(manifest.sourceCommit).toBeNull()

    const wrongCommit = runScript(dir, 'package-windows.mjs', ['--prepackaged', makePayload({ sourceCommit: '0'.repeat(40) })])
    expect(wrongCommit.status).toBe(1)
    expect(wrongCommit.stderr).toContain('Invalid Linux backend archive')

    const dirtyFlag = runScript(dir, 'package-windows.mjs', ['--prepackaged', makePayload({ sourceCommit: head, cleanCheckout: false })])
    expect(dirtyFlag.status).toBe(1)
    expect(dirtyFlag.stderr).toContain('Invalid Linux backend archive')
  })

  it('accepts an x64-only local candidate without git', () => {
    const dir = fixtureRepo()
    const payload = makePayload({ arches: ['x64'], localCandidate: true })
    const run = runScript(dir, 'package-windows.mjs', ['--prepackaged', payload, '--local'])
    expect(run.status).toBe(0)
    const manifest = readManifest(dir)
    expect(manifest.buildMode).toBe('local-candidate')
    expect(manifest.sourceCommit).toBeNull()
  })
})

function versionFixture({ desktop = '1.2.3-lite.4', core = desktop, daemon = desktop, productName = 'Curia' } = {}) {
  const dir = tmpFixture('curia-release-version-')
  for (const [name, manifest] of [
    ['desktop', { name: '@antumi/desktop', productName, version: desktop }],
    ['core', { name: '@antumi/core', version: core }],
    ['daemon', { name: '@antumi/daemon', version: daemon }]
  ]) {
    mkdirSync(path.join(dir, 'packages', name), { recursive: true })
    writeFileSync(path.join(dir, 'packages', name, 'package.json'), JSON.stringify(manifest))
  }
  return dir
}

describe('release versions', () => {
  it('checks plugin compatibility against the desktop app version, not the root manifest', () => {
    const dir = versionFixture()
    writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'antumi', version: '0.22.3' }))
    expect(appVersion(dir)).toBe('1.2.3-lite.4')
  })

  it('reports a core or daemon version that no longer matches the desktop', () => {
    expect(releaseVersionProblem(versionFixture())).toBeNull()
    expect(releaseVersionProblem(versionFixture({ core: '1.2.3-lite.3' }))).toContain('packages/core/package.json')
    expect(releaseVersionProblem(versionFixture({ daemon: '1.2.3-lite.5' }))).toContain('packages/daemon/package.json')
  })

  it('runs the version preflight in a release fixture', () => {
    const dir = fixtureRepo()
    expect(runScript(dir, 'check-release-versions.mjs').status).toBe(0)
    const corePath = path.join(dir, 'packages/core/package.json')
    const core = JSON.parse(readFileSync(corePath, 'utf8'))
    core.version = '0.0.0'
    writeFileSync(corePath, JSON.stringify(core))
    const bad = runScript(dir, 'check-release-versions.mjs')
    expect(bad.status).toBe(1)
    expect(bad.stderr).toContain('packages/core/package.json')
  })
})

describe('verify-windows-install', () => {
  it('checks the per-user and per-machine uninstall roots', () => {
    const script = readFileSync(path.join(repo, 'packages/desktop/scripts/verify-windows-install.ps1'), 'utf8')
    for (const root of [
      'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
      'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
      'HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall'
    ]) expect(script).toContain(root)
  })
})
