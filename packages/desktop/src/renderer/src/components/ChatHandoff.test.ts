// Modified for Curia; see MODIFICATIONS.md.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { StateCreator } from 'zustand'
import { beforeEach, expect, it, vi } from 'vitest'
import { AgentProfile, Conversation, ModelProvider, Task, RpcRequest, createRpcClient, type ChatImage, type RpcConnection } from '@antumi/protocol'
import { useCore } from '../core-store'
import { chooseHandoffModel, chooseHandoffProvider, proposeHandoff, useHandoffs } from '../chat-handoff'
import { HandoffAgentPicker, HandoffProviderPicker, useComposerHandoff, type ComposerHandoff } from './ChatHandoff'

vi.mock('zustand', async (load) => {
  const zustand = await load<typeof import('zustand')>()
  return { ...zustand, create: <T>() => (initializer: StateCreator<T>) => {
    const store = zustand.create(initializer)
    return Object.assign((selector: (state: T) => unknown) => selector(store.getState()), store)
  } }
})

beforeEach(() => {
  useCore.setState(useCore.getInitialState(), true)
  useHandoffs.setState({}, true)
})

it('offers no handoff for profile conversations, including an already pending handoff', () => {
  const profile = AgentProfile.parse({ id: '11111111-1111-4111-8111-111111111111', name: 'Reviewer', agent: 'claude', archivedAt: null, createdAt: 1, updatedAt: 1 })
  const conversation = Conversation.parse({ id: '22222222-2222-4222-8222-222222222222', title: 'Review', titleLocked: false, agent: 'claude', profile, workspacePath: '/project', projectPaths: ['/project'], managedWorkspace: false, sessionId: null, createdAt: 1, updatedAt: 1 })
  proposeHandoff(conversation.id, 'codex')
  const render = (chat: Conversation) => renderToStaticMarkup(createElement(() => {
    const handoff = useComposerHandoff(chat)
    return JSON.stringify({ targets: handoff.targets, target: handoff.target })
  }))
  expect(render(conversation)).toBe('{&quot;targets&quot;:[],&quot;target&quot;:null}')
  expect(render({ ...conversation, profile: null })).toContain('codex')
})

function readHandoff(conversation: Conversation, images: ChatImage[]): ComposerHandoff {
  const results: ComposerHandoff[] = []
  renderToStaticMarkup(createElement(() => {
    results.push(useComposerHandoff(conversation, images))
    return null
  }))
  const result = results[0]
  if (!result) throw new Error('handoff did not render')
  return result
}

it.each([false, true])('sends composer images in a handoff (task: %s) and keeps a failed handoff ready to retry', async (taskChat) => {
  const conversation = Conversation.parse({ id: '22222222-2222-4222-8222-222222222222', title: 'Review', titleLocked: false, agent: 'claude', workspacePath: '/project', projectPaths: ['/project'], managedWorkspace: false, sessionId: null, createdAt: 1, updatedAt: 1 })
  const task = Task.parse({ id: conversation.id, title: 'Review', details: 'Review this', agent: 'claude', status: 'running', repos: [{ path: '/project', worktreePath: '/project', branch: 'review', startRef: 'HEAD' }], dependsOn: [], conversationId: conversation.id, createdAt: 1, updatedAt: 1 })
  const chat = taskChat ? { ...conversation, taskId: task.id } : conversation
  const sent: ReturnType<typeof RpcRequest.parse>[] = []
  const client = createRpcClient((wire) => sent.push(RpcRequest.parse(JSON.parse(wire))))
  const rpc: RpcConnection = { ...client, features: ['handoff-images', 'task-handoff'], close() {}, closed: new Promise(() => {}) }
  useCore.setState({ rpc, tasks: taskChat ? { [task.id]: task } : {} })
  proposeHandoff(chat.id, 'codex')
  const images = [{ id: `${'a'.repeat(64)}.png`, width: 4, height: 3 }]
  const handoff = readHandoff(chat, images)
  expect(handoff.blocker).toBeNull()
  const sending = handoff.send('Look here')
  await vi.waitFor(() => expect(sent).toHaveLength(1))
  const request = sent[0]!
  expect(request).toMatchObject({ method: taskChat ? 'tasks.handoff' : 'conversations.handoff', params: { note: 'Look here', images: [images[0]!.id] } })
  client.receive(JSON.stringify({ jsonrpc: '2.0', id: request.id, error: { code: -32000, message: 'failed to start' } }))
  expect(await sending).toBe(false)
  expect(useHandoffs.getState()[chat.id]?.agent).toBe('codex')
  const retrying = handoff.send('')
  await vi.waitFor(() => expect(sent).toHaveLength(2))
  expect(sent[1]).toMatchObject({ params: { note: '', images: [images[0]!.id] } })
  client.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[1]!.id, result: taskChat ? { ...task, agent: 'codex' } : { ...chat, agent: 'codex' } }))
  expect(await retrying).toBe(true)
  expect(useHandoffs.getState()[chat.id]).toBeUndefined()
})

