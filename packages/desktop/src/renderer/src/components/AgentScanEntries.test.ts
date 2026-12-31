// Modified for Curia; see MODIFICATIONS.md.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { AGENT_KINDS, AgentProfile, AgentProfileFields, createRpcClient, Squad, type AgentKind, type Environment, type EnvironmentCheck, type RpcConnection } from '@antumi/protocol'
import { useCore } from '../core-store'
import { setLocale, t } from '../i18n'
import { agentLabel } from '../labels'
import { DEFAULT_PREFERENCES, usePreferences } from '../preferences'
import { AGENT_PROFILE_TEMPLATES, agentProfileTemplateSeed } from '../agent-profile-templates'
import { AgentPicker, agentPickerOptions } from './AgentPicker'
import { AgentProfileEditor } from './AgentProfileEditor'
import { AgentsView } from './AgentProfiles'
import { SquadEditor, SquadsView, scannedSquadMembers } from './Squads'

vi.hoisted(() => {
  const matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  const values = new Map<string, string>()
  const localStorage = {
    get length() { return values.size },
    key: (index: number) => [...values.keys()][index] ?? null,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, String(value)) },
    removeItem: (key: string) => { values.delete(key) },
    clear: () => { values.clear() }
  }
  vi.stubGlobal('window', { antumi: undefined, matchMedia, localStorage, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true })
  vi.stubGlobal('localStorage', localStorage)
  vi.stubGlobal('matchMedia', matchMedia)
  vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel', languages: ['en-US'] })
})

// Read the live store instead of Zustand's fixed SSR hydration snapshot.
vi.mock('zustand', async (load) => {
  const zustand = await load<typeof import('zustand')>()
  return { ...zustand, create: <T>() => (initializer: StateCreator<T>) => {
    const store = zustand.create(initializer)
    return Object.assign((selector: (state: T) => unknown) => selector(store.getState()), store)
  } }
})

vi.mock('../appearance', () => ({ isDarkTheme: () => false, onThemeChange: () => () => {} }))

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const check = (tool: AgentKind, status: EnvironmentCheck['status']): EnvironmentCheck => ({ tool, status, version: null, path: null, signedIn: null })
const environment = (...checks: EnvironmentCheck[]): Environment => ({ checks, searchPath: [], checkedAt: 0 })
const rpcWith = (features: readonly string[]): RpcConnection => ({ ...createRpcClient(() => {}), features, close() {}, closed: new Promise<void>(() => {}) })
const connected = (features: readonly string[], env: Environment | null = null, error: string | null = null) => {
  useCore.setState({ connection: 'connected', rpc: rpcWith(features), environment: env, environmentError: error })
}
const scanning = () => connected(['environment'])
const failed = () => connected(['environment'], null, 'scan failed')
const legacy = () => connected([])
const scanned = (...kinds: AgentKind[]) => connected(['environment'], environment(...kinds.map((kind) => check(kind, 'ok'))))
const noneFound = () => connected(['environment'], environment(check('claude', 'missing'), check('codex', 'missing')))
const scanningSquads = () => connected(['squads', 'environment'])
const failedSquads = () => connected(['squads', 'environment'], null, 'scan failed')
const legacySquads = () => connected(['squads'])
const scannedSquads = (...kinds: AgentKind[]) => connected(['squads', 'environment'], environment(...kinds.map((kind) => check(kind, 'ok'))))
const noneFoundSquads = () => connected(['squads', 'environment'], environment(check('claude', 'missing'), check('codex', 'missing')))

const profile = AgentProfile.parse({ id: uuid(1), name: '代码审查', agent: 'claude', archivedAt: null, createdAt: 1, updatedAt: 1 })
const profileSeed = (agent: AgentKind) => AgentProfileFields.parse({ name: '审查', agent, capability: 'readOnly' })
const squad = Squad.parse({ id: uuid(5), name: 'Delivery', leaderId: uuid(11), archivedAt: null, createdAt: 0, updatedAt: 0, members: [
  { id: uuid(11), name: 'Lead', agent: 'claude', capability: 'readOnly' },
  { id: uuid(12), name: 'Build', agent: 'codex', capability: 'develop', role: 'implement and test' }
] })

const submitButton = (html: string) => /<button[^>]*type="submit"[^>]*>/.exec(html)?.[0] ?? ''
const pickerButton = (html: string) => /<button[^>]*class="chat-picker"[^>]*>/.exec(html)?.[0] ?? ''
const addButton = (html: string) => /<button[^>]*class="link-button squad-add"[^>]*>/.exec(html)?.[0] ?? ''
const renderEditor = (props: Partial<Parameters<typeof AgentProfileEditor>[0]> = {}) => renderToStaticMarkup(createElement(AgentProfileEditor, { profile: null, seed: null, template: null, onSaved: () => {}, ...props }))
const renderPicker = (agent: AgentKind | null) => renderToStaticMarkup(createElement(AgentPicker, { agent, locked: false, onChange: () => {} }))
const renderSquads = () => renderToStaticMarkup(createElement(SquadsView))

