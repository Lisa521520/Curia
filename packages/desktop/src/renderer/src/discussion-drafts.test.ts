import { describe, expect, it, vi } from 'vitest'
import { createDiscussionDraftStore, discussionDraftKey, newDiscussionDraftKey, type DiscussionDraftData } from './discussion-drafts'

const draft = (text = ''): DiscussionDraftData => ({ text, images: [], files: [], asTopic: false })
function memory() {
  let value: string | null = null
  return { getItem: () => value, setItem: (_key: string, next: string) => { value = next } }
}
const image = { id: 'a'.repeat(64) + '.png', width: 20, height: 10 }
describe('group drafts', () => {
  it('keeps existing discussion text, mode and attachments separate and reloadable', () => {
    const storage = memory()
    const store = createDiscussionDraftStore(storage)
    const a = discussionDraftKey('one'), b = discussionDraftKey('two')
    store.update(a, () => ({ ...draft('first unfinished'), asTopic: true, images: [image], files: ['/tmp/notes.txt'] }))
    store.update(b, () => draft('second unfinished'))
    expect(store.get(a).data.text).toBe('first unfinished')
    const restored = createDiscussionDraftStore(storage)
    expect(restored.get(a).data).toEqual(store.get(a).data)
    expect(restored.get(b).data.text).toBe('second unfinished')
  })

  it('consumes an incoming mode transfer once, preserving newer edits on remount', () => {
    const store = createDiscussionDraftStore(memory())
    const key = newDiscussionDraftKey()
    const carry = {}
    store.seed(key, { ...draft('from single'), teamId: 'team', projects: ['/tmp'] }, carry)
    store.update(key, (old) => ({ ...old, text: 'edited group' }))
    expect(store.seed(key, draft('stale transfer'), carry).data).toMatchObject({ text: 'edited group', teamId: 'team', projects: ['/tmp'] })
    store.seed(key, draft('new transfer'), {})
    expect(store.get(key).data.text).toBe('new transfer')
  })

  it('keeps pending attachments and their eventual result with the original draft across pane switches', async () => {
    const store = createDiscussionDraftStore(memory())
    const key = discussionDraftKey('one')
    store.update(key, () => draft('notes'))
    const receive = vi.fn()
    let finish!: () => void
    const pending = new Promise<void>((resolve) => { finish = resolve })
    store.runtime(key, (entry) => ({ uploading: entry.uploading + 1, putting: entry.putting + 1 }))
    const completed = pending.then(() => {
      store.update(key, (data) => ({ ...data, images: [image], files: ['/tmp/notes.txt'] }))
      store.runtime(key, (entry) => ({ uploading: entry.uploading - 1, putting: entry.putting - 1 }))
    })
    const off = store.subscribe(receive)
    off() // old pane unmounted
    expect(store.get(key)).toMatchObject({ uploading: 1, putting: 1 })
    store.update(discussionDraftKey('two'), () => draft('other'))
    finish()
    await completed
    expect(receive).not.toHaveBeenCalled()
    expect(store.get(key)).toMatchObject({ data: { text: 'notes', images: [image], files: ['/tmp/notes.txt'] }, uploading: 0, putting: 0 })
    expect(store.get(discussionDraftKey('two')).data.text).toBe('other')
  })

  it('does not clear a pending send on remount and clears only its own draft after success', () => {
    const storage = memory()
    const store = createDiscussionDraftStore(storage)
    const a = newDiscussionDraftKey(), b = discussionDraftKey('two')
    store.update(a, () => draft('unsent'))
    store.update(b, () => draft('other'))
    store.runtime(a, () => ({ busy: true }))
    expect(store.seed(a, draft('new carry'), {}).data.text).toBe('unsent')
    store.runtime(a, () => ({ busy: false })) // failed send
    expect(createDiscussionDraftStore(storage).get(a).data.text).toBe('unsent')
    store.clear(a) // successful send
    expect(createDiscussionDraftStore(storage).get(a).data.text).toBe('')
    expect(createDiscussionDraftStore(storage).get(b).data.text).toBe('other')
  })
})
