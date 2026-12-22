import { createContext, useContext, useEffect, useRef, type RefObject } from 'react'
import { useSyncExternalStore } from 'react'
import { useCore } from '../core-store'
import { t } from '../i18n'
import { setPreference, usePreferences } from '../preferences'
import { ConversationListIcon } from './icons'
import { MIN_CHAT_COLUMN_WIDTH, inspectorPanelLimits } from './side-panel-size'
import { COLLAPSED_NAVIGATION_WIDTH, clampSidebarWidth } from '../sidebar-width'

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

// An open conversation beside the browser at a normal window leaves no room for the inspector
// and a full chat at once. Put the conversation list away for the time the inspector is open
// (it returns when the inspector closes); where even that cannot make room, CSS floats the
// inspector over the chat instead of squeezing the composer. The task chat uses the same rule.
export function useInspectorConversationListRoom(shown: boolean, split: RefObject<HTMLElement | null>, minChatWidth = MIN_CHAT_COLUMN_WIDTH): void {
  const autoHiddenList = useRef(false)
  useEffect(() => {
    const restoreList = () => {
      if (!autoHiddenList.current) return
      autoHiddenList.current = false
      setAutoHiddenConversationList('inspector', false)
    }
    if (!shown) {
      restoreList()
      return
    }
    const element = split.current
    if (!element) return
    const check = () => {
      const separator = Number.parseFloat(getComputedStyle(element).getPropertyValue('--side-panel-separator-size')) || 0
      const width = element.getBoundingClientRect().width
      const panel = document.querySelector<HTMLElement>('#sidebar-conversation-panel')
      // Putting the list away leaves its icon rail, not nothing, in the workspace.
      const rail = panel ? Number.parseFloat(getComputedStyle(panel).getPropertyValue('--conversation-rail-width')) || 0 : 0
      if (autoHiddenList.current) {
        // Bring the list back once there is room for it and an inspector beside the chat (for
        // example after closing the browser dock); at the tight default width it stays away
        // until the inspector closes, so the inspector can keep the chat at its minimum instead.
        const prefs = usePreferences.getState()
        const drawer = clampSidebarWidth(prefs.conversationListWidth, window.innerWidth, COLLAPSED_NAVIGATION_WIDTH)
        const withList = width - Math.max(0, drawer - rail)
        if (!inspectorPanelLimits(withList, separator, minChatWidth).overlay) {
          autoHiddenList.current = false
          setAutoHiddenConversationList('inspector', false)
        }
        return
      }
      if (usePreferences.getState().sidebarHidden) return
      const current = inspectorPanelLimits(width, separator, minChatWidth)
      if (!current.overlay) return
      if (!panel || panel.offsetWidth <= 0) return
      const projected = inspectorPanelLimits(width + panel.offsetWidth - rail, separator, minChatWidth)
      if (projected.overlay) return
      autoHiddenList.current = true
      setAutoHiddenConversationList('inspector', true)
    }
    check()
    const observer = new ResizeObserver(check)
    observer.observe(element)
    return () => {
      observer.disconnect()
      restoreList()
    }
  }, [shown, split, minChatWidth])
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
