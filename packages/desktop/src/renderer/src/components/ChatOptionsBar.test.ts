// Modified for Curia; see MODIFICATIONS.md.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AGENT_KINDS, agentDescriptor, type ChatItem, type Conversation } from '@antumi/protocol'
import { useAgentCatalog } from '../agent-models'
import { useCore } from '../core-store'
import { ChatOptionsBar, modeLabel, permissionLabel, permissionOptions, switchesProvider } from './ChatOptionsBar'

vi.mock('../agent-models', () => ({ useAgentCatalog: vi.fn() }))

const conversation: Conversation = {
  id: 'imported', title: 'Imported session', titleLocked: false, agent: 'zcode',
  workspacePath: '/repo', projectPaths: [], managedWorkspace: false, sessionId: null,
  createdAt: 0, updatedAt: 0,
  chatOptions: { permissionMode: null, model: 'zai/flash', effort: null, account: null }
}
const state: Extract<ChatItem, { kind: 'state' }> = {
  id: 'state', stageId: 'imported', at: 0, revision: 1, kind: 'state',
  permissionMode: null, permissionModes: [], model: null, models: [], effort: null,
  context: null, todos: [], activity: null, turnUsage: null, queued: null, queue: [], steerable: false, commands: []
}
const model = { id: 'zai/flash', label: 'GLM Flash', description: null, efforts: [], isDefault: true }

beforeEach(() => {
  useCore.setState(useCore.getInitialState(), true)
  vi.mocked(useAgentCatalog).mockReset().mockReturnValue({ models: [model] })
})

describe('models before an imported session resumes', () => {
  it.each([state, null])('offers the catalog when the transcript has no model list (%j)', (state) => {
    const html = renderToStaticMarkup(createElement(ChatOptionsBar, { conversation, state }))
    expect(html).toContain('GLM Flash')
    expect(useAgentCatalog).toHaveBeenCalledWith('zcode', true, null, undefined)
  })

  it('keeps an unavailable selected provider in catalog requests instead of using native models', () => {
    const providerId = '00000000-0000-4000-8000-000000000123'
    renderToStaticMarkup(createElement(ChatOptionsBar, { conversation: { ...conversation, modelProvider: providerId }, state: null }))
    expect(useAgentCatalog).toHaveBeenCalledWith('zcode', true, null, providerId)
  })

  it('discards stale stage models after a provider switch that still needs to restart', () => {
    const render = (selected: string | null) => renderToStaticMarkup(createElement(ChatOptionsBar, {
      conversation: { ...conversation, providerChangePending: true, chatOptions: { permissionMode: null, model: selected, effort: null, account: null } },
      state: { ...state, model: 'stale-provider-model', models: [{ ...model, id: 'stale-provider-model', label: 'Old provider model' }] }
    }))
    const html = render(null)
    expect(html).toContain('默认模型')
    expect(html).not.toContain('Old provider model')
    expect(render('zai/flash')).toContain('GLM Flash')
    expect(useAgentCatalog).toHaveBeenCalledWith('zcode', true, null, undefined)
  })

  it('keeps a stopped stage’s model list when it already has one', () => {
    const html = renderToStaticMarkup(createElement(ChatOptionsBar, { conversation, state: { ...state, models: [{ ...model, label: 'Stage model' }] } }))
    expect(html).toContain('Stage model')
    expect(html).not.toContain('GLM Flash')
    expect(useAgentCatalog).toHaveBeenCalledWith('zcode', false, null, undefined)
  })

  it('takes live model choices only from the running agent', () => {
    const html = renderToStaticMarkup(createElement(ChatOptionsBar, { conversation: { ...conversation, sessionId: 'running' }, state }))
    expect(html).not.toContain('GLM Flash')
    expect(useAgentCatalog).toHaveBeenCalledWith('zcode', false, null, undefined)
  })

  it('keeps DSH model and permission pickers usable while a turn runs, loading its catalog', () => {
    vi.mocked(useAgentCatalog).mockReturnValue({ models: [{ ...model, id: 'm1', label: 'Qwen4 Max', efforts: ['high'] }] })
    const live: Conversation = { ...conversation, agent: 'dsh', sessionId: 'running', chatOptions: { permissionMode: 'bypass', model: 'm1', effort: 'high', account: null } }
    const runningState: Extract<ChatItem, { kind: 'state' }> = {
      ...state, permissionMode: 'bypass', permissionModes: ['ask', 'acceptEdits', 'bypass'], model: 'm1', effort: 'high',
      models: [{ ...model, id: 'm1', label: 'Qwen4 Max', efforts: ['high'] }]
    }
    const html = renderToStaticMarkup(createElement(ChatOptionsBar, { conversation: live, state: runningState }))
    expect(useAgentCatalog).toHaveBeenCalledWith('dsh', true, null, null)
    const buttons = [...html.matchAll(/<button[^>]*class="chat-picker"[^>]*>/g)].map((each) => each[0])
    expect(buttons).toHaveLength(2) // permission + model
    expect(buttons.every((button) => !button.includes('disabled'))).toBe(true)
    expect(html).toContain('Qwen4 Max')
  })

  it('still keeps a non-DSH model picker disabled mid-turn while its permission picker stays usable', () => {
    const live: Conversation = { ...conversation, agent: 'codex', sessionId: 'running', chatOptions: { permissionMode: 'ask', model: 'zai/flash', effort: null, account: null } }
    const runningState: Extract<ChatItem, { kind: 'state' }> = {
      ...state, permissionMode: 'ask', permissionModes: ['ask', 'acceptEdits', 'bypass'], model: 'zai/flash', models: [{ ...model, label: 'GPT Live', efforts: [] }]
    }
    const html = renderToStaticMarkup(createElement(ChatOptionsBar, { conversation: live, state: runningState }))
    const buttons = [...html.matchAll(/<button[^>]*class="chat-picker"[^>]*>/g)].map((each) => each[0])
    expect(buttons).toHaveLength(2)
    expect(buttons[0]?.includes('disabled')).toBe(false) // permission: Codex allows it mid-turn
    expect(buttons[1]?.includes('disabled')).toBe(true) // model: still between turns for non-DSH
  })
})

