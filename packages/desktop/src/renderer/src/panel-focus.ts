// Closing a docked panel from its header removes the focused close button; put the keyboard back
// on the toolbar button that reopens it instead of dropping focus to the page body.
export function focusPanelToggle(kind: 'files' | 'git' | 'terminal' | 'ports' | 'browser'): void {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (window.document.activeElement !== window.document.body) return
    window.document.querySelector<HTMLElement>(`[data-panel-toggle="${kind}"]`)?.focus()
  }))
}
