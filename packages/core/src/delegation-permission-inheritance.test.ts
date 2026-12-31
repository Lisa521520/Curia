// Reproduction and regression for delegation permission inheritance: a developing member works in
// the calling conversation's mode (bypass included) unless its profile names one, and never wider
// than the caller was allowed. Covers the pure picker, dispatch after a live mode switch, and
// members on agents whose mode lists differ (dsh, codex, cursor).
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { CredentialStore } from './credential-store'
import { ModelProviderStore } from './model-providers'
import { ConversationStore } from './conversation-store'
import { ConversationService } from './conversation-service'
import { ProjectRegistry } from './project-registry'
import { AttachmentStore } from './attachment-store'
import { fakeChatDaemon } from './fake-chat-agent'
import { AgentProfileService, delegatedMode, type ReadyAgent } from './agent-profile-service'
import { AgentProfileStore } from './agent-profile-store'
import { TaskStore } from './task-store'
import { ChatTurnStore } from './chat-turn-store'
import { DelegationDeliveryService } from './delegation-delivery-service'
import { codexMode } from './agents/codex/codex-app-server'
import { dsh } from './agents/dsh/dsh-adapter'
import type { AgentKind } from '@antumi/protocol'

describe('delegatedMode picks the caller\'s mode', () => {
  const withBypass = ['ask', 'acceptEdits', 'plan', 'readOnly', 'bypass']
  const withAuto = ['ask', 'acceptEdits', 'plan', 'auto', 'bypass']
  it('returns bypass when the caller is bypass, allows bypass, and the member has bypass', () => {
    expect(delegatedMode('bypass', true, withBypass)).toBe('bypass')
    expect(delegatedMode('bypass', true, ['ask', 'acceptEdits', 'bypass'])).toBe('bypass')
  })
  it('returns auto when the caller is auto and the member has auto', () => {
    expect(delegatedMode('auto', true, withAuto)).toBe('auto')
    expect(delegatedMode('auto', false, withAuto)).toBe('auto')
  })
  it('keeps acceptEdits and ask as they are', () => {
    expect(delegatedMode('acceptEdits', false, withBypass)).toBe('acceptEdits')
    expect(delegatedMode('ask', false, withBypass)).toBe('ask')
  })
  it('never widens past the caller: bypass without allowance falls to acceptEdits', () => {
    expect(delegatedMode('bypass', false, withBypass)).toBe('acceptEdits')
  })
  it('falls down to what the member has, never past ask', () => {
    expect(delegatedMode('auto', true, withBypass)).toBe('acceptEdits')
    expect(delegatedMode('bypass', true, ['ask', 'readOnly'])).toBe('ask')
    expect(delegatedMode('bypass', true, ['readOnly'])).toBe('ask')
  })
  it('takes an explicit profile mode over the caller\'s', () => {
    expect(delegatedMode('bypass', true, withBypass, 'ask')).toBe('ask')
    expect(delegatedMode('ask', false, withBypass, 'bypass')).toBe('bypass')
  })
  it('reads a mode it has no name for as none of its modes, narrowing to ask', () => {
    // Such strings no longer become a conversation's remembered mode (rememberMode); were one to
    // reach the picker anyway, it must not widen a member past what Curia can name.
    expect(delegatedMode('on-failure · workspace-write', true, withAuto)).toBe('ask')
    expect(delegatedMode('turbo', true, withAuto)).toBe('ask')
  })
})

