import { afterEach, expect, it } from 'vitest'
import { Discussion, type Conversation } from '@antumi/protocol'
import { addAnswerClip, addClip, clipDraft, compareClips, moveClip, pruneClips, removeClip, selectClips, useClips } from './work-clips'
import { diffRows } from './unified-diff'

const c: Conversation = {
  id: 'c', title: 'Review', titleLocked: false, agent: 'claude', workspacePath: '/work',
  projectPaths: ['/private/repo'], managedWorkspace: false, sessionId: 's', createdAt: 0, updatedAt: 1, taskId: null
}
const chats = { c, d: { ...c, id: 'd', title: 'Next' } }
const items = () => useClips.getState().items
afterEach(() => pruneClips({}))

it('keeps the exact visible reply, deduplicates it and drafts without submitting', () => {
  expect(addClip(c, 'block', 'one\n  two')).toBe(true)
  addClip(c, 'block', 'one\n  two')
  expect(items()).toHaveLength(1)
  expect(clipDraft(items(), chats)).toEqual({ title: 'Review', details: '## Review\n\none\n  two', repos: c.projectPaths, agent: c.agent })
  removeClip(items()[0]!.id)
  expect(clipDraft(items(), chats)).toBeNull()
})

it('respects selection and ordering, clearing implicit agent and repo choices across conversations', () => {
  addClip(c, null, 'first')
  addClip(chats.d, null, 'second')
  const id = items()[1]!.id
  moveClip(id, -1)
  moveClip(id, -1)
  expect(clipDraft(items(), chats)).toMatchObject({ details: '## Next\n\nsecond\n\n---\n\n## Review\n\nfirst', agent: null, repos: [] })
  selectClips(false, id)
  expect(clipDraft(items(), chats)?.details).not.toContain('second')
  selectClips(false)
  expect(clipDraft(items(), chats)).toBeNull()
})

it('rejects ineligible conversations and forgets removed or archived sources and old connections', () => {
  expect(addClip({ ...c, taskId: 't' }, null, 'never')).toBe(false)
  expect(addClip({ ...c, archivedAt: 4 }, null, 'never')).toBe(false)
  addClip(c, null, 'kept')
  addClip(chats.d, null, 'old')
  pruneClips({ c })
  expect(items()).toHaveLength(1)
  pruneClips({ c: { ...c, archivedAt: 4 } })
  expect(items()).toHaveLength(0)
  addClip(c, null, 'local')
  pruneClips({})
  expect(items()).toHaveLength(0)
})

it('fails explicitly at both capacity limits without evicting previous work', () => {
  expect(addClip(c, null, 'x'.repeat(300001))).toBe(false)
  for (let i = 0; i < 40; i++) expect(addClip(c, null, String(i))).toBe(true)
  expect(addClip(c, null, 'overflow')).toBe(false)
  expect(items()[0]?.text).toBe('0')
})

it('compares group answers without exposing anonymous names or carrying group permissions into a task', () => {
  const member = { agent: 'claude', id: crypto.randomUUID(), conversationId: crypto.randomUUID(), name: 'Reviewer', role: 'Private notes', model: null, effort: null, status: 'idle' }
  const group = Discussion.parse({
    id: crypto.randomUUID(), title: 'Review', topic: 'Private question', projectPaths: ['/private'],
    members: [member], formerMembers: [], chairId: member.id, maxRounds: 1, anonymous: false,
    state: 'paused', step: 'round', round: 1, lastRound: 1, pinnedAt: null, createdAt: 1, updatedAt: 1
  })
  const post = { id: crypto.randomUUID(), discussionId: group.id, memberId: member.id, kind: 'opening', text: 'Answer', state: 'done' } as const
  const groups = { [group.id]: group }
  expect(addAnswerClip(group, { ...post, state: 'failed' })).toBe(false)
  expect(addAnswerClip(group, { ...post, discussionId: 'gone' })).toBe(false)
  expect(addAnswerClip(group, { ...post, kind: 'user' })).toBe(false)
  expect(addAnswerClip(group, post)).toBe(true)
  addAnswerClip(group, post)
  expect(items()).toHaveLength(1)
  expect(clipDraft(items(), chats, groups)).toMatchObject({ details: '## Review · Reviewer\n\nAnswer', repos: [], agent: null })
  group.anonymous = true
  addClip(c, 'block', 'Other')
  expect(clipDraft(items(), chats, groups)).toMatchObject({ details: '## Review · A\n\nAnswer\n\n---\n\n## Review\n\nOther', repos: [], agent: null })
  pruneClips(chats, { [group.id]: { ...group, archivedAt: 2 } })
  expect(items().map(item => item.source)).toEqual(['c'])
})

it('compares in either direction without losing blank lines, repeats or apparent diff headers', () => {
  const a = 'A\n-- old\n\nA\nB\n'
  const b = 'A\n++ new\n\nA\nB'
  for (const [left, right] of [[a, b], [b, a], [a, a]] as const) {
    const diff = compareClips(left, right.replaceAll('\n', '\r\n'))!
    const rows = diffRows(diff.patch)
    expect(rows.filter(r => r.oldLine !== null).map(r => r.text.slice(1)).join('\n')).toBe(left)
    expect(rows.filter(r => r.newLine !== null).map(r => r.text.slice(1)).join('\n')).toBe(right)
    expect(diff.added).toBe(left === right ? 0 : left === a ? 1 : 2)
    expect(diff.removed).toBe(left === right ? 0 : left === a ? 2 : 1)
  }
})

it('bounds line comparison work while preserving single long lines', () => {
  const lines = 'line\n'.repeat(999) + 'end'
  expect(compareClips(lines, lines)).toMatchObject({ added: 0, removed: 0 })
  expect(compareClips(lines, lines + '\n')).toBeNull()
  expect(compareClips('a'.repeat(149999), 'b'.repeat(149999))).toMatchObject({ added: 1, removed: 1 })
})
