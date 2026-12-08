import { describe, expect, it, vi } from 'vitest'
import type { ChatItem } from '@antumi/protocol'
import { historyIndex, historyMatches, historySummary, mergeHistory, readOlderHistory, HistoryPageCache } from './chat-history-index'

const user = (id: string, at: number, text = id): ChatItem => ({ kind: 'user', id, at, stageId: 's', revision: 0, text, images: [] })
const job = (id: string, at: number, status: 'running' | 'done' = 'running', output: string | null = null): ChatItem => ({
  kind: 'tool', id, at, stageId: 's', revision: 0, name: 'commandExecution', title: id, input: null,
  status, output, background: true, diffs: []
})
describe('conversation history index', () => {
  it('indexes sent messages only, masks credentials and keeps completed background output', () => {
    const normal = { ...job('normal', 2), background: false } as ChatItem
    const result = historyIndex([user('u', 1, 'key sk-1234567890abcdefghi'), normal, job('done', 3, 'done', 'result')])
    expect(result.messages).toHaveLength(1)
    expect(result.messages[0]?.text).not.toContain('1234567890abcdefghi')
    expect(result.messages[0]?.searchText).not.toContain('1234567890abcdefghi')
    expect(result.jobs).toMatchObject([{ id: 'done', status: 'done', output: 'result' }])
  })
  it('finds long current and historical messages beyond their short masked display label', async () => {
    const raw = 'prefix '.repeat(500) + 'UNIQUE_END_MARKER sk-1234567890abcdefghi'
    const historical = await readOlderHistory('one', async () => ({ before: null, items: [user('old', 1, raw)] }), new AbortController().signal)
    const current = historySummary({ key: 'current', text: raw, at: 2 })
    for (const message of [...historical.messages, current]) {
      expect(message.text).toHaveLength(240)
      expect(message.text).not.toContain('UNIQUE_END_MARKER')
      expect(historyMatches(message, 'unique_end_marker')).toBe(true)
      expect(historyMatches(message, '1234567890abcdefghi')).toBe(false)
    }
  })
  it('bounds oversized imported search data while retaining the end of the message', () => {
    const raw = 'start ' + 'x'.repeat(110_000) + ' UNIQUE_END_MARKER'
    const message = historySummary({ key: 'oversized', text: raw, at: 1 })
    expect(message.searchText.length).toBeLessThanOrEqual(100_000)
    expect(historyMatches(message, 'start')).toBe(true)
    expect(historyMatches(message, 'unique_end_marker')).toBe(true)
  })
  it('reads historical pages in order and rejects a repeated cursor', async () => {
    const read = vi.fn(async (before: string) => before === 'two'
      ? { before: 'one', items: [user('u2', 2), job('j2', 3)] }
      : { before: null, items: [user('u1', 1)] })
    const result = await readOlderHistory('two', read, new AbortController().signal)
    expect(result.messages.map((entry) => entry.text)).toEqual(['u1', 'u2'])
    expect(result.jobs.map((entry) => entry.id)).toEqual(['j2'])
    expect(read.mock.calls).toEqual([['two'], ['one']])
    await expect(readOlderHistory('loop', async () => ({ before: 'loop', items: [] }), new AbortController().signal)).rejects.toThrow('cursor')
  })
  it('does not continue reading after cancellation and preserves live records over older records', async () => {
    const abort = new AbortController()
    const read = vi.fn(async () => { abort.abort(); return { before: 'next', items: [user('x', 1)] } })
    await expect(readOlderHistory('start', read, abort.signal)).resolves.toEqual({ jobs: [], messages: [] })
    expect(read).toHaveBeenCalledTimes(1)
    const older = historyIndex([job('j', 1)])
    const live = historyIndex([job('j', 1, 'done', 'completed')])
    expect(mergeHistory(older, live).jobs).toMatchObject([{ id: 'j', status: 'done', output: 'completed' }])
  })
  it('shares in-flight and completed pages with actual navigation and retries failures', async () => {
    const read = vi.fn(async (before: string) => ({ before: null, items: [user(before, 1)] }))
    const cache = new HistoryPageCache(read, 2)
    const first = cache.get('one'), second = cache.get('one')
    expect(first).toBe(second)
    await first
    await cache.get('one')
    expect(read).toHaveBeenCalledTimes(1)
    cache.consumed('one')
    await cache.get('one')
    expect(read).toHaveBeenCalledTimes(2)
    const unavailable = vi.fn(async () => null)
    const failing = new HistoryPageCache(unavailable)
    await failing.get('x')
    await failing.get('x')
    expect(unavailable).toHaveBeenCalledTimes(2)
  })
})