describe('codexMode names the pairings a resumed thread reports', () => {
  it('keeps the canonical pairings', () => {
    expect(codexMode('untrusted', 'workspace-write')).toBe('ask')
    expect(codexMode('on-request', 'workspace-write')).toBe('acceptEdits')
    expect(codexMode('never', 'danger-full-access')).toBe('bypass')
    expect(codexMode('on-request', 'read-only')).toBe('readOnly')
  })
  it('reads a config.toml policy that asks little as the nearest named mode, never a wider one', () => {
    // A thread resumed under the user's own approval_policy reports these; left as raw words they
    // would narrow every delegation from the conversation to ask while the caller itself runs free.
    expect(codexMode('on-failure', 'workspace-write')).toBe('acceptEdits')
    expect(codexMode('never', 'workspace-write')).toBe('acceptEdits')
    expect(codexMode('untrusted', 'read-only')).toBe('readOnly')
    expect(codexMode('never', 'read-only')).toBe('readOnly')
    expect(codexMode('on-failure', 'read-only')).toBe('readOnly')
  })
  it('keeps Codex\'s own words for a pairing no named mode matches safely', () => {
    expect(codexMode('on-request', 'danger-full-access')).toBe('on-request · danger-full-access')
    expect(codexMode('something-new', 'workspace-write')).toBe('something-new · workspace-write')
    expect(codexMode(undefined, 'workspace-write')).toBeNull()
    expect(codexMode('never', null)).toBeNull()
  })
})

