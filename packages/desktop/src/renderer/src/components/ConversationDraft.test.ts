// Modified for Curia; see MODIFICATIONS.md.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { StateCreator } from 'zustand'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AgentProfile, createRpcClient, ModelProvider, type ChatCatalog, type ConversationConfiguration, type Environment, type EnvironmentCheck, type ExternalSession, type RpcConnection, type SavedChatCommand } from '@antumi/protocol'
import { useCore } from '../core-store'
import { useExternalSessions } from '../external-sessions'
import { prefetchChatCatalog } from '../agent-models'
import { t } from '../i18n'
import { agentLabel } from '../labels'
import { draftModeKey } from '../draft-choices'
import { usePreferences } from '../preferences'
import { EMPTY_DRAFT, saveComposerDraft } from '../composer-drafts'
import { DiscussionDraft } from './DiscussionDraft'
import { ConversationDraft, carryConversationDraft, draftAgentAvailable, draftPlaceholder, expandDraftInput, initialDraftPicks, resolveDraftModel, withoutFileMentions } from './ConversationDraft'
import { antumiEntries } from '../chat-commands'
import { hasHeldPastes, holdPaste } from '../composer-files'
import { placeTargets, writeMentionedText } from '../chat-mentions'

vi.hoisted(() => {
  vi.stubGlobal('window', { antumi: undefined, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) })
  vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel' })
})
vi.mock('zustand', async (load) => {
  const zustand = await load<typeof import('zustand')>()
  return { ...zustand, create: <T>() => (initializer: StateCreator<T>) => {
    const store = zustand.create(initializer)
    return Object.assign((selector: (state: T) => unknown) => selector(store.getState()), store)
  } }
})

beforeEach(() => {
  const client = createRpcClient(() => {})
  const rpc: RpcConnection = { ...client, features: ['chat-images', 'source-investigate', 'source-investigate-images'], close() {}, closed: new Promise(() => {}) }
  useCore.setState({ ...useCore.getInitialState(), rpc, conversationDraftIssue: { provider: 'demo', instance: 'default', source: 'Demo', key: 'D-1', title: 'Issue', url: 'https://example.test/issues/D-1' } }, true)
  saveComposerDraft(null, { ...EMPTY_DRAFT, images: [{ id: `${'a'.repeat(64)}.png`, width: 8, height: 6 }] })
})

const check = (tool: EnvironmentCheck['tool'], status: EnvironmentCheck['status']): EnvironmentCheck => ({ tool, status, version: null, path: null, signedIn: null })
const environment = (...checks: EnvironmentCheck[]): Environment => ({ checks, searchPath: [], checkedAt: 0 })
const sendButton = (html: string) => /<button[^>]*class="chat-input-button"[^>]*>/.exec(html)?.[0] ?? ''

function scanningCore(value: Environment | null): void {
  const rpc = useCore.getState().rpc
  if (!rpc) throw new Error('missing test connection')
  useCore.setState({ rpc: { ...rpc, features: [...new Set([...rpc.features, 'environment'])] }, environment: value, conversationDraftIssue: null })
}

function carriedDraft(agent: 'codex' | 'claude', text = 'hello'): string {
  useCore.setState({ conversationDraftCarry: { text, projects: [], agent, model: null } })
  return renderToStaticMarkup(createElement(ConversationDraft))
}

function profileDraft(agent: 'codex' | 'claude', name = '审查助手'): string {
  const profile = AgentProfile.parse({ id: '22222222-2222-4222-8222-222222222222', name, agent, archivedAt: null, createdAt: 1, updatedAt: 1 })
  useCore.setState({ draftProfileId: profile.id, agentProfiles: { [profile.id]: profile } })
  return renderToStaticMarkup(createElement(ConversationDraft))
}

