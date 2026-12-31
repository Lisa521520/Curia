// The Windows coverage the verify-windows job runs. The full suite runs on Ubuntu; on Windows we
// run the tests that take Windows branches (plus the Windows main process and named-pipe protocol),
// so the job stays well inside its time budget. The tests below do not pass on the hosted Windows
// runner yet; they stay in the Ubuntu run and are tracked for a follow-up. See docs/RELEASING.md.
import { spawnSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const TEST_FILE = /\.test\.m?[jt]sx?$/

// Directories whose tests cover the Windows desktop main process, its shared helpers and the
// protocol's Windows path/launch rules. Every test in them runs on Ubuntu too.
export const WINDOWS_ALWAYS = ['packages/desktop/src/main', 'packages/desktop/src/shared', 'packages/protocol/src/node', 'packages/dsh-runtime']

// Windows-marked tests held out of the hosted-runner job. Each fails on windows-latest for a reason
// of the runner environment (8.3 short temp paths, launch-folder ACLs or WMI process lookup), not
// because the Windows code path is untested locally. Re-check when the runner image changes.
export const WINDOWS_HELD_OUT = new Map([
  ['packages/core/src/agent-profile-service.test.ts', '8.3 temp paths differ from realpath'],
  ['packages/core/src/agents/zcode/zcode-conversation.test.ts', 'launch folder ACL on the hosted runner'],
  ['packages/core/src/conversation-export.test.ts', '8.3 temp paths in fixture paths'],
  ['packages/core/src/discussion-attachments.test.ts', '8.3 temp paths in attachment paths'],
  ['packages/core/src/git-repository.test.ts', '8.3 temp paths and protected-branch fixture'],
  ['packages/core/src/git-workspaces.test.ts', '8.3 temp paths in worktree paths'],
  ['packages/core/src/project-choices.test.ts', '8.3 temp paths in project choices'],
  ['packages/core/src/stage-launch.test.ts', 'localized launch folder ACL on the hosted runner'],
  ['packages/daemon/src/session-host.test.ts', 'process table via CIM and shutdown timing on the hosted runner']
])

function testFiles(dir) {
  const found = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) found.push(...testFiles(path))
    else if (entry.isFile() && TEST_FILE.test(entry.name)) found.push(path)
  }
  return found
}

const posix = (path) => path.split(sep).join('/')

// Every Windows-marked test that is not held out, plus the Windows desktop/protocol directories.
export function windowsTestFiles(root = REPO_ROOT) {
  const files = new Set()
  for (const dir of WINDOWS_ALWAYS) {
    for (const file of testFiles(join(root, dir))) files.add(posix(relative(root, file)))
  }
  for (const file of testFiles(join(root, 'packages'))) {
    const rel = posix(relative(root, file))
    if (files.has(rel) || WINDOWS_HELD_OUT.has(rel)) continue
    if (readFileSync(file, 'utf8').includes('win32')) files.add(rel)
  }
  return [...files].sort()
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const files = windowsTestFiles(REPO_ROOT)
  console.log(`Windows test suite: ${files.length} files (${WINDOWS_HELD_OUT.size} Windows-marked files held out; see scripts/windows-tests.mjs)`)
  const result = spawnSync(process.execPath, [join(REPO_ROOT, 'node_modules', 'vitest', 'vitest.mjs'), 'run', '--maxWorkers=4', ...files], {
    cwd: REPO_ROOT,
    stdio: 'inherit'
  })
  process.exit(result.status ?? 1)
}
