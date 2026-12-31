import { describe, expect, it } from 'vitest'
import { CHAT_VIEW, findShortcutLayers, hasVisible, ownsFindShortcut, type FindShortcutElement, type FindShortcutLayers, type FindShortcutTarget } from './chat-find-shortcut'

type Region = { tag?: string; classes?: readonly string[]; role?: string }

// A stand-in for an element's ancestor chain: closest() matches the simple selectors the helper uses.
function element(chain: readonly Region[], rects = 1): FindShortcutElement {
  const matches = (selector: string, region: Region) => selector.split(',').some((part) => {
    const simple = part.trim()
    if (simple.startsWith('.')) return region.classes?.includes(simple.slice(1)) ?? false
    const role = /^\[role="([^"]+)"\]$/.exec(simple)
    if (role) return region.role === role[1]
    return region.tag === simple
  })
  return {
    closest: (selector) => chain.find((region) => matches(selector, region)) ?? null,
    getClientRects: () => ({ length: rects }),
  }
}

const viewA: Region = { classes: ['conversation-view'] }
const viewB: Region = { classes: ['conversation-view'] }
const scope = element([{ classes: ['chat-view'] }, viewA])
const inView = (view: Region, ...inner: Region[]): FindShortcutTarget => ({ body: false, element: element([...inner, view]) })
const body: FindShortcutTarget = { body: true }
const clear: FindShortcutLayers = { overlayOpen: false, menuOpen: false }

describe('chat find shortcut ownership', () => {
  it('keeps keys with the sidebar input even while the find bar is open', () => {
    const sidebarInput = inView(viewA, { tag: 'input', classes: ['title-editor'] }, { classes: ['sidebar'] })
    expect(ownsFindShortcut(sidebarInput, scope, clear)).toBe(false)
    expect(ownsFindShortcut({ body: false, element: element([{ tag: 'input' }, { classes: ['sidebar'] }]) }, scope, clear)).toBe(false)
  })

  it('owns keys from the current chat composer and pane, and from the page body', () => {
    const composer = inView(viewA, { classes: ['cm-content'], role: 'textbox' }, { classes: ['chat-view'] })
    const paneHeader = inView(viewA, { classes: ['conversation-header'] }, { classes: ['toolbar'] })
    const findInput = inView(viewA, { tag: 'input', classes: ['chat-find-input'] }, { classes: ['chat-view'] })
    expect(ownsFindShortcut(composer, scope, clear)).toBe(true)
    expect(ownsFindShortcut(paneHeader, scope, clear)).toBe(true)
    expect(ownsFindShortcut(findInput, scope, clear)).toBe(true)
    expect(ownsFindShortcut(body, scope, clear)).toBe(true)
  })

  it('owns keys in a group chat view as well as in a conversation view', () => {
    const discussion: Region = { classes: ['discussion-view'] }
    const discussionScope = element([{ classes: ['chat-view', 'discussion-body'] }, discussion])
    const composer = { body: false as const, element: element([{ classes: ['cm-content'] }, { classes: ['chat-view'] }, discussion]) }
    expect(ownsFindShortcut(composer, discussionScope, clear)).toBe(true)
  })

  it('yields to a dialog, a role menu, an inline title editor and panels inside the view', () => {
    expect(ownsFindShortcut(inView(viewA, { tag: 'button' }, { tag: 'dialog' }), scope, clear)).toBe(false)
    expect(ownsFindShortcut(inView(viewA, { classes: ['menu'] }, { role: 'dialog' }), scope, clear)).toBe(false)
    expect(ownsFindShortcut(inView(viewA, { role: 'menuitem' }, { role: 'menu' }), scope, clear)).toBe(false)
    expect(ownsFindShortcut(inView(viewA, { tag: 'input', classes: ['title-editor'] }), scope, clear)).toBe(false)
    expect(ownsFindShortcut(inView(viewA, { classes: ['xterm'] }), scope, clear)).toBe(false)
    expect(ownsFindShortcut(inView(viewA, { classes: ['side-panel'] }), scope, clear)).toBe(false)
    expect(ownsFindShortcut(inView(viewA, { classes: ['utility-panel-dock'] }), scope, clear)).toBe(false)
  })

  it('does not take keys from another split pane or from chrome outside every chat view', () => {
    const otherComposer = inView(viewB, { classes: ['cm-content'] }, { classes: ['chat-view'] })
    expect(ownsFindShortcut(otherComposer, scope, clear)).toBe(false)
    expect(ownsFindShortcut({ body: false, element: element([{ classes: ['settings-inner'] }]) }, scope, clear)).toBe(false)
  })

  it('yields to a visible composer menu, and keeps the find bar open until that menu closes', () => {
    const composer = inView(viewA, { classes: ['cm-content'], role: 'textbox' }, { classes: ['chat-view'] })
    expect(ownsFindShortcut(composer, scope, { overlayOpen: false, menuOpen: true })).toBe(false)
    expect(ownsFindShortcut(body, scope, { overlayOpen: false, menuOpen: true })).toBe(false)
    expect(ownsFindShortcut(composer, scope, { overlayOpen: false, menuOpen: false })).toBe(true)
  })

  it('keeps keys until the top layer and composer menus are gone, whether registered or native', () => {
    const composer = inView(viewA, { classes: ['cm-content'], role: 'textbox' }, { classes: ['chat-view'] })
    const layer = (rects: number) => ({ getClientRects: () => ({ length: rects }) })
    expect(ownsFindShortcut(composer, scope, findShortcutLayers(false, [layer(0)], [layer(0)]))).toBe(true)
    expect(ownsFindShortcut(composer, scope, findShortcutLayers(false, [layer(1)], [layer(0)]))).toBe(false)
    expect(ownsFindShortcut(composer, scope, findShortcutLayers(false, [layer(0)], [layer(1)]))).toBe(false)
    expect(ownsFindShortcut(composer, scope, findShortcutLayers(true, [], []))).toBe(false)
  })

  it('yields to an overlay and does not act for a hidden view or a non-element target', () => {
    const composer = inView(viewA, { classes: ['cm-content'] }, { classes: ['chat-view'] })
    expect(ownsFindShortcut(composer, scope, { overlayOpen: true, menuOpen: false })).toBe(false)
    expect(ownsFindShortcut(composer, element([{ classes: ['chat-view'] }, viewA], 0), clear)).toBe(false)
    expect(ownsFindShortcut(null, scope, clear)).toBe(false)
    expect(ownsFindShortcut(composer, null, clear)).toBe(false)
  })

  it('recognises a visible layer among hidden ones', () => {
    const layer = (rects: number) => ({ getClientRects: () => ({ length: rects }) })
    expect(hasVisible([])).toBe(false)
    expect(hasVisible([layer(0), layer(0)])).toBe(false)
    expect(hasVisible([layer(0), layer(1)])).toBe(true)
  })

  it('checks the chat view root for both conversation and group chats', () => {
    expect(CHAT_VIEW).toContain('.conversation-view')
    expect(CHAT_VIEW).toContain('.discussion-view')
  })
})
