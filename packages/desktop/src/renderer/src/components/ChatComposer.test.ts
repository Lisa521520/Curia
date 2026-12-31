// Modified for Curia; see MODIFICATIONS.md.
import { readFileSync } from 'node:fs'
import { createElement, type KeyboardEvent } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { StateCreator } from 'zustand'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createRpcClient, type ChatItem, type Conversation, type RpcConnection } from '@antumi/protocol'
import { useCore } from '../core-store'
import { EMPTY_DRAFT, saveComposerDraft } from '../composer-drafts'
import { beginPinnedCommandSend, pinnedCommandSending } from '../pinned-command-sends'
import { ChatComposer, composerHasContent, composerKeyAction, pinnedCommandAction, sendsMessage, sendsToNewConversation, steersMessage, takesSuggestion } from './ChatComposer'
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

describe('pinned commands deciding to send, ignore or open in the input', () => {
  const ready = { editing: false, submitting: false, resolving: false, sending: false, takesArguments: false, canTake: true }

  it('sends a no-argument command as it stands only when the composer can take it', () => {
    expect(pinnedCommandAction(ready)).toBe('send')
    // Busy because the agent is starting, a paste is held, etc.: the prompt waits in the input.
    expect(pinnedCommandAction({ ...ready, canTake: false })).toBe('input')
  })

  it('opens a command that takes arguments in the input instead of sending it', () => {
    expect(pinnedCommandAction({ ...ready, takesArguments: true })).toBe('input')
    expect(pinnedCommandAction({ ...ready, takesArguments: true, canTake: false })).toBe('input')
  })

  it('drops a second trigger while the first pinned send is in flight instead of writing it back', () => {
    expect(pinnedCommandAction(ready)).toBe('send')
    // A click before the busy re-render still sees canTake true; the in-flight guard drops it.
    expect(pinnedCommandAction({ ...ready, sending: true })).toBe('ignore')
    // A click after the busy re-render must not fall through to the input fallback either.
    expect(pinnedCommandAction({ ...ready, sending: true, canTake: false })).toBe('ignore')
    // Once the send settles the guard is released and a fresh click may send again.
    expect(pinnedCommandAction({ ...ready, sending: false, canTake: true })).toBe('send')
  })

  it('drops every pinned trigger while an edit or the composer is already submitting', () => {
    expect(pinnedCommandAction({ ...ready, submitting: true })).toBe('ignore')
    expect(pinnedCommandAction({ ...ready, resolving: true })).toBe('ignore')
    expect(pinnedCommandAction({ ...ready, submitting: true, takesArguments: true, canTake: false })).toBe('ignore')
    expect(pinnedCommandAction({ ...ready, resolving: true, takesArguments: true, canTake: false })).toBe('ignore')
  })

  it('keeps opening argument commands in the input while editing a historical message', () => {
    expect(pinnedCommandAction({ ...ready, editing: true })).toBe('input')
    expect(pinnedCommandAction({ ...ready, editing: true, takesArguments: true })).toBe('input')
    expect(pinnedCommandAction({ ...ready, editing: true, canTake: false })).toBe('input')
  })

  it('marks the conversation as sending a pinned command until that send settles', () => {
    const other = '22222222-2222-4222-8222-222222222222'
    expect(pinnedCommandSending(conversation.id)).toBe(false)
    const release = beginPinnedCommandSend(conversation.id)
    expect(pinnedCommandSending(conversation.id)).toBe(true)
    expect(pinnedCommandSending(other)).toBe(false)

    // A second overlapping send keeps the buttons waiting until both have settled.
    const second = beginPinnedCommandSend(conversation.id)
    release()
    expect(pinnedCommandSending(conversation.id)).toBe(true)
    release()
    second()
    expect(pinnedCommandSending(conversation.id)).toBe(false)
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

it('sends an agent command picked from the menu without expanding a same-name user command', () => {
  const menu = readFileSync(new URL('./ChatCommandMenu.tsx', import.meta.url), 'utf8')
  const composer = readFileSync(new URL('./ChatComposer.tsx', import.meta.url), 'utf8')
  // The menu tells sendCommand whether the picked entry was the agent's command; the composer
  // carries that flag into the expansion decision instead of expanding the user's macro.
  expect(menu).toContain('const selected = commandPick(entry, complete, completeOnly)')
  expect(menu).toContain('sendCommand(selected.text, selected.fromAgentMenu)')
  expect(menu).toContain('commandExpansion(value, entries, fromAgentMenu)')
  expect(composer).toContain('sendCommand: (command, fromAgentMenu) => void send(false, command, false, fromAgentMenu)')
  expect(composer).toContain('commandExpansionLayout(message, commandEntries, fromAgentMenu)')
})

it('expands a user command over mention labels rather than the written message', () => {
  const composer = readFileSync(new URL('./ChatComposer.tsx', import.meta.url), 'utf8')
  const draft = readFileSync(new URL('./ConversationDraft.tsx', import.meta.url), 'utf8')
  // The expansion's references are mapped back to the input's mention labels before it is set, so
  // the next send writes each referenced path once. Both send and send-to-new-conversation do it,
  // and the historical-message editor shares the same send through ComposerBody.
  expect(composer.match(/expandedMentionedText\(expansion\.text, writtenMessage, expansion, value\)/g)).toHaveLength(2)
  expect(composer.match(/commandExpansionLayout\(/g)).toHaveLength(2)
  expect(composer).toContain('commandExpansionLayout(written, commandEntries)')
  expect(composer).not.toContain('commandMenu.expand(')
  expect(composer).not.toContain('setText(expanded)')
  expect(composer).toContain('return <ComposerBody {...props} editing={editing} input={{')
  // A new-conversation draft expands through the same mapping helper, held pastes included.
  expect(draft).toContain('expandDraftInput(writtenMessage, commandEntries, value)')
  expect(draft).toContain('expandedMentionedText(expansion.text, written, expansion, shown)')
  expect(draft).not.toContain('expandedPastes')
  expect(draft).not.toContain('setText(expanded)')
})
