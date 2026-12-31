import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import type { ChatItem, Conversation } from '@antumi/protocol'
import { AgentRequests } from './AgentRequests'
import { PendingRequests } from './ChatDock'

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
  vi.stubGlobal('window', { antumi: undefined, matchMedia, localStorage, addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('localStorage', localStorage)
  vi.stubGlobal('matchMedia', matchMedia)
  vi.stubGlobal('navigator', { userAgent: 'Windows', platform: 'Win32', languages: ['en-US'] })
})

// Read the live store instead of Zustand's fixed SSR hydration snapshot.
vi.mock('zustand', async (importOriginal) => {
  const zustand = await importOriginal<typeof import('zustand')>()
  const make = <T,>(initializer: StateCreator<T>) => {
    const store = zustand.create(initializer)
    return Object.assign((selector?: (state: T) => unknown) => (selector ? selector(store.getState()) : store.getState()), store)
  }
  return { ...zustand, create: <T,>(initializer?: StateCreator<T>) => (initializer ? make(initializer) : make) }
})
vi.mock('../chat-watch', () => ({ useWatchedChat: () => [] }))
vi.mock('../appearance', () => ({ isDarkTheme: () => false, onThemeChange: () => () => {} }))

const conversation: Conversation = {
  id: '00000001-0000-4000-8000-000000000001', title: 'Review', titleLocked: false, agent: 'claude',
  workspacePath: '/w', projectPaths: [], managedWorkspace: false, sessionId: null, createdAt: 1, updatedAt: 2
}
const approval = (requestId: string, title: string): Extract<ChatItem, { kind: 'approval' }> => ({
  id: `a:${requestId}`, stageId: 'stage', revision: 1, at: 0, kind: 'approval', requestId, tool: 'commandExecution',
  title, detail: null, toolItemId: null, decisions: ['allow', 'deny'], resolution: null
})

const tabTags = (html: string) => html.match(/<button[^>]*role="tab"[^>]*>/g) ?? []

function expectOneTabStop(html: string, count: number) {
  const tabs = tabTags(html)
  expect(tabs).toHaveLength(count)
  const selected = tabs.filter((tab) => tab.includes('aria-selected="true"'))
  expect(selected).toHaveLength(1)
  expect(selected[0]).toContain('tabindex="0"')
  for (const tab of tabs.filter((tab) => tab !== selected[0])) {
    expect(tab).toContain('aria-selected="false"')
    expect(tab).toContain('tabindex="-1"')
  }
}

describe('request tabs keep only the shown request in the Tab order', () => {
  it('marks the first pending request as the pending requests tab stop', () => {
    const html = renderToStaticMarkup(createElement(PendingRequests, {
      conversation,
      pending: [approval('first', 'rg alpha'), approval('second', 'rg beta')],
      tools: new Map(),
      modes: []
    }))
    expectOneTabStop(html, 2)
  })

  it('marks the first waiting agent as the agent requests tab stop', () => {
    const html = renderToStaticMarkup(createElement(AgentRequests, {
      waiting: [
        { id: 'a', name: 'Alpha', agent: 'claude', conversationId: conversation.id, open() {} },
        { id: 'b', name: 'Beta', agent: 'codex', conversationId: conversation.id, open() {} }
      ],
      label: 'Waiting agents'
    }))
    expectOneTabStop(html, 2)
  })
})
