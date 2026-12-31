// Modified for Curia; see MODIFICATIONS.md.
import { createElement, type KeyboardEvent } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { StateCreator } from 'zustand'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createRpcClient, type ChatItem, type Conversation, type RpcConnection } from '@antumi/protocol'
import { useCore } from '../core-store'
import { EMPTY_DRAFT, saveComposerDraft } from '../composer-drafts'
import { ChatComposer, composerHasContent, composerKeyAction, sendsMessage, sendsToNewConversation, steersMessage, takesSuggestion } from './ChatComposer'
import { ChatSurfaceContext, conversationSurface } from './chat-surface'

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

const conversation: Conversation = {
  id: '11111111-1111-4111-8111-111111111111', title: 'Review', titleLocked: false, agent: 'codex',
  workspacePath: '/repo', projectPaths: [], managedWorkspace: false, sessionId: null, createdAt: 0, updatedAt: 0
}
const state: Extract<ChatItem, { kind: 'state' }> = {
  id: 'state', stageId: 'first', at: 0, revision: 1, kind: 'state',
  permissionMode: null, permissionModes: [], model: null, models: [], effort: null,
  context: null, todos: [], activity: null, turnUsage: null, queued: null, queue: [], steerable: false,
  commands: [{ name: 'cached-review', description: 'Review the current work', argumentHint: null, kind: 'skill' }]
}

beforeEach(() => {
  const client = createRpcClient(() => {})
  const rpc: RpcConnection = { ...client, features: ['chat-command-discovery'], close() {}, closed: new Promise(() => {}) }
  useCore.setState({ ...useCore.getInitialState(), rpc }, true)
  saveComposerDraft(conversation.id, { ...EMPTY_DRAFT, text: '/' })
})

function render(value: Conversation, inspector: 'task' | 'conversation' = 'conversation') {
  return renderToStaticMarkup(createElement(ChatSurfaceContext.Provider, { value: { ...conversationSurface(value), inspector } },
    createElement(ChatComposer, { conversation: value, state, onSendNow() {} })))
}

describe('commands on stopped and running chat surfaces', () => {
  it('keeps a stopped task’s cached commands without starting discovery', () => {
    const html = render({ ...conversation, taskId: 'task' }, 'task')
    expect(html).toContain('/cached-review')
    expect(html).not.toContain('正在加载命令和技能')
  })

  it('keeps task ownership when a task is shown on a conversation surface', () => {
    expect(render({ ...conversation, taskId: 'task' })).toContain('/cached-review')
  })

  it('reads fresh commands for a stopped ordinary conversation, offering the last run’s meanwhile', () => {
    const html = render(conversation)
    expect(html).toContain('正在加载命令和技能')
    expect(html).toContain('/cached-review')
  })

  it('keeps the running agent’s commands as its source', () => {
    const html = render({ ...conversation, sessionId: 'running', chat: { turn: 'idle' } })
    expect(html).toContain('/cached-review')
    expect(html).not.toContain('正在加载命令和技能')
  })

  it('keeps cached commands when an older core cannot discover them', () => {
    const rpc = useCore.getState().rpc
    if (!rpc) throw new Error('missing test connection')
    useCore.setState({ rpc: { ...rpc, features: [] } })
    const html = render(conversation)
    expect(html).toContain('/cached-review')
    expect(html).not.toContain('正在加载命令和技能')
  })
})

describe('empty-send guard', () => {
  it('refuses an empty composer but sends text, a quote or an image', () => {
    expect(composerHasContent('', 0, 0)).toBe(false)
    expect(composerHasContent('   \n ', 0, 0)).toBe(false)
    expect(composerHasContent('hello', 0, 0)).toBe(true)
    expect(composerHasContent('', 1, 0)).toBe(true)
    expect(composerHasContent('', 0, 1)).toBe(true)
  })
})

type KeyOptions = { isComposing?: boolean; keyCode?: number; metaKey?: boolean; ctrlKey?: boolean; altKey?: boolean; shiftKey?: boolean; repeat?: boolean }

