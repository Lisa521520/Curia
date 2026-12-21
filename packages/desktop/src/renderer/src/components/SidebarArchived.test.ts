// Modified for Curia; see MODIFICATIONS.md.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { Conversation, createRpcClient, Discussion, DiscussionPost, type RpcConnection } from '@antumi/protocol'
import { useCore } from '../core-store'
import { useDiscussionPosts } from '../discussions'
import { usePreferences } from '../preferences'
import { ConversationList } from './ConversationList'
import { SearchPalette } from './SearchPalette'
import { recordOpenedFile } from '../recent-files'
import { DiscussionView } from './DiscussionView'

// Read the live store instead of Zustand's fixed SSR hydration snapshot.
vi.mock('zustand', async (importOriginal) => {
  const zustand = await importOriginal<typeof import('zustand')>()
  return { ...zustand, create: <T>() => (initializer: StateCreator<T>) => {
    const store = zustand.create(initializer)
    return Object.assign((selector?: (state: T) => unknown) => selector ? selector(store.getState()) : store.getState(), store)
  } }
})

vi.mock('../appearance', () => ({ isDarkTheme: () => false, onThemeChange: () => () => {} }))

const id = (n: number) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`
const chat = (n: number, title: string, archivedAt: number | null) => Conversation.parse({
  id: id(n), title, titleLocked: false, agent: 'claude', workspacePath: '/w', projectPaths: [], managedWorkspace: false,
  sessionId: null, createdAt: n, updatedAt: n, archivedAt
})
const discussion = (n: number, title: string, archivedAt: number | null) => Discussion.parse({
  id: id(n), title, topic: title, projectPaths: [], members: [], chairId: id(99), maxRounds: 3, anonymous: false,
  state: 'done', step: null, round: 1, lastRound: 1, pinnedAt: null, archivedAt, createdAt: n, updatedAt: n
})

beforeEach(() => {
  useCore.setState(useCore.getInitialState(), true)
  useDiscussionPosts.setState({}, true)
  const client = createRpcClient(() => {})
  const rpc: RpcConnection = { ...client, features: ['discussions', 'discussion-archive', 'conversation-archive'], close: () => {}, closed: new Promise(() => {}) }
  useCore.setState({
    connection: 'connected', rpc,
    conversations: { [id(1)]: chat(1, '在用的会话', null), [id(2)]: chat(2, '归档的会话', 5) },
    discussions: { [id(3)]: discussion(3, '在用的群聊', null), [id(4)]: discussion(4, '归档的群聊', 5) }
  })
  usePreferences.setState({ foldedConversationGroups: [], sidebarHidden: false })
})

it('renders a regular group’s opening posts, member names and side-by-side layout', () => {
  const members = ['甲成员', '乙成员'].map((name, index) => ({
    id: id(index + 10), name, agent: 'codex', conversationId: id(index + 20),
    role: '', model: null, effort: null, status: 'idle'
  }))
  const group = Discussion.parse({ ...discussion(3, '圆桌讨论', null), members, chairId: members[0]!.id })
  const posts = members.map((member, index) => DiscussionPost.parse({
    id: id(index + 30), discussionId: group.id, sequence: index + 1, round: 1,
    memberId: member.id, kind: 'opening', text: member.name + '的意见', mentions: [],
    delivered: true, state: 'done', error: null, createdAt: 1, updatedAt: 1
  }))
  useCore.setState({ discussions: { [group.id]: group } })
  useDiscussionPosts.setState({ [group.id]: posts })
  const transcript = () => renderToStaticMarkup(createElement(DiscussionView, { id: group.id }))
  usePreferences.setState({ discussionSideBySide: false })
  const sequential = transcript()
  expect(sequential).toMatch(/class="conversation-split".*class="inspector-motion-primary".*class="detail terminal-view discussion-view".*class="inspector-motion-slot".*class="side-panel inspector-panel discussion-roster-panel"/s)
  expect(sequential).toContain('class="inspector-header"')
  expect(sequential).toContain('class="inspector-body discussion-members"')
  expect(sequential).toContain('独立发言')
  expect(sequential).toContain('并排')
  expect(sequential).toContain(members[0]!.name + '的意见')
  expect(sequential).toContain(members[1]!.name + '的意见')
  usePreferences.setState({ discussionSideBySide: true })
  try { expect(transcript()).toContain('data-side-by-side="true"') }
  finally { usePreferences.setState({ discussionSideBySide: false }) }
})

describe('conversations and group chats in the sidebar', () => {
  it('keeps the conversation tools without a duplicate list title or total', () => {
    const html = renderToStaticMarkup(createElement(ConversationList))
    expect(html).toContain('conversation-list-toolbar')
    expect(html).not.toContain('sidebar-section-title')
    expect(html).toContain('aria-label="搜索会话"')
    expect(html).not.toContain('分组和排序')
    expect(html).not.toContain('sidebar-search-clear')
    expect(html).toContain('sidebar-add')
    expect(html).toContain('无项目')
  })

  it('only offers search and new chat while the conversation list is expanded', () => {
    useCore.setState({ section: 'conversations' })
    usePreferences.setState({ sidebarHidden: false })
    const expanded = renderToStaticMarkup(createElement(ConversationList))
    expect(expanded).toContain('conversation-list-actions')
    expect(expanded).toContain('aria-label="搜索会话"')
    usePreferences.setState({ sidebarHidden: true })
    const collapsed = renderToStaticMarkup(createElement(ConversationList))
    expect(collapsed).toContain('aria-label="显示会话列表"')
    expect(collapsed).not.toContain('conversation-list-actions')
    expect(collapsed).not.toContain('sidebar-search-toggle')
  })

  it('keeps previously folded same-named projects folded and lets each folder open independently', () => {
    const a = { ...chat(1, 'First', null), projectPaths: ['C:/workA/app'] }
    const b = { ...chat(2, 'Second', null), projectPaths: ['D:/workB/app'] }
    useCore.setState({ conversations: { [a.id]: a, [b.id]: b }, discussions: {} })
    usePreferences.setState({ foldedConversationGroups: ['project:group:app'] })
    const legacy = renderToStaticMarkup(createElement(ConversationList))
    expect(legacy).toContain('app · C:/workA')
    expect(legacy).toContain('app · D:/workB')
    expect(legacy).not.toContain('data-conversation-id')
    usePreferences.setState({ foldedConversationGroups: ['project:path:C:/workA/app'] })
    const opened = renderToStaticMarkup(createElement(ConversationList))
    expect(opened).not.toContain(`data-conversation-id="${a.id}"`)
    expect(opened).toContain(`data-conversation-id="${b.id}"`)
  })

  it('keeps a folder named like the unassigned group separate from that group', () => {
    const a = { ...chat(1, 'First', null), projectPaths: ['/work/无项目'] }
    const b = chat(2, 'Second', null)
    useCore.setState({ conversations: { [a.id]: a, [b.id]: b }, discussions: {} })
    usePreferences.setState({ foldedConversationGroups: ['project:group:无项目'] })
    const html = renderToStaticMarkup(createElement(ConversationList))
    expect(html).toContain('无项目 · /work')
    expect(html).toContain(`data-conversation-id="${a.id}"`)
    expect(html).not.toContain(`data-conversation-id="${b.id}"`)
  })

  it('keeps the most urgent status compact while the tooltip includes every state', () => {
    const first = { ...chat(1, '等待批准', null), sessionId: 's', chat: { turn: 'awaiting' as const } }
    const second = { ...chat(2, '正在运行', null), sessionId: 's', chat: { turn: 'running' as const } }
    useCore.setState({ conversations: { [first.id]: first, [second.id]: second }, discussions: {}, unseen: { [second.id]: true } })
    usePreferences.setState({ foldedConversationGroups: ['project:group:无项目'] })
    const html = renderToStaticMarkup(createElement(ConversationList))
    expect(html).toContain('title="1 个等你处理 · 1 个有新回复 · 1 个运行中"')
    expect(html).toContain('data-state="awaiting"')
    expect(html).not.toContain('data-state="running"')
    expect(html).not.toContain('data-state="unseen"')
  })

  it('shows activity only in folded headings and preserves unread state when the group opens', () => {
    useCore.setState({ unseen: { [id(1)]: true } })
    usePreferences.setState({ foldedConversationGroups: ['project:group:无项目'] })
    const folded = renderToStaticMarkup(createElement(ConversationList))
    expect(folded).toContain('conversation-group-activity')
    expect(folded).toContain('1 个有新回复')
    expect(folded).not.toContain('data-conversation-id')
    usePreferences.setState({ foldedConversationGroups: [] })
    const opened = renderToStaticMarkup(createElement(ConversationList))
    expect(opened).not.toContain('conversation-group-activity')
    expect(opened).toContain('data-glyph="unseen"')
    expect(useCore.getState().unseen[id(1)]).toBe(true)
    usePreferences.setState({ foldedConversationGroups: ['project:group:无项目'] })
    useCore.setState({ unseen: {} })
    expect(renderToStaticMarkup(createElement(ConversationList))).not.toContain('conversation-group-activity')
  })

  it('lists both in one list, archived ones out of sight until asked for', () => {
    const list = renderToStaticMarkup(createElement(ConversationList))
    expect(list).toContain('在用的会话')
    expect(list).toContain('在用的群聊')
    expect(list).not.toContain('已归档')
    expect(list).not.toContain('归档的会话')
    expect(list).not.toContain('归档的群聊')
  })

  it('keeps conversations available on a core without group chats', () => {
    const rpc = useCore.getState().rpc
    if (rpc) useCore.setState({ rpc: { ...rpc, features: ['conversation-archive'] } })
    const old = renderToStaticMarkup(createElement(ConversationList))
    expect(old).toContain('在用的会话')
    expect(old).not.toContain('在用的群聊')
  })

  it('shows pinned sessions before project rows and lists every session in a project group', () => {
    const pinned = { ...chat(10, '优先会话', null), pinnedAt: 1 }
    const children = Array.from({ length: 8 }, (_, i) => ({ ...chat(20 + i, '普通会话 ' + i, null), projectPaths: ['/repo'] }))
    useCore.setState({ conversations: Object.fromEntries([pinned, ...children].map(item => [item.id, item])), discussions: {} })
    const list = renderToStaticMarkup(createElement(ConversationList))
    expect(list.indexOf('优先会话')).toBeLessThan(list.indexOf('普通会话'))
    expect(list.indexOf('普通会话 7')).toBeLessThan(list.indexOf('普通会话 2'))
    expect(list).toContain('普通会话 0')
    expect(list).not.toContain('conversation-group-more')
  })
})

it('lays out actions, chats and actual recent files above the bottom tabs, even for a file without a relative path', () => {
  const rpc = useCore.getState().rpc!
  const selected = { ...rpc, features: [...rpc.features, 'project-files'] }
  useCore.setState({ rpc: selected })
  recordOpenedFile({conversationId: id(1), roots: ['/project']}, { path: '/project/notes.txt', root: '/project', relative: null, kind: 'file' })
  const view = renderToStaticMarkup(createElement(SearchPalette, { initial: 'all' }))
  const at = ['搜索 Curia', '快捷操作', '新聊天', '聊天</h3>', '最近的文件', 'notes.txt', 'role="tablist"'].map(text => view.indexOf(text))
  expect(at.every(pos => pos >= 0)).toBe(true)
  expect([...at].sort((a,b) => a-b)).toEqual(at)
  const panel = renderToStaticMarkup(createElement(SearchPalette, { initial: 'files', fileWindow: true }))
  expect(panel).toContain('notes.txt')
  expect(panel).not.toContain('新聊天')
  expect(panel).not.toContain('>操作</button>')
})
