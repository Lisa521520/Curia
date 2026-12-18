// Modified for Curia; see MODIFICATIONS.md.
import { agentDescriptor, type AgentKind, type Conversation, type ConversationMessage, type Discussion, type DiscussionPost, type HistoryQuery, type HistoryRecord, type Task } from '@antumi/protocol'
import type { ToolOutcome } from './mcp-browser-tools'

export type HistoryReadTarget = HistoryRecord & { linkedConversationId: string | null }

type HistorySource = {
  conversations: {
    list(): Conversation[]
    get(id: string): Conversation
    messages(id: string): ConversationMessage[]
    search(query: string, includeTasks: boolean, range: { from: number; to: number }): { conversationId: string }[]
  }
  tasks: { list(): Task[]; get(id: string): Task }
  discussions: { list(): Discussion[]; get(id: string): Discussion; posts(id: string): DiscussionPost[] }
  noteRead(conversationId: string, records: { conversations?: string[]; tasks?: string[] }): void
}

const STATUS: Record<Task['status'], string> = { pending: '未执行', running: '执行中', review: '待验收', done: '已完成', abandoned: '已取消' }

function stamp(at: number): string {
  const date = new Date(at)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function agentName(agent: AgentKind | null): string {
  return agent ? agentDescriptor(agent).label : '未选 Agent'
}

function folder(paths: readonly string[]): string {
  const names = paths.map((each) => each.split(/[\\/]/).filter(Boolean).at(-1) ?? each)
  return names.length > 0 ? names.join('、') : '无项目'
}

// The head and the tail of what is too long, which is where a conversation says what it is about
// and where it ended up.
export function clipMiddle(text: string, max: number): string {
  if (text.length <= max) return text
  const notice = '\n\n……（中间省略）……\n\n'
  if (max <= notice.length + 1) return text.slice(0, max)
  const head = Math.ceil((max - notice.length) / 2)
  const tail = Math.floor((max - notice.length) / 2)
  return text.slice(0, head) + notice + text.slice(-tail)
}

type Entry = { kind: '会话' | '任务' | '群聊'; id: string; title: string; createdAt: number; updatedAt: number; line: string }

// Everything listable, read from core: free conversations (a routine's runs among them), tasks with
// their chats, and group chats; a group chat's members and a task's chat are read through those.
function everything(source: HistorySource, self: string, tasks: Task[], discussions: readonly Discussion[]): Entry[] {
  const conversations = source.conversations.list()
  const conversationLine = (each: Conversation) =>
    `${agentName(each.agent)} · ${folder(each.projectPaths)}${each.routineId ? ' · 定时任务的一次运行' : ''}${each.archivedAt != null ? ' · 已归档' : ''}${each.id === self ? ' · 就是这条会话' : ''}`
  return [
    ...conversations.map((each): Entry => ({ kind: '会话', id: each.id, title: each.title, createdAt: each.createdAt, updatedAt: each.updatedAt, line: conversationLine(each) })),
    ...tasks.map((each): Entry => ({
      kind: '任务', id: each.id, title: each.title, createdAt: each.createdAt, updatedAt: each.updatedAt,
      line: `${STATUS[each.status]} · ${agentName(each.agent)} · ${folder(each.repos.map((repo) => repo.path))}${each.conversationId ? '' : ' · 还没开始聊天'}`
    })),
    ...discussions.map((each): Entry => ({
      kind: '群聊', id: each.id, title: each.title, createdAt: each.createdAt, updatedAt: each.updatedAt,
      line: `${each.members.map((member) => member.name).join('、')}${each.archivedAt !== null ? ' · 已归档' : ''}`
    }))
  ]
}

function messagesText(messages: readonly ConversationMessage[], from: number, to: number): string {
  const said = messages.filter((message) => message.createdAt >= from && message.createdAt <= to && message.text.trim())
  if (said.length === 0) return '（这段时间里没有消息）'
  return said.map((message) => `[${stamp(message.createdAt)}] ${message.role === 'user' ? '用户' : agentName(message.agent)}：\n${message.text.trim()}`).join('\n\n')
}

// A group chat matches by its topic, or by something a member finished saying in the approved range.
function discussionMatches(discussion: Discussion, posts: readonly DiscussionPost[], needle: string, range: { from: number; to: number }): boolean {
  return discussion.topic.toLowerCase().includes(needle) || posts.some((post) =>
    post.state === 'done' && post.createdAt >= range.from && post.createdAt <= range.to && post.text.toLowerCase().includes(needle))
}

function postsText(discussion: Discussion, posts: readonly DiscussionPost[], from: number, to: number): string {
  const members = [...discussion.members, ...discussion.formerMembers]
  const said = posts.filter((post) => post.state === 'done' && post.createdAt >= from && post.createdAt <= to && post.text.trim())
  if (said.length === 0) return '（这段时间里没有发言）'
  return said.map((post) => {
    const who = post.memberId ? (members.find((member) => member.id === post.memberId)?.name ?? '已移除的成员') : post.kind === 'notice' ? 'Curia' : '用户'
    return `[${stamp(post.createdAt)}] ${who}${post.kind === 'summary' ? '（总结）' : ''}：\n${post.text.trim()}`
  }).join('\n\n')
}

export function listHistory(
  source: HistorySource, self: string, query: Extract<HistoryQuery, { kind: 'list' }>, now: number
): ToolOutcome {
  const tasks = source.tasks.list()
  const discussions = source.discussions.list()
  let entries = everything(source, self, tasks, discussions).filter((entry) => entry.createdAt <= query.to && entry.updatedAt >= query.from)
  if (query.query) {
    const needle = query.query.toLowerCase()
    const hits = new Set(source.conversations.search(query.query, true, query).map((hit) => hit.conversationId))
    const taskHits = new Set(tasks.filter((task) => task.conversationId && hits.has(task.conversationId)).map((task) => task.id))
    const groups = new Map(discussions.map((discussion) => [discussion.id, discussion]))
    const groupHits = new Set(entries.flatMap((entry) => {
      const discussion = entry.kind === '群聊' ? groups.get(entry.id) : undefined
      return discussion && discussionMatches(discussion, source.discussions.posts(discussion.id), needle, query) ? [entry.id] : []
    }))
    entries = entries.filter((entry) => hits.has(entry.id) || taskHits.has(entry.id) || groupHits.has(entry.id) || (entry.title + ' ' + entry.line).toLowerCase().includes(needle))
  }
  const shown = entries.sort((left, right) => right.updatedAt - left.updatedAt).slice(0, query.limit)
  const count = shown.length === 0 ? '这段时间里没有会话、任务或群聊。'
    : '共 ' + entries.length + ' 条' + (entries.length > shown.length ? '，列出最近的 ' + shown.length + ' 条' : '') + '：'
  const lines = shown.map((entry) => '- ' + entry.kind + ' ' + entry.id + '「' + entry.title + '」· ' + entry.line
    + ' · 创建 ' + stamp(entry.createdAt) + ' · 最后活动 ' + stamp(entry.updatedAt))
  return { text: ['现在是 ' + stamp(now) + '。' + count, ...lines].join('\n') }
}

export function readHistory(
  source: HistorySource, self: string, record: HistoryReadTarget, query: Extract<HistoryQuery, { kind: 'read' }>
): ToolOutcome {
  const { from, to, maxChars } = query
  const id = record.recordId
  if (record.recordKind === 'conversation') {
    const conversation = source.conversations.get(id)
    const body = messagesText(source.conversations.messages(id), from, to)
    source.noteRead(self, { conversations: [id] })
    return { text: clipMiddle('会话「' + conversation.title + '」· ' + agentName(conversation.agent) + ' · ' + folder(conversation.projectPaths) + '\n\n' + body, maxChars) }
  }
  if (record.recordKind === 'task') {
    const task = source.tasks.get(id)
    if (task.id !== id || task.conversationId !== record.linkedConversationId) return { text: '这项任务或它的关联会话已改变。', isError: true }
    const header = [
      '任务「' + task.title + '」· ' + STATUS[task.status] + ' · ' + agentName(task.agent) + ' · ' + folder(task.repos.map((repo) => repo.path)),
      task.details.trim() ? '\n详情：\n' + task.details.trim() : '',
      task.attempts.length ? '\n重做过 ' + task.attempts.length + ' 次' + (task.attempts.at(-1)?.reason ? '，上次的原因：' + task.attempts.at(-1)?.reason : '') : '',
      task.status === 'abandoned' && task.abandonReason ? '\n取消的原因：' + task.abandonReason : ''
    ].join('')
    const linked = task.conversationId
    const body = linked ? messagesText(source.conversations.messages(linked), from, to) : '（还没开始聊天）'
    source.noteRead(self, { tasks: [id], ...(linked ? { conversations: [linked] } : {}) })
    return { text: clipMiddle(header + '\n\n' + body, maxChars) }
  }
  const discussion = source.discussions.get(id)
  const posts = source.discussions.posts(id)
  // The removed members' conversations are already gone.
  source.noteRead(self, { conversations: discussion.members.map((member) => member.conversationId) })
  const heading = '群聊「' + discussion.title + '」· 成员 ' + discussion.members.map((member) => member.name).join('、') + '\n主题：\n' + discussion.topic
  return { text: clipMiddle(heading + '\n\n' + postsText(discussion, posts, from, to), maxChars) }
}