it('offers the target agent a provider picker during a handoff when the core supports it', () => {
  const gateway = ModelProvider.parse({ id: 'gateway', name: 'Gateway', preset: 'custom', anthropic: { baseUrl: 'https://gateway.example.com', auth: 'auth_token', env: {} }, openai: null, models: [{ id: 'gw', label: null, contextWindow: null, maxOutput: null, efforts: [] }], defaultModel: 'gw', smallModel: 'gw', agents: ['claude'], hasKey: true, revision: 1, createdAt: 0, updatedAt: 0 })
  const rpc: RpcConnection = { ...createRpcClient(() => {}), features: ['handoff-provider'], close() {}, closed: new Promise(() => {}) }
  useCore.setState({ rpc, modelProviders: [gateway] })
  const html = renderToStaticMarkup(createElement(HandoffProviderPicker, { conversationId: 'conversation', agent: 'claude' }))
  expect(html).toContain('本机配置')
  useCore.setState({ rpc: { ...rpc, features: [] } })
  expect(renderToStaticMarkup(createElement(HandoffProviderPicker, { conversationId: 'conversation', agent: 'claude' }))).toBe('')
})

it('blocks image handoffs on older cores while still allowing a text-only handoff', async () => {
  const conversation = Conversation.parse({ id: '22222222-2222-4222-8222-222222222222', title: 'Review', titleLocked: false, agent: 'claude', workspacePath: '/project', projectPaths: ['/project'], managedWorkspace: false, sessionId: null, createdAt: 1, updatedAt: 1 })
  const sent = vi.fn()
  const client = createRpcClient(sent)
  const rpc: RpcConnection = { ...client, features: ['chat-images'], close() {}, closed: new Promise(() => {}) }
  useCore.setState({ rpc })
  proposeHandoff(conversation.id, 'codex')
  const handoff = readHandoff(conversation, [{ id: `${'a'.repeat(64)}.png`, width: 4, height: 3 }])
  expect(handoff.blocker).toContain('不支持带图片移交')
  expect(await handoff.send('Look here')).toBe(false)
  expect(sent).not.toHaveBeenCalled()
  expect(readHandoff(conversation, []).blocker).toBeNull()
})

it('uses the target account when the inherited provider does not serve it, and preserves explicit choices', () => {
  const gateway = ModelProvider.parse({ id: 'gateway', name: 'Gateway', preset: 'custom', anthropic: { baseUrl: 'https://gateway.example.com', auth: 'auth_token', env: {} }, openai: null, models: [{ id: 'gw', label: null, contextWindow: null, maxOutput: null, efforts: [] }], defaultModel: 'gw', smallModel: 'gw', agents: ['claude'], hasKey: true, revision: 1, createdAt: 0, updatedAt: 0 })
  const relay = ModelProvider.parse({ id: 'relay', name: 'Relay', preset: 'custom', anthropic: null, openai: { responsesUrl: 'https://relay.example.com/v1', chatUrl: null }, models: [{ id: 'model', label: null, contextWindow: null, maxOutput: null, efforts: [] }], defaultModel: 'model', smallModel: 'model', agents: ['codex'], hasKey: true, revision: 1, createdAt: 0, updatedAt: 0 })
  const conversation = Conversation.parse({ id: '22222222-2222-4222-8222-222222222222', title: 'Review', titleLocked: false, agent: 'codex', modelProvider: 'relay', workspacePath: '/project', projectPaths: ['/project'], managedWorkspace: false, sessionId: null, createdAt: 1, updatedAt: 1 })
  const rpc: RpcConnection = { ...createRpcClient(() => {}), features: ['handoff-provider'], close() {}, closed: new Promise(() => {}) }
  useCore.setState({ rpc, modelProviders: [gateway, relay] })
  proposeHandoff(conversation.id, 'claude')
  expect(readHandoff(conversation, []).target?.options).toMatchObject({ modelProvider: null })
  expect(readHandoff(conversation, []).blocker).toBeNull()
  chooseHandoffProvider(conversation.id, 'gateway')
  expect(readHandoff(conversation, []).target?.options).toMatchObject({ modelProvider: 'gateway' })
  // A model picked afterwards keeps the provider.
  chooseHandoffModel(conversation.id, { model: 'gw' })
  expect(useHandoffs.getState()[conversation.id]).toMatchObject({ modelProvider: 'gateway', model: 'gw' })
  chooseHandoffProvider(conversation.id, null)
  expect(useHandoffs.getState()[conversation.id]).toEqual({ agent: 'claude', modelProvider: null })
  expect(readHandoff(conversation, []).target?.options).toMatchObject({ modelProvider: null })
  chooseHandoffProvider(conversation.id, 'relay')
  expect(readHandoff(conversation, []).blocker).not.toBeNull()
  chooseHandoffProvider(conversation.id, null)
  // An older core is sent no provider at all.
  useCore.setState({ rpc: { ...rpc, features: [] } })
  expect(readHandoff(conversation, []).target?.options).not.toHaveProperty('modelProvider')
})

it('shows agent marks, not model brands, in the handoff agent picker', () => {
  const id = '22222222-2222-4222-8222-222222222222'
  const conversation = Conversation.parse({
    id, title: 'Pick an agent', titleLocked: false, agent: 'dsh', profile: null,
    chatOptions: { permissionMode: null, model: JSON.stringify(['deepseek', 'deepseek-flash']), effort: null },
    workspacePath: '/project', projectPaths: ['/project'], managedWorkspace: false, sessionId: null, createdAt: 1, updatedAt: 1
  })
  useCore.setState({ conversations: { [id]: conversation } })
  const handoff: ComposerHandoff = { from: 'dsh', targets: [], target: null, blocker: null, stopsRunning: false, send: async () => false }
  const html = renderToStaticMarkup(createElement(HandoffAgentPicker, { conversationId: id, handoff, disabled: false }))
  // DSH keeps its own whale mark even when the conversation's model routes through DeepSeek.
  expect(html).toContain('agent-mark')
  expect(html).not.toContain('data-model-brand')
  expect(html).not.toContain('model-brand-mark')
  expect(html).toContain('DeepSeek Harness')
})