beforeEach(() => {
  setLocale('zh-CN')
  usePreferences.setState(DEFAULT_PREFERENCES, true)
  useCore.setState({ ...useCore.getInitialState(), connection: 'connected', rpc: rpcWith([]), environment: null, environmentError: null }, true)
})

describe('AgentPicker agent scan state', () => {
  it('waits for the scan instead of opening an empty menu when the task has no agent', () => {
    scanning()
    const html = renderPicker(null)
    expect(html).toContain(t('ConversationDraft.scanningAgents'))
    expect(html).not.toContain(agentLabel('claude'))
    expect(pickerButton(html)).toContain('disabled=""')
  })

  it('reports a failed scan with a retry and keeps the picker closed', () => {
    failed()
    const html = renderPicker(null)
    expect(html).toContain(t('ConversationDraft.agentsScanFailed'))
    expect(html).toContain(t('Common.retry'))
    expect(html).not.toContain(t('ConversationDraft.scanningAgents'))
    expect(html).not.toContain(agentLabel('claude'))
    expect(pickerButton(html)).toContain('disabled=""')
  })

  it('says no agents were found after a scan that found none and points to settings', () => {
    noneFound()
    const html = renderPicker(null)
    expect(html).toContain(t('ConversationDraft.noAgentsFound'))
    expect(html).toContain(t('ConversationDraft.checkAgentsInSettings'))
    expect(html).not.toContain(agentLabel('claude'))
    expect(pickerButton(html)).toContain('disabled=""')
  })

  it('offers scanned agents once the scan answers, and keeps a task’s own agent visible meanwhile', () => {
    scanned('codex')
    const settled = renderPicker(null)
    expect(pickerButton(settled)).not.toContain('disabled=""')
    expect(settled).not.toContain(t('ConversationDraft.scanningAgents'))
    expect(settled).not.toContain(t('ConversationDraft.noAgentsFound'))

    scanning()
    const own = renderPicker('claude')
    expect(own).toContain(agentLabel('claude'))
    expect(pickerButton(own)).not.toContain('disabled=""')
    expect(own).not.toContain(t('ConversationDraft.scanningAgents'))
  })

  it('lists only confirmed agents, never labelling an unconfirmed one missing', () => {
    expect(agentPickerOptions(AGENT_KINDS, AGENT_KINDS, null, false, null, 'used', 0).map((option) => option.value)).toEqual(AGENT_KINDS)
    expect(agentPickerOptions(AGENT_KINDS, AGENT_KINDS, null, false, null, 'used', 0).every((option) => option.description === null)).toBe(true)
    expect(agentPickerOptions(['codex', 'claude'], ['codex'], null, false, null, 'used', 0).map((option) => [option.value, option.description])).toEqual([
      ['codex', null], ['claude', t('AgentPicker.notInstalled')]
    ])
    expect(agentPickerOptions(['claude'], [], null, true, null, 'used', 0)[0]?.description).toBeNull()
    expect(agentPickerOptions([], [], null, true, null, 'used', 0)).toEqual([])
  })

  it('keeps the old full list on a core that cannot scan', () => {
    legacy()
    const html = renderPicker(null)
    expect(pickerButton(html)).not.toContain('disabled=""')
    expect(html).not.toContain(t('ConversationDraft.scanningAgents'))
    expect(html).not.toContain(t('ConversationDraft.noAgentsFound'))
    expect(html).not.toContain(t('ConversationDraft.agentsScanFailed'))
  })
})

