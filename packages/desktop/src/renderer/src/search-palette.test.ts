// Modified for Curia; see MODIFICATIONS.md.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AgentProfile, Conversation, Discussion, type ExternalSession, Task } from '@antumi/protocol'
import {
  actionEntries, agentEntries, conversationEntries, discussionEntries, externalSessionEntries, historyEntries, matchScore, mergeFileResults, moveSearchSelection, paletteQuery, recentEntries, shortFolder,
  scheduleSearch, searchEntryKey, searchHome, searchResult, searchSections, selectedSearchIndex, taskEntries, textMatches, titleMatchScore, type SearchEntry, type SearchReply
} from './search-palette'

let next = 0
const uuid = () => `00000000-0000-4000-8000-${String(++next).padStart(12, '0')}`
// Readable ids in the assertions; the schema wants uuids, so the parsed object takes the name after.
const conversation = (id: string, title: string, patch: object = {}): Conversation => ({
  ...Conversation.parse({ id: uuid(), title, titleLocked: false, agent: 'claude', workspacePath: '/work/antumi', managedWorkspace: false, sessionId: null, projectPaths: ['/work/antumi'], createdAt: 0, updatedAt: 0, ...patch }),
  id
})
const task = (id: string, title: string, patch: object = {}): Task => Task.parse({ id, title, details: '', status: 'running', agent: 'claude', repos: [], dependsOn: [], createdAt: 0, updatedAt: 0, ...patch })
const profile = (id: string, name: string, description = ''): AgentProfile => ({ ...AgentProfile.parse({ id: uuid(), name, description, agent: 'claude', archivedAt: null, createdAt: 0, updatedAt: 0 }), id })
const project = () => 'antumi'
const group = (id: string, title: string, patch: object = {}): Discussion => ({
  ...Discussion.parse({ id: uuid(), title, topic: title, projectPaths: ['/work/antumi'], members: [], chairId: uuid(), maxRounds: 3, anonymous: false, state: 'done', step: null, round: 1, lastRound: 1, pinnedAt: null, archivedAt: null, createdAt: 0, updatedAt: 0, ...patch }),
  id
})