describe('delegation inherits the calling conversation\'s permission mode', () => {
  let root: string
  let tasks: TaskStore
  let conversations: ConversationStore
  let projects: ProjectRegistry
  let daemon: ReturnType<typeof fakeChatDaemon>
  let chats: ConversationService
  let store: AgentProfileStore
  let turns: ChatTurnStore
  let profiles: AgentProfileService
  let delivery: DelegationDeliveryService
  let ready: ReadyAgent[]
  let parentId: string
  const waitFor = async (check: () => boolean) => { await expect.poll(check, { timeout: process.platform === 'win32' ? 15_000 : 5000 }).toBe(true) }
  // The setup builds several stores and a fresh database; a hosted Windows runner can be slow
  // enough that the default 30s hook timeout trips even though the tests themselves finish in
  // seconds. Give this one heavy hook room without changing the test behavior.
  beforeEach(async () => {
    root = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'antumi-inherit-')))
    const db = path.join(root, 'antumi.db')
    tasks = new TaskStore(db); conversations = new ConversationStore(db); projects = new ProjectRegistry(db)
    daemon = fakeChatDaemon(); daemon.reply = () => {}
    chats = new ConversationService(conversations, daemon, path.join(root, 'sessions'), (event) => {
      if (event.type === 'chatItems') turns.observe(event.conversationId, event.items)
      if (event.type === 'changed' || event.type === 'chatItems') { profiles.tick(); delivery?.tick() }
    }, projects, new AttachmentStore(path.join(root, 'attachments')))
    store = new AgentProfileStore(db)
    turns = new ChatTurnStore(db, {
      facts: (id, stageId) => chats.stageFacts(id, stageId),
      stages: () => chats.chatStageRefs(),
      items: (id, stageId) => chats.stageChatItems(id, stageId)
    })
    ready = [{ agent: 'claude', modelProvider: null }]
    profiles = new AgentProfileService(store, chats, { profile: () => {}, call: () => delivery?.tick() }, undefined, undefined,
      { ready: () => ready, disabled: () => [], usage: () => [] })
    delivery = new DelegationDeliveryService(db, chats)
    delivery.register(profiles.deliverySource()); delivery.tick()
    chats.setSquadGuard((conversation, byUser) => profiles.guard(conversation, byUser))
    chats.setCallCleanup((id) => profiles.cancelForParent(id))
    chats.setCapacity({ maxConcurrentAgents: 20, agentConcurrency: { claude: 6 } }, () => { profiles.tick(); delivery?.tick() })
    daemon.deliver = (event) => {
      if (event.event === 'data') chats.handleData(event)
      else if (event.event === 'exit') chats.handleExit(event.sessionId, event.exitCode)
      else chats.handleStderr(event.sessionId, event.data)
    }
    const repo = path.join(root, 'project'); mkdirSync(repo)
    parentId = (await chats.create('claude', [repo], true, { permissionMode: 'ask' })).id
  }, 90_000)
  afterEach(async () => {
    await delivery.close(); await profiles.close(); turns.close(); projects.close(); conversations.close(); tasks.close()
    rmSync(root, { recursive: true, force: true })
  })

  it('passes a parent created in bypass to a developing member', async () => {
    const developer = profiles.save({ name: 'Developer', agent: 'claude', capability: 'develop' })
    const bypassed = (await chats.create('claude', chats.get(parentId).projectPaths, true, { permissionMode: 'bypass' })).id
    const call = await profiles.dispatch(bypassed, developer.id, 'Implement it')
    expect(call).toMatchObject({ permissionMode: 'bypass', readOnly: false })
    await waitFor(() => store.call(call.id).state === 'running')
    expect(chats.get(call.conversationId).chatOptions?.permissionMode).toBe('bypass')
    expect(chats.allowsBypass(call.conversationId)).toBe(true)
    await profiles.cancelForParent(bypassed)
  })

  it('passes bypass the user switched the running parent to (live mode switch)', async () => {
    const developer = profiles.save({ name: 'Developer', agent: 'claude', capability: 'develop' })
    await chats.setOption(parentId, 'permissionMode', 'bypass')
    await waitFor(() => chats.get(parentId).chatOptions?.permissionMode === 'bypass')
    const call = await profiles.dispatch(parentId, developer.id, 'Implement it')
    expect(call.permissionMode).toBe('bypass')
    await waitFor(() => store.call(call.id).state === 'running')
    expect(chats.get(call.conversationId).chatOptions?.permissionMode).toBe('bypass')
    await profiles.cancelForParent(parentId)
  })

  it('passes auto the user switched the running parent to, where the member\'s model takes auto', async () => {
    daemon.models = [
      { value: 'default', resolvedModel: 'claude-sonnet-5', displayName: 'Default', supportedEffortLevels: ['low', 'high'], supportsAutoMode: true },
      { value: 'sonnet', resolvedModel: 'claude-sonnet-5', displayName: 'Sonnet', supportedEffortLevels: ['low', 'high'], supportsAutoMode: true }
    ]
    const autoParent = (await chats.create('claude', chats.get(parentId).projectPaths, true, { permissionMode: 'ask' })).id
    const developer = profiles.save({ name: 'Developer', agent: 'claude', capability: 'develop' })
    await chats.setOption(autoParent, 'permissionMode', 'auto')
    await waitFor(() => chats.get(autoParent).chatOptions?.permissionMode === 'auto')
    const call = await profiles.dispatch(autoParent, developer.id, 'Implement it')
    expect(call.permissionMode).toBe('auto')
    await profiles.cancelForParent(autoParent)
  })

  it('falls to acceptEdits for a Haiku developer whose model does not take auto', async () => {
    daemon.models = [
      { value: 'default', resolvedModel: 'claude-sonnet-5', displayName: 'Default', supportedEffortLevels: ['low', 'high'], supportsAutoMode: true },
      { value: 'sonnet', resolvedModel: 'claude-sonnet-5', displayName: 'Sonnet', supportedEffortLevels: ['low', 'high'], supportsAutoMode: true },
      { value: 'haiku', resolvedModel: 'claude-haiku-4-5', displayName: 'Haiku' }
    ]
    const autoParent = (await chats.create('claude', chats.get(parentId).projectPaths, true, { permissionMode: 'ask' })).id
    const developer = profiles.save({ name: 'Haiku Developer', agent: 'claude', capability: 'develop', delegationMode: 'auto', model: 'haiku' })
    await chats.setOption(autoParent, 'permissionMode', 'auto')
    await waitFor(() => chats.get(autoParent).chatOptions?.permissionMode === 'auto')
    const call = await profiles.dispatch(autoParent, developer.id, 'Implement it')
    expect(call.permissionMode).toBe('acceptEdits')
    await waitFor(() => store.call(call.id).state === 'running')
    expect(chats.get(call.conversationId).chatOptions?.permissionMode).toBe('acceptEdits')
    expect(daemon.spawns.at(-1)?.args).toEqual(expect.arrayContaining(['--model', 'haiku', '--permission-mode', 'acceptEdits']))
    expect(daemon.spawns.at(-1)?.args).not.toContain('auto')
    await profiles.cancelForParent(autoParent)
  })

  it('falls to acceptEdits for a developer on a provider whose models do not take auto', async () => {
    const credentials = new CredentialStore(path.join(root, 'credentials.json'))
    await credentials.load()
    const providers = new ModelProviderStore(path.join(root, 'model-providers.json'), credentials)
    await providers.load()
    chats.setModelProviders(providers)
    const provider = await providers.save({
      id: null, name: 'Gateway', preset: 'custom', agents: ['claude'], apiKey: 'sk-test',
      anthropic: { baseUrl: 'http://127.0.0.1:4000', auth: 'auth_token', env: {} }, openai: null,
      models: [{ id: 'gw-model', label: null, contextWindow: null, maxOutput: null, efforts: [] }],
      defaultModel: 'gw-model', smallModel: 'gw-model'
    })
    const developer = profiles.save({ name: 'Provider Developer', agent: 'claude', capability: 'develop', delegationMode: 'auto', modelProvider: provider.id, model: 'gw-model' })
    const call = await profiles.dispatch(parentId, developer.id, 'Implement it')
    expect(call.permissionMode).toBe('acceptEdits')
    await waitFor(() => store.call(call.id).state === 'running')
    expect(chats.get(call.conversationId).chatOptions?.permissionMode).toBe('acceptEdits')
    await profiles.cancelForParent(parentId)
  })

  it('does not widen to bypass for a parent that never allowed it', async () => {
    const developer = profiles.save({ name: 'Developer', agent: 'claude', capability: 'develop' })
    const untrusted = (await chats.create('claude', chats.get(parentId).projectPaths, false, { permissionMode: 'acceptEdits' })).id
    const call = await profiles.dispatch(untrusted, developer.id, 'Implement it')
    expect(call.permissionMode).toBe('acceptEdits')
    await profiles.cancelForParent(untrusted)
  })

  it('keeps an explicit profile mode over the parent\'s bypass', async () => {
    const careful = profiles.save({ name: 'Careful', agent: 'claude', capability: 'develop', delegationMode: 'ask' })
    const bypassed = (await chats.create('claude', chats.get(parentId).projectPaths, true, { permissionMode: 'bypass' })).id
    const call = await profiles.dispatch(bypassed, careful.id, 'Implement it carefully')
    expect(call.permissionMode).toBe('ask')
    await profiles.cancelForParent(bypassed)
  })

  it('keeps a read-only member read-only whatever the parent\'s mode', async () => {
    const reviewer = profiles.save({ name: 'Reviewer', agent: 'claude', capability: 'readOnly' })
    const bypassed = (await chats.create('claude', chats.get(parentId).projectPaths, true, { permissionMode: 'bypass' })).id
    const call = await profiles.dispatch(bypassed, reviewer.id, 'Review it')
    expect(call).toMatchObject({ readOnly: true, permissionMode: 'ask' })
    await profiles.cancelForParent(bypassed)
  })

  it.each(['dsh', 'codex', 'cursor'] as const)('picks the inherited mode for a direct %s developer from its adapter\'s modes', async (agent) => {
    ready = [{ agent: 'claude', modelProvider: null }, { agent, modelProvider: null }]
    chats.setCapacity({ maxConcurrentAgents: 20, agentConcurrency: { claude: 6, [agent]: 0 } }, () => { profiles.tick(); delivery?.tick() })
    const bypassed = (await chats.create('claude', chats.get(parentId).projectPaths, true, { permissionMode: 'bypass' })).id
    const call = await profiles.dispatch(bypassed, { agent, capability: 'develop' }, 'Implement it')
    // dsh and codex list bypass; cursor has only ask/plan/readOnly and falls to ask.
    expect(call.permissionMode).toBe(agent === 'cursor' ? 'ask' : 'bypass')
    expect(call.readOnly).toBe(false)
    await profiles.cancelForParent(bypassed)
  })

  it('treats bypass as available when the caller allowed it and the agent can, even if a mode list leaves it out', async () => {
    ready = [{ agent: 'claude', modelProvider: null }, { agent: 'dsh', modelProvider: null }]
    chats.setCapacity({ maxConcurrentAgents: 20, agentConcurrency: { claude: 6, dsh: 0 } }, () => { profiles.tick(); delivery?.tick() })
    const bypassed = (await chats.create('claude', chats.get(parentId).projectPaths, true, { permissionMode: 'bypass' })).id
    const untrusted = (await chats.create('claude', chats.get(parentId).projectPaths, true, { permissionMode: 'bypass' })).id
    conversations.setChatOptions(untrusted, { allowBypass: false })
    const original = dsh.permissionModes
    // A backend list that drifted from the agent's capabilities must not narrow what the user
    // allowed; without the allowance, nothing is added and the mode falls no wider than acceptEdits.
    Object.defineProperty(dsh, 'permissionModes', { value: original.filter((mode) => mode !== 'bypass'), configurable: true })
    try {
      expect((await profiles.dispatch(bypassed, { agent: 'dsh', capability: 'develop' }, 'Implement it')).permissionMode).toBe('bypass')
      expect((await profiles.dispatch(untrusted, { agent: 'dsh', capability: 'develop' }, 'Implement it')).permissionMode).toBe('acceptEdits')
    } finally { Object.defineProperty(dsh, 'permissionModes', { value: original, configurable: true }) }
    await profiles.cancelForParent(bypassed)
    await profiles.cancelForParent(untrusted)
  })

  it('keeps the user\'s chosen mode when the stage reports one Curia has no name for', async () => {
    const developer = profiles.save({ name: 'Developer', agent: 'claude', capability: 'develop' })
    const chosen = (await chats.create('claude', chats.get(parentId).projectPaths, true, { permissionMode: 'acceptEdits' })).id
    const session = chats.get(chosen).sessionId!
    // A runner's own words for a setting (Codex spells an unnamed pairing "policy · sandbox"; a
    // newer Claude a mode Curia does not know) must not become the conversation's mode: every
    // delegation from it would read as none of the developing modes and narrow to ask.
    daemon.emit(session, { type: 'system', subtype: 'status', status: null, permissionMode: 'on-failure · workspace-write' })
    daemon.emit(session, { type: 'system', subtype: 'status', status: null, permissionMode: 'turbo' })
    await waitFor(() => chats.stageChatItems(chosen, chats.stages(chosen).at(-1)!.id).some((item) => item.kind === 'state' && item.permissionMode === 'turbo'))
    expect(chats.get(chosen).chatOptions?.permissionMode).toBe('acceptEdits')
    const call = await profiles.dispatch(chosen, developer.id, 'Implement it')
    expect(call.permissionMode).toBe('acceptEdits')
    await profiles.cancelForParent(chosen)
    // A mode Curia names is still remembered as the stage reports it.
    daemon.emit(session, { type: 'system', subtype: 'status', status: null, permissionMode: 'bypassPermissions' })
    await waitFor(() => chats.get(chosen).chatOptions?.permissionMode === 'bypass')
    const next = await profiles.dispatch(chosen, developer.id, 'Implement it freely', 'free-1')
    expect(next.permissionMode).toBe('bypass')
    await profiles.cancelForParent(chosen)
  })

  it('falls to acceptEdits for a dsh developer when the parent is auto (dsh has no auto)', async () => {
    ready = [{ agent: 'claude', modelProvider: null }, { agent: 'dsh', modelProvider: null }]
    chats.setCapacity({ maxConcurrentAgents: 20, agentConcurrency: { claude: 6, dsh: 0 } }, () => { profiles.tick(); delivery?.tick() })
    daemon.models = [
      { value: 'default', resolvedModel: 'claude-sonnet-5', displayName: 'Default', supportedEffortLevels: ['low', 'high'], supportsAutoMode: true },
      { value: 'sonnet', resolvedModel: 'claude-sonnet-5', displayName: 'Sonnet', supportedEffortLevels: ['low', 'high'], supportsAutoMode: true }
    ]
    const autoParent = (await chats.create('claude', chats.get(parentId).projectPaths, true, { permissionMode: 'ask' })).id
    await chats.setOption(autoParent, 'permissionMode', 'auto')
    await waitFor(() => chats.get(autoParent).chatOptions?.permissionMode === 'auto')
    const call = await profiles.dispatch(autoParent, { agent: 'dsh', capability: 'develop' }, 'Implement it')
    expect(call.permissionMode).toBe('acceptEdits')
    await profiles.cancelForParent(autoParent)
  })
})
