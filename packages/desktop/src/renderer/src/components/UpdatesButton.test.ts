// Modified for Curia; see MODIFICATIONS.md.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { createRpcClient, initialAgentCliStatus, type AgentCliStatus, type AgentKind, type Conversation, type RpcConnection, type Terminal } from '@antumi/protocol'
import { useCore } from '../core-store'
import { setLocale, t } from '../i18n'
import { DEFAULT_PREFERENCES, usePreferences } from '../preferences'
import { useMaintenanceUpdates } from '../maintenance-updates'
import { useBackendLocation } from '../backend-location-state'
import { agentUpdateError, agentUpdateInUse, UpdatesButton, UpdatesPanel } from './UpdatesButton'

vi.hoisted(() => {
  vi.stubGlobal('window', { antumi: undefined, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel' })
})

vi.mock('zustand', async (importOriginal) => {
  const zustand = await importOriginal<typeof import('zustand')>()
  const wrap = <T>(initializer: StateCreator<T>) => {
    const store = zustand.create(initializer)
    return Object.assign((selector: (state: T) => unknown) => selector(store.getState()), store)
  }
  // Both create(initializer) and create<T>()(initializer) appear in the stores these hooks read.
  const create = <T>(initializer?: StateCreator<T>) => (initializer ? wrap(initializer) : wrap)
  return { ...zustand, create }
})

const rpc = (): RpcConnection => ({ ...createRpcClient(() => {}), features: [], close() {}, closed: new Promise(() => {}) })
const status = (fields: Partial<AgentCliStatus> = {}): AgentCliStatus => ({
  ...initialAgentCliStatus('codex'),
  availability: 'available',
  canUpgrade: true,
  currentVersion: '1.0.0',
  latestVersion: '1.1.0',
  path: '/bin/codex',
  channel: 'npm',
  checkedAt: 1,
  ...fields
})
const stale = status({ phase: 'idle', error: 'agent-cli-active', blockers: ['gone'] })
const conversation = (id: string, sessionId: string | null, agent: AgentKind = 'codex'): Conversation => ({
  id, title: id, titleLocked: false, agent, workspacePath: '/repo', projectPaths: ['/repo'], managedWorkspace: false, sessionId, createdAt: 0, updatedAt: 0
})
const terminal = (sessionId: string, exited = false): Terminal => ({
  id: '00000001-0000-4000-8000-000000000000', sessionId, cwd: '/repo', title: 'terminal', createdAt: 0, exited
})
const setup = (cli: AgentCliStatus, conversations: Record<string, Conversation> = {}, terminals: Terminal[] = []) => {
  useCore.setState({ ...useCore.getInitialState(), rpc: rpc(), agentCli: { [cli.agent]: cli }, conversations, terminals }, true)
}
const renderPanel = () => renderToStaticMarkup(createElement(UpdatesPanel, { onClose: () => {} }))
const upgradeButton = (html: string) => html.match(/<button[^>]*>升级<\/button>/)?.[0] ?? ''

beforeEach(() => {
  setLocale('zh-CN')
  usePreferences.setState(DEFAULT_PREFERENCES, true)
  useMaintenanceUpdates.setState({ checking: false, error: null }, true)
  useBackendLocation.setState(useBackendLocation.getInitialState(), true)
})

describe('agent updates after the blocking session ended', () => {
  it('offers the upgrade and drops the stale in-use error once every reported blocker is gone', () => {
    setup(stale, {}, [])
    const html = renderPanel()
    expect(upgradeButton(html)).toContain('class="button"')
    expect(upgradeButton(html)).not.toContain('disabled')
    expect(html).not.toContain(t('Updates.agentInUse'))
    expect(html).not.toContain(t('agentCli.active'))
  })

  it('stays disabled while a reported blocker still has a running conversation', () => {
    setup(stale, { chat: conversation('chat', 'gone') }, [])
    const html = renderPanel()
    expect(upgradeButton(html)).toContain('disabled')
    expect(html).toContain(t('Updates.agentInUse'))
    expect(html).toContain(t('agentCli.active'))
  })

  it('stays disabled while a reported blocker is still running in a terminal, and frees once it exits', () => {
    setup(stale, {}, [terminal('gone')])
    expect(upgradeButton(renderPanel())).toContain('disabled')
    setup(stale, {}, [terminal('gone', true)])
    expect(upgradeButton(renderPanel())).not.toContain('disabled')
  })

  it('does not treat an unrelated live conversation as a blocker of the upgrade', () => {
    setup(stale, { chat: conversation('chat', 'live', 'claude') }, [])
    expect(upgradeButton(renderPanel())).not.toContain('disabled')
    expect(renderPanel()).not.toContain(t('Updates.agentInUse'))
  })

  it('keeps a running conversation of the same agent in use even without blockers', () => {
    setup(status({ phase: 'idle', error: null, blockers: [] }), { chat: conversation('chat', 'live') }, [])
    const html = renderPanel()
    expect(upgradeButton(html)).toContain('disabled')
    expect(html).toContain(t('Updates.agentInUse'))
  })

  it('keeps the active-session error when the core reported no blocker to judge by', () => {
    const unknown = status({ phase: 'idle', error: 'agent-cli-active', blockers: [] })
    setup(unknown, {}, [])
    const html = renderPanel()
    expect(html).toContain(t('agentCli.active'))
    expect(agentUpdateError(unknown, false)).toBe('agent-cli-active')
    expect(agentUpdateError(stale, false)).toBeNull()
    expect(agentUpdateError(stale, true)).toBe('agent-cli-active')
  })

  it('shows the trigger for an offered update and the panel for its rows', () => {
    setup(stale, {}, [])
    expect(renderToStaticMarkup(createElement(UpdatesButton))).toContain('aria-haspopup="dialog"')
    expect(renderPanel()).toContain(t('Updates.backendAgents'))
    expect(upgradeButton(renderPanel())).toContain('class="button"')
    expect(agentUpdateInUse(stale, {}, [])).toBe(false)
    expect(agentUpdateInUse(stale, { chat: conversation('chat', 'gone') }, [])).toBe(true)
  })
})