describe('AgentProfileEditor agent scan state', () => {
  it('blocks saving a new profile on its unconfirmed default while the scan runs', () => {
    scanning()
    const html = renderEditor()
    expect(html).toContain(t('ConversationDraft.scanningAgents'))
    expect(html).not.toContain(agentLabel('claude'))
    expect(submitButton(html)).toContain('disabled=""')
  })

  it('blocks a new template profile on its unconfirmed seed while the scan runs', () => {
    scanning()
    const template = AGENT_PROFILE_TEMPLATES[0]!
    const html = renderEditor({ template, seed: agentProfileTemplateSeed(template, []) })
    expect(html).toContain(t('ConversationDraft.scanningAgents'))
    expect(html).not.toContain(agentLabel('claude'))
    expect(submitButton(html)).toContain('disabled=""')
  })

  it('reports a failed scan with a retry and no unconfirmed default', () => {
    failed()
    const html = renderEditor()
    expect(html).toContain(t('ConversationDraft.agentsScanFailed'))
    expect(html).toContain(t('Common.retry'))
    expect(html).not.toContain(t('ConversationDraft.scanningAgents'))
    expect(html).not.toContain(agentLabel('claude'))
    expect(submitButton(html)).toContain('disabled=""')
  })

  it('says no agents were found instead of saving a default', () => {
    noneFound()
    const html = renderEditor()
    expect(html).toContain(t('ConversationDraft.noAgentsFound'))
    expect(html).toContain(t('ConversationDraft.checkAgentsInSettings'))
    expect(html).not.toContain(agentLabel('claude'))
    expect(submitButton(html)).toContain('disabled=""')
  })

  it('starts a new profile on the scanned agent, and a template on one that fits it', () => {
    scanned('codex')
    const blank = renderEditor()
    expect(blank).toContain(agentLabel('codex'))
    expect(blank).not.toContain(agentLabel('claude'))
    expect(blank).not.toContain(t('ConversationDraft.scanningAgents'))
    expect(submitButton(blank)).not.toContain('disabled=""')

    const template = AGENT_PROFILE_TEMPLATES[0]!
    const seeded = renderEditor({ template, seed: agentProfileTemplateSeed(template, ['codex']) })
    expect(seeded).toContain(agentLabel('codex'))
    expect(seeded).not.toContain(agentLabel('claude'))
    expect(seeded).not.toContain(t('ConversationDraft.scanningAgents'))
  })

  it('keeps a saved profile’s or conversation’s own agent editable while the scan is pending or never found it', () => {
    scanning()
    const seeded = renderEditor({ seed: profileSeed('claude') })
    expect(seeded).toContain(agentLabel('claude'))
    expect(seeded).toContain(t('ConversationDraft.scanningAgents'))
    expect(submitButton(seeded)).not.toContain('disabled=""')

    failed()
    const seededFailed = renderEditor({ seed: profileSeed('claude') })
    expect(seededFailed).toContain(agentLabel('claude'))
    expect(seededFailed).toContain(t('ConversationDraft.agentsScanFailed'))
    expect(seededFailed).toContain(t('Common.retry'))
    expect(submitButton(seededFailed)).not.toContain('disabled=""')

    noneFound()
    const seededNone = renderEditor({ seed: profileSeed('claude') })
    expect(seededNone).toContain(agentLabel('claude'))
    expect(seededNone).toContain(t('ConversationDraft.noAgentsFound'))
    expect(seededNone).toContain(t('ConversationDraft.checkAgentsInSettings'))
    expect(submitButton(seededNone)).not.toContain('disabled=""')

    scanned('codex')
    const existing = renderEditor({ profile })
    expect(existing).toContain(agentLabel('claude'))
    expect(existing).not.toContain(t('ConversationDraft.noAgentsFound'))
    expect(existing).not.toContain(t('ConversationDraft.scanningAgents'))
  })

  it('keeps the old full list on a core that cannot scan', () => {
    legacy()
    const html = renderEditor()
    expect(html).toContain(agentLabel('claude'))
    expect(html).not.toContain(t('ConversationDraft.scanningAgents'))
    expect(html).not.toContain(t('ConversationDraft.noAgentsFound'))
    expect(submitButton(html)).not.toContain('disabled=""')
  })

  it('keeps the profile list visible while the scan is pending', () => {
    useCore.setState({ rpc: rpcWith(['agent-profiles', 'squads', 'environment']), connection: 'connected', environment: null, environmentError: null, agentProfiles: { [profile.id]: profile }, agentProfilesTab: 'profiles', squads: {} })
    const html = renderToStaticMarkup(createElement(AgentsView))
    expect(html).toContain(profile.name)
    expect(html).not.toContain(t('ConversationDraft.noAgentsFound'))
  })
})

