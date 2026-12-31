// The application menu's shortcuts may be held off by the main window's renderer and by an open
// panel window's renderer, and by nothing else: a request popup or another page may not ask.
export interface MenuShortcutSenderOwner {
  owns(contents: unknown): unknown
}

export function menuShortcutSenderAllowed(sender: unknown, mainContents: unknown, panelWindows: MenuShortcutSenderOwner): boolean {
  if (sender === null || sender === undefined) return false
  if (mainContents !== null && mainContents !== undefined && sender === mainContents) return true
  return panelWindows.owns(sender) !== null
}
