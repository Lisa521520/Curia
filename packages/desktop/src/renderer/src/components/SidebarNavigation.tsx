import { useCore } from '../core-store'
import { attentionSummaryMode } from '../attention-summaries'
import { taskArchived } from '../conversation-list-items'
import { t } from '../i18n'
import { setPreference, usePreferences } from '../preferences'
import { isListedConversation } from '../search-palette'
import { ChatIcon, ConversationListIcon } from './icons'
import { CountBadge } from './CountBadge'
import { SidebarTasks } from './SidebarTasks'
import { SquadsEntry } from './Squads'
import './sidebar-navigation.css'

export function openSidebarConversations(): void {
  setPreference('sidebarHidden', false)
  // Return without clearing the selected chat, draft or split panes.
  useCore.setState((s) => ({
    section: s.section === 'discussions' ? 'discussions' : 'conversations',
    settingsOpen: false, overviewOpen: false, inboxOpen: false, worktreesOpen: false, routinesOpen: false
  }))
}

export function useConversationsOpen(): boolean {
  return useCore((s) => (s.section === 'conversations' || s.section === 'discussions')
    && !s.settingsOpen && !s.overviewOpen && !s.inboxOpen && !s.worktreesOpen && !s.routinesOpen)
}

// Task detail and chat share the same conversation list as ordinary chat. The board and other
// dedicated pages still have the full canvas, and the user's hide preference stays independent.
export function taskUsesConversationList(state: Pick<ReturnType<typeof useCore.getState>, 'section' | 'selectedId' | 'settingsOpen' | 'overviewOpen' | 'inboxOpen' | 'worktreesOpen' | 'routinesOpen'>): boolean {
  return state.section === 'tasks' && state.selectedId !== null &&
    !state.settingsOpen && !state.overviewOpen && !state.inboxOpen && !state.worktreesOpen && !state.routinesOpen
}

export function useConversationListHidden(): boolean {
  const collapsed = usePreferences((s) => s.sidebarMenuCollapsed)
  const hidden = usePreferences((s) => s.sidebarHidden)
  const open = useConversationsOpen()
  const taskOpen = useCore(taskUsesConversationList)
  return collapsed && (hidden || (!open && !taskOpen))
}

function showConversationList(): void {
  if (taskUsesConversationList(useCore.getState())) setPreference('sidebarHidden', false)
  else openSidebarConversations()
}

export function SidebarNavigation() {
  const open = useConversationsOpen()
  const hidden = useConversationListHidden()
  const unread = useCore(({ unseen, conversations, tasks, rpc }) => {
    const tasksListed = rpc && attentionSummaryMode(rpc) === 'complete'
    return Object.keys(unseen).filter((id) => {
      const conversation = conversations[id]
      if (!conversation || conversation.archivedAt != null) return false
      if (isListedConversation(conversation)) return true
      const task = tasksListed && conversation.taskId ? tasks[conversation.taskId] : undefined
      return task?.conversationId === id && !taskArchived(task)
    }).length
  })
  const conversationLabel = unread > 0 ? t('sidebar.conversationsUnread', { count: unread }) : t('sidebar.conversations')
  const listLabel = t(hidden ? 'Sidebar.showConversations' : 'Sidebar.hideConversations')
  return <nav id="sidebar-navigation" className="sidebar-navigation" aria-label={t('Sidebar.mainMenu')}>
    <div className="sidebar-navigation-items">
      <SquadsEntry />
      <SidebarTasks />
      <button type="button" className="inbox-entry" aria-current={open} aria-label={conversationLabel} title={conversationLabel} onClick={openSidebarConversations}>
        <ChatIcon /><span className="sidebar-navigation-label">{t('sidebar.conversations')}</span>
        <CountBadge count={unread} data-fresh aria-hidden="true" />
      </button>
    </div>
    <div className="sidebar-navigation-footer">
      <button type="button" className="inbox-entry" aria-label={listLabel} aria-expanded={!hidden} aria-controls="sidebar-conversation-panel" data-tooltip={listLabel} data-tooltip-side="right" onClick={() => hidden ? showConversationList() : setPreference('sidebarHidden', true)}>
        <ConversationListIcon shown={!hidden} /><span className="sidebar-navigation-label">{listLabel}</span>
      </button>
    </div>
  </nav>
}