describe('search palette', () => {
  it('matches the chat action by title and keywords', () => {
    const palette = [
      { id: 'new chat', title: '新聊天', keywords: ['新会话'] }
    ]
    expect(actionEntries(palette, '').map(row => row.id)).toEqual(['new chat'])
    expect(actionEntries(palette, '新会话')).toMatchObject([{ id: 'new chat' }])
  })

  it('ranks a title that starts with the query over one with a word that does, over one that only contains it', () => {
    expect(matchScore('Settings redesign', 'set')).toBe(3)
    expect(matchScore('Fix the settings page', 'set')).toBe(2)
    expect(matchScore('Reset quotas', 'set')).toBe(1)
    expect(matchScore('Reset quotas', 'set page')).toBe(0)
  })

  it('finds a title with one mistyped letter after literal and history matches', () => {
    const chats = [conversation('fuzzy', 'Terminal settings'), conversation('literal', 'Termnal old', { archivedAt: 1 }),
      conversation('history', 'Earlier chat')]
    const entries = conversationEntries(chats, 'termnal', new Map([['history', 'termnal example']]), project)
    expect(searchSections(entries, 'conversations')[0]?.entries.map(row => row.id)).toEqual(['literal', 'history', 'fuzzy'])
    expect(titleMatchScore('打开 Terminal settings', 'termnal settings')).toBeGreaterThan(0)
    expect(titleMatchScore('Terminal settings', 'termnal setings')).toBe(0)
  })

  it('keeps identifiers and paths literal and requires at least four letters', () => {
    expect(titleMatchScore('codex-123', 'codex-124')).toBe(0)
    expect(titleMatchScore('2026.12', '2026.13')).toBe(0)
    expect(titleMatchScore('work/terminal', 'work/termnal')).toBe(0)
    expect(titleMatchScore('work/terminal', 'termnal')).toBe(0)
    expect(titleMatchScore('Tool', 'tol')).toBe(0)
  })

  it('finds conversations by title, then project, then what was said; archived ones and others never lead', () => {
    const list = [conversation('a', 'Quota card', { archivedAt: 1 }), conversation('b', 'Quota forecast'), conversation('c', 'Other', { taskId: 't' }), conversation('d', 'Untitled')]
    const found = conversationEntries(list, 'quota', new Map([['d', 'the quota ran out']]), project)
    expect(found.filter((entry) => entry.archived).map((entry) => entry.id)).toEqual(['a'])
    expect(discussionEntries([group('g', 'Quota', { archivedAt: 1 })], 'quota', project)[0]?.archived).toBe(true)
    expect(found.map((entry) => [entry.id, entry.detail])).toEqual([['a', 'antumi'], ['b', 'antumi'], ['d', 'the quota ran out']])
    expect(searchSections(found, 'conversations')[0]?.entries.map((entry) => entry.id)).toEqual(['b', 'a', 'd'])
  })

  it('puts the kind with the best match first in "all", a few of each', () => {
    const entries = [
      ...taskEntries([task('t', 'Add a search palette')], 'search', () => null),
      ...agentEntries([profile('p', 'Search expert'), profile('q', 'Reviewer', 'reads search code')], 'search')
    ]
    expect(taskEntries([task('3f9a2c1d-0000-4000-8000-000000000000', 'Untitled')], '3f9a', () => null)).toHaveLength(1)
    expect(searchSections(entries, 'all').map((section) => [section.kind, section.entries.map((entry) => entry.id)])).toEqual([['agents', ['p', 'q']], ['tasks', ['t']]])
  })

  it('finds a task by its chat, keeps one row when its title also matches and marks ended tasks', () => {
    const bodyId = uuid()
    const bothId = uuid()
    const endedId = uuid()
    const missingId = uuid()
    const tasks = [
      task('body', 'Deploy', { conversationId: bodyId }),
      task('both', 'Quota warning', { conversationId: bothId }),
      task('ended', 'Prepare release', { conversationId: endedId, status: 'done' }),
      task('title', 'Quotas', { conversationId: missingId }),
      task('untitled', 'New task')
    ]
    const snippets = new Map([
      [bodyId, 'The quota ran out.'],
      [bothId, 'Quota improves after restart.'],
      [endedId, 'Quota verification completed.'],
      [uuid(), 'Matched a conversation outside these tasks.']
    ])
    const found = taskEntries(tasks, 'quota', project, snippets)
    expect(found.map(({ id, detail, taskChat, archived }) => [id, detail, taskChat, archived])).toEqual([
      ['body', 'The quota ran out.', true, false],
      ['both', 'Quota improves after restart.', true, false],
      ['ended', 'Quota verification completed.', true, true],
      ['title', 'antumi', undefined, false]
    ])
    expect(searchSections(found, 'tasks')[0]?.entries.map(({ id }) => id)).toEqual(['both', 'title', 'body', 'ended'])
    const taskChats = tasks.map(task => conversation(task.conversationId ?? 'none', task.title, { taskId: task.id }))
    expect(conversationEntries(taskChats, 'quota', snippets, project)).toEqual([])
  })

  it('hides direct work filters before typing and keeps both the current and prior names searchable', () => {
    const actions = [
      { id: 'focus', title: '工作进度' },
      { id: 'attention', title: '需响应', detail: '工作进度', keywords: ['待处理', 'needs you'], queryOnly: true },
      { id: 'new group chat', title: '新建讨论', keywords: ['群聊', '团队讨论'] }
    ]
    expect(actionEntries(actions, '   ').map(({ id }) => id)).toEqual(['focus', 'new group chat'])
    expect(actionEntries(actions, '工作进度').map(({ id }) => id)).toEqual(['focus'])
    expect(actionEntries(actions, '待处理')).toMatchObject([{ id: 'attention', title: '需响应', detail: '工作进度' }])
    expect(actionEntries(actions, '需响应')).toMatchObject([{ id: 'attention' }])
    expect(actionEntries(actions, '团队讨论')).toMatchObject([{ id: 'new group chat' }])
    expect(actionEntries(actions, '群聊')).toMatchObject([{ id: 'new group chat' }])
  })

  it('finds external titles without importing or duplicating a local conversation', () => {
    const source: ExternalSession = {
      agent: 'codex', sessionId: uuid(), cwd: '/work/notes', title: '规划周末徒步路线', firstPrompt: '先查一下日落时间',
      startedAt: 2, updatedAt: 3, status: 'new', conversationId: null, problem: null, continuation: 'native'
    }
    const sessions: ExternalSession[] = [
      source, { ...source, agent: 'claude' },
      { ...source, sessionId: uuid(), status: 'imported', conversationId: 'local' },
      { ...source, sessionId: uuid(), status: 'updated', conversationId: 'local' },
      { ...source, sessionId: uuid(), problem: 'missing-cwd' }
    ]
    const find = (q: string) => externalSessionEntries(sessions, q, [], session => session.agent, () => 'notes')
    const hits = find('规划周末徒步路线')
    expect(hits.map(hit => hit.external.agent)).toEqual(['codex', 'claude'])
    expect(hits[0]?.id).toBe(source.sessionId)
    expect(hits[0]?.kind).toBe('conversations')
    expect(hits.every(entry => entry.detail === null)).toBe(true)
    const autoFolder = { ...source, cwd: 'C:/Work/new-chat' }
    expect(externalSessionEntries([autoFolder], 'new-chat', [], s => s.agent, () => 'new-chat'))
      .toMatchObject([{ title: source.title, detail: null, external: autoFolder }])
    expect(new Set(hits.map(searchEntryKey))).toHaveLength(2)
    expect(find('周末 路线')).toHaveLength(2)
    expect(find('日落时间')).toHaveLength(2)
    expect(find('NOTES')).toHaveLength(2)
    expect(find('codex')).toHaveLength(1)
    expect(find('')).toEqual([])
    expect(find('unrelated')).toEqual([])
    expect(externalSessionEntries(sessions, '周末', ['codex'], s => s.agent, () => 'notes')).toHaveLength(1)
    const local = [conversation(source.sessionId, '本地会话', { updatedAt: 20 })]
    const mixed = historyEntries(local, [], project, '周末', new Map([[source.sessionId, '周末']]), false, hits)
    expect(mixed).toHaveLength(3)
    expect(mixed[0]?.external).toEqual(source)
    expect(mixed[2]?.external).toBeUndefined()
    expect(new Set(mixed.map(searchEntryKey))).toHaveLength(3)
    expect(selectedSearchIndex(mixed, searchEntryKey(mixed[2]!))).toBe(2)
    expect(searchSections(mixed, 'all')[0]?.entries[0]?.external).toEqual(source)
    expect(searchSections(mixed, 'tasks')).toEqual([])
    expect(source.status).toBe('new')
  })

  it('keeps internal helper sessions out of search results, as history does', () => {
    const base: ExternalSession = {
      agent: 'dsh', sessionId: uuid(), cwd: '/work/notes', title: 'Curia 对比', firstPrompt: '对比一下',
      startedAt: 2, updatedAt: 3, status: 'new', conversationId: null, problem: null, continuation: 'native'
    }
    const internal: ExternalSession[] = [
      { ...base, sessionId: uuid(), title: '用户用 @ 点名智能体时，先查找对应智能体并委派…' },
      { ...base, sessionId: uuid(), title: '你正在参加 Curia 的一场圆桌讨论…' }
    ]
    const find = (sessions: ExternalSession[], query: string) => externalSessionEntries(sessions, query, [], s => s.agent, () => 'notes')
    expect(find([...internal, base], '对比').map(entry => entry.id)).toEqual([base.sessionId])
    expect(find(internal, '点名')).toEqual([])
    expect(find(internal, '圆桌')).toEqual([])
  })

  it('finds an external session by its ID and marks same-titled results only', () => {
    const external: ExternalSession = {
      agent: 'dsh', sessionId: 'session-253975e4-89e2-4510-9909-e3516b7b93b8',
      cwd: 'C:/Work/new-chat', title: 'Shared title', firstPrompt: '',
      startedAt: 1, updatedAt: 4, status: 'new', conversationId: null, problem: null, continuation: 'native'
    }
    const other = { ...external, sessionId: 'session-18b85f3c-60c2-4510-9909-e3516b7b93b8', updatedAt: 2 }
    const unique = { ...other, sessionId: 'f3789bc0-60c2-4510-9909-e3516b7b93b8', title: 'Other title' }
    const find = (query: string) => externalSessionEntries([external, other, unique], query, [], session => session.agent, () => 'new-chat')
    for (const q of [external.sessionId.toUpperCase(), '253975e4', 'session-253975e4-89e2']) {
      expect(find(q)).toMatchObject([{ id: external.sessionId, detail: null }])
    }
    expect(find('session')).toEqual([])
    expect(find('253975e')).toEqual([])
    expect(find('Shared title').map(item => [item.id, item.duplicateTitle])).toEqual([[external.sessionId, true], [other.sessionId, true]])
    expect(find('Other title')).toMatchObject([{ id: unique.sessionId, duplicateTitle: false }])
  })

  it('opens a group result when only its published post matches and honours archive selection', () => {
    const found = new Map([['g', 'The report confirms QL583']])
    const item = group('g', 'Analysis', { archivedAt: 1 })
    expect(discussionEntries([item], 'QL583', project, found)).toMatchObject([{ id: 'g', discussion: true, detail: 'The report confirms QL583' }])
    expect(historyEntries([], [item], project, 'QL583', new Map(), false, [], found)).toEqual([])
    expect(historyEntries([], [item], project, 'QL583', new Map(), true, [], found)).toMatchObject([{ id: 'g', discussion: true }])
  })

  it('browses older chats and discussions without exposing internal sessions or truncating history', () => {
    const chats = Array.from({ length: 57 }, (_, i) => conversation('c' + i, 'Chat ' + i, { updatedAt: i + 1 }))
    chats.push(conversation('task', 'Chat task', { taskId: 't' }), conversation('child', 'Chat child', { parentConversationId: uuid() }),
      conversation('member', 'Chat member', { discussionId: uuid() }), conversation('a', 'Chat archived', { updatedAt: 61, archivedAt: 61 }))
    const groups = [group('g', 'Review', { updatedAt: 58 }), group('ga', 'Previous', { updatedAt: 60, archivedAt: 60 })]
    const all = historyEntries(chats, groups, project, '', new Map(), true)
    expect(all).toHaveLength(60)
    expect(all.slice(0, 4).map(entry => entry.id)).toEqual(['a', 'ga', 'g', 'c56'])
    expect(all.at(-1)?.id).toBe('c0')
    expect(all[1]).toMatchObject({ discussion: true, archived: true })
    const visible = historyEntries(chats, groups, project, '', new Map(), false)
    expect(visible).toHaveLength(58)
    expect(visible[0]).toMatchObject({ id: 'g', discussion: true })
    expect(historyEntries(chats, groups, project, 'Chat', new Map(), false)).toHaveLength(57)
    expect(recentEntries(chats, [], { conversation: project, task: () => null }, groups)).toHaveLength(8)
  })

  it('finds history by title, project or chat text and keeps archived content optional', () => {
    const chats = [conversation('a', 'Old', { archivedAt: 1 }), conversation('b', 'Existing'), conversation('c', 'Quota')]
    const groups = [group('g', 'Quota review')]
    const snippets = new Map([['a', 'old quota'], ['b', 'chat quota']])
    const entries = historyEntries(chats, groups, project, 'quota', snippets, true)
    expect(entries.map(entry => entry.id)).toEqual(['c', 'g', 'b', 'a'])
    expect(entries[2]?.detail).toBe('chat quota')
    expect(historyEntries(chats, groups, project, 'quota', snippets, false).map(e => e.id)).toEqual(['c', 'g', 'b'])
    expect(historyEntries(chats, groups, project, 'antumi', new Map(), true)).toHaveLength(4)
    expect(historyEntries(chats, groups, project, 'missing', new Map(), true)).toEqual([])
    expect(historyEntries([], [], project, '', new Map(), true)).toEqual([])
  })

  it('offers the conversations and tasks touched last when nothing is typed', () => {
    const recent = recentEntries(
      [conversation('old', 'Old', { updatedAt: 1 }), conversation('new', 'New', { updatedAt: 3 })],
      [task('done', 'Done', { status: 'done', updatedAt: 4 }), task('open', 'Open', { updatedAt: 2 })],
      { conversation: project, task: () => null }
    )
    expect(recent.map((entry) => entry.id)).toEqual(['new', 'open', 'old'])
  })

  it('takes the eight most recent items within the requested category, including group chats', () => {
    const chats = Array.from({ length: 8 }, (_, i) => conversation('c' + i, 'Chat', { updatedAt: i + 2 }))
    const tasks = [task('old', 'Old', { updatedAt: 1 }), task('done', 'Done', { status: 'done', updatedAt: 12 })]
    const projects = { conversation: project, task: () => null }
    expect(recentEntries(chats, tasks, projects).map((entry) => entry.id)).toEqual(['c7', 'c6', 'c5', 'c4', 'c3', 'c2', 'c1', 'c0'])
    expect(recentEntries(chats, tasks, projects, [group('g', 'Group')], 'tasks').map((entry) => entry.id)).toEqual(['old'])
    const newer = Array.from({ length: 8 }, (_, i) => task('t' + i, 'Task', { updatedAt: i + 10 }))
    expect(recentEntries(chats.slice(0, 1), newer, projects, [group('g', 'Group')], 'conversations').map((entry) => entry.id)).toEqual(['c0', 'g'])
  })

  it('finds group chats among the conversations, by title or project, and offers recent ones', () => {
    const found = discussionEntries([group('g', 'Quota review'), group('h', 'Other', { archivedAt: 1 })], 'quota', project)
    expect(found.map((entry) => [entry.id, entry.kind, entry.discussion])).toEqual([['g', 'conversations', true]])
    expect(discussionEntries([group('h', 'Other')], 'antumi', project)).toHaveLength(1)
    const recent = recentEntries([conversation('c', 'Chat', { updatedAt: 1 })], [], { conversation: project, task: () => null }, [group('g', 'Group', { updatedAt: 2 }), group('a', 'Gone', { updatedAt: 3, archivedAt: 3 })])
    expect(recent.map((entry) => [entry.id, entry.discussion ?? false])).toEqual([['g', true], ['c', false]])
  })
})

