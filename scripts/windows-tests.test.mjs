// The verify-windows job runs a Windows-focused subset; keep its selection honest and existing.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { WINDOWS_ALWAYS, WINDOWS_HELD_OUT, windowsTestFiles } from './windows-tests.mjs'

const root = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '')
const files = windowsTestFiles(root)

describe('Windows test selection', () => {
  it('lists only files that exist, without duplicates', () => {
    expect(files.length).toBeGreaterThan(80)
    expect(new Set(files).size).toBe(files.length)
    for (const file of files) expect(existsSync(join(root, file)), file).toBe(true)
  })

  it('includes the Windows desktop main process, shared helpers and protocol rules', () => {
    for (const file of [
      'packages/desktop/src/main/autostart.test.ts',
      'packages/desktop/src/main/ssh/ssh-command.test.ts',
      'packages/desktop/src/shared/keyboard-shortcuts.test.ts',
      'packages/protocol/src/node/paths.test.ts',
      'packages/dsh-runtime/src/policy.test.ts'
    ]) expect(files, file).toContain(file)
  })

  it('includes tests that take Windows branches outside those directories', () => {
    for (const file of [
      'packages/core/src/daemon-client.test.ts',
      'packages/core/src/terminal-service.test.ts',
      'packages/core/src/agents/dsh/dsh-cli.test.ts'
    ]) expect(files, file).toContain(file)
    expect(files.some((file) => WINDOWS_ALWAYS.some((dir) => file.startsWith(`${dir}/`)))).toBe(true)
  })

  it('holds out only existing Windows-marked tests and never runs them here', () => {
    for (const [file, reason] of WINDOWS_HELD_OUT) {
      expect(reason.length, file).toBeGreaterThan(10)
      expect(existsSync(join(root, file)), file).toBe(true)
      expect(readFileSync(join(root, file), 'utf8'), file).toContain('win32')
      expect(files, file).not.toContain(file)
    }
  })

  it('leaves the cross-platform suite to Ubuntu', () => {
    expect(files).not.toContain('packages/core/src/task-service.test.ts')
    expect(files).not.toContain('packages/core/src/worktree-service.test.ts')
    expect(files).not.toContain('packages/desktop/src/renderer/src/components/ConversationChat.test.ts')
  })
})