describe('SquadEditor agent scan state', () => {
  it('waits for the scan instead of creating a team with unconfirmed default members', () => {
    scanningSquads()
    useCore.setState({ section: 'squads', agentProfilesTab: 'squads', selectedSquadId: null, squadDraft: true, settingsOpen: false, worktreesOpen: false })
    const html = renderSquads()
    expect(html).toContain(t('ConversationDraft.scanningAgents'))
    expect(html).not.toContain(agentLabel('claude'))
    expect(html.match(/class="squad-member-fields"/g)).toBeNull()
    expect(addButton(html)).toContain('disabled=""')
    expect(submitButton(html)).toContain('disabled=""')
  })

  it('reports a failed scan with a retry and writes no unconfirmed member', () => {
    failedSquads()
    useCore.setState({ section: 'squads', agentProfilesTab: 'squads', selectedSquadId: null, squadDraft: true, settingsOpen: false, worktreesOpen: false })
    const html = renderSquads()
    expect(html).toContain(t('ConversationDraft.agentsScanFailed'))
    expect(html).toContain(t('Common.retry'))
    expect(html).not.toContain(t('ConversationDraft.scanningAgents'))
    expect(html).not.toContain(agentLabel('claude'))
    expect(addButton(html)).toContain('disabled=""')
    expect(submitButton(html)).toContain('disabled=""')
  })

  it('says no agents were found instead of falling back to claude', () => {
    noneFoundSquads()
    useCore.setState({ section: 'squads', agentProfilesTab: 'squads', selectedSquadId: null, squadDraft: true, settingsOpen: false, worktreesOpen: false })
    const html = renderSquads()
    expect(html).toContain(t('ConversationDraft.noAgentsFound'))
    expect(html).toContain(t('ConversationDraft.checkAgentsInSettings'))
    expect(html).not.toContain(agentLabel('claude'))
    expect(addButton(html)).toContain('disabled=""')
    expect(submitButton(html)).toContain('disabled=""')
  })

  it('fills a new team with the scanned agents once the scan answers', () => {
    scannedSquads('codex')
    useCore.setState({ section: 'squads', agentProfilesTab: 'squads', selectedSquadId: null, squadDraft: true, settingsOpen: false, worktreesOpen: false })
    const html = renderSquads()
    expect(html).toContain(agentLabel('codex'))
    expect(html).not.toContain(agentLabel('claude'))
    expect(html).not.toContain(t('ConversationDraft.scanningAgents'))
    expect(html.match(/class="squad-member-fields"/g)).toHaveLength(3)
    expect(addButton(html)).not.toContain('disabled=""')
    expect(submitButton(html)).not.toContain('disabled=""')
  })

  it('never seats a new team on claude when the scan found only agents without a read-only mode', () => {
    const labels = { leader: 'Lead', leaderRole: 'Coordinate', developer: 'Build', developerRole: 'Implement', reviewer: 'Review', reviewerRole: 'Verify' }
    let next = 0
    const seats = scannedSquadMembers(['gemini'], () => null, labels, () => uuid(90 + next++))
    expect(seats.map(({ agent, capability }) => [agent, capability])).toEqual([['gemini', 'readOnly'], ['gemini', 'develop'], ['gemini', 'develop']])
    expect(scannedSquadMembers([], () => null, labels)).toEqual([])
    expect(scannedSquadMembers(['codex'], () => null, labels).map(({ agent, capability }) => [agent, capability])).toEqual([['codex', 'readOnly'], ['codex', 'develop'], ['codex', 'readOnly']])

    scannedSquads('gemini')
    useCore.setState({ section: 'squads', agentProfilesTab: 'squads', selectedSquadId: null, squadDraft: true, settingsOpen: false, worktreesOpen: false })
    const html = renderSquads()
    expect(html).toContain(agentLabel('gemini'))
    expect(html).not.toContain(agentLabel('claude'))
    // The scan found this agent, so the editor says it cannot lead instead of silently seating claude.
    expect(html).toContain(t('Squads.leaderReadOnlyUnsupportedHint', { agent: agentLabel('gemini') }))
    expect(submitButton(html)).toContain('disabled=""')
  })

  it('keeps an existing team’s members editable while the scan is pending, without adding unconfirmed ones', () => {
    scanningSquads()
    useCore.setState({ squads: { [squad.id]: squad } })
    const html = renderToStaticMarkup(createElement(SquadEditor, { squad, onDone: () => {} }))
    expect(html).toContain('value="Lead"')
    expect(html).toContain('value="Build"')
    expect(html).toContain(agentLabel('claude'))
    expect(html).toContain(agentLabel('codex'))
    expect(html).toContain(t('ConversationDraft.scanningAgents'))
    expect(addButton(html)).toContain('disabled=""')
    expect(submitButton(html)).not.toContain('disabled=""')
  })

  it('keeps the old defaults and full list on a core that cannot scan', () => {
    legacySquads()
    useCore.setState({ section: 'squads', agentProfilesTab: 'squads', selectedSquadId: null, squadDraft: true, settingsOpen: false, worktreesOpen: false })
    const html = renderSquads()
    expect(html).toContain(agentLabel('claude'))
    expect(html).not.toContain(t('ConversationDraft.scanningAgents'))
    expect(html).not.toContain(t('ConversationDraft.noAgentsFound'))
    expect(addButton(html)).not.toContain('disabled=""')
    expect(submitButton(html)).not.toContain('disabled=""')
  })
})
