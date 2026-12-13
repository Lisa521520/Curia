import { describe, expect, it } from 'vitest'
import { Task, type Conversation, type TodoGroup } from '@antumi/protocol'
import { actionableItems } from './attention'
import { narrowWork, workBrief, workRows } from './work-queue'
import { t } from './i18n'

const chat: Conversation = {
  id: 'c', title: 'Code review', titleLocked: false, agent: 'claude', workspacePath: '/work',
  projectPaths: ['/private/repo'], managedWorkspace: false, sessionId: 's', createdAt: 0, updatedAt: 1,
  taskId: null, chat: { turn: 'idle' }
}
const task = Task.parse({ id: 't', title: 'Release', details: '', status: 'pending', repos: [], dependsOn: [], agent: 'claude', createdAt: 0, updatedAt: 3 })
const base = { discussions: {}, todos: {}, tasks: {}, conversations: { c: chat }, attention: [], unseen: {}, hasDraft: () => false }
const todo: TodoGroup = {
  id: 'g', title: 'secret group', note: null, createdAt: 0, updatedAt: 5,
  items: [false, true, false].map((done, i) => ({ id: String(i), text: 'private follow-up ' + i, owner: 'user', done, createdAt: 0, doneAt: done ? 1 : null }))
}

describe('work queue', () => {
  it('merges the task, approval, unread and draft, keeping the host priority', () => {
    const data = { ...base, tasks: { t: { ...task, status: 'running' as const, conversationId: 'c', awaitingInput: true } },
      conversations: { c: { ...chat, taskId: 't' }, other: { ...chat, id: 'other', updatedAt: 99 } },
      unseen: { c: true as const }, hasDraft: () => true }
    const rows = workRows({ ...data, attention: actionableItems(data) })
    expect(rows.map(r => r.key)).toEqual(['task:t', 'conversation:other'])
    expect(rows[0]?.tags).toEqual(['attention', 'unread', 'draft'])
    expect(workBrief(rows, 'today')).not.toContain(t('WorkQueue.draft'))
  })

  it('hides archived and auxiliary chats, closed tasks and draft text from the report', () => {
    const rows = workRows({ ...base, hasDraft: () => true,
      tasks: { t: { ...task, status: 'done', conversationId: 'owned' } },
      conversations: { c: chat, archived: { ...chat, id: 'archived', archivedAt: 5 },
        delegate: { ...chat, id: 'delegate', parentConversationId: 'c' }, owned: { ...chat, id: 'owned', taskId: 't' } } })
    expect(rows.map(r => r.key)).toEqual(['conversation:c'])
    expect(workBrief(rows, 'today')).toBe('')
  })

  it('filters open items by words and full project identity but omits all to-do details and paths in the report', () => {
    const rows = workRows({ ...base, todos: { c: [todo] } })
    expect(rows.map(r => r.todo?.text)).toEqual(['private follow-up 0', 'private follow-up 2'])
    expect(narrowWork(rows, 'REPO 2', '/private/repo', () => 'repo')).toEqual([rows[1]])
    expect(narrowWork(rows, 'repo', '/else/repo', () => 'repo')).toEqual([])
    const report = workBrief(rows, 'today')
    expect(report.match(/Code review/g)).toHaveLength(1)
    expect(report).not.toMatch(/secret|private|follow-up|repo/)
  })

  it('lists each remaining dependency just once and omits completed dependencies', () => {
    const rows = workRows({ ...base, tasks: { t: { ...task, dependsOn: ['a', 'b', 'a'] },
      a: { ...task, id: 'a', title: 'Integrate' }, b: { ...task, id: 'b', status: 'done' } } })
    expect(rows.find(row => row.target.id === 't')?.blockers).toEqual([{ id: 'a', title: 'Integrate' }])
  })
})
