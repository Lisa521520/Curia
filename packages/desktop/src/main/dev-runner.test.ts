import { expect, it, vi } from 'vitest'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { DevRunner, devRunnerAvailable, devRunnerPaths, validDevRunnerRequest } from './dev-runner'

it('accepts only development-runner API methods and paths', () => {
  expect(validDevRunnerRequest('/dev-runner/api/status', 'GET', undefined)).toBe(true)
  expect(validDevRunnerRequest('/dev-runner/api/projects/test/start', 'POST', '{}')).toBe(true)
  expect(validDevRunnerRequest('/dev-runner/api/projects/test', 'DELETE', undefined)).toBe(true)
  expect(validDevRunnerRequest('/dev-runner/api/status', 'POST', undefined)).toBe(false)
  expect(validDevRunnerRequest('https://example.invalid/dev-runner/api/status', 'GET', undefined)).toBe(false)
  expect(validDevRunnerRequest('/dev-runner/api/../../status', 'GET', undefined)).toBe(false)
  expect(validDevRunnerRequest('/dev-runner/api/status', 'GET', 123)).toBe(false)
})

it('uses the ordinary DSH Desktop profile only when no DSH_HOME is specified', () => {
  vi.stubEnv('DSH_HOME', undefined)
  try { expect(devRunnerPaths().dshHome).toBe(join(homedir(), '.dsh')) }
  finally { vi.unstubAllEnvs() }
})

it('does not probe the ordinary DSH Desktop plugin when an isolated DSH_HOME is selected', () => {
  const ordinary = devRunnerPaths(join(homedir(), '.dsh'))
  const isolatedHome = join('test', 'dsh-home')
  vi.stubEnv('DSH_HOME', isolatedHome)
  try {
    const isolated = devRunnerPaths()
    expect(isolated.dshHome).toBe(isolatedHome)
    const script = 'host.mjs'
    const files = new Set([script, ordinary.executable, ordinary.plugin])
    const exists = (file: Parameters<typeof import('node:fs').existsSync>[0]) => files.has(String(file))
    expect(devRunnerAvailable(script, isolated.executable, isolated.plugin, 'win32', exists)).toBe(false)
    files.add(isolated.executable)
    files.add(isolated.plugin)
    expect(devRunnerAvailable(script, isolated.executable, isolated.plugin, 'win32', exists)).toBe(true)
  } finally { vi.unstubAllEnvs() }
})

it('constructs on an empty profile without an optional desktop plugin', () => {
  vi.stubEnv('DSH_HOME', join('test', 'fresh-dsh-home'))
  try {
    const runner = new DevRunner(join('test', 'nonexistent-host.mjs'))
    expect(runner.available()).toBe(false)
    runner.close()
  } finally { vi.unstubAllEnvs() }
})
