// Modified for Curia; see MODIFICATIONS.md.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { composerDraft, EMPTY_DRAFT, saveComposerDraft, beginComposerWork, finishComposerWork, composerPending, forgetComposerDraft, updateComposerDraft } from './composer-drafts'

const mention = {
  start: 2,
  end: 6,
  target: { kind: 'file' as const, path: '/repo/src/a.ts', relative: 'src/a.ts' }
}

afterEach(() => {
  saveComposerDraft('one', EMPTY_DRAFT)
  saveComposerDraft('two', EMPTY_DRAFT)
  saveComposerDraft(null, EMPTY_DRAFT)
})

describe('composer drafts', () => {
  it('keeps text and mentions separately for every conversation', () => {
    saveComposerDraft('one', { text: '看 a.ts', mentions: [mention], images: [] })
    saveComposerDraft('two', { text: '另一个输入', mentions: [], images: [] })

    expect(composerDraft('one')).toEqual({ text: '看 a.ts', mentions: [mention], images: [] })
    expect(composerDraft('two')).toEqual({ text: '另一个输入', mentions: [], images: [] })
    expect(composerDraft('missing')).toEqual(EMPTY_DRAFT)
  })

  it('keeps a new conversation separate and drops a sent draft', () => {
    saveComposerDraft(null, { text: '第一条消息', mentions: [], images: [] })
    saveComposerDraft('one', { text: '下一条消息', mentions: [], images: [] })

    saveComposerDraft('one', EMPTY_DRAFT)

    expect(composerDraft('one')).toEqual(EMPTY_DRAFT)
    expect(composerDraft(null).text).toBe('第一条消息')
  })

  it('keeps the same submission pending across remounts and unrelated work until its own finish', () => {
    const send = beginComposerWork(null, 'sending', 1)
    const other = beginComposerWork(null, 'pasting', 1)
    finishComposerWork(other)
    expect(composerPending(null).sending).toBe(1)
    expect(composerPending('another').sending).toBe(0)
    expect(finishComposerWork(send)).toBe(true)
    expect(composerPending(null).sending).toBe(0)
  })

  it('owns pending work by draft and commits against its latest value', () => {
    const image = { id: `${'a'.repeat(64)}.png`, width: 1, height: 1 }
    saveComposerDraft('one', { ...EMPTY_DRAFT, text: 'first' })
    const imageWork = beginComposerWork('one', 'uploading', 1)
    const fileWork = beginComposerWork('two', 'pasting', 1)
    updateComposerDraft('one', (draft) => ({ ...draft, text: 'latest' }))
    expect(composerPending('one').uploading).toBe(1)
    expect(composerPending('two').pasting).toBe(1)
    expect(finishComposerWork(imageWork, (draft) => ({ ...draft, images: [image] }))).toBe(true)
    expect(composerDraft('one')).toMatchObject({ text: 'latest', images: [image] })
    expect(composerPending('one').uploading).toBe(0)
    expect(composerPending('two').pasting).toBe(1)
    finishComposerWork(fileWork, (draft) => ({ ...draft, text: 'remote file' }))
    expect(composerDraft('two').text).toBe('remote file')
  })

  it('invalidates late completion on explicit clear and deletion without consuming a newer operation', () => {
    const old = beginComposerWork('one', 'uploading', 1)
    saveComposerDraft('one', EMPTY_DRAFT)
    const newer = beginComposerWork('one', 'uploading', 1)
    expect(finishComposerWork(old, (draft) => ({ ...draft, text: 'late' }))).toBe(false)
    expect(composerPending('one').uploading).toBe(1)
    expect(composerDraft('one')).toEqual(EMPTY_DRAFT)
    forgetComposerDraft('one')
    expect(finishComposerWork(newer, (draft) => ({ ...draft, text: 'deleted' }))).toBe(false)
    expect(composerDraft('one')).toEqual(EMPTY_DRAFT)
  })

  it('restores valid drafts despite one obsolete or damaged entry', async () => {
    vi.stubGlobal('localStorage', {
      getItem: () => JSON.stringify({
        'conversation:a': { text: 'untouched', mentions: [] },
        'conversation:b': { text: 'invalid', mentions: 'bad' },
        'new-conversation': { text: 'new draft', mentions: [], images: [] }
      }),
      setItem: () => {}
    })
    try {
      vi.resetModules()
      const restored = await import('./composer-drafts')
      expect(restored.composerDraft('a').text).toBe('untouched')
      expect(restored.composerDraft('b')).toEqual(EMPTY_DRAFT)
      expect(restored.composerDraft(null).text).toBe('new draft')
    } finally { vi.unstubAllGlobals() }
  })

  it('keeps attached images, even with no text', () => {
    const image = { id: `${'a'.repeat(64)}.png`, width: 640, height: 480 }
    saveComposerDraft('one', { text: '看这张图', mentions: [], images: [image] })
    saveComposerDraft('two', { text: '', mentions: [], images: [image] })

    expect(composerDraft('one').images).toEqual([image])
    expect(composerDraft('two')).toEqual({ text: '', mentions: [], images: [image] })
  })

  it('restores a draft after the module reloads', async () => {
    const stored = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => stored.set(key, value)
    })

    try {
      localStorage.setItem('antumi.composer-drafts', JSON.stringify({
        'conversation:reloaded': { text: '窗口重开后还在', mentions: [] },
        'conversation:reference': { text: '看 鉴权方案', mentions: [{ start: 2, end: 6, target: { kind: 'conversation', id: 'aaaaaaaa-0000-4000-8000-000000000001', title: '鉴权方案' } }], images: [] }
      }))
      vi.resetModules()
      const reloaded = await import('./composer-drafts')

      // Kept before drafts held images.
      expect(reloaded.composerDraft('reloaded')).toEqual({ text: '窗口重开后还在', mentions: [], images: [] })
      expect(reloaded.composerDraft('reference').mentions[0]?.target).toEqual({ kind: 'conversation', id: 'aaaaaaaa-0000-4000-8000-000000000001', title: '鉴权方案' })
      reloaded.saveComposerDraft('reloaded', EMPTY_DRAFT)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
