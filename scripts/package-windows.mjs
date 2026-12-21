// Windows x64 release builder. Run on a native Windows checkout with Node and
// the workspace lockfile installed. A separate, already audited win-unpacked
// directory can be passed in to produce an installer without recompiling it.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repo = fileURLToPath(new URL('../', import.meta.url))
const desktop = path.join(repo, 'packages', 'desktop')
const dist = path.join(desktop, 'dist')
const readPackage = (dir) => JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8'))
const pkg = readPackage(desktop)
const args = process.argv.slice(2)
let prepackaged = null
let dirOnly = false
let local = false
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === '--dir') dirOnly = true
  else if (args[i] === '--local') local = true
  else if (args[i] === '--prepackaged' && args[i + 1] && !args[i + 1].startsWith('--')) prepackaged = path.resolve(args[++i])
  else if (args[i] === '--help') {
    console.log('Usage: pnpm dist:win [--dir | --prepackaged <win-unpacked directory>] [--local (x64 candidate only)]')
    process.exit(0)
  } else throw new Error(`Unknown or incomplete argument: ${args[i]}`)
}
if (prepackaged && dirOnly) throw new Error('--dir and --prepackaged cannot be combined')
if (process.platform !== 'win32' || process.arch !== 'x64') {
  throw new Error('Build the Windows x64 installer on native Windows x64 (not WSL)')
}
if (!/^[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?$/.test(pkg.version) || pkg.productName !== 'Curia') {
  throw new Error('The desktop package must identify the Curia release and version')
}

const env = { ...process.env, CSC_IDENTITY_AUTO_DISCOVERY: 'false' }
const run = (script, scriptArgs = [], cwd = repo) => {
  execFileSync(process.execPath, [script, ...scriptArgs], { cwd, env, stdio: 'inherit' })
}
const requireDesktop = createRequire(path.join(desktop, 'package.json'))
const bin = (name, executable) => {
  const manifest = requireDesktop.resolve(`${name}/package.json`)
  const { bin: binaries } = JSON.parse(readFileSync(manifest, 'utf8'))
  return path.resolve(path.dirname(manifest), typeof binaries === 'string' ? binaries : binaries[executable])
}
const builder = bin('electron-builder', 'electron-builder')

// Local builds must use the same release gate as CI. Ignored development objects
// and the desktop user's own configuration never become builder input.
run(path.join(repo, 'scripts', 'check-release-privacy.mjs'))
if (!prepackaged) {
  await verifyLinuxArchives(path.join(desktop, 'build', 'linux-backend'))
  run(path.join(repo, 'scripts', 'build-plugins.mjs'))
  run(bin('electron-vite', 'electron-vite'), ['build'], desktop)
  run(path.join(desktop, 'scripts', 'bundle-backend.mjs'), ['--platform', 'win32'], desktop)
  run(builder, ['--win', 'dir', '--x64', '--publish', 'never'], desktop)
}

const payload = prepackaged ?? path.join(dist, 'win-unpacked')
const expectedFiles = [
  'Curia.exe', 'resources/app.asar', 'resources/backend/core.mjs', 'resources/backend/daemon.mjs',
  'resources/backend/plugins/dsh/runtime.tgz',
  'resources/backend/gateway.mjs', 'resources/backend/wechat-ilink.mjs', 'resources/backend/bridge-server.mjs',
  'resources/backend/node_modules/node-pty/prebuilds/win32-x64/pty.node',
  'resources/backend/node_modules/node-pty/LICENSE',
  'resources/plugins/dsh-dev-runner/LICENSE', 'resources/plugins/dsh-dev-runner/host.mjs',
  'resources/LICENSE-Curia.txt', 'resources/NOTICE-Lite.txt',
  'resources/licenses/THIRD_PARTY_LICENSES.txt', 'resources/licenses/THIRD_PARTY_NOTICES.md',
  'resources/licenses/microsoft-fluent-emoji.txt', 'resources/licenses/team-avatars-mit.txt',
  'resources/licenses/dsh-wsl-folder.txt', 'resources/licenses/dsh-deliverables.txt', 'resources/licenses/dsh-dev-runner.txt'
]
for (const file of expectedFiles) {
  if (!existsSync(path.join(payload, file))) throw new Error(`Missing required packaged resource: ${file}`)
}
await verifyLinuxArchives(path.join(payload, 'resources/linux-backend'))

// Check the manifest actually inside the bundle, not merely the working tree's
// version. Electron's ASAR container stores a JSON header and file offsets.
const asar = readFileSync(path.join(payload, 'resources/app.asar'))
const headerLength = asar.readUInt32LE(12)
const header = JSON.parse(asar.subarray(16, 16 + headerLength).toString('utf8'))
const entry = header.files['package.json']
if (!entry || entry.unpacked) throw new Error('Packaged desktop manifest is missing')
const start = 8 + asar.readUInt32LE(4) + Number(entry.offset)
const manifest = JSON.parse(asar.subarray(start, start + entry.size).toString('utf8'))
if (manifest.version !== pkg.version || manifest.productName !== 'Curia') {
  throw new Error('Prepackaged desktop version/product does not match the source release')
}

function filesIn(directory, relative = '') {
  return readdirSync(directory, { withFileTypes: true }).flatMap((file) => {
    const name = path.posix.join(relative, file.name)
    if (file.isSymbolicLink()) throw new Error(`Unexpected symlink in release payload: ${name}`)
    if (file.isDirectory()) return filesIn(path.join(directory, file.name), name)
    if (!file.isFile()) throw new Error(`Unexpected non-file in release payload: ${name}`)
    return [name]
  })
}

async function sha256(file) {
  const hash = createHash('sha256')
  for await (const bytes of createReadStream(file)) hash.update(bytes)
  return hash.digest('hex')
}

async function verifyLinuxArchives(directory) {
  // Official source packaging runs from the verified same commit; never ship old archives.
  // Source archives ship without .git: skip only the commit/cleanliness equality checks then,
  // never the digest, size or version checks.
  let expectedCommit = null
  let clean = false
  let gitAvailable = true
  try {
    expectedCommit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
    clean = execFileSync('git', ['status', '--porcelain'], { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() === ''
  } catch { gitAvailable = false }
  if (!gitAvailable) console.warn('[Curia] Git unavailable; skipping sourceCommit/cleanCheckout equality checks (sha256/size/version still enforced)')
  // A local candidate is permitted with x64 only, but release metadata can never claim it as source.
  const arches = local && !existsSync(path.join(directory, 'backend-linux-arm64.json')) ? ['x64'] : ['x64', 'arm64']
  for (const arch of arches) {
    const name = `backend-linux-${arch}`
    const manifest = JSON.parse(readFileSync(path.join(directory, `${name}.json`), 'utf8'))
    const file = path.join(directory, `${name}.tar.gz`)
    if (manifest.product !== 'Curia' || manifest.arch !== arch || manifest.file !== `${name}.tar.gz` ||
        manifest.version !== pkg.version ||
        (gitAvailable && manifest.sourceCommit !== expectedCommit) ||
        (!local && manifest.localCandidate !== false) ||
        (!local && clean && manifest.cleanCheckout !== true) ||
        !Number.isSafeInteger(manifest.size) || manifest.size !== readFileSync(file).length ||
        manifest.sha256 !== await sha256(file)) {
      throw new Error(`Invalid Linux backend archive for ${arch}; rebuild it from this Curia source revision`)
    }
  }
  if (filesIn(directory).length !== arches.length * 2) throw new Error('Unexpected file in Linux backend archive directory')
}

let checkoutCommit = null
let cleanCheckout = false
try {
  checkoutCommit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  cleanCheckout = execFileSync('git', ['status', '--porcelain'], { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() === ''
} catch { /* source archive */ }
// NSIS may add its own standard helper (for example resources/elevate.exe)
// to the prepackaged directory. Hash the final installer payload after that step.
if (!dirOnly) run(builder, ['--win', 'nsis', '--x64', '--prepackaged', payload, '--publish', 'never'], desktop)
const payloadSums = []
for (const file of filesIn(payload).sort()) payloadSums.push(`${await sha256(path.join(payload, file))}  ${file}`)
const sumsFile = path.join(dist, 'PAYLOAD-SHA256SUMS')
mkdirSync(dist, { recursive: true })
writeFileSync(sumsFile, `${payloadSums.join('\n')}\n`)
console.log(`[Curia] Windows payload verified: ${payloadSums.length} files, version ${pkg.version}`)
if (dirOnly) process.exit(0)
const installerName = `Curia-${pkg.version}-windows-x64.exe`
const installer = path.join(dist, installerName)
if (!existsSync(installer)) throw new Error(`Installer missing: ${installerName}`)
// Only a relative filename, digest and source versions are published; no
// workstation paths, environment values, user or account configuration.
const installerHash = await sha256(installer)
writeFileSync(path.join(dist, 'release-manifest.json'), `${JSON.stringify({
  product: 'Curia', version: pkg.version, platform: 'windows-x64', checkoutCommit, cleanCheckout,
  // A prepackaged payload is verified by its digest; its source commit cannot be
  // inferred just from the checkout used to wrap it in an installer.
  sourceCommit: !local && !prepackaged && cleanCheckout ? checkoutCommit : null,
  buildMode: local ? 'local-candidate' : prepackaged ? 'verified-prepackaged' : 'source',
  core: readPackage(path.join(repo, 'packages/core')).version,
  daemon: readPackage(path.join(repo, 'packages/daemon')).version,
  protocol: readPackage(path.join(repo, 'packages/protocol')).version,
  installer: { name: installerName, sha256: installerHash },
  payload: { files: payloadSums.length, sha256Manifest: 'PAYLOAD-SHA256SUMS' }
}, null, 2)}\n`)
writeFileSync(path.join(dist, 'SHA256SUMS'), [
  `${installerHash}  ${installerName}`,
  `${await sha256(sumsFile)}  PAYLOAD-SHA256SUMS`,
  `${await sha256(path.join(dist, 'release-manifest.json'))}  release-manifest.json`
].join('\n') + '\n')
console.log(`[Curia] Created ${installerName} and SHA256 manifests`)
