// Modified for Curia; see MODIFICATIONS.md.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AgentProfile, Conversation, Discussion, Task } from '@antumi/protocol'
import {
  agentEntries, conversationEntries, discussionEntries, matchScore, moveSearchSelection, recentEntries,
  scheduleSearch, searchEntryKey, searchResult, searchSections, selectedSearchIndex, taskEntries, type SearchEntry, type SearchReply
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
  it('ranks a title that starts with the query over one with a word that does, over one that only contains it', () => {
    expect(matchScore('Settings redesign', 'set')).toBe(3)
    expect(matchScore('Fix the settings page', 'set')).toBe(2)
    expect(matchScore('Reset quotas', 'set')).toBe(1)
    expect(matchScore('Reset quotas', 'set page')).toBe(0)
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
