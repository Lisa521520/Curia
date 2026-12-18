// Modified for Curia; see MODIFICATIONS.md.
import { useCore } from '../core-store'
import { attentionSummaryMode } from '../attention-summaries'
import { taskArchived } from '../conversation-list-items'
import { t } from '../i18n'
import { isListedConversation } from '../search-palette'
import { ChatIcon } from './icons'
import { CountBadge } from './CountBadge'
import { SidebarTasks } from './SidebarTasks'
import { SquadsEntry } from './Squads'
import { SettingsButton } from './StatusBar'
import { useConversationsOpen } from './ConversationListToggle'
export { useConversationsOpen, taskUsesConversationList, useConversationListAvailable, useConversationListHidden } from './ConversationListToggle'
import './sidebar-navigation.css'
import './primary-controls.css'

export function openSidebarConversations(): void {
  // Return without clearing the selected chat, draft or split panes, or the list's collapsed choice.
  // The list hides on its own on pages that have no room for it; the preference is the user's.
  useCore.setState((s) => ({
    section: s.section === 'discussions' ? 'discussions' : 'conversations',
    settingsOpen: false, worktreesOpen: false
  }))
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
      <button type="button" className="inbox-entry" aria-current={open} aria-label={conversationLabel} data-tooltip={conversationLabel} data-tooltip-side="right" onClick={openSidebarConversations}>
        <ChatIcon /><span className="sidebar-navigation-label">{t('sidebar.conversations')}</span>
        <CountBadge count={unread} data-fresh aria-hidden="true" />
      </button>
    </div>
    <div className="sidebar-navigation-footer">
      <SettingsButton />
    </div>
  </nav>
}
