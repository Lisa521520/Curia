import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AgentAccounts, AgentKind, Environment } from '@antumi/protocol'
import type { AgentAccountStore } from './agent-accounts'
import * as adapters from './agents'
import type { ConversationService } from './conversation-service'
import { EnvironmentService } from './environment-check'
import { createRpcHandlers } from './rpc-handlers'
import type { Connection } from './rpc-server'
import type { TaskService } from './task-service'
import type { UsageService } from './usage-service'
import type { WorktreeService } from './worktree-service'

const originalAdapterOf = adapters.adapterOf

const connection: Connection = {
  attached: new Set(), watching: new Set(), browsing: new Set(), wiring: new Set(), usageKinds: new Set(),
  notify() {}, onClose: () => () => {}
}

const list = (active: string): AgentAccounts => ({
  accounts: [{ id: 'work', agent: 'claude', label: null, email: null, plan: null, signedIn: true, createdAt: 0 }],
  active: { claude: active },
  autoSwitch: true
})

// Only accounts.activate is called here; the rest of the handler factory gets the few dependencies it
// touches at start-up and is exercised by the suites that own them.
function accountRpc(options: {
  activate: (agent: AgentKind, id: string) => Promise<AgentAccounts>
  environment?: Pick<EnvironmentService, 'check'>
  readAccount?: (agent: AgentKind, id: string) => Promise<void>
}) {
  const invalidateCli = vi.fn()
  const readAccount = options.readAccount ?? vi.fn(async () => {})
  const handlers = createRpcHandlers(
    { setGitGuard() {}, setBranchNamer() {} } as unknown as TaskService,
    { setGitGuard() {}, setGitPreparation() {}, setTitleGenerator() {}, invalidateCli } as unknown as ConversationService,
    undefined!,
    undefined!,
    undefined!,
    { readAccount } as unknown as UsageService,
    undefined,
    undefined!,
    undefined!,
    { setGitRemoval() {} } as unknown as WorktreeService,
    undefined!,
    undefined!,
    undefined!,
    undefined!,
    undefined!,
    undefined!,
    undefined!,
    (options.environment ?? { check: vi.fn(async () => ({})) }) as unknown as EnvironmentService,
    undefined!,
    undefined!,
    undefined,
    undefined!,
    undefined!,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    { activate: options.activate } as unknown as AgentAccountStore
  )
  return { handlers, invalidateCli }
}

describe('accounts.activate', () => {
  afterEach(() => { vi.restoreAllMocks() })

  it('refreshes the environment checks and the active account usage after switching, without holding up the answer', async () => {
    const adapter = adapters.adapterOf('claude')
    let active = 'work'
    // A Claude CLI that reports whether the account currently picked is signed in.
    vi.spyOn(adapters, 'adapterOf').mockImplementation((agent) => agent === 'claude'
      ? { ...adapter, detect: async () => ({ status: 'ok', version: '1.0.0', path: '/fake/claude', signedIn: active === 'work' }) }
      : originalAdapterOf(agent))
    const broadcasts: Environment[] = []
    const environment = new EnvironmentService({
      pathEnv: '', platform: process.platform, applicationDirs: [],
      signedIn: {}, changed: (refreshed) => broadcasts.push(refreshed)
    })
    expect((await environment.check(true)).checks.find((check) => check.tool === 'claude')).toMatchObject({ signedIn: true })
    const activate = vi.fn(async (_agent: AgentKind, id: string) => {
      active = id
      return list(id)
    })
    const readAccount = vi.fn(async () => {})
    const { handlers, invalidateCli } = accountRpc({ activate, environment, readAccount })
    const result = await handlers['accounts.activate']({ agent: 'claude', id: 'spare' }, connection)
    expect(result).toEqual(list('spare'))
    expect(activate).toHaveBeenCalledExactlyOnceWith('claude', 'spare')
    expect(invalidateCli).toHaveBeenCalledExactlyOnceWith('claude')
    expect(readAccount).toHaveBeenCalledExactlyOnceWith('claude', 'spare')
    await vi.waitFor(() => expect(broadcasts.at(-1)?.checks.find((check) => check.tool === 'claude')).toMatchObject({ signedIn: false }))
    expect(broadcasts).toHaveLength(2)
  })

  it('answers the switch even when the refreshes are slow or fail', async () => {
    const activate = vi.fn(async (_agent: AgentKind, id: string) => list(id))
    const hanging = accountRpc({
      activate,
      environment: { check: () => new Promise(() => {}) },
      readAccount: () => new Promise(() => {})
    })
    await expect(hanging.handlers['accounts.activate']({ agent: 'claude', id: 'work' }, connection)).resolves.toEqual(list('work'))
    const failing = accountRpc({
      activate,
      environment: { check: async () => { throw new Error('scan failed') } },
      readAccount: async () => { throw new Error('usage failed') }
    })
    await expect(failing.handlers['accounts.activate']({ agent: 'claude', id: 'spare' }, connection)).resolves.toEqual(list('spare'))
    await new Promise((resolve) => setImmediate(resolve))
  })
})
