import { describe, expect, it, vi } from 'vitest'
import { AgentProfile, ModelProvider } from '@antumi/protocol'
import { profileEngine } from './AgentProfiles'

vi.hoisted(() => {
  vi.stubGlobal('window', { antumi: undefined, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) })
  vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel' })
})

const profile = (patch: Partial<Parameters<typeof AgentProfile.parse>[0]> = {}) => AgentProfile.parse({
  id: '11111111-1111-4111-8111-111111111111', name: '审查', agent: 'dsh', archivedAt: null, createdAt: 1, updatedAt: 1, ...patch
})
const dshProvider = ModelProvider.parse({
  id: 'p1', name: 'Gateway', preset: 'custom', anthropic: null,
  openai: { responsesUrl: 'https://example.com/v1', chatUrl: null },
  models: [{ id: 'deepseek-v4-pro', label: null, contextWindow: null, maxOutput: null, efforts: [] }],
  defaultModel: 'deepseek-v4-pro', smallModel: 'deepseek-v4-pro', agents: ['dsh'], hasKey: true, revision: 1, createdAt: 0, updatedAt: 0
})

describe('profileEngine', () => {
  it('fills the provider’s default model when the profile keeps none, so the card is not a bare agent name', () => {
    const engine = profileEngine(profile({ model: null, modelProvider: 'p1' }), [dshProvider])
    expect(engine).toContain(' · deepseek-v4-pro')
  })

  it('keeps an explicit model ahead of the provider default', () => {
    expect(profileEngine(profile({ agent: 'codex', model: 'gpt-6.2-sol', modelProvider: null }), [])).toContain(' · gpt-6.2-sol')
  })

  it('shows the bare agent only when there is no model and no provider default to resolve', () => {
    expect(profileEngine(profile({ model: null, modelProvider: null }), [])).not.toContain(' · ')
  })
})