describe('draft agent availability', () => {
  it('allows only scanned agents when the core scans, and any agent on a legacy core', () => {
    expect(draftAgentAvailable('codex', ['codex'], true)).toBe(true)
    expect(draftAgentAvailable('codex', ['claude'], true)).toBe(false)
    expect(draftAgentAvailable('codex', [], true)).toBe(false)
    expect(draftAgentAvailable('codex', [], false)).toBe(true)
    expect(draftAgentAvailable(null, ['codex'], false)).toBe(false)
  })

  it('refuses an agent while the scan is still running', () => {
    scanningCore(null)
    const html = carriedDraft('codex')
    expect(html).toContain('chat-draft-agents-scanning')
    expect(sendButton(html)).toContain('disabled=""')
  })

  it('refuses an agent when the scan found none', () => {
    scanningCore(environment(check('codex', 'missing'), check('claude', 'missing')))
    const html = carriedDraft('codex')
    expect(html).toContain('chat-draft-agents-empty')
    expect(sendButton(html)).toContain('disabled=""')
  })

  it('refuses an agent the scan did not find even when another is installed', () => {
    scanningCore(environment(check('codex', 'ok'), check('claude', 'missing')))
    const html = carriedDraft('claude')
    expect(sendButton(html)).toContain('disabled=""')
  })

  it('allows a scanned agent', () => {
    scanningCore(environment(check('codex', 'ok'), check('claude', 'missing')))
    const html = carriedDraft('codex')
    expect(sendButton(html)).not.toContain('disabled=""')
    expect(html).toContain('aria-checked="true"')
  })

  it('keeps legacy-core drafts submittable without an environment scan', () => {
    const html = carriedDraft('codex')
    expect(sendButton(html)).not.toContain('disabled=""')
    expect(html).not.toContain('chat-draft-agents-scanning')
  })

  it('keeps a reused profile draft submittable when its scanned agent is installed', () => {
    scanningCore(environment(check('codex', 'ok')))
    const profile = AgentProfile.parse({ id: '11111111-1111-4111-8111-111111111111', name: '代码审查', agent: 'codex', archivedAt: null, createdAt: 1, updatedAt: 1 })
    useCore.setState({ draftProfileId: profile.id, agentProfiles: { [profile.id]: profile } })
    const html = renderToStaticMarkup(createElement(ConversationDraft))
    expect(html).toContain('代码审查</h2>')
    expect(html).not.toContain('role="radiogroup"')
    expect(sendButton(html)).not.toContain('disabled=""')
  })

  it('degrades an unavailable profile to the ordinary agent picker', () => {
    scanningCore(environment(check('codex', 'ok'), check('claude', 'missing')))
    const html = profileDraft('claude', 'Claude 审查')
    expect(html).not.toContain('chat-draft-profile')
    expect(html).not.toContain('Claude 审查')
    expect(html).toContain('role="radiogroup"')
    expect(html).toContain('aria-label="外部智能体"')
    expect(html).toContain('aria-checked="false"')
    expect(sendButton(html)).toContain('disabled=""')
  })

  it('degrades a profile whose agent is turned off', () => {
    scanningCore(environment(check('codex', 'ok'), check('claude', 'ok')))
    const previous = usePreferences.getState().disabledAgents
    try {
      usePreferences.setState({ disabledAgents: ['claude'] })
      const html = profileDraft('claude', 'Claude 审查')
      expect(html).not.toContain('chat-draft-profile')
      expect(html).toContain('role="radiogroup"')
      expect(sendButton(html)).toContain('disabled=""')
    } finally {
      usePreferences.setState({ disabledAgents: previous })
    }
  })

  it('shows scanning status instead of an unavailable profile while the scan runs', () => {
    scanningCore(null)
    const html = profileDraft('codex', 'Codex 审查')
    expect(html).not.toContain('chat-draft-profile')
    expect(html).not.toContain('Codex 审查')
    expect(html).toContain('chat-draft-agents-scanning')
    expect(sendButton(html)).toContain('disabled=""')
  })

  it('shows the empty-agent guidance for an unavailable profile when the scan found none', () => {
    scanningCore(environment(check('codex', 'missing'), check('claude', 'missing')))
    const html = profileDraft('claude', 'Claude 审查')
    expect(html).not.toContain('chat-draft-profile')
    expect(html).not.toContain('Claude 审查')
    expect(html).toContain('chat-draft-agents-empty')
    expect(sendButton(html)).toContain('disabled=""')
  })

  it('keeps a reused configuration draft submittable when its scanned agent is installed', () => {
    scanningCore(environment(check('codex', 'ok')))
    saveComposerDraft('reused', { ...EMPTY_DRAFT, text: 'hello' })
    useCore.setState({ conversationDraftFrom: { key: 'reused', title: 'Original', configuration: { agent: 'codex', projectPaths: [], permissionMode: 'plan', model: null, effort: null } } })
    const html = renderToStaticMarkup(createElement(ConversationDraft))
    expect(html).toContain('沿用配置')
    expect(sendButton(html)).not.toContain('disabled=""')
  })
})

