// Modified for Curia; see MODIFICATIONS.md.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { StateCreator } from 'zustand'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AgentProfile, createRpcClient, type ChatModel, type RpcConnection } from '@antumi/protocol'
import { useAgentCatalog } from '../agent-models'
import { useCore } from '../core-store'
import { AgentProfileEditor, delegationModes, normalizeDelegationMode, profileSaveFields } from './AgentProfileEditor'

vi.mock('../agent-models', async (load) => ({ ...await load<typeof import('../agent-models')>(), useAgentCatalog: vi.fn() }))
vi.mock('../installed-agents', () => ({ useAgentChoices: () => ({ agents: ['claude'], scanning: false, failed: false, scansAgents: true }) }))
// Server rendering reads a store's initial state; read the live state so tests can set features
// before rendering, as ChatOptionsBar's tests do.
vi.mock('zustand', async (load) => {
  const zustand = await load<typeof import('zustand')>()
  return { ...zustand, create: <T>() => (initializer: StateCreator<T>) => {
    const store = zustand.create(initializer)
    return Object.assign((selector: (state: T) => unknown) => selector(store.getState()), store)
  } }
})

vi.hoisted(() => {
  const values = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) },
    removeItem: (key: string) => { values.delete(key) },
    clear: () => { values.clear() }
  })
  vi.stubGlobal('window', { antumi: undefined, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) })
  vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel' })
})

const model = (id: string, autoMode: boolean): ChatModel => ({ id, label: id, description: null, efforts: [], isDefault: false, autoMode })
const haiku = model('haiku', false)
const opus = model('opus', true)
const rpc = (): RpcConnection => {
  const client = createRpcClient(() => {})
  return { ...client, features: ['agent-profile-delegation-mode'], close() {}, closed: new Promise(() => {}) }
}
const savedProfile = (patch: { model?: string; delegationMode?: 'auto' | 'ask' | 'acceptEdits' | 'bypass' } = {}) => AgentProfile.parse({
  id: '11111111-1111-4111-8111-111111111111', name: 'Old auto', agent: 'claude', capability: 'develop',
  model: 'haiku', delegationMode: 'auto', archivedAt: null, createdAt: 1, updatedAt: 1, ...patch
})
const editorHtml = (profile: AgentProfile, models: ChatModel[] | undefined) => {
  vi.mocked(useAgentCatalog).mockReturnValue(models ? { models } : models)
  return renderToStaticMarkup(createElement(AgentProfileEditor, { profile, seed: null, template: null, onSaved: () => {} }))
}

beforeEach(() => {
  vi.mocked(useAgentCatalog).mockReset()
  useCore.setState({ ...useCore.getInitialState(), rpc: rpc() }, true)
})

describe('profile delegation modes', () => {
  it('offers auto only for a model that takes it', () => {
    expect(delegationModes('claude', haiku)).toEqual(['ask', 'acceptEdits', 'bypass'])
    expect(delegationModes('claude', opus)).toEqual(['ask', 'acceptEdits', 'auto', 'bypass'])
  })

  it('falls an old auto to the next mode down when the chosen model lacks it, as dispatch does', () => {
    expect(normalizeDelegationMode('auto', 'claude', haiku, true)).toBe('acceptEdits')
    // What is saved is the mode shown, not the stale auto.
    expect(profileSaveFields({ name: 'Old', agent: 'claude', capability: 'develop', model: 'haiku', delegationMode: 'auto' }, haiku, true).delegationMode).toBe('acceptEdits')
  })

  it('keeps auto for a model that takes it', () => {
    expect(normalizeDelegationMode('auto', 'claude', opus, true)).toBe('auto')
    expect(profileSaveFields({ name: 'Old', agent: 'claude', capability: 'develop', model: 'opus', delegationMode: 'auto' }, opus, true).delegationMode).toBe('auto')
  })

  it('keeps the saved mode while the catalog is not ready or the model is unknown', () => {
    expect(normalizeDelegationMode('auto', 'claude', undefined, false)).toBe('auto')
    expect(normalizeDelegationMode('auto', 'claude', haiku, false)).toBe('auto')
    expect(normalizeDelegationMode('auto', 'claude', undefined, true)).toBe('auto')
    expect(profileSaveFields({ name: 'Old', agent: 'claude', capability: 'develop', delegationMode: 'auto' }, undefined, false).delegationMode).toBe('auto')
  })

  it('falls other modes the agent lacks the way dispatch does, and leaves caller unset', () => {
    expect(normalizeDelegationMode('bypass', 'cursor', opus, true)).toBe('ask')
    expect(normalizeDelegationMode('acceptEdits', 'cursor', opus, true)).toBe('ask')
    expect(normalizeDelegationMode('ask', 'claude', haiku, true)).toBe('ask')
    expect(normalizeDelegationMode(null, 'claude', haiku, true)).toBeNull()
    expect(normalizeDelegationMode(undefined, 'claude', haiku, true)).toBeUndefined()
  })

  it('shows the fallback mode for an old auto on a model that lacks it, not a blank control', () => {
    const html = editorHtml(savedProfile({ model: 'haiku' }), [haiku, opus])
    expect(html).toContain('aria-label="委派时的权限：自动批准"')
    expect(html).not.toContain('aria-label="委派时的权限：自动判断"')
  })

  it('shows auto for an old auto on a model that takes it', () => {
    const html = editorHtml(savedProfile({ model: 'opus' }), [haiku, opus])
    expect(html).toContain('aria-label="委派时的权限：自动判断"')
  })

  it('keeps showing a saved auto while the model list is unknown or unavailable', () => {
    expect(editorHtml(savedProfile({ model: 'haiku' }), undefined)).toContain('aria-label="委派时的权限：自动判断"')
    // A model the catalog does not list is unknown too: keep the saved mode, not a blank control.
    expect(editorHtml(savedProfile({ model: 'gone' }), [haiku, opus])).toContain('aria-label="委派时的权限：自动判断"')
  })
})
