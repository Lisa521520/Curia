// Modified for Curia; see MODIFICATIONS.md.
// Packs out/backend, bundled for Linux, into the archive the app installs on a Linux machine it runs
// its backend on, a WSL distro or an SSH host (docs/WSL.md, docs/REMOTE.md):
// build/linux-backend/backend-linux-<arch>.tar.gz and, beside it, what the app checks it against.
// Runs on Linux after `bundle-backend.mjs --platform linux --linux-backend`, once per architecture,
// on the oldest glibc worth supporting: node-pty compiled against a newer one does not load on a
// machine with an older.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const desktop = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '..')
const backend = path.join(desktop, 'out', 'backend')
const out = path.join(desktop, 'build', 'linux-backend')
const repo = path.resolve(desktop, '../..')
if (process.platform !== 'linux') throw new Error('Linux backend archives must be built on Linux')

if (!existsSync(path.join(backend, 'node_modules/node-pty/build/Release/pty.node'))) {
  throw new Error('[pack-linux-backend] out/backend holds no Linux node-pty: run bundle-backend.mjs --platform linux --linux-backend first, on Linux')
}
if (!existsSync(path.join(backend, 'backend-control.mjs'))) throw new Error('[pack-linux-backend] out/backend was bundled without --linux-backend')
if (process.arch !== 'x64' && process.arch !== 'arm64') throw new Error(`[pack-linux-backend] no archive for ${process.arch}`)

const localCandidate = existsSync(path.join(backend, '.linux-candidate'))
if (localCandidate !== process.argv.includes('--local')) throw new Error('The packed bundle and --local option must agree')
const name = `backend-linux-${process.arch}`
const archive = path.join(out, `${name}.tar.gz`)
// Only this architecture's: the other's is packed on another machine into the same folder.
mkdirSync(out, { recursive: true })
rmSync(archive, { force: true })
cpSync(path.join(repo, 'LICENSE'), path.join(backend, 'LICENSE-Curia.txt'))
cpSync(path.join(repo, 'NOTICE-Lite.txt'), path.join(backend, 'NOTICE-Lite.txt'))
mkdirSync(path.join(backend, 'licenses'), { recursive: true })
for (const file of ['THIRD_PARTY_LICENSES.txt', 'THIRD_PARTY_NOTICES.md']) {
  cpSync(path.join(repo, 'docs', file), path.join(backend, 'licenses', file))
}
// A backend archive is assembled only from known build files, never user data. Review
// every entry before writing the manifest; symlinks and unexpected files are refused.
const programNames = new Set(['core.mjs', 'daemon.mjs', 'usage-scan-worker.mjs', 'mcp.mjs',
  'gateway.mjs', 'wechat-ilink.mjs', 'bridge-server.mjs', 'codearts-bridge.mjs',
  'backend-control.mjs', 'backend-tunnel.mjs', 'LICENSE-Curia.txt', 'NOTICE-Lite.txt'])
const mandatory = [...programNames, 'node_modules/node-pty/build/Release/pty.node',
  'node_modules/node-pty/package.json', 'node_modules/node-pty/LICENSE', 'plugins/dsh/runtime.tgz',
  'licenses/THIRD_PARTY_LICENSES.txt', 'licenses/THIRD_PARTY_NOTICES.md']
function entries(directory, relative = '') {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const name = path.posix.join(relative, entry.name)
    if (entry.isDirectory()) return entries(path.join(directory, entry.name), name)
    if (!entry.isFile()) throw new Error(`Unexpected non-file backend entry: ${name}`)
    return [name]
  })
}
const files = entries(backend)
for (const file of mandatory) if (!files.includes(file)) throw new Error(`Missing Linux backend output: ${file}`)
for (const file of files) {
  if (mandatory.includes(file) || file.startsWith('node_modules/node-pty/lib/') ||
      (localCandidate && file === '.linux-candidate')) continue
  throw new Error(`Unexpected Linux backend output: ${file}`)
}
execFileSync('tar', ['-czf', archive, '--exclude=./.linux-candidate', '-C', backend, '.'], { stdio: 'inherit' })

const bytes = readFileSync(archive)
const { version } = JSON.parse(readFileSync(path.join(desktop, 'package.json'), 'utf8'))
const sourceCommit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim()
const cleanCheckout = execFileSync('git', ['status', '--porcelain'], { cwd: repo, encoding: 'utf8' }).trim() === ''
const manifest = { product: 'Curia', localCandidate, arch: process.arch, sourceCommit, cleanCheckout, file: path.basename(archive), sha256: createHash('sha256').update(bytes).digest('hex'), size: bytes.length, version }
writeFileSync(path.join(out, `${name}.json`), `${JSON.stringify(manifest, null, 2)}\n`)
console.log(`[pack-linux-backend] ${manifest.file} ${(manifest.size / 1024 / 1024).toFixed(1)}MB ${manifest.sha256}`)