describe('environment scan failure on the home page', () => {
  function failedHome(value: Environment | null, error: string | null, sessions: ExternalSession[] = []): string {
    const base = useCore.getState().rpc
    if (!base) throw new Error('missing test connection')
    const rpc: RpcConnection = { ...base, features: [...new Set([...base.features, 'environment', 'session-import'])] }
    useCore.setState({ rpc, connection: 'connected', environment: value, environmentSettled: true, environmentError: error })
    useExternalSessions.setState({ sessions, loading: false, failed: false, owner: rpc, loadedAt: Date.now() }, true)
    return renderToStaticMarkup(createElement(ConversationDraft, { home: true }))
  }

  it('reports the failure with its reason and a new check instead of scanning forever', () => {
    const html = failedHome(null, 'scan failed')
    expect(html).toContain('role="alert"')
    expect(html).toContain(t('InstalledAgentsSettings.scanFailed', { reason: 'scan failed' }))
    expect(html).toContain(t('InstalledAgentsSettings.scanAgain'))
    expect(html).not.toContain(t('ConversationDraft.scanningAgents'))
    expect(html).not.toContain(t('ConversationDraft.noAgentsFound'))
    expect(sendButton(html)).toContain('disabled=""')
  })

  it('settles the history section on a failed environment scan instead of waiting forever', () => {
    const html = failedHome(null, 'scan failed')
    expect(html).toContain(t('ResumableSessions.environmentFailed'))
    expect(html).toContain(t('InstalledAgentsSettings.scanAgain'))
    expect(html).not.toContain('chat-draft-history-skeleton')
    expect(html).not.toContain(t('ResumableSessions.empty'))
    expect(html).not.toContain(t('SetupGuide.findingSessions'))
  })

  it('keeps cached agents and history rows while a failed refresh is reported', () => {
    const session: ExternalSession = {
      agent: 'codex', sessionId: 'session-1', cwd: '/work', title: 'Curia notes', firstPrompt: 'notes',
      startedAt: 1, updatedAt: 2, status: 'new', conversationId: null, problem: null, continuation: 'native'
    }
    const html = failedHome(environment(check('codex', 'ok'), check('claude', 'missing')), 'scan failed', [session])
    expect(html).toContain('role="radiogroup"')
    expect(html).toContain('aria-checked="true"')
    expect(html).toContain(t('ConversationDraft.agentsRefreshFailed'))
    expect(html).toContain(t('InstalledAgentsSettings.scanAgain'))
    expect(html).not.toContain('role="alert"')
    expect(html).not.toContain(t('ConversationDraft.scanningAgents'))
    expect(html).not.toContain('chat-draft-history-skeleton')
    expect(html).toContain(session.title)
    expect(html).not.toContain(t('ResumableSessions.loadFailed'))
    expect(html).not.toContain(t('ResumableSessions.empty'))
    expect(sendButton(html)).not.toContain('disabled=""')
  })

  it.each([['no error', null], ['an empty error', '']] as const)('stops scanning when the environment settled without a readable reason (%s)', (_label, error) => {
    const html = failedHome(null, error)
    expect(html).toContain('role="alert"')
    expect(html).toContain(t('ConversationDraft.agentsScanFailed'))
    expect(html).toContain(t('InstalledAgentsSettings.scanAgain'))
    expect(html).not.toContain(t('ConversationDraft.scanningAgents'))
  })

  it('keeps legacy-core agent choices when only an environment error is recorded', () => {
    useCore.setState({ environment: null, environmentSettled: true, environmentError: 'scan failed' })
    const html = carriedDraft('codex')
    expect(html).toContain('role="radiogroup"')
    expect(html).not.toContain('role="alert"')
    expect(html).not.toContain(t('ConversationDraft.scanningAgents'))
    expect(sendButton(html)).not.toContain('disabled=""')
  })
})

