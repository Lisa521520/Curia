// Keys belong to the chat find of the view that holds them: the sidebar, another split pane,
// a dialog, a menu or another overlay keeps its own Escape and find shortcuts.

// Regions whose keys stay with them even when they sit inside the chat view.
export const FIND_SHORTCUT_HOLDERS = '.sidebar, .side-panel, .utility-panel-dock, .xterm, .title-editor, dialog, [role="dialog"], [role="menu"]'

// A chat view root: a split has one per pane, and a group chat is a view of its own.
export const CHAT_VIEW = '.conversation-view, .discussion-view'

// The composer's popup menus dismiss themselves on Escape without registering a keyboard overlay.
export const COMPOSER_MENUS = '.chat-command-menu, .chat-mention-menu'

// Visible dialogs and menus own the keys even when they are native and never registered.
export const KEY_LAYERS = 'dialog[open], [role="dialog"], [role="menu"]'

export type FindShortcutElement = {
  closest(selector: string): unknown | null
  getClientRects(): { readonly length: number }
}

export type FindShortcutScope = Pick<FindShortcutElement, 'closest' | 'getClientRects'>

export type FindShortcutTarget =
  | { readonly body: true }
  | { readonly body: false; readonly element: FindShortcutElement }

export type FindShortcutLayers = {
  readonly overlayOpen: boolean
  readonly menuOpen: boolean
}

export type VisibleLayer = { getClientRects(): { readonly length: number } }

export function ownsFindShortcut(target: FindShortcutTarget | null, scope: FindShortcutScope | null, layers: FindShortcutLayers): boolean {
  if (!scope?.getClientRects().length || !target || layers.overlayOpen || layers.menuOpen) return false
  if (target.body) return true
  if (target.element.closest(FIND_SHORTCUT_HOLDERS)) return false
  const view = scope.closest(CHAT_VIEW)
  return view !== null && target.element.closest(CHAT_VIEW) === view
}

// A layer still in the DOM inside a hidden pane has no rects and is not open.
export function hasVisible(elements: ArrayLike<VisibleLayer>): boolean {
  for (let index = 0; index < elements.length; index++) {
    const element = elements[index]
    if (element && element.getClientRects().length > 0) return true
  }
  return false
}

export function findShortcutLayers(registeredOverlay: boolean, layers: ArrayLike<VisibleLayer>, menus: ArrayLike<VisibleLayer>): FindShortcutLayers {
  return {
    overlayOpen: registeredOverlay || hasVisible(layers),
    menuOpen: hasVisible(menus)
  }
}
