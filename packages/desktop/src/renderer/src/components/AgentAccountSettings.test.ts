import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { createRpcClient, type AgentAccount, type AgentKind, type Environment, type EnvironmentCheck, type RpcConnection } from '@antumi/protocol'
import { useCore } from '../core-store'
import { t } from '../i18n'
import { AgentAccountSettings } from './AgentAccountSettings'

vi.mock('zustand', async (original) => {
  const actual = await original<typeof import('zustand')>()
  return { ...actual, create: <T>() => (initializer: StateCreator<T>) => {
    const store = actual.create(initializer)
    return Object.assign((selector: (state: T) => unknown) => selector(store.getState()), store)
  } }
})

const account = (agent: AgentKind): AgentAccount => ({ id: 'default', agent, label: null, email: null, plan: null, signedIn: false, createdAt: 0 })
const check = (tool: AgentKind, status: EnvironmentCheck['status']): EnvironmentCheck => ({ tool, status, path: status === 'missing' ? null : `/bin/${tool}`, version: null, signedIn: null })
const environment: Environment = { checks: [check('claude', 'ok'), check('codex', 'ok'), check('codebuddy', 'missing')], searchPath: [], checkedAt: 0 }
const render = () => renderToStaticMarkup(createElement(AgentAccountSettings))
const connection = (features: readonly string[]): RpcConnection => ({ ...createRpcClient(() => {}), features, close() {}, closed: Promise.resolve() })

beforeEach(() => {
  useCore.setState(useCore.getInitialState(), true)
  useCore.setState({ connection: 'connected', environment, accounts: { accounts: [account('claude'), account('codex'), account('codebuddy')], active: {}, autoSwitch: true } })
})

describe('account settings availability', () => {
  it('shows account controls only for installed agents', () => {
    const html = render()
    expect(html).toContain('添加 Claude Code 账号')
    expect(html).toContain('添加 Codex 账号')
    expect(html).not.toContain('CodeBuddy')
    expect(html.match(/class="account-agent-group"/g)).toHaveLength(2)
  })

  it('does not treat a desktop application without its CLI as installed', () => {
    useCore.setState({ environment: { ...environment, detectedAgents: [{ id: 'codebuddy', name: 'CodeBuddy', locations: [{ source: 'application', path: '/Applications/CodeBuddy.app' }] }] } })
    expect(render()).not.toContain('CodeBuddy')
  })

  it('does not offer an agent the connected core has no accounts for', () => {
    useCore.setState({ environment: { ...environment, checks: [check('claude', 'ok'), check('codebuddy', 'ok')] }, accounts: { accounts: [account('claude')], active: {}, autoSwitch: true } })
    expect(render()).not.toContain('CodeBuddy')
    expect(render()).toContain('添加 Claude Code 账号')
  })

  it('keeps a detected CLI available when its version probe is inconclusive', () => {
    useCore.setState({ environment: { ...environment, checks: [check('codebuddy', 'unknown')] } })
    expect(render()).toContain('aria-label="CodeBuddy"')
  })

  it('waits for installation checks before offering sign-in', () => {
    useCore.setState({ environment: null })
    expect(render()).toContain('正在读取账号')
    expect(render()).not.toContain('account-agent-group')
  })

  it('offers installation when no account-capable CLI is installed', () => {
    useCore.setState({ environment: { ...environment, checks: [check('claude', 'missing'), check('codex', 'missing'), check('codebuddy', 'missing')] } })
    const html = render()
    expect(html).toContain('查看外部智能体')
    expect(html).not.toContain('account-agent-group')
    expect(html).not.toContain('添加 CodeBuddy 账号')
  })
})

describe('account settings environment scan failure', () => {
  it('reports a failed scan with a retry instead of loading accounts forever', () => {
    useCore.setState({ environment: null, environmentSettled: true, environmentError: 'scan failed', rpc: connection(['environment']) })
    const html = render()
    expect(html).toContain('role="alert"')
    expect(html).toContain(t('InstalledAgentsSettings.scanFailed', { reason: 'scan failed' }))
    expect(html).toContain(`>${t('InstalledAgentsSettings.scanAgain')}</button>`)
    expect(html).not.toContain(t('SettingsPage.accountsLoading'))
    expect(html).not.toContain(t('SettingsPage.accountsLoadingHint'))
    expect(html).not.toContain('account-agent-group')
  })

  it('reports a failure when the scan settled without an environment or a reason', () => {
    useCore.setState({ environment: null, environmentSettled: true, environmentError: null })
    const html = render()
    expect(html).toContain('role="alert"')
    expect(html).toContain(t('ConversationDraft.agentsScanFailed'))
    expect(html).toContain(t('InstalledAgentsSettings.scanAgain'))
    expect(html).not.toContain(t('SettingsPage.accountsLoading'))
  })

  it('keeps the original loading state while the scan is still pending', () => {
    useCore.setState({ environment: null, environmentSettled: false, environmentError: null, rpc: connection(['environment']) })
    const html = render()
    expect(html).toContain(t('SettingsPage.accountsLoading'))
    expect(html).toContain(t('SettingsPage.accountsLoadingHint'))
    expect(html).not.toContain('role="alert"')
    expect(html).not.toContain(t('InstalledAgentsSettings.scanAgain'))
  })

  it('keeps the existing loading state when the account list has not arrived', () => {
    useCore.setState({ accounts: null, environment: null, environmentSettled: true, environmentError: 'scan failed' })
    const html = render()
    expect(html).toContain(t('SettingsPage.accountsLoading'))
    expect(html).not.toContain('role="alert"')
  })

  it('keeps cached accounts visible when a refresh failed', () => {
    useCore.setState({ environmentSettled: true, environmentError: 'scan failed', rpc: connection(['environment']) })
    const html = render()
    expect(html).toContain('添加 Claude Code 账号')
    expect(html).not.toContain('role="alert"')
    expect(html).not.toContain(t('InstalledAgentsSettings.scanAgain'))
  })

  it('keeps the old waiting behavior on a core that cannot scan the environment', () => {
    useCore.setState({ environment: null, environmentSettled: true, environmentError: null, rpc: connection([]) })
    const html = render()
    expect(html).toContain(t('SettingsPage.accountsLoading'))
    expect(html).not.toContain('role="alert"')
    expect(html).not.toContain(t('InstalledAgentsSettings.scanAgain'))
  })
})