describe('model catalog failure with a picked provider', () => {
  it('explains why models are missing instead of leaving the picker blank', async () => {
    const gateway = ModelProvider.parse({
      id: 'gateway', name: 'Gateway', preset: 'custom', anthropic: null,
      openai: { chatUrl: 'https://gateway.example.com/v1/chat/completions', responsesUrl: 'https://gateway.example.com/v1/responses' },
      models: [{ id: 'gw', label: null, contextWindow: null, maxOutput: null, efforts: [] }],
      defaultModel: 'gw', smallModel: 'gw', agents: ['codex'], hasKey: true, revision: 1, createdAt: 0, updatedAt: 0
    })
    const client = createRpcClient((raw) => {
      const request = JSON.parse(raw)
      if (request.method === 'conversations.chatCatalog') client.receive(JSON.stringify({ jsonrpc: '2.0', id: request.id, error: { code: -32000, message: '模型目录不可用' } }))
    })
    const rpc: RpcConnection = { ...client, features: ['environment', 'chat-options', 'chat-catalog-problem', 'chat-images'], close() {}, closed: new Promise(() => {}) }
    useCore.setState({
      rpc, modelProviders: [gateway], environment: environment(check('codex', 'ok')), conversationDraftIssue: null,
      conversationDraftCarry: { text: '你好', projects: [], agent: 'codex', model: null, modelProvider: 'gateway' }
    })
    prefetchChatCatalog(rpc, 'codex|gateway|1', 'codex', 'gateway')
    await new Promise((resolve) => setTimeout(resolve, 20))
    const html = renderToStaticMarkup(createElement(ConversationDraft))
    expect(html).toContain('models-unavailable')
    expect(html).toContain(t('ModelsUnavailable.providerNoModels'))
  })
})

describe('conversation draft images', () => {
  const render = () => renderToStaticMarkup(createElement(ConversationDraft))

  it('ignores a legacy investigation draft and shows ordinary attachment controls', () => {
    const html = render()
    expect(html).not.toContain('chat-draft-source')
    expect(html).toContain('class="chat-images"')
    expect(html).toContain('class="chat-image-remove"')
    expect(html).toContain('class="chat-add-button"')
  })

  it('uses ordinary image support independent of legacy source capabilities', () => {
    const rpc = useCore.getState().rpc
    if (!rpc) throw new Error('missing test connection')
    useCore.setState({ rpc: { ...rpc, features: ['chat-images', 'source-investigate'] } })
    expect(render()).toContain('class="chat-add-button"')
    expect(render()).toContain('class="chat-images"')
    useCore.setState({ conversationDraftIssue: null })
    expect(render()).toContain('class="chat-add-button"')
    expect(render()).toContain('class="chat-images"')
  })
})

it('names the selected agent in the new-conversation input placeholder', () => {
  expect(draftPlaceholder(true, 'codex')).toBe(t('ConversationDraft.messagePlaceholder', { name: agentLabel('codex') }))
  expect(draftPlaceholder(false, 'codex')).toBe(t('ConversationDraft.chooseAnAgentAboveFirst'))
  expect(draftPlaceholder(true, null)).toBe(t('ConversationDraft.chooseAnAgentAboveFirst'))
})

it('uses the shared discussion permission picker with a compatible core', () => {
  const state = useCore.getState()
  if (!state.rpc) throw new Error('missing test connection')
  const render = () => renderToStaticMarkup(createElement(DiscussionDraft, { from: null }))
  expect(render()).toContain('group-draft-permission')
  useCore.setState({ rpc: { ...state.rpc, features: [...state.rpc.features, 'discussions', 'squads', 'discussion-permission'] } })
  const html = render()
  expect(html).toContain('请求批准')
  expect(html).not.toContain('group-draft-permission')
  expect(html).not.toContain('chat-draft-header')
})

