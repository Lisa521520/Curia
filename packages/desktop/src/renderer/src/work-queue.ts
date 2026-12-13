import { maskedCredentialTitle, type Conversation, type Discussion, type Task, type TodoGroup } from '@antumi/protocol'
import { targetKey, type ActionableItem } from './attention'
import { isListedConversation } from './search-palette'
import { conversationState, delegationNeedsInput } from './conversation-state'
import { t } from './i18n'

export const WORK_FILTERS = ['attention', 'running', 'unread', 'draft', 'todo', 'pending'] as const
export type WorkFilter = typeof WORK_FILTERS[number]

type QueueData = {
  attention: readonly ActionableItem[]
  tasks: Readonly<Record<string, Task>>
  conversations: Readonly<Record<string, Conversation>>
  discussions: Readonly<Record<string, Discussion>>
  unseen: Readonly<Record<string, true>>
  hasDraft: (id: string) => boolean
  todos: Readonly<Record<string, readonly TodoGroup[]>>
}
export type WorkRow = {
  key: string
  target: ActionableItem['target'] | { kind: 'discussion'; id: string }
  title: string
  projects: readonly string[]
  at: number
  tags: WorkFilter[]
  attention?: ActionableItem
  reason?: 'awaiting' | 'failure'
  blockers?: { id: string; title: string }[]
  todo?: { group: string; text: string; owner: 'user' | 'agent' }
}

const safe = (text: string) => maskedCredentialTitle(text).replace(/\s+/g, ' ').trim() || t('Common.nameMissing')

// The same chat can be unread and contain a draft. It occupies one row, searchable under either label.
// A waiting team member is individually actionable even when the parent task is also up for review.
export function workRows(data: QueueData): WorkRow[] {
  const { tasks, conversations, discussions, attention, unseen, hasDraft, todos } = data
  const rows = new Map<string, WorkRow>()
  for (const item of attention) {
    const { target, conversationId } = item
    const member = conversationId && conversations[conversationId]?.squadRunId
    const key = targetKey(target) + (member ? '/' + conversationId : '')
    rows.set(key, { key, target, attention: item, title: safe(item.title), projects: item.projectPaths, at: item.updatedAt, tags: ['attention'] })
  }
  function add(target: ActionableItem['target'], title: string, projects: string[], at: number, chat?: Conversation, task?: Task) {
    const key = targetKey(target)
    const existing = rows.get(key)
    const tags = existing?.tags ?? []
    let reason: WorkRow['reason']
    if (chat && !existing && (delegationNeedsInput(chat) || chat.preparing?.error)) {
      tags.push('attention')
      reason = delegationNeedsInput(chat) ? 'awaiting' : 'failure'
    }
    if (!tags.includes('attention') && (task?.status === 'running' || (chat && conversationState(chat).running))) tags.push('running')
    if (chat && unseen[chat.id]) tags.push('unread')
    if (task?.status === 'pending') tags.push('pending')
    if (chat && hasDraft(chat.id)) tags.push('draft')
    const groups = chat ? todos[chat.id] : undefined
    if (!tags.length && !groups?.length) return
    const row: WorkRow = existing ?? { key, target, title: safe(title), projects, at, tags, reason }
    if (task?.status === 'pending') {
      row.blockers = [...new Set(task.dependsOn)].flatMap((id) => {
        const dependency = tasks[id]
        return dependency && dependency.status !== 'done' ? [{ id, title: safe(dependency.title) }] : []
      })
    }
    if (tags.length) rows.set(key, row)
    for (const group of groups ?? []) {
      for (const item of group.items) {
        if (item.done) continue
        const todoKey = JSON.stringify([key, group.id, item.id])
        rows.set(todoKey, {
          key: todoKey, target, title: row.title, projects, at: group.updatedAt, tags: ['todo'],
          todo: { group: safe(group.title), text: safe(item.text), owner: item.owner }
        })
      }
    }
  }
  const owned = new Set<string>()
  for (const task of Object.values(tasks)) {
    if (task.conversationId) owned.add(task.conversationId)
    if (task.status === 'done' || task.status === 'abandoned') continue
    const chat = task.conversationId ? conversations[task.conversationId] : undefined
    add({ kind: 'task', id: task.id }, task.title, task.repos.map((repo) => repo.path), Math.max(task.updatedAt, chat?.updatedAt ?? 0), chat, task)
  }
  for (const chat of Object.values(conversations)) {
    if (owned.has(chat.id) || chat.archivedAt != null || !isListedConversation(chat)) continue
    add({ kind: 'conversation', id: chat.id }, chat.title, chat.projectPaths, chat.updatedAt, chat)
  }
  for (const group of Object.values(discussions)) {
    if (group.archivedAt != null || !(group.state === 'running' || group.state === 'pausing' || group.members.some((member) => member.status !== 'idle'))) continue
    const key = 'discussion:' + group.id
    rows.set(key, { key, target: { kind: 'discussion', id: group.id }, title: safe(group.title), projects: group.projectPaths, at: group.updatedAt, tags: ['running'] })
  }
  // Keep the host's approval / error / review order. Within the other groups prefer recent changes.
  return [...rows.values()].sort((a, b) => {
    const left = a.tags[0] === 'attention', right = b.tags[0] === 'attention'
    if (left || right) return Number(right) - Number(left)
    return b.at - a.at || a.key.localeCompare(b.key)
  })
}

export function workLabel(row: WorkRow): string {
  if (row.todo) return t(row.todo.owner === 'user' ? 'WorkQueue.userTodo' : 'WorkQueue.agentTodo')
  if (row.attention) return row.attention.reasons.map((reason) => t(`WorkQueue.${reason}`)).join(' · ')
  if (row.reason) return t(`WorkQueue.${row.reason}`)
  if (row.blockers?.length) return t('WorkQueue.blocked', { count: row.blockers.length })
  return t(`WorkQueue.${row.tags[0]!}`)
}

export function narrowWork(rows: readonly WorkRow[], query: string, project: string, name: (path: string) => string): WorkRow[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  return rows.filter((row) => {
    if (project && !row.projects.includes(project)) return false
    if (!words.length) return true
    const text = [row.title, row.todo?.group, row.todo?.text, workLabel(row), ...row.projects.map(name), ...row.blockers?.map((item) => item.title) ?? []].join(' ').toLowerCase()
    return words.every((word) => text.includes(word))
  })
}

// Keep the report a user-reviewed snapshot. No drafts, paths, request bodies or to-do contents.
export function workBrief(rows: readonly WorkRow[], date: string): string {
  const lines = new Map<string, string>()
  for (const row of rows) {
    const tags = row.tags.filter((tag) => tag !== 'draft')
    if (!tags.length) continue
    const key = row.todo ? JSON.stringify(['todo', row.target.kind, row.target.id]) : row.key
    const label = row.todo ? t('WorkQueue.todo') : workLabel({ ...row, tags })
    lines.set(key, '- **' + label + '** · ' + row.title.replace(/[\\`*_{}[\]<>|~]/g, '\\$&'))
  }
  return lines.size ? ['# ' + t('WorkQueue.reportTitle') + ' · ' + date, '', ...lines.values()].join('\n') : ''
}