// A React key event over the native fields the shortcut matcher and composition guard read.
function keydown(key: string, options: KeyOptions = {}): KeyboardEvent<HTMLElement> {
  const nativeEvent = {
    key, code: key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, repeat: false,
    isComposing: false, keyCode: 0, defaultPrevented: false, getModifierState: () => false, ...options
  }
  return { key, repeat: options.repeat ?? false, defaultPrevented: false, nativeEvent } as unknown as KeyboardEvent<HTMLElement>
}

describe('input-method composition keys in the composer', () => {
  const idle = { handingOff: false, suggestion: null, reusable: false, interruptible: false }

  it('sends, steers, accepts no suggestion or arrow, starts no conversation and interrupts nothing while composing', () => {
    for (const composing of [{ isComposing: true }, { keyCode: 229 }, { isComposing: true, keyCode: 229 }]) {
      expect(composerKeyAction(keydown('Enter', composing), idle)).toBeNull()
      expect(composerKeyAction(keydown('Enter', { ...composing, metaKey: true }), idle)).toBeNull()
      expect(composerKeyAction(keydown('Enter', { ...composing, metaKey: true }), { ...idle, handingOff: true })).toBeNull()
      expect(composerKeyAction(keydown('Tab', composing), { ...idle, suggestion: '核对总价' })).toBeNull()
      expect(composerKeyAction(keydown('ArrowRight', composing), { ...idle, suggestion: '核对总价' })).toBeNull()
      expect(composerKeyAction(keydown('Enter', { ...composing, metaKey: true, shiftKey: true }), { ...idle, reusable: true })).toBeNull()
      expect(composerKeyAction(keydown('Escape', composing), { ...idle, interruptible: true })).toBeNull()
      // Other composers call these predicates directly.
      expect(sendsMessage(keydown('Enter', composing))).toBe(false)
      expect(steersMessage(keydown('Enter', { ...composing, metaKey: true }))).toBe(false)
      expect(sendsToNewConversation(keydown('Enter', { ...composing, metaKey: true, shiftKey: true }))).toBe(false)
      expect(takesSuggestion(keydown('Tab', composing))).toBe(false)
      expect(takesSuggestion(keydown('ArrowRight', composing))).toBe(false)
    }
  })

  it('keeps non-composing send, steer, suggestion, new-conversation and interrupt keys unchanged', () => {
    expect(composerKeyAction(keydown('Enter'), idle)).toBe('send')
    expect(composerKeyAction(keydown('Enter', { metaKey: true }), idle)).toBe('steer')
    expect(composerKeyAction(keydown('Enter', { metaKey: true }), { ...idle, handingOff: true })).toBe('hand-off')
    expect(composerKeyAction(keydown('Tab'), { ...idle, suggestion: '核对总价' })).toBe('accept-suggestion')
    expect(composerKeyAction(keydown('ArrowRight'), { ...idle, suggestion: '核对总价' })).toBe('accept-suggestion')
    expect(composerKeyAction(keydown('Enter', { metaKey: true, shiftKey: true }), { ...idle, reusable: true })).toBe('new-conversation')
    expect(composerKeyAction(keydown('Escape'), { ...idle, interruptible: true })).toBe('interrupt')
    expect(composerKeyAction(keydown('Tab'), idle)).toBeNull()
    expect(composerKeyAction(keydown('Enter', { repeat: true }), idle)).toBeNull()
    expect(sendsMessage(keydown('Enter'))).toBe(true)
    expect(steersMessage(keydown('Enter', { metaKey: true }))).toBe(true)
    expect(sendsToNewConversation(keydown('Enter', { metaKey: true, shiftKey: true }))).toBe(true)
    expect(takesSuggestion(keydown('Tab'))).toBe(true)
    expect(takesSuggestion(keydown('ArrowRight'))).toBe(true)
  })
})

it('exposes the delegation picker entry even without file attachments, but not within group or team member chats', () => {
  const rpc = useCore.getState().rpc
  if (!rpc) throw new Error('missing test connection')
  useCore.setState({ rpc: { ...rpc, features: ['agent-profiles'] } })
  expect(render(conversation)).toContain('chat-add-button')
  expect(render({ ...conversation, discussionId: 'discussion' })).not.toContain('chat-add-button')
  expect(render({ ...conversation, squadRunId: 'team' })).not.toContain('chat-add-button')
})