it('opens an agent-specific draft without agent selection or group chat controls', () => {
  const profile = AgentProfile.parse({ id: '11111111-1111-4111-8111-111111111111', name: '代码审查', description: '检查代码并提出建议', agent: 'codex', capability: 'readOnly', archivedAt: null, createdAt: 1, updatedAt: 1 })
  const rpc = useCore.getState().rpc
  if (!rpc) throw new Error('missing test connection')
  useCore.setState({ rpc: { ...rpc, features: [...rpc.features, 'discussions', 'squads'] }, conversationDraftIssue: null, draftProfileId: profile.id, agentProfiles: { [profile.id]: profile } })
  const html = renderToStaticMarkup(createElement(ConversationDraft))
  expect(html).toContain('代码审查</h2>')
  expect(html).toContain('检查代码并提出建议')
  expect(html).toContain('agent-avatar')
  expect(html).not.toContain('role="radiogroup"')
  expect(html).not.toContain('chat-draft-invite')
  expect(html).not.toContain('chat-draft-agent"')

  useCore.setState({ draftProfileId: null })
  const ordinary = renderToStaticMarkup(createElement(ConversationDraft))
  expect(ordinary).toContain('role="radiogroup" aria-label="外部智能体"')
  expect(ordinary).toContain('class="chat-draft-section-title">外部智能体</h3>')
  expect(ordinary).toContain('chat-draft-mode')
  expect(ordinary).not.toContain('团队会话')
  expect(ordinary).toContain('新建会话</h2>')
  expect(ordinary).toContain('单聊')
  expect(ordinary).toContain('讨论')
  expect(ordinary).not.toContain('chat-draft-header')
  expect(ordinary.indexOf('单聊')).toBeLessThan(ordinary.indexOf('讨论'))
  expect(ordinary).not.toContain('chat-draft-invite')
})

it.each(['archived', 'channels', 'agent-changed', 'deleted'] as const)('degrades a reused draft when its profile is %s', (change) => {
  const profile = AgentProfile.parse({ id: '11111111-1111-4111-8111-111111111111', name: '代码审查', agent: 'codex', archivedAt: null, createdAt: 1, updatedAt: 1 })
  const rpc = useCore.getState().rpc
  if (!rpc) throw new Error('missing test connection')
  useCore.setState({
    rpc: { ...rpc, features: [...rpc.features, 'chat-options'] }, conversationDraftIssue: null, draftProfileId: profile.id,
    agentProfiles: change === 'deleted' ? {} : { [profile.id]: { ...profile,
      ...(change === 'archived' ? { archivedAt: 2 } : {}),
      ...(change === 'channels' ? { audience: 'channels' as const } : {}),
      ...(change === 'agent-changed' ? { agent: 'claude' as const } : {})
    } },
    conversationDraftFrom: { key: 'copied', title: 'Original', configuration: { agent: 'codex', projectPaths: [], permissionMode: 'plan', model: 'gpt-6', effort: 'high', profileId: profile.id } }
  })
  const html = renderToStaticMarkup(createElement(ConversationDraft))
  expect(html).not.toContain('代码审查</h2>')
  expect(html).not.toContain('class="agent-avatar"')
  expect(html).toContain('role="radiogroup"')
  expect(html).toContain('aria-label="权限模式：计划模式"')
})

it.each([
  { provider: 'provider-b', model: 'model-b', effort: 'low', expectedModel: 'model-b', expectedEffort: 'low' },
  { provider: 'provider-b', model: 'model-b', effort: null, expectedModel: 'model-b', expectedEffort: undefined },
  { provider: 'provider-b', model: null, effort: null, expectedModel: undefined, expectedEffort: undefined },
  { provider: 'provider-a', model: 'profile-default', effort: 'low', expectedModel: 'model-a', expectedEffort: 'high' }
])('scopes reused draft picks to $provider with model $model and effort $effort', ({ provider, model, effort, expectedModel, expectedEffort }) => {
  const profile = AgentProfile.parse({
    id: '11111111-1111-4111-8111-111111111111', name: 'Reviewer', agent: 'codex', modelProvider: provider,
    model, effort, archivedAt: null, createdAt: 1, updatedAt: 1
  })
  const initial: ConversationConfiguration = {
    agent: 'codex', projectPaths: [], modelProvider: 'provider-a', model: 'model-a', effort: 'high', permissionMode: 'plan', profileId: profile.id
  }
  expect(initialDraftPicks(initial, profile, null, provider)).toEqual({
    [`codex|${provider}`]: { model: expectedModel, effort: expectedEffort }
  })
})