describe('switchesProvider', () => {
  const features = ['provider-selection-v2']
  const own = { ...conversation, agent: 'claude' as const }

  it('offers switching in an ordinary conversation of an agent that takes providers', () => {
    expect(switchesProvider(own, features)).toBe(true)
  })

  it('leaves the route badge where the provider is inherited, unsupported or the core is older', () => {
    expect(switchesProvider({ ...own, squadRunId: 'run' }, features)).toBe(false)
    expect(switchesProvider({ ...own, helperOf: 'parent' }, features)).toBe(false)
    expect(switchesProvider({ ...own, discussionId: 'talk' }, features)).toBe(false)
    expect(switchesProvider({ ...own, agent: 'cursor' }, features)).toBe(false)
    expect(switchesProvider(own, [])).toBe(false)
  })
})

describe('permission names', () => {
  it('uses the descriptor labels for every agent and mode on every permission surface', () => {
    for (const agent of AGENT_KINDS) {
      for (const [mode, text] of Object.entries(agentDescriptor(agent).modes)) {
        expect(modeLabel(agent, mode), `${agent} ${mode} modeLabel`).toBe(text.label)
        expect(permissionLabel(agent, mode), `${agent} ${mode} permissionLabel`).toBe(text.label)
        expect(permissionOptions(agent, [mode])[0]?.label, `${agent} ${mode} permissionOptions`).toBe(text.label)
      }
    }
  })

  it('shows the same names for Claude Code, Codex and DeepSeek Harness approval modes', () => {
    for (const mode of ['ask', 'acceptEdits', 'plan', 'bypass'] as const) {
      const labels = (['claude', 'codex', 'dsh'] as const).map((agent) => permissionLabel(agent, mode))
      expect(new Set(labels).size, `${mode}: ${labels.join(' / ')}`).toBe(1)
    }
    expect((['claude', 'codex', 'dsh'] as const).map((agent) => permissionLabel(agent, 'ask'))).toEqual(['逐项确认', '逐项确认', '逐项确认'])
    expect((['claude', 'codex', 'dsh'] as const).map((agent) => permissionLabel(agent, 'acceptEdits'))).toEqual(['自动接受编辑', '自动接受编辑', '自动接受编辑'])
    expect((['claude', 'codex', 'dsh'] as const).map((agent) => permissionLabel(agent, 'plan'))).toEqual(['计划模式', '计划模式', '计划模式'])
    expect((['claude', 'codex', 'dsh'] as const).map((agent) => permissionLabel(agent, 'bypass'))).toEqual(['全部放行', '全部放行', '全部放行'])
  })

  it('keeps distinct native modes and leaves runner mode values unchanged', () => {
    const modes = ['ask', 'acceptEdits', 'plan', 'readOnly', 'bypass']
    const codex = permissionOptions('codex', modes)
    expect(codex.map((option) => option.value)).toEqual(modes)
    expect(codex.map((option) => option.label)).toEqual(['逐项确认', '自动接受编辑', '计划模式', '只读', '全部放行'])
    expect(permissionLabel('cursor', 'ask')).toBe('Agent')
    expect(permissionLabel('cursor', 'readOnly')).toBe('Ask')
    expect(permissionLabel('pi', 'ask')).toBe('默认')
    expect(permissionLabel('trae', 'acceptEdits')).toBe('工作区编辑')
    expect(permissionOptions('dsh', ['ask', 'acceptEdits'], ['ask'])).toMatchObject([
      { value: 'ask', disabled: false }, { value: 'acceptEdits', disabled: true }
    ])
  })
})
