import { describe, expect, it } from 'vitest'
import { noticeAfterDiskRead, reconcileFileDisk, type FileDiskOutcome, type FileNotice } from './file-editor-disk'

type EditorState = { base: string; doc: string; kept: string | null; notice: FileNotice }

// Mirrors how FileSource applies one fresh read: adopting the disk text resets the base and the
// kept record, while keeping edits only updates the notice. `doc` otherwise changes only by typing.
const read = (current: EditorState, disk: string): { next: EditorState; outcome: FileDiskOutcome } => {
  const outcome = reconcileFileDisk({ base: current.base, doc: current.doc, disk, edited: current.doc !== current.base, kept: current.kept })
  const notice = noticeAfterDiskRead(current.notice, outcome)
  return {
    outcome,
    next: outcome.kind === 'keep' ? { ...current, notice } : { base: disk, doc: disk, kept: null, notice }
  }
}

const edited = (patch: Partial<EditorState> = {}): EditorState => ({ base: 'A', doc: 'B', kept: null, notice: null, ...patch })

describe('a fresh disk read in the file editor', () => {
  it('adopts the disk text with no unsaved edits and takes it as is when the editor already holds it', () => {
    expect(read({ base: 'A', doc: 'A', kept: null, notice: null }, 'B').outcome).toEqual({ kind: 'adopt' })
    expect(read(edited({ doc: 'C' }), 'C').outcome).toEqual({ kind: 'same' })
  })

  it('warns on the first disk change under unsaved edits', () => {
    const { next, outcome } = read(edited(), 'C')
    expect(outcome).toEqual({ kind: 'keep', warn: true })
    expect(next).toEqual({ base: 'A', doc: 'B', kept: null, notice: 'disk' })
  })

  it('lets the editor\'s own document equality decide whether there are unsaved edits', () => {
    // A CRLF file shown with the editor's configured line ending prints the same characters as the
    // disk text only after normalization; the document comparison still knows it is clean, so a
    // fresh disk read replaces it instead of reporting a change under supposed edits.
    expect(reconcileFileDisk({ base: 'a\r\nb', doc: 'a\nb', disk: 'c\nd', edited: false, kept: null })).toEqual({ kind: 'adopt' })
    // Real edits keep the editor's text and report the change.
    expect(reconcileFileDisk({ base: 'a\r\nb', doc: 'a\nX', disk: 'c\nd', edited: true, kept: null })).toEqual({ kind: 'keep', warn: true })
  })

  it('does not warn again for the same disk content after the user keeps their changes, but does for new content', () => {
    // Initial disk A, editor edited to B, refresh reads C: prompt.
    let state = read(edited(), 'C').next
    expect(state.notice).toBe('disk')
    // "Keep my changes": FileSource records the disk text it is showing and clears the notice.
    state = { ...state, kept: 'C', notice: null }
    // A later refresh delivers a new disk object with the same text C: no prompt.
    const repeated = read(state, 'C')
    expect(repeated.outcome).toEqual({ kind: 'keep', warn: false })
    expect(repeated.next.notice).toBeNull()
    // A different disk text D is still news.
    const changed = read(repeated.next, 'D')
    expect(changed.outcome).toEqual({ kind: 'keep', warn: true })
    expect(changed.next.notice).toBe('disk')
  })

  it('treats disk content equal to the base or the kept content as no new change', () => {
    // The disk still holds what the editor was loaded from: no change to report.
    expect(read(edited(), 'A').outcome).toEqual({ kind: 'keep', warn: false })
    // The disk holds the content the user already chose to keep: no new change.
    expect(read(edited({ kept: 'C' }), 'C').outcome).toEqual({ kind: 'keep', warn: false })
    // Anything else is a change the user has not accepted.
    expect(read(edited({ kept: 'C' }), 'D').outcome).toEqual({ kind: 'keep', warn: true })
  })

  it('reports the previously kept text again once a save cleared the kept record', () => {
    // Before the save: keeping edits against C would suppress C; after it, the base is B and kept is empty.
    expect(reconcileFileDisk({ base: 'B', doc: 'B2', disk: 'C', edited: true, kept: 'C' })).toEqual({ kind: 'keep', warn: false })
    const resumed = edited({ base: 'B', doc: 'B2' })
    const { next, outcome } = read(resumed, 'C')
    expect(outcome).toEqual({ kind: 'keep', warn: true })
    expect(next.notice).toBe('disk')
  })

  it('reports the previously kept text again once a reload cleared the kept record', () => {
    // A reload takes the disk text E as the new base and clears kept; editing E into E2 then makes C news.
    const reloaded = edited({ base: 'E', doc: 'E2' })
    const { next, outcome } = read(reloaded, 'C')
    expect(outcome).toEqual({ kind: 'keep', warn: true })
    expect(next.notice).toBe('disk')
    // The reload itself takes E as-is and settles any notice.
    expect(read({ base: 'E', doc: 'E', kept: 'C', notice: 'disk' }, 'E').outcome).toEqual({ kind: 'same' })
  })

  it('keeps a save conflict reported while edits remain and clears it when the editor adopts the disk text', () => {
    expect(noticeAfterDiskRead('conflict', { kind: 'keep', warn: true })).toBe('conflict')
    expect(noticeAfterDiskRead('conflict', { kind: 'keep', warn: false })).toBe('conflict')
    expect(noticeAfterDiskRead('conflict', { kind: 'same' })).toBeNull()
    expect(noticeAfterDiskRead('conflict', { kind: 'adopt' })).toBeNull()
  })

  it('clears a stale disk warning when the disk matches the base or the kept content, and raises it again otherwise', () => {
    const diskEdit = (current: FileNotice, disk = 'D') =>
      noticeAfterDiskRead(current, reconcileFileDisk({ base: 'A', doc: 'B', edited: true, kept: 'C', disk }))
    expect(diskEdit('disk', 'A')).toBeNull()
    expect(diskEdit('disk', 'C')).toBeNull()
    expect(diskEdit('disk')).toBe('disk')
    expect(diskEdit(null)).toBe('disk')
    expect(diskEdit(null, 'A')).toBeNull()
  })
})
