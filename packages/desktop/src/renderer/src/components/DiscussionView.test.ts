import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { createRpcClient, Discussion, type DiscussionPost, type RpcConnection } from '@antumi/protocol'
import { useCore } from '../core-store'
import { setLocale, t } from '../i18n'
import { DEFAULT_PREFERENCES, usePreferences } from '../preferences'
import {
  discussionPostLoads, discussionPostsBody, forgetDiscussionPosts, loadDiscussionPosts, receiveDiscussionPosts,
  useDiscussionPostLoads, useDiscussionPosts, type DiscussionPostLoads
} from '../discussions'
import { DiscussionView } from './DiscussionView'

vi.hoisted(() => {
  const matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('window', { antumi: undefined, matchMedia, addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('matchMedia', matchMedia)
  vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel' })
})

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
const group = Discussion.parse({
  id: id(3), title: '圆桌讨论', topic: '我们讨论什么', projectPaths: [], members: [], chairId: id(99), maxRounds: 3,
  anonymous: false, state: 'done', step: null, round: 1, lastRound: 1, pinnedAt: null, archivedAt: null, createdAt: 1, updatedAt: 1
})
const post = (sequence: number, patch: Partial<DiscussionPost> = {}): DiscussionPost => ({
  id: `00000000-0000-4000-8000-${String(sequence).padStart(12, '0')}`, discussionId: group.id,
  sequence, round: 1, memberId: null, kind: 'user', text: `发言${sequence}`, mentions: [], topic: false, state: 'done',
  error: null, stage: null, version: null, verdict: null, createdAt: 0, updatedAt: sequence,
  ...patch
})

type Deferred<T> = { promise: Promise<T>; resolve: (value: T) => void; reject: (reason: unknown) => void }
function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

const requests: Array<{ id: string; deferred: Deferred<DiscussionPost[]> }> = []
const call = vi.fn((method: string, params: { id: string }) => {
  if (method !== 'discussions.posts') throw new Error(`unexpected call ${method}`)
  const pending = deferred<DiscussionPost[]>()
  requests.push({ id: params.id, deferred: pending })
  return pending.promise
})
const rpc: RpcConnection = {
  ...createRpcClient(() => {}),
  call: call as unknown as RpcConnection['call'],
  features: ['discussions', 'discussion-archive', 'conversation-archive'],
  close() {},
  closed: Promise.resolve()
}
const renderView = () => renderToStaticMarkup(createElement(DiscussionView, { id: group.id }))
const loadingText = '正在读取发言'

beforeEach(() => {
  requests.length = 0
  call.mockClear()
  useCore.setState({ ...useCore.getInitialState(), connection: 'connected', rpc, discussions: { [group.id]: group } }, true)
  useDiscussionPosts.setState({}, true)
  useDiscussionPostLoads.setState({}, true)
  usePreferences.setState(DEFAULT_PREFERENCES, true)
  setLocale('zh-CN')
})

describe('group chat post loading state', () => {
  it('moves from loading to failed, retries, and settles as loaded while ignoring stale answers', () => {
    let loads: DiscussionPostLoads = {}
    expect(discussionPostsBody(undefined, loads[group.id])).toBe('loading')
    loads = discussionPostLoads(loads, { kind: 'start', id: group.id, attempt: 1 })
    expect(loads[group.id]).toEqual({ status: 'loading', attempt: 1 })
    loads = discussionPostLoads(loads, { kind: 'settled', id: group.id, attempt: 1, loaded: false })
    expect(loads[group.id]?.status).toBe('failed')
    expect(discussionPostsBody(undefined, loads[group.id])).toBe('failed')

    loads = discussionPostLoads(loads, { kind: 'start', id: group.id, attempt: 2 })
    expect(loads[group.id]?.status).toBe('loading')
    expect(discussionPostLoads(loads, { kind: 'settled', id: group.id, attempt: 1, loaded: true })).toBe(loads)
    loads = discussionPostLoads(loads, { kind: 'settled', id: group.id, attempt: 2, loaded: true })
    expect(loads[group.id]?.status).toBe('loaded')
    expect(discussionPostsBody([], loads[group.id])).toBe('posts')
    expect(discussionPostsBody([post(1)], loads[group.id])).toBe('posts')
  })

  it('ends a failed or loading read when a push arrives, and forgets a chat without touching others', () => {
    let loads: DiscussionPostLoads = { [group.id]: { status: 'failed', attempt: 1 } }
    loads = discussionPostLoads(loads, { kind: 'received', id: group.id })
    expect(loads[group.id]).toEqual({ status: 'loaded', attempt: 1 })
    expect(discussionPostsBody([post(1)], loads[group.id])).toBe('posts')

    const loading: DiscussionPostLoads = { [group.id]: { status: 'loading', attempt: 1 } }
    expect(discussionPostLoads(loading, { kind: 'received', id: group.id })[group.id]?.status).toBe('loaded')
    expect(discussionPostLoads(loads, { kind: 'forget', id: 'another-group' })).toBe(loads)
    expect(discussionPostLoads(loads, { kind: 'forget', id: group.id })).toEqual({})
  })

  it('shows a readable failure with retry after the first read fails, and renders once the retry succeeds', async () => {
    const first = loadDiscussionPosts(group.id)
    expect(requests).toHaveLength(1)
    expect(useDiscussionPostLoads.getState()[group.id]?.status).toBe('loading')
    const loading = renderView()
    expect(loading).toContain(loadingText)
    expect(loading).not.toContain(t('ConversationChat.chatHistoryLoadFailed'))
    expect(loading).not.toContain(t('Common.retry'))
    requests[0]!.deferred.reject(new Error('network down'))
    await first

    expect(requests).toHaveLength(1)
    expect(useDiscussionPostLoads.getState()[group.id]?.status).toBe('failed')
    expect(useDiscussionPosts.getState()[group.id]).toBeUndefined()
    const failed = renderView()
    expect(failed).toContain('role="alert"')
    expect(failed).toContain(t('ConversationChat.chatHistoryLoadFailed'))
    expect(failed).toContain(t('Common.retry'))
    expect(failed).not.toContain(loadingText)

    const retry = loadDiscussionPosts(group.id)
    expect(requests).toHaveLength(2)
    expect(useDiscussionPostLoads.getState()[group.id]?.status).toBe('loading')
    const retrying = renderView()
    expect(retrying).toContain(loadingText)
    expect(retrying).not.toContain(t('ConversationChat.chatHistoryLoadFailed'))
    expect(retrying).not.toContain(t('Common.retry'))
    requests[1]!.deferred.resolve([post(1)])
    await retry

    expect(useDiscussionPostLoads.getState()[group.id]?.status).toBe('loaded')
    const html = renderView()
    expect(html).toContain('发言1')
    expect(html).not.toContain(t('ConversationChat.chatHistoryLoadFailed'))
    expect(html).not.toContain(t('Common.retry'))
    expect(html).not.toContain(loadingText)
  })

  it('shows pushed posts and clears the failure when a live push arrives', async () => {
    const first = loadDiscussionPosts(group.id)
    requests[0]!.deferred.reject(new Error('offline'))
    await first
    expect(useDiscussionPostLoads.getState()[group.id]?.status).toBe('failed')

    receiveDiscussionPosts(group.id, [post(1)])
    expect(useDiscussionPostLoads.getState()[group.id]?.status).toBe('loaded')
    expect(useDiscussionPosts.getState()[group.id]?.map((each) => each.text)).toEqual(['发言1'])
    const html = renderView()
    expect(html).toContain('发言1')
    expect(html).not.toContain(t('ConversationChat.chatHistoryLoadFailed'))
    expect(html).not.toContain(t('Common.retry'))
    expect(html).not.toContain(loadingText)
  })

  it('keeps a push that arrives while the read is in flight and merges the answer when it lands', async () => {
    const first = loadDiscussionPosts(group.id)
    receiveDiscussionPosts(group.id, [post(2)])
    expect(useDiscussionPostLoads.getState()[group.id]?.status).toBe('loaded')
    expect(useDiscussionPosts.getState()[group.id]?.map((each) => each.text)).toEqual(['发言2'])

    requests[0]!.deferred.resolve([post(1), post(2)])
    await first
    expect(useDiscussionPostLoads.getState()[group.id]?.status).toBe('loaded')
    expect(useDiscussionPosts.getState()[group.id]?.map((each) => each.text)).toEqual(['发言1', '发言2'])
  })

  it('keeps showing a push that arrived during a retry even when that retry also fails', async () => {
    const first = loadDiscussionPosts(group.id)
    requests[0]!.deferred.reject(new Error('offline'))
    await first
    expect(useDiscussionPostLoads.getState()[group.id]?.status).toBe('failed')

    const retry = loadDiscussionPosts(group.id)
    receiveDiscussionPosts(group.id, [post(2)])
    expect(useDiscussionPostLoads.getState()[group.id]?.status).toBe('loaded')
    requests[1]!.deferred.reject(new Error('still offline'))
    await retry
    expect(useDiscussionPostLoads.getState()[group.id]?.status).toBe('loaded')
    expect(useDiscussionPosts.getState()[group.id]?.map((each) => each.text)).toEqual(['发言2'])
    expect(renderView()).toContain('发言2')
  })

  it('still ignores a push for a chat nobody has opened', () => {
    receiveDiscussionPosts(group.id, [post(1)])
    expect(useDiscussionPosts.getState()[group.id]).toBeUndefined()
    expect(useDiscussionPostLoads.getState()[group.id]).toBeUndefined()
  })

  it('keeps chats apart when switching and ignores an answer for a superseded read', async () => {
    const other = Discussion.parse({ ...group, id: id(4), title: '另一个群聊' })
    useCore.setState({ discussions: { [group.id]: group, [other.id]: other } })

    const first = loadDiscussionPosts(group.id)
    const second = loadDiscussionPosts(other.id)
    expect(requests.map((each) => each.id)).toEqual([group.id, other.id])
    requests[0]!.deferred.resolve([post(1)])
    requests[1]!.deferred.resolve([post(2, { text: '别人的发言' })])
    await Promise.all([first, second])
    expect(useDiscussionPosts.getState()[group.id]?.map((each) => each.text)).toEqual(['发言1'])
    expect(useDiscussionPosts.getState()[other.id]?.map((each) => each.text)).toEqual(['别人的发言'])

    // A chat forgotten while its read is in flight does not come back when the answer lands.
    const third = loadDiscussionPosts(other.id)
    expect(requests).toHaveLength(3)
    forgetDiscussionPosts(other.id)
    requests[2]!.deferred.resolve([post(3)])
    await third
    expect(useDiscussionPosts.getState()[other.id]).toBeUndefined()
    expect(useDiscussionPostLoads.getState()[other.id]).toBeUndefined()
    expect(useDiscussionPosts.getState()[group.id]?.map((each) => each.text)).toEqual(['发言1'])
  })

  it('does not let an earlier read overwrite the answer of a newer one', async () => {
    const first = loadDiscussionPosts(group.id)
    receiveDiscussionPosts(group.id, [post(2)])
    const retry = loadDiscussionPosts(group.id)
    expect(requests).toHaveLength(2)

    requests[1]!.deferred.resolve([post(2), post(3)])
    await retry
    expect(useDiscussionPosts.getState()[group.id]?.map((each) => each.text)).toEqual(['发言2', '发言3'])

    requests[0]!.deferred.resolve([post(1), post(2)])
    await first
    expect(useDiscussionPosts.getState()[group.id]?.map((each) => each.text)).toEqual(['发言2', '发言3'])
    expect(useDiscussionPostLoads.getState()[group.id]?.status).toBe('loaded')
  })
})

// No jsdom here: ChatFind's close paths only run in Electron. This reads the view to keep the
// find close callback wired to the restore rule the scroll helper tests cover.
describe('discussion find follow wiring', () => {
  const viewSource = readFileSync(new URL('./DiscussionView.tsx', import.meta.url), 'utf8')

  it('records follow state once when find opens and restores it from the end when find closes', () => {
    expect(viewSource).toContain('restoreAfterFind')
    expect(viewSource).toContain('atBottom')
    expect(viewSource).toContain('const findBefore = useRef<boolean | null>(null)')
    const find = viewSource.slice(viewSource.indexOf('const findBefore = useRef'), viewSource.indexOf('// A failed read waits'))
    expect(find).toContain('if (findBefore.current !== null) return')
    expect(find).toContain('findBefore.current = follow.current.following')
    expect(find).toContain('follow.current.pause()')
    expect(find).toContain('const wasFollowing = findBefore.current')
    expect(find).toContain('findBefore.current = null')
    expect(find).toContain('restoreAfterFind(wasFollowing, list.current !== null && atBottom(list.current))')
    expect(find).toContain("if (restore === 'resume') follow.current.resume()")
    expect(find).toContain("else if (restore === 'release') follow.current.scrollIntent()")
    // The view hands both callbacks to find; a close without the callback would leave it paused.
    expect(viewSource.match(/<ChatFind /g)).toHaveLength(1)
    expect(viewSource).toContain('onOpen={findOpened} onClose={findClosed}')
  })
})