describe('search selection', () => {
  const chats = conversationEntries([conversation('a', 'First quota'), conversation('b', 'Second quota')], 'quota', new Map(), project)
  const file: SearchEntry = { kind: 'files', id: '/work/quota.ts', title: 'quota.ts', detail: null, at: 0, score: 3 }

  it('keeps the second chat selected when a late file ranks ahead, while automatic selection follows the best match', () => {
    const key = moveSearchSelection(chats, null, 1)
    const rows = searchSections([...chats, file], 'all').flatMap((section) => section.entries)
    expect(rows.map((row) => row.id)).toEqual(['/work/quota.ts', 'a', 'b'])
    expect(rows[selectedSearchIndex(rows, key)]?.id).toBe('b')
    expect(rows[selectedSearchIndex(rows, null)]).toBe(file)
  })

  it('distinguishes a chat, a group chat and a task with the same id, including after reordering', () => {
    const rows = [chats[0]!, ...discussionEntries([group('a', 'Quota')], 'quota', project), ...taskEntries([task('a', 'Quota')], 'quota', project)]
    expect(new Set(rows.map(searchEntryKey)).size).toBe(3)
    const key = searchEntryKey(rows[1]!)
    expect(selectedSearchIndex([rows[1]!, rows[2]!, rows[0]!], key)).toBe(0)
  })

  it('leaves no active row when the chosen one disappears and lets either arrow resume navigation', () => {
    const key = searchEntryKey(chats[1]!)
    const rows = [file, chats[0]!]
    expect(rows[selectedSearchIndex(rows, key)]).toBeUndefined()
    expect(moveSearchSelection([], key, 1)).toBe(key)
    expect(moveSearchSelection(rows, key, 1)).toBe(searchEntryKey(file))
    expect(moveSearchSelection(rows, key, -1)).toBe(searchEntryKey(chats[0]!))
    expect(moveSearchSelection(rows, null, -1)).toBe(searchEntryKey(chats[0]!))
    expect(moveSearchSelection(rows, searchEntryKey(chats[0]!), 1)).toBe(searchEntryKey(file))
  })
})