it('resolves a changed profile provider without reusing the previous provider picks', () => {
  const profile = AgentProfile.parse({
    id: '11111111-1111-4111-8111-111111111111', name: 'Reviewer', agent: 'codex',
    modelProvider: 'provider-a', model: 'model-a', effort: 'high', archivedAt: null, createdAt: 1, updatedAt: 1
  })
  const picks = initialDraftPicks(undefined, profile, null, 'provider-a')
  const updatedProfile = { ...profile, modelProvider: 'provider-b', model: 'model-b', effort: 'low' }
  expect(resolveDraftModel(picks, 'codex', 'provider-b', updatedProfile, undefined, undefined)).toEqual({
    pick: { model: 'model-b', effort: 'low' }, selectedModel: 'model-b', modelId: 'model-b'
  })
})

it('falls back to the catalog default when a picked model is absent from the loaded catalog', () => {
  const picks = { 'codex|provider-b': { model: 'model-a', effort: 'high' } }
  const catalog: ChatCatalog = { models: [
    { id: 'model-b', label: 'Model B', description: null, efforts: ['low'], isDefault: true }
  ] }
  expect(resolveDraftModel(picks, 'codex', 'provider-b', null, undefined, catalog)).toEqual({
    pick: { model: 'model-a', effort: 'high' }, selectedModel: null, modelId: 'model-b'
  })
})


it.each([
  { agent: 'codex', provider: null, previousMode: 'plan' },
  { agent: 'codex', provider: null, previousMode: 'acceptEdits' },
  { agent: 'codex', provider: null, previousMode: 'bypass' },
  { agent: 'dsh', provider: 'provider-a', previousMode: 'plan' }
] as const)('opens a fresh $agent draft in ask mode after $previousMode', ({ agent, provider, previousMode }) => {
  const rpc = useCore.getState().rpc
  if (!rpc) throw new Error('missing test connection')
  const previous = usePreferences.getState().draftPermissionModes
  const previousChoices = usePreferences.getState().draftChoices
  const previousProviders = usePreferences.getState().defaultProviders
  try {
    useCore.setState({ rpc: { ...rpc, features: [...rpc.features, 'chat-options'] }, conversationDraftIssue: null,
      conversationDraftCarry: { text: '', projects: [], agent, model: null, modelProvider: provider } })
    usePreferences.setState({
      draftPermissionModes: { [draftModeKey(agent, provider)]: previousMode },
      draftChoices: { [agent]: { mode: 'plan' } },
      defaultProviders: {}
    })
    const html = renderToStaticMarkup(createElement(ConversationDraft))
    expect(html).toContain('aria-label="权限模式：请求批准"')
    expect(html).not.toContain('data-tone="plan"')
  } finally {
    usePreferences.setState({ draftPermissionModes: previous, draftChoices: previousChoices, defaultProviders: previousProviders })
  }
})

it('keeps the attachment selection and does not reinsert a file mention after round trip to group', () => {
  const file = '/tmp/report.txt'
  const target = { kind: 'file' as const, path: file, relative: null }
  const image = { id: `${'a'.repeat(64)}.png`, width: 10, height: 10 }
  const saved = { ...EMPTY_DRAFT, text: 'report.txt ', mentions: [{ start: 0, end: 10, target }], images: [image] }
  const base = { text: saved.text, projects: [], agent: 'codex' as const, model: null, files: [file], images: [image] }
  const roundTrip = carryConversationDraft(saved, base)
  expect(roundTrip.text).toBe(saved.text)
  expect(roundTrip.mentions).toEqual(saved.mentions)
  expect(roundTrip.images).toEqual([image])
  const removed = carryConversationDraft(saved, { ...base, files: [], images: [] })
  expect(removed.text).toBe('')
  expect(removed.mentions).toEqual([])
  expect(removed.images).toEqual([])
  const group = withoutFileMentions(saved)
  expect(group).toEqual({ text: '', mentions: [] })
  expect(carryConversationDraft(saved, { ...base, text: group.text, files: [] }).text).toBe('')
  const returned = carryConversationDraft(saved, { ...base, text: group.text })
  expect(returned.text).toBe(saved.text)
  expect(returned.mentions).toEqual(saved.mentions)
  const added = carryConversationDraft(saved, { ...base, text: 'Read this', files: [file] })
  expect(added.mentions[0]?.target).toEqual(target)
  expect(added.text).toContain('Read this report.txt')
})

