// Modified for Curia; see MODIFICATIONS.md.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { createRpcClient, initialAgentCliStatus, type AgentCliStatus, type AgentKind, type Conversation, type RpcConnection } from '@antumi/protocol'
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
// Core sweeps the blockers it reports against the daemon's session list, so they are authoritative:
// a session in another window, a group chat member, an archived chat, or a background daemon
// session need not appear in this window's conversations.
const blocked = status({ phase: 'error', error: 'agent-cli-active', blockers: ['background'] })
const cleared = status({ phase: 'idle', error: null, blockers: [] })
const conversation = (id: string, sessionId: string | null, agent: AgentKind = 'codex'): Conversation => ({
  id, title: id, titleLocked: false, agent, workspacePath: '/repo', projectPaths: ['/repo'], managedWorkspace: false, sessionId, createdAt: 0, updatedAt: 0
})
const setup = (cli: AgentCliStatus, conversations: Record<string, Conversation> = {}) => {
  useCore.setState({ ...useCore.getInitialState(), rpc: rpc(), agentCli: { [cli.agent]: cli }, conversations }, true)
}
const renderPanel = () => renderToStaticMarkup(createElement(UpdatesPanel, { onClose: () => {} }))
const upgradeButton = (html: string) => html.match(/<button[^>]*>升级<\/button>/)?.[0] ?? ''

beforeEach(() => {
  setLocale('zh-CN')
  usePreferences.setState(DEFAULT_PREFERENCES, true)
  useMaintenanceUpdates.setState({ checking: false, error: null }, true)
  useBackendLocation.setState(useBackendLocation.getInitialState(), true)
})

describe('agent updates while core reports a blocker', () => {
  it('offers the upgrade again once core has cleared the blockers and the active error', () => {
    setup(cleared)
    const html = renderPanel()
    expect(upgradeButton(html)).toContain('class="button"')
    expect(upgradeButton(html)).not.toContain('disabled')
    expect(html).not.toContain(t('Updates.agentInUse'))
    expect(html).not.toContain(t('agentCli.active'))
  })

  it('stays in use on a core-reported blocker even when this window sees no session behind it', () => {
    setup(blocked)
    const html = renderPanel()
    expect(upgradeButton(html)).toContain('disabled')
    expect(html).toContain(t('Updates.agentInUse'))
    expect(html).toContain(t('agentCli.active'))
    expect(agentUpdateInUse(blocked, {})).toBe(true)
  })

  it('trusts the reported blockers over the conversations this window happens to hold', () => {
    setup(blocked, { chat: conversation('chat', 'background', 'claude') })
    const html = renderPanel()
    expect(upgradeButton(html)).toContain('disabled')
    expect(html).toContain(t('Updates.agentInUse'))
    expect(html).toContain(t('agentCli.active'))
  })

  it('keeps a running conversation of the same agent in use even without blockers', () => {
    setup(cleared, { chat: conversation('chat', 'live') })
    const html = renderPanel()
    expect(upgradeButton(html)).toContain('disabled')
    expect(html).toContain(t('Updates.agentInUse'))
  })

  it('does not treat an unrelated live conversation as a blocker of the upgrade', () => {
    setup(cleared, { chat: conversation('chat', 'live', 'claude') })
    const html = renderPanel()
    expect(upgradeButton(html)).not.toContain('disabled')
    expect(html).not.toContain(t('Updates.agentInUse'))
  })

  it('hides only an orphaned active-session error from an older core that reports no blocker', () => {
    const orphaned = status({ phase: 'error', error: 'agent-cli-active', blockers: [] })
    setup(orphaned)
    expect(renderPanel()).not.toContain(t('agentCli.active'))
    expect(upgradeButton(renderPanel())).not.toContain('disabled')
    expect(agentUpdateError(orphaned, false)).toBeNull()
    expect(agentUpdateError(orphaned, true)).toBe('agent-cli-active')
    // An older core's error still shows while this window sees the same agent running.
    setup(orphaned, { chat: conversation('chat', 'live') })
    expect(renderPanel()).toContain(t('agentCli.active'))
    expect(agentUpdateError(blocked, true)).toBe('agent-cli-active')
  })

  it('shows the trigger for an offered update and the panel for its rows', () => {
    setup(cleared)
    expect(renderToStaticMarkup(createElement(UpdatesButton))).toContain('aria-haspopup="dialog"')
    expect(renderPanel()).toContain(t('Updates.backendAgents'))
    expect(upgradeButton(renderPanel())).toContain('class="button"')
    expect(agentUpdateInUse(cleared, {})).toBe(false)
    expect(agentUpdateInUse(cleared, { chat: conversation('chat', 'live') })).toBe(true)
    expect(agentUpdateInUse(blocked, {})).toBe(true)
  })
})