describe('search requests', () => {
  afterEach(() => { vi.useRealTimers() })

  it('hides previous folders immediately, even for the same query, and ignores inactive sources', () => {
    const files = (root: string) => async () => [root + '/quota.ts']
    const previous = { request: files('/old'), value: ['/old/quota.ts'] }
    expect(searchResult(files('/new'), previous)).toEqual({ pending: true, failed: false, value: undefined })
    expect(searchResult(files('/old'), previous).value).toBeUndefined()
    expect(searchResult(null, previous)).toEqual({ pending: false, failed: false, value: undefined })
  })

  it('cancels a debounced call and drops both success and failure from superseded requests', async () => {
    vi.useFakeTimers()
    const skipped = vi.fn(async () => [])
    const receive = vi.fn()
    scheduleSearch(skipped, 120, receive)()
    const success = Promise.withResolvers<string[]>()
    const failure = Promise.withResolvers<string[]>()
    const cancelSuccess = scheduleSearch(() => success.promise, 120, receive)
    const cancelFailure = scheduleSearch(() => failure.promise, 200, receive)
    await vi.advanceTimersByTimeAsync(200)
    cancelSuccess()
    cancelFailure()
    success.resolve(['old'])
    failure.reject(new Error('old'))
    await vi.advanceTimersByTimeAsync(0)
    expect(skipped).not.toHaveBeenCalled()
    expect(receive).not.toHaveBeenCalled()
  })

  it('uses the same query against a new connection without showing the disconnected reply', async () => {
    vi.useFakeTimers()
    const old = Promise.withResolvers<string[]>()
    const oldRequest = () => old.promise
    const currentRequest = async () => ['current backend']
    const replies: SearchReply<string[]>[] = []
    const receive = (reply: SearchReply<string[]>) => replies.push(reply)
    const cancelOld = scheduleSearch(oldRequest, 200, receive)
    await vi.advanceTimersByTimeAsync(200)
    cancelOld()
    expect(searchResult(null, { request: oldRequest, value: ['old'] }).value).toBeUndefined()
    expect(searchResult(currentRequest, { request: oldRequest, value: ['old'] }).pending).toBe(true)

    scheduleSearch(currentRequest, 200, receive)
    await vi.advanceTimersByTimeAsync(200)
    old.resolve(['old'])
    await vi.advanceTimersByTimeAsync(0)
    expect(replies).toEqual([{ request: currentRequest, value: ['current backend'] }])
  })

  it('distinguishes failure from no matches and retries the failed source without losing the other result', async () => {
    vi.useFakeTimers()
    const files = vi.fn(async () => ['quota.ts'])
    const messages = vi.fn<() => Promise<string[]>>().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([])
    const replies: SearchReply<string[]>[] = []
    scheduleSearch(files, 120, (reply) => replies.push(reply))
    scheduleSearch(messages, 200, (reply) => replies.push(reply))
    await vi.advanceTimersByTimeAsync(200)
    expect(searchResult(files, replies[0]!)).toEqual({ pending: false, failed: false, value: ['quota.ts'] })
    expect(searchResult(messages, replies[1]!)).toEqual({ pending: false, failed: true, value: null })
    expect(searchResult(messages, null).pending).toBe(true)
    scheduleSearch(messages, 200, (reply) => replies.push(reply))
    await vi.advanceTimersByTimeAsync(200)
    expect(searchResult(messages, replies[2]!)).toEqual({ pending: false, failed: false, value: [] })
    expect(files).toHaveBeenCalledTimes(1)
  })
})

