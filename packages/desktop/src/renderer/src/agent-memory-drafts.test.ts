import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const values = new Map<string, string>()
beforeEach(() => {
  vi.resetModules()
  values.clear()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value)
  })
})
afterEach(() => vi.unstubAllGlobals())

const memory = (id: string, text = '旧内容') => ({ id, text })

describe('agent memory drafts', () => {
  it('keeps a typed entry across reloads, apart per agent and per entry', async () => {
    const first = await import('./agent-memory-drafts')
    first.saveMemoryDraft('profile-a', 'new', { text: '全局约定：提交信息用英文', project: null })
    first.saveMemoryDraft('profile-a', 'memory-1', { text: '改后的内容', project: '/work/shop-web' })
    first.saveMemoryDraft('profile-b', 'new', { text: '另一个智能体', project: null })
    vi.resetModules()
    const reloaded = await import('./agent-memory-drafts')
    expect(reloaded.readMemoryDraft('profile-a', 'new')).toEqual({ text: '全局约定：提交信息用英文', project: null })
    expect(reloaded.readMemoryDraft('profile-a', 'memory-1')).toEqual({ text: '改后的内容', project: '/work/shop-web' })
    expect(reloaded.readMemoryDraft('profile-b', 'new')).toEqual({ text: '另一个智能体', project: null })
    expect(reloaded.readMemoryDraft('profile-a', 'memory-2')).toBeNull()
    expect(reloaded.readMemoryDraft('profile-c', 'new')).toBeNull()
  })

  it('clears only the entry kept or discarded, and drops every draft of a cleared agent', async () => {
    const drafts = await import('./agent-memory-drafts')
    drafts.saveMemoryDraft('profile-a', 'new', { text: '新条目', project: null })
    drafts.saveMemoryDraft('profile-a', 'memory-1', { text: '改后的内容', project: null })
    drafts.saveMemoryDraft('profile-b', 'new', { text: '别的智能体', project: null })
    // Saving keeps the entry's words in core and drops its draft; cancelling drops only its draft.
    drafts.saveMemoryDraft('profile-a', 'new', null)
    drafts.saveMemoryDraft('profile-a', 'memory-1', null)
    vi.resetModules()
    const reloaded = await import('./agent-memory-drafts')
    expect(reloaded.readMemoryDraft('profile-a', 'new')).toBeNull()
    expect(reloaded.readMemoryDraft('profile-a', 'memory-1')).toBeNull()
    expect(reloaded.readMemoryDraft('profile-b', 'new')).toEqual({ text: '别的智能体', project: null })
    reloaded.clearMemoryDrafts('profile-b')
    expect(reloaded.readMemoryDraft('profile-b', 'new')).toBeNull()
  })

  it('reopens the new entry draft first, else the draft of an entry still listed', async () => {
    const drafts = await import('./agent-memory-drafts')
    drafts.saveMemoryDraft('profile-a', 'memory-2', { text: '改后的内容', project: null })
    expect(drafts.restoredMemoryEntry('profile-a', [memory('memory-1'), memory('memory-2')])).toBe('memory-2')
    // An entry deleted elsewhere has nowhere to show, so it does not open a form.
    expect(drafts.restoredMemoryEntry('profile-a', [memory('memory-1')])).toBeNull()
    expect(drafts.restoredMemoryEntry('profile-b', [memory('memory-1')])).toBeNull()
    drafts.saveMemoryDraft('profile-a', 'new', { text: '新条目', project: null })
    expect(drafts.restoredMemoryEntry('profile-a', [memory('memory-1'), memory('memory-2')])).toBe('new')
  })

  it('ignores old or damaged stored entries without losing valid drafts', async () => {
    values.set('antumi.agent-memory-drafts', JSON.stringify({
      'profile-a': {
        legacy: 'just the words, as an older shape might keep them',
        broken: { text: 1, project: null },
        valid: { text: '保留下来的内容', project: null }
      },
      brokenProfile: 'not an object'
    }))
    const drafts = await import('./agent-memory-drafts')
    expect(drafts.readMemoryDraft('profile-a', 'legacy')).toBeNull()
    expect(drafts.readMemoryDraft('profile-a', 'broken')).toBeNull()
    expect(drafts.readMemoryDraft('profile-a', 'valid')).toEqual({ text: '保留下来的内容', project: null })
    // A value without a project is usable as everywhere.
    values.set('antumi.agent-memory-drafts', JSON.stringify({ 'profile-a': { old: { text: '没有范围' } } }))
    vi.resetModules()
    const older = await import('./agent-memory-drafts')
    expect(older.readMemoryDraft('profile-a', 'old')).toEqual({ text: '没有范围', project: null })
    // Unreadable JSON is no drafts, and the next save replaces it with a usable store.
    values.set('antumi.agent-memory-drafts', '{not json')
    vi.resetModules()
    const corrupted = await import('./agent-memory-drafts')
    expect(corrupted.readMemoryDraft('profile-a', 'old')).toBeNull()
    expect(corrupted.saveMemoryDraft('profile-a', 'new', { text: '重新开始', project: null })).toBe(true)
    expect(corrupted.readMemoryDraft('profile-a', 'new')).toEqual({ text: '重新开始', project: null })
  })

  it('retains work in memory and reports blocked persistence', async () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw Error('blocked') }, setItem: () => { throw Error('blocked') } })
    const drafts = await import('./agent-memory-drafts')
    expect(drafts.saveMemoryDraft('profile-a', 'new', { text: '停用存储也要保住', project: null })).toBe(false)
    expect(drafts.readMemoryDraft('profile-a', 'new')).toEqual({ text: '停用存储也要保住', project: null })
  })

  it('does not replace a newer memory draft with stale disk data when writes fail', async () => {
    values.set('antumi.agent-memory-drafts', JSON.stringify({ 'profile-a': { new: { text: '盘上的旧草稿', project: null } } }))
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: () => { throw Error('quota exceeded') }
    })
    const drafts = await import('./agent-memory-drafts')
    expect(drafts.readMemoryDraft('profile-a', 'new')).toEqual({ text: '盘上的旧草稿', project: null })
    expect(drafts.saveMemoryDraft('profile-a', 'new', { text: '刚输入的新内容', project: null })).toBe(false)
    expect(drafts.readMemoryDraft('profile-a', 'new')).toEqual({ text: '刚输入的新内容', project: null })
    drafts.saveMemoryDraft('profile-a', 'new', null)
    expect(drafts.readMemoryDraft('profile-a', 'new')).toBeNull()
  })

  it('keeps memory drafts when profile drafts of the same agent are saved or cleared', async () => {
    const memoryDrafts = await import('./agent-memory-drafts')
    const profileDrafts = await import('./agent-profile-drafts')
    memoryDrafts.saveMemoryDraft('profile-a', 'new', { text: '没保存的记忆', project: null })
    profileDrafts.saveProfileDraft('profile-a', { name: 'Researcher', agent: 'codex', instructions: '改过的资料' })
    profileDrafts.saveProfileDraft('profile-a', null)
    vi.resetModules()
    const reloaded = await import('./agent-memory-drafts')
    expect(reloaded.readMemoryDraft('profile-a', 'new')).toEqual({ text: '没保存的记忆', project: null })
    expect(values.has('antumi.agent-profile-drafts')).toBe(true)
    expect(values.has('antumi.agent-memory-drafts')).toBe(true)
  })

  it('treats unchanged words as no draft and typed words as a draft', async () => {
    const { memoryDraftOf } = await import('./agent-memory-drafts')
    expect(memoryDraftOf(null, '', null)).toBeNull()
    expect(memoryDraftOf(null, '   ', '/work/shop-web')).toBeNull()
    expect(memoryDraftOf(null, '新条目', '/work/shop-web')).toEqual({ text: '新条目', project: '/work/shop-web' })
    expect(memoryDraftOf({ text: '旧内容' }, '旧内容', null)).toBeNull()
    expect(memoryDraftOf({ text: '旧内容' }, '改过的内容', '/work/shop-web')).toEqual({ text: '改过的内容', project: '/work/shop-web' })
    expect(memoryDraftOf({ text: '旧内容' }, '', null)).toEqual({ text: '', project: null })
  })
})
