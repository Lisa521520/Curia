// Shared release policy: the files a Windows payload must contain, and the versions
// that belong to one release line. Keep this list in step with electron-builder's
// extraResources and bundle-backend's output.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const repoRoot = fileURLToPath(new URL('../', import.meta.url))

export const EXPECTED_PAYLOAD_FILES = [
  'Curia.exe', 'resources/app.asar', 'resources/backend/core.mjs', 'resources/backend/daemon.mjs',
  'resources/backend/plugins/dsh/runtime.tgz',
  'resources/backend/gateway.mjs', 'resources/backend/wechat-ilink.mjs', 'resources/backend/bridge-server.mjs',
  // Curia's MCP server, usage worker and CodeArts bridge are bundled beside core/daemon.
  'resources/backend/mcp.mjs', 'resources/backend/usage-scan-worker.mjs', 'resources/backend/codearts-bridge.mjs',
  'resources/backend/node_modules/node-pty/prebuilds/win32-x64/pty.node',
  'resources/backend/node_modules/node-pty/prebuilds/win32-x64/conpty.node',
  'resources/backend/node_modules/node-pty/prebuilds/win32-x64/conpty_console_list.node',
  'resources/backend/node_modules/node-pty/prebuilds/win32-x64/winpty-agent.exe',
  'resources/backend/node_modules/node-pty/prebuilds/win32-x64/winpty.dll',
  'resources/backend/node_modules/node-pty/prebuilds/win32-x64/conpty/conpty.dll',
  'resources/backend/node_modules/node-pty/prebuilds/win32-x64/conpty/OpenConsole.exe',
  'resources/backend/node_modules/node-pty/lib/index.js',
  'resources/backend/node_modules/node-pty/lib/windowsTerminal.js',
  'resources/backend/node_modules/node-pty/lib/windowsPtyAgent.js',
  'resources/backend/node_modules/node-pty/LICENSE',
  'resources/plugins/dsh-dev-runner/LICENSE', 'resources/plugins/dsh-dev-runner/host.mjs',
  // Native window glass helper, tray/app icons and attribution files.
  'resources/curia-glass-window.exe',
  'resources/icons/icon-win.ico', 'resources/icons/icon-win.png',
  'resources/LICENSE-Curia.txt', 'resources/NOTICE-Lite.txt',
  'resources/licenses/THIRD_PARTY_LICENSES.txt', 'resources/licenses/THIRD_PARTY_NOTICES.md',
  'resources/licenses/microsoft-fluent-emoji.txt', 'resources/licenses/team-avatars-mit.txt',
  'resources/licenses/dsh-wsl-folder.txt', 'resources/licenses/dsh-deliverables.txt', 'resources/licenses/dsh-dev-runner.txt'
]

export function appVersion(root = repoRoot) {
  return JSON.parse(readFileSync(path.join(root, 'packages/desktop/package.json'), 'utf8')).version
}

// Desktop, core and daemon are one release line: the desktop ships core/daemon bundles
// and the Linux backend smoke test compares core's reported serverVersion with the
// desktop package version. Package protocol keeps its own version and protocol number.
export function releaseVersionProblem(root = repoRoot) {
  const desktop = JSON.parse(readFileSync(path.join(root, 'packages/desktop/package.json'), 'utf8'))
  if (desktop.productName !== 'Curia') return 'packages/desktop/package.json must identify Curia'
  if (!/^[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?$/.test(desktop.version)) {
    return `packages/desktop/package.json has an invalid version: ${desktop.version}`
  }
  const mismatched = []
  for (const name of ['core', 'daemon']) {
    const { version } = JSON.parse(readFileSync(path.join(root, `packages/${name}/package.json`), 'utf8'))
    if (version !== desktop.version) mismatched.push(`packages/${name}/package.json (${version})`)
  }
  return mismatched.length === 0 ? null
    : `desktop version ${desktop.version} must match the same release line: ${mismatched.join(', ')}`
}