it('removes only file mention ranges from the group topic, preserving typed words and other references', () => {
  const text = 'read report.txt and status'
  const file = { start: 5, end: 15, target: { kind: 'file' as const, path: '/tmp/report.txt', relative: null } }
  const agent = { start: 20, end: 26, target: { kind: 'agent' as const, id: '11111111-1111-4111-8111-111111111111', name: 'status' } }
  const result = withoutFileMentions({ text, mentions: [file, agent] })
  expect(result.text).toBe('read and status')
  expect(result.mentions).toEqual([{ ...agent, start: 9, end: 15 }])
  expect(withoutFileMentions({ text, mentions: [] }).text).toBe(text)
})

it('round-trips an in-sentence file mention and another mention without moving either', () => {
  const text = 'read report.txt and status'
  const file = { start: 5, end: 15, target: { kind: 'file' as const, path: '/tmp/report.txt', relative: null } }
  const agent = { start: 20, end: 26, target: { kind: 'agent' as const, id: '11111111-1111-4111-8111-111111111111', name: 'status' } }
  const saved = { ...EMPTY_DRAFT, text, mentions: [file, agent] }
  const group = withoutFileMentions(saved)
  const back = carryConversationDraft(saved, {
    text: group.text, projects: [], agent: 'codex', model: null, files: [file.target.path], images: []
  })
  expect(back).toEqual(saved)
})

describe('expanding a user command in a new-conversation draft', () => {
  const saved: SavedChatCommand = {
    id: '00000000-0000-4000-8000-000000000001', name: 'review', description: '',
    prompt: 'Review $ARGUMENTS carefully', projectPath: null, createdAt: 1
  }
  const entries = antumiEntries([saved], [])
  const appFile = { kind: 'file' as const, path: '/repo/src/App.tsx', relative: 'src/App.tsx' }

  it('keeps mention labels through the expansion so the first message writes each path once', () => {
    const value = placeTargets({ text: '/review ', mentions: [] }, 8, 8, [appFile]).value
    for (const agent of ['dsh', 'claude'] as const) {
      const written = writeMentionedText(value, agent, '/repo')
      const expanded = expandDraftInput(written, entries, value)
      expect(expanded?.text).toBe('Review App.tsx carefully')
      expect(expanded?.mentions.map(({ target }) => target)).toEqual([appFile])
      const again = writeMentionedText(expanded!, agent, '/repo')
      expect(again.text).toBe(agent === 'claude' ? 'Review @src/App.tsx carefully' : 'Review src/App.tsx carefully')
      expect(again.references).toHaveLength(1)
      expect(again.references[0]?.target).toEqual(appFile)
    }
    expect(expandDraftInput({ text: 'plain text', references: [] }, entries, { text: 'plain text', mentions: [] })).toBeNull()
  })

  it('keeps a held paste and an ordinary mention together until the conversation exists', () => {
    const paste = holdPaste('line\n'.repeat(20))
    if (paste.kind !== 'file') throw new Error('a held paste is a file')
    const value = placeTargets({ text: '/review ', mentions: [] }, 8, 8, [paste, appFile]).value
    for (const agent of ['dsh', 'claude'] as const) {
      const written = writeMentionedText(value, agent, '/repo')
      const expanded = expandDraftInput(written, entries, value)
      if (!expanded) throw new Error('the user command should expand')
      expect(hasHeldPastes(expanded)).toBe(true)
      expect(expanded.text).toContain('App.tsx')
      const again = writeMentionedText(expanded, agent, '/repo')
      expect(again.text).toBe(`Review ${paste.path} ${agent === 'claude' ? '@' : ''}src/App.tsx carefully`)
      expect(again.references.map(({ target }) => target)).toEqual([paste, appFile])
    }
  })
})
