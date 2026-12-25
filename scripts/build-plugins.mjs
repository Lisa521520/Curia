import { mkdir, rm } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { execFileSync } from 'node:child_process'

// Drop artifacts left by older builds; task sources are downloaded only when installed.
await rm(new URL('../out/plugins/', import.meta.url), { recursive: true, force: true })

const dsh = fileURLToPath(new URL('../packages/dsh-runtime/', import.meta.url))
await mkdir(`${dsh}/dist`, { recursive: true })
await build({
  entryPoints: ['index', 'filesystem', 'shell', 'powershell'].map((name) => `${dsh}/src/${name}.ts`),
  outdir: `${dsh}/dist`, outExtension: { '.js': '.mjs' },
  bundle: true, platform: 'node', format: 'esm', target: 'node22', external: ['@deepseek-ai/*', '@agentclientprotocol/*']
})
// On Windows pnpm is a .cmd shim; spawning bare "pnpm" without a shell fails when run via node directly.
const manager = process.env.npm_execpath ?? (process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm')
const args = ['--dir', dsh, 'pack', '--out', `${dsh}/dist/runtime.tgz`]
const script = /\.[cm]?js$/.test(manager)
// A .cmd/.bat shim (for example when this script is started through `pnpm exec`) must go through
// the shell; a JS entrypoint is run by Node directly.
const shell = !script && process.platform === 'win32'
execFileSync(script ? process.execPath : manager, script ? [manager, ...args] : args, { stdio: 'pipe', shell })
