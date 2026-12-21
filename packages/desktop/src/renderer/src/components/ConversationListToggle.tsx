import { createContext, useContext } from 'react'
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
  const available = useConversationListAvailable()
  return hidden || !available
}

export function ConversationListToggle({ shown }: { shown: boolean }) {
  const label = t(shown ? 'Sidebar.hideConversations' : 'Sidebar.showConversations')
  return (
    <button type="button" id="sidebar-conversation-list-toggle" className="icon-button sidebar-tool sidebar-list-toggle"
      aria-label={label} title={label} aria-expanded={shown} aria-controls="sidebar-conversation-panel"
      onClick={() => {
        setPreference('sidebarHidden', shown)
        requestAnimationFrame(() => document.getElementById('sidebar-conversation-list-toggle')?.focus())
      }}>
      <ConversationListIcon shown={shown} />
    </button>
  )
}
