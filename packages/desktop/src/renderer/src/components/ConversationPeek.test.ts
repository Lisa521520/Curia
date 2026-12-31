// Modified for Curia; see MODIFICATIONS.md.
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { generate, parse, walk } from 'css-tree'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { Conversation, createRpcClient, type ProjectBranches, type RpcConnection } from '@antumi/protocol'
import { useCore } from '../core-store'
import { t } from '../i18n'
import { ConversationPeek, PeekBranchRow, shouldReservePeekBranchRow } from './ConversationPeek'

vi.hoisted(() => {
  vi.stubGlobal('window', { antumi: undefined, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel' })
})

// Read the live store instead of Zustand's fixed SSR hydration snapshot.
vi.mock('zustand', async (importOriginal) => {
  const zustand = await importOriginal<typeof import('zustand')>()
  return { ...zustand, create: <T>() => (initializer: StateCreator<T>) => {
    const store = zustand.create(initializer)
    return Object.assign((selector: (state: T) => unknown) => selector(store.getState()), store)
  } }
})

const conversation = (patch: Partial<Conversation> = {}): Conversation => Conversation.parse({
  id: '11111111-1111-4111-8111-111111111111', title: '对话', titleLocked: false, agent: 'claude',
  workspacePath: '/w', projectPaths: ['/w'], managedWorkspace: false, sessionId: null, createdAt: 1, updatedAt: 1, ...patch
})
const row = { x: 0, y: 0, left: 0, top: 0, right: 160, bottom: 40, width: 160, height: 40, toJSON: () => ({}) } as unknown as DOMRect
const connected = (): RpcConnection => ({ ...createRpcClient(() => {}), features: [], close() {}, closed: new Promise<void>(() => {}) })
const branches = (patch: Partial<ProjectBranches> = {}): ProjectBranches => ({ path: '/w', git: true, branch: 'main', changes: 0, refs: ['main'], elsewhere: {}, sharedWith: [], ...patch })
const renderRow = (branch: ProjectBranches | null | undefined, pending: boolean) => renderToStaticMarkup(createElement(PeekBranchRow, { branch, pending }))
const renderPeek = (value: Conversation) => renderToStaticMarkup(createElement(ConversationPeek, { conversation: value, row }))

beforeEach(() => {
  useCore.setState({ ...useCore.getInitialState(), rpc: null }, true)
})

describe('shouldReservePeekBranchRow', () => {
  it('holds a row only while a connected read has not answered yet', () => {
    expect(shouldReservePeekBranchRow(undefined, true)).toBe(true)
    expect(shouldReservePeekBranchRow(undefined, false)).toBe(false)
    expect(shouldReservePeekBranchRow(branches(), true)).toBe(false)
    expect(shouldReservePeekBranchRow(branches({ git: false }), true)).toBe(false)
    expect(shouldReservePeekBranchRow(null, true)).toBe(false)
  })
})

describe('the peek branch row', () => {
  it('holds one line with a quiet bar while the read is in flight', () => {
    const html = renderRow(undefined, true)
    expect(html).toContain(`<dt aria-hidden="true">${t('ConversationPeek.branch')}</dt>`)
    expect(html).toContain('class="conversation-peek-branch-placeholder"')
    expect(html).toContain('min-height:1.5em')
    expect(html).toContain('<span class="chat-skeleton-row" style="width:56%;height:12px"></span>')
    // The fill and pulse come from the shared skeleton class, never inline colours.
    expect(html).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i)
  })

  it('shows the branch and its uncommitted changes once known', () => {
    const html = renderRow(branches({ branch: 'feature/long-name', changes: 2 }), false)
    expect(html).toContain(`<dt>${t('ConversationPeek.branch')}</dt>`)
    expect(html).toContain('<span class="conversation-peek-path" dir="ltr">feature/long-name</span>')
    expect(html).toContain(t('ConversationPeek.changes', { count: 2 }))
    expect(html).not.toContain('conversation-peek-branch-placeholder')
    expect(html).not.toContain('chat-skeleton-row')
  })

  it('names a detached head rather than dropping the row', () => {
    const html = renderRow(branches({ branch: null }), false)
    expect(html).toContain(t('ConversationPeek.detached'))
    expect(html).not.toContain('conversation-peek-branch-placeholder')
  })

  it('takes no row for a folder outside git or a read that never found a branch', () => {
    expect(renderRow(branches({ git: false }), false)).toBe('')
    expect(renderRow(null, false)).toBe('')
    expect(renderRow(undefined, false)).toBe('')
  })
})

describe('the preview while the branch read is in flight', () => {
  it('opens with the branch row already held, so the rows after it start where they will stay', () => {
    useCore.setState({ rpc: connected() })
    const html = renderPeek(conversation())
    expect(html).toContain('class="conversation-peek"')
    expect(html).toContain(`<dt aria-hidden="true">${t('ConversationPeek.branch')}</dt>`)
    expect(html).toContain('conversation-peek-branch-placeholder')
    expect(html).toContain(`<dt>${t('ConversationPeek.time')}</dt>`)
    expect(html).not.toContain('conversation-peek-path" dir="ltr">main')
  })

  it('holds no row for a conversation without a project or without a connection', () => {
    useCore.setState({ rpc: connected() })
    expect(renderPeek(conversation({ projectPaths: [] }))).not.toContain('conversation-peek-branch-placeholder')
    useCore.setState({ rpc: null })
    expect(renderPeek(conversation())).not.toContain('conversation-peek-branch-placeholder')
  })
})

describe('the held row and the real row share one line height', () => {
  it('mirrors the panel\'s 1.5 line-height with the placeholder\'s 1.5em minimum', () => {
    const css = parse(readFileSync(new URL('../styles.css', import.meta.url), 'utf8'))
    let lineHeight: string | null = null
    walk(css, {
      visit: 'Rule',
      enter(node) {
        if (node.prelude.type !== 'SelectorList') return
        if (!node.prelude.children.toArray().some((item) => generate(item) === '.conversation-peek')) return
        for (const child of node.block.children) {
          if (child.type === 'Declaration' && child.property === 'line-height') lineHeight = generate(child.value)
        }
      }
    })
    expect(lineHeight).toBe('1.5')
    expect(renderRow(undefined, true)).toContain('min-height:1.5em')
  })
})
