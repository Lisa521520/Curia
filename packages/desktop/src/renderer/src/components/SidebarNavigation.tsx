import { useCore } from '../core-store'
import { attentionSummaryMode } from '../attention-summaries'
import { taskArchived } from '../conversation-list-items'
import { t } from '../i18n'
import { usePreferences } from '../preferences'
import { isListedConversation } from '../search-palette'
import { ChatIcon } from './icons'
import { CountBadge } from './CountBadge'
import { SidebarTasks } from './SidebarTasks'
import { SquadsEntry } from './Squads'
import { SettingsButton, HelpButton } from './StatusBar'
import './sidebar-navigation.css'

export function openSidebarConversations(): void {
  // Return without clearing the selected chat, draft or split panes.
  useCore.setState((s) => ({
    section: s.section === 'discussions' ? 'discussions' : 'conversations',
    settingsOpen: false, worktreesOpen: false
  }))
}

export function useConversationsOpen(): boolean {
  return useCore((s) => (s.section === 'conversations' || s.section === 'discussions')
    && !s.settingsOpen && !s.worktreesOpen)
}

// Task detail and chat share the same conversation list as ordinary chat. The board and other
// dedicated pages still have the full canvas.
export function taskUsesConversationList(state: Pick<ReturnType<typeof useCore.getState>, 'section' | 'selectedId' | 'settingsOpen' | 'worktreesOpen'>): boolean {
  return state.section === 'tasks' && state.selectedId !== null &&
    !state.settingsOpen && !state.worktreesOpen
}

// With the menu collapsed to icons, the list stands beside them only where it is used; elsewhere
// the icons have the column to themselves.
export function useConversationListHidden(): boolean {
  const collapsed = usePreferences((s) => s.sidebarMenuCollapsed)
  const open = useConversationsOpen()
  const taskOpen = useCore(taskUsesConversationList)
  return collapsed && !open && !taskOpen
}

export function SidebarNavigation() {
  const open = useConversationsOpen()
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
      <SettingsButton />
      <HelpButton />
    </div>
  </nav>
}