describe('shared search dialog', () => {
  const actions = actionEntries([{id: 'new chat', title: '新聊天'}, {id: 'open folder', title: '打开文件夹'}, {id: 'new task', title: '新建任务'}], '')
  const row = (kind: SearchEntry['kind'], id: string): SearchEntry => ({ kind, id, title: id, detail: null, score: 1, at: 0 })
  it('keeps the home list concise, showing real files before recent folders', () => {
    const chats = Array.from({length: 7}, (_, index) => row('conversations', String(index)))
    const folders = [row('projects', 'folder')]
    const files = [row('files', 'memo.txt')]
    const result = searchHome(actions, [{ ...chats[0]!, archived: true }, ...chats], files, folders)
    expect(result.map(s => s.entries.map(e => e.id))).toEqual([['new chat', 'open folder'], ['0', '1', '2', '3', '4'], ['memo.txt']])
    expect(searchHome([], [], [], folders)).toEqual([{kind: 'projects', entries: folders}])
    expect(searchHome(actions.slice(0, 1), [], [], [])).toEqual([{ kind: 'actions', entries: actions.slice(0, 1) }])
  })

  it('shows the last directory names and keeps a new live file target ahead of old scopes', () => {
    expect(shortFolder('C:\\Users\\me\\Codex\\2026-12-15\\outputs')).toBe('Codex/2026-12-15/outputs')
    const old = { ...row('files','notes.txt'), at: 4, detail: 'old' }
    const live = { ...row('files','notes.txt'), at: -1, detail: 'current' }
    expect(mergeFileResults([old],[live])).toEqual([{ ...live, at: 4 }])
    expect(mergeFileResults([old],[])).toEqual([old])
  })

  it('lists active and closed tasks on the empty task tab before filtering by status', () => {
    const entries = taskEntries([task('active', 'Review'), task('closed', 'Done', { status: 'done' })], '', () => null)
    expect(searchSections(entries, 'tasks')[0]?.entries.map(e => e.id)).toEqual(['active', 'closed'])
    expect(entries.filter(e => !e.archived).map(e => e.id)).toEqual(['active'])
  })

  it('searches message contents independently from titles, preserving discussion and task targets', () => {
    const group = { ...row('conversations', 'round'), discussion: true as const }
    const rows = [row('conversations', 'title only'), row('conversations', 'a'), group, row('tasks', 'b'), row('projects','folder')]
    const hits = textMatches(rows, new Map([['a', 'Body 1']]), new Map([['round', 'Body 2']]), new Map([['b', 'Body 3']]))
    expect(hits.map(e => e.detail)).toEqual(['Body 1', 'Body 2', 'Body 3'])
    expect(hits[1]).toMatchObject({ id: 'round', discussion: true })
    expect(searchSections(hits, 'text').map(s => s.kind)).toEqual(['conversations', 'tasks'])
    expect(searchSections(rows, 'projects')[0]?.entries.map(e => e.id)).toEqual(['folder'])
    expect(paletteQuery('text', '>正文')).toMatchObject({category:'text', needle:'>正文', prefixed:false})
  })
})
