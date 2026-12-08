import { describe, expect, it } from 'vitest'
import { ModelProvider, type Task, type Conversation } from '@antumi/protocol'
import { taskLaunchProvider } from './task-launch-provider'

const old = ModelProvider.parse({
  id: 'old', name: 'Old route', preset: 'custom', agents: ['claude'], hasKey: true,
  anthropic: { baseUrl: 'https://example.invalid', auth: 'auth_token', env: {} }, openai: null,
  models: [{ id: 'old-model', label: null, contextWindow: null, maxOutput: null, efforts: [] }], defaultModel: 'old-model', smallModel: 'old-model', revision: 1, createdAt: 1, updatedAt: 1
})
const next = ModelProvider.parse({
  id: 'next', name: 'Next route', preset: 'custom', agents: ['codex'], hasKey: true,
  anthropic: null, openai: { chatUrl: 'https://example.invalid/v1', responsesUrl: 'https://example.invalid/v1' },
  models: [{ id: 'new-model', label: null, contextWindow: null, maxOutput: null, efforts: [] }], defaultModel: 'new-model', smallModel: 'new-model', revision: 1, createdAt: 1, updatedAt: 1
})
const previous: Pick<Conversation, 'agent' | 'modelProvider'> = { agent: 'claude', modelProvider: old.id }
const task: Pick<Task, 'agent' | 'conversationId' | 'launch'> = { agent: 'claude', conversationId: 'conversation', launch: { modelProvider: old.id } }

describe('task launch provider selection', () => {
  it('preserves the previous agent route even with an unrelated pending selection', () => {
    expect(taskLaunchProvider(task, previous, [old, next], 'claude', next.id)).toEqual({ providerId: old.id, providerFixed: true, routeReady: true, onProvider: true })
  })
  it('allows a different agent to select local or a compatible provider, and treats invalid routes as not on a provider', () => {
    const changed = { ...task, agent: 'codex' as const, launch: {} }
    expect(taskLaunchProvider(changed, previous, [old, next])).toEqual({ providerId: null, providerFixed: false, routeReady: true, onProvider: false })
    expect(taskLaunchProvider(changed, previous, [old, next], 'codex', next.id)).toEqual({ providerId: next.id, providerFixed: false, routeReady: true, onProvider: true })
    expect(taskLaunchProvider(changed, previous, [old, next], 'codex', old.id)).toEqual({ providerId: old.id, providerFixed: false, routeReady: true, onProvider: false })
    expect(taskLaunchProvider({ ...changed, launch: { modelProvider: next.id } }, previous, [old, next])).toMatchObject({ providerId: next.id, onProvider: true })
  })
  it('does not assume a missing conversation record can be rerouted', () => {
    expect(taskLaunchProvider(task, undefined, [old, next], 'codex', next.id)).toMatchObject({ providerFixed: true, routeReady: false })
  })
})
