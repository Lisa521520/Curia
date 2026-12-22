import { createContext, useContext } from 'react'
import { useSyncExternalStore } from 'react'
import { useCore } from '../core-store'
import { t } from '../i18n'
import { setPreference, usePreferences } from '../preferences'
import { ConversationListIcon } from './icons'

// True while the conversation drawer slides between the expanded list and the icon rail. The list
// keeps its expanded fields mounted for the slide (see Sidebar.tsx), so names and actions leave
// under the moving edge instead of being unmounted on the click.
export const SidebarCollapseContext = createContext(false)
export function useSidebarCollapsing(): boolean {
  return useContext(SidebarCollapseContext)
}

export function useConversationsOpen(): boolean {
  return useCore((s) => (s.section === 'conversations' || s.section === 'discussions')
    && !s.settingsOpen && !s.worktreesOpen)
}

// The conversation list is put away automatically while the inspector needs its room. This is
// session-only: it must not become the user's saved "hide list" preference, and it comes back by
// itself when the inspector closes or the app is restarted.
const autoHiddenReasons = new Set<string>()
const autoHiddenListeners = new Set<() => void>()
export function setAutoHiddenConversationList(reason: string, hidden: boolean): void {
  const was = autoHiddenReasons.size > 0
  if (hidden) autoHiddenReasons.add(reason)
  else autoHiddenReasons.delete(reason)
  if (was === (autoHiddenReasons.size > 0)) return
  for (const listener of autoHiddenListeners) listener()
}
export function clearAutoHiddenConversationList(): void {
  if (autoHiddenReasons.size === 0) return
  autoHiddenReasons.clear()
  for (const listener of autoHiddenListeners) listener()
}
function subscribeAutoHidden(listener: () => void): () => void {
  autoHiddenListeners.add(listener)
  return () => { autoHiddenListeners.delete(listener) }
}
function useAutoHiddenConversationList(): boolean {
  return useSyncExternalStore(subscribeAutoHidden, () => autoHiddenReasons.size > 0, () => false)
}

// Task detail and chat share the same conversation list as ordinary chat. The board and other
// dedicated pages still have the full canvas, and the user's hide preference stays independent.
export function taskUsesConversationList(state: Pick<ReturnType<typeof useCore.getState>, 'section' | 'selectedId' | 'settingsOpen' | 'worktreesOpen'>): boolean {
  return state.section === 'tasks' && state.selectedId !== null &&
    !state.settingsOpen && !state.worktreesOpen
}

export function useConversationListAvailable(): boolean {
  const open = useConversationsOpen()
  const taskOpen = useCore(taskUsesConversationList)
  return open || taskOpen
}

export function useConversationListHidden(): boolean {
  const hidden = usePreferences((s) => s.sidebarHidden)
  const auto = useAutoHiddenConversationList()
  const available = useConversationListAvailable()
  return hidden || auto || !available
}

export function ConversationListToggle({ shown }: { shown: boolean }) {
  const label = t(shown ? 'Sidebar.hideConversations' : 'Sidebar.showConversations')
  return (
    <button type="button" id="sidebar-conversation-list-toggle" className="icon-button sidebar-tool sidebar-list-toggle"
      aria-label={label} title={label} aria-expanded={shown} aria-controls="sidebar-conversation-panel"
      onClick={() => {
        setPreference('sidebarHidden', shown)
        clearAutoHiddenConversationList()
        requestAnimationFrame(() => document.getElementById('sidebar-conversation-list-toggle')?.focus())
      }}>
      <ConversationListIcon shown={shown} />
    </button>
  )
}
