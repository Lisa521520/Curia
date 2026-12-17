import { type Conversation, type Discussion, type Task } from '@antumi/protocol'
import { getLocale, t } from './i18n'
import { conversationState, delegationNeedsInput } from './conversation-state'
import { primaryProjectName, projectLocation } from './components/ProjectPicker'
import { projectColorKey } from './project-colors'
import { projectCaption, projectFolderName } from './project-names'
// What the sidebar's conversation list holds: conversations, group chats and started tasks side by
// side. Each keeps its own kind, so what is done to a row goes to the right one. A task's row is
// the task (its id, title and projects) with the chat it runs in, where its activity shows.
export type ListItem =
  | { kind: 'conversation'; id: string; conversation: Conversation }
  | { kind: 'discussion'; id: string; discussion: Discussion }
  | { kind: 'task'; id: string; task: Task; conversation: Conversation }

export function conversationItem(conversation: Conversation): ListItem {
  return { kind: 'conversation', id: conversation.id, conversation }
}

export function discussionItem(discussion: Discussion): ListItem {
  return { kind: 'discussion', id: discussion.id, discussion }
}

export function taskItem(task: Task, conversation: Conversation): ListItem {
  return { kind: 'task', id: task.id, task, conversation }
}

// A task's chat is never put away by itself: the task is, once accepted or cancelled, and its row
// is then reachable from global search or the task board.
export function taskArchived(task: Pick<Task, 'status'>): boolean {
  return task.status === 'done' || task.status === 'abandoned'
}

function fields(item: ListItem): Pick<Conversation, 'projectPaths' | 'updatedAt'> & { pinnedAt: number | null; archivedAt: number | null } {
  if (item.kind === 'task') {
    const { task, conversation } = item
    // Recent means the task or its chat moved, whichever was later.
    return { projectPaths: task.repos.map((repo) => repo.path), updatedAt: Math.max(task.updatedAt, conversation.updatedAt), pinnedAt: conversation.pinnedAt ?? null, archivedAt: taskArchived(task) ? task.updatedAt : null }
  }
  const value = item.kind === 'conversation' ? item.conversation : item.discussion
  return { projectPaths: value.projectPaths, updatedAt: value.updatedAt, pinnedAt: value.pinnedAt ?? null, archivedAt: value.archivedAt ?? null }
}

export const itemArchived = (item: ListItem) => fields(item).archivedAt !== null

// A group chat is going while a round is out or a member is at it; a conversation or a task, while
// its agent runs.
export function itemRunning(item: ListItem): boolean {
  if (item.kind !== 'discussion') return Boolean(item.conversation.sessionId)
  const { state, members } = item.discussion
  return state === 'running' || state === 'pausing' || members.some((member) => member.status !== 'idle')
}

export type GroupActivity = { awaiting: number; failed: number; unseen: number; running: number }

// Unread replies stay visible even if the same conversation has started another turn.
export function groupActivity(items: readonly ListItem[], unseen: Readonly<Record<string, true>>): GroupActivity {
  const counts: GroupActivity = { awaiting: 0, failed: 0, unseen: 0, running: 0 }
  for (const item of items) {
    if (itemArchived(item)) continue
    if (item.kind === 'discussion') {
      if (item.discussion.members.some((member) => member.status === 'awaiting')) counts.awaiting++
      else if (itemRunning(item)) counts.running++
      continue
    }
    const conversation = item.conversation
    const state = conversationState(conversation)
    const awaiting = conversation.sessionId !== null && (conversation.chat?.turn === 'awaiting' || conversation.chat?.turn === 'idle' && conversation.chat.request?.async)
      || delegationNeedsInput(conversation)
    if (awaiting) counts.awaiting++
    else if (state.failed) counts.failed++
    else if (state.running) counts.running++
    if (unseen[conversation.id]) counts.unseen++
  }
  return counts
}

export function groupOf(item: ListItem): { label: string; rank: number } {
  const { projectPaths } = fields(item)
  const [primary] = projectPaths
  const label = primary && projectCaption(primary) === null ? projectFolderName(projectLocation(primary)) : primaryProjectName(projectPaths)
  return { label, rank: primary ? 0 : 1 }
}

export type ItemGroup = { key: string; label: string; rank: number; items: ListItem[]; project?: string }

// Keep pins on top and each group in order of most recent activity.
export function arrangeItems(items: readonly ListItem[]): ItemGroup[] {
  const sorted = [...items].sort((a, b) => fields(b).updatedAt - fields(a).updatedAt)
  const pinned = sorted.filter((item) => fields(item).pinnedAt != null)
  const rest = sorted.filter((item) => fields(item).pinnedAt == null)
  const top: ItemGroup[] = pinned.length > 0 ? [{ key: 'pinned', label: t('ConversationList.pinned'), rank: -1, items: pinned }] : []
  const groups = new Map<string, ItemGroup>()
  const names = new Map<string, number>()
  for (const item of rest) {
    const { label, rank } = groupOf(item)
    const project = fields(item).projectPaths[0]
    const key = project ? `path:${projectColorKey(project)}` : `group:${label}`
    const group = groups.get(key) ?? { key, label, rank, items: [], ...(project ? { project } : {}) }
    if (!groups.has(key)) names.set(label, (names.get(label) ?? 0) + 1)
    group.items.push(item)
    groups.set(key, group)
  }
  // A folder name or an alias can stand for several projects. Keep their actions and headings distinct.
  for (const group of groups.values()) {
    if (!group.project || !group.label || names.get(group.label) === 1) continue
    const location = group.label === projectFolderName(group.project) || projectCaption(group.project) === null ? projectLocation(group.project) : group.project
    group.label = `${group.label} · ${location}`
  }
  return [...top, ...[...groups.values()].sort((a, b) => a.rank - b.rank || a.label.localeCompare(b.label, getLocale()))]
}

// A group shows its first few rows, and a few more each time it is asked; the open one stays in
// sight wherever it falls.
export const GROUP_LIMIT = 6
export function shownRows<T extends { id: string }>(items: T[], selected: string | null, limit = GROUP_LIMIT): T[] {
  return items.filter((item, index) => index < limit || item.id === selected)
}
