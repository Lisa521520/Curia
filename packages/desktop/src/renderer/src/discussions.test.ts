// Modified for Curia; see MODIFICATIONS.md.
import { describe, expect, it } from 'vitest'
import type { DiscussionPost } from '@antumi/protocol'
import { defaultMemberName, discussionMemberNames, discussionMentionParts, discussionRecipients, freeDiscussionName, discussionProgress, EVERYONE, mentionChoices, mentionedMembers, mentionQuery, mergePosts } from './discussions'

const post = (sequence: number, patch: Partial<DiscussionPost> = {}): DiscussionPost => ({
  id: `00000000-0000-4000-8000-${String(sequence).padStart(12, '0')}`, discussionId: '00000000-0000-4000-8000-000000000100',
  sequence, round: 1, memberId: null, kind: 'user', text: `p${sequence}`, mentions: [], topic: false, state: 'done', error: null, stage: null, version: null, verdict: null, createdAt: 0, updatedAt: sequence,
  ...patch
})

describe('group chat helpers', () => {
  it('builds mentionable names from the DSH model without the internal provider ID', () => {
    expect(defaultMemberName('dsh', '["antumi-custom-123","kimi-k3.1-pro"]')).toBe('kimi-k3.1-pro')
    expect(defaultMemberName('codex', null)).toBe('Codex')
    expect(defaultMemberName('dsh', 'x'.repeat(70))).toHaveLength(60)
  })
  it('makes repeated automatic names distinct without renaming explicit names', () => {
    expect(discussionMemberNames([
      { agent: 'codex', name: null },
      { agent: 'codex', name: 'Codex' },
      { agent: 'codex', name: null },
      { agent: 'dsh', model: '["antumi-test-kimi","kimi-k3.1-pro"]', name: null },
      { agent: 'dsh', model: '["antumi-test-kimi","kimi-k3.1-pro"]', name: null }
    ])).toEqual(['Codex 2', 'Codex', 'Codex 3', 'kimi-k3.1-pro', 'kimi-k3.1-pro 2'])
    expect(freeDiscussionName('a'.repeat(60), ['A'.repeat(60)])).toHaveLength(60)
  })
  it('merges posts by id in sequence order, keeping the newest revision', () => {
    const pending = post(2, { state: 'pending', updatedAt: 5 })
    const merged = mergePosts([post(3), pending], [post(1), { ...pending, state: 'done', text: 'said', updatedAt: 9 }])
    expect(merged.map((each) => [each.sequence, each.state])).toEqual([[1, 'done'], [2, 'done'], [3, 'done']])
    expect(mergePosts(merged, [{ ...pending, updatedAt: 1 }])[1]?.text).toBe('said')
  })

  it('reads @names, the longer of two names that share a start first', () => {
    const members = [{ id: 'a', name: 'Claude' }, { id: 'b', name: 'Claude · opus' }, { id: 'c', name: 'Codex' }]
    expect(mentionedMembers('@Claude · opus why?', members)).toEqual(['b'])
    expect(mentionedMembers('@Claude and @Codex', members)).toEqual(['a', 'c'])
    expect(mentionedMembers('no one', members)).toEqual([])
  })

  it('reads @所有人 as every member', () => {
    const members = [{ id: 'a', name: 'Claude' }, { id: 'c', name: 'Codex' }]
    expect(mentionedMembers('@所有人 再想想', members)).toEqual(['a', 'c'])
    expect(mentionedMembers('请看：@Everyone，收到吗？', members)).toEqual(['a', 'c'])
    expect(mentionedMembers('（@所有人）', members)).toEqual(['a', 'c'])
  })

  it.each(['所有人', 'Everyone', 'Ann'])('keeps an explicit selection of %s before matching a longer member name', (name) => {
    const members = [{ id: 'b', name }, { id: 'c', name: name + ' hello' }]
    const text = '@' + name + ' hello'
    const pick = { start: 0, end: 1 + name.length, memberId: 'b' }
    expect(discussionRecipients(text, members).ids).toEqual(['c'])
    expect(discussionRecipients(text, members, [pick])).toEqual({ ids: ['b'], ambiguous: null })
    expect(discussionRecipients(text, members.slice(1), [pick]).ambiguous?.name).toBe(name)
    if (name !== 'Ann') expect(discussionRecipients(text, members, [{ ...pick, memberId: null }]).ids).toEqual(['b', 'c'])
  })

  it.each(['所有人', 'Everyone', 'EVERYONE'])('requires an explicit choice when a member is named %s', (name) => {
    const members = [{ id: 'a', name: 'Ann' }, { id: 'b', name }, { id: 'c', name: 'Cid' }]
    const tag = '@' + name
    const text = 'Hi ' + tag + '!'
    const range = { start: 3, end: 3 + tag.length }
    expect(discussionRecipients(text, members)).toEqual({ ids: [], ambiguous: { name, ...range } })
    const personal = { ...range, memberId: 'b' }
    expect(discussionRecipients(text, members, [personal])).toEqual({ ids: ['b'], ambiguous: null })
    expect(discussionRecipients(text + ' @Cid', members, [personal]).ids).toEqual(['b', 'c'])
    expect(discussionRecipients(text, members, [{ ...range, memberId: null }])).toEqual({ ids: ['a', 'b', 'c'], ambiguous: null })
    const withoutMember = members.filter((each) => each.id !== 'b')
    expect(discussionRecipients(text, withoutMember, [personal])).toEqual({ ids: [], ambiguous: { name, ...range } })
    expect(discussionRecipients(text, withoutMember)).toEqual({ ids: ['a', 'c'], ambiguous: null })
  })

  it('uses complete names outside email addresses with the same start as the picker', () => {
    const members = [{ id: 'a', name: 'Bob' }, { id: 'b', name: '小林' }, { id: 'c', name: 'C++' }]
    for (const text of ['联系 qa@Bob.com', 'qa@everyone.com', '@Bobby', '@Bob.com', '@Bob-2', '@everyoneElse', '@所有人类', '@小林子']) {
      expect(mentionedMembers(text, members)).toEqual([])
    }
    expect(mentionQuery('qa@Bo', 5)).toBeNull()
    expect(mentionQuery('请看：@Bo', 6)).toEqual({ start: 3, query: 'Bo' })
    expect(mentionedMembers('请看：@小林，@C++! @Bob. @Bob', members)).toEqual(['a', 'b', 'c'])
    expect(discussionMentionParts('qa@Bob.com，@Bob！', ['Bob'])).toEqual([
      { text: 'qa@Bob.com，' }, { text: '@Bob', name: 'Bob' }, { text: '！' }
    ])
  })

  it('finds the @ being typed at the caret, as one word after a space or at the start', () => {
    expect(mentionQuery('@Cl', 3)).toEqual({ start: 0, query: 'Cl' })
    expect(mentionQuery('好的 @', 4)).toEqual({ start: 3, query: '' })
    expect(mentionQuery('a@b', 3)).toBeNull()
    expect(mentionQuery('@Claude 你', 9)).toBeNull()
    expect(mentionQuery('@Claude 你', 4)).toEqual({ start: 0, query: 'Cla' })
  })

  it('offers everyone first, then the members a query matches', () => {
    const members = [{ name: 'Claude' }, { name: 'Codex' }]
    expect(mentionChoices(members, '')).toEqual([EVERYONE, ...members])
    expect(mentionChoices(members, 'co')).toEqual([{ name: 'Codex' }])
    expect(mentionChoices(members, '所')).toEqual([EVERYONE])
  })

  it('says where the discussion stands', () => {
    expect(discussionProgress({ state: 'running', step: 'round', round: 2, lastRound: 3, topicStart: 0 })).toBe('第 2 / 3 轮')
    expect(discussionProgress({ state: 'pausing', step: 'round', round: 1, lastRound: 3, topicStart: 0 })).toBe('第 1 / 3 轮 · 本轮结束后暂停')
    expect(discussionProgress({ state: 'running', step: 'summary', round: 2, lastRound: 2, topicStart: 0 })).toBe('总结')
    // A new topic's rounds count from where it began.
    expect(discussionProgress({ state: 'running', step: 'round', round: 4, lastRound: 5, topicStart: 2 })).toBe('第 2 / 3 轮')
    expect(discussionProgress({ state: 'done', step: 'summary', round: 2, lastRound: 2, topicStart: 0 })).toBe('已总结')
  })

  it("says where a review stands by its draft and step", () => {
    const at = (round: number, state: 'running' | 'paused' | 'done' = 'running', step: 'round' | 'summary' = 'round') => discussionProgress({ format: 'review', state, step, round, lastRound: 6, topicStart: 0 })
    expect(at(1)).toBe('起草中')
    expect(at(2)).toBe('第 1 版评审中')
    expect(at(3)).toBe('修订第 2 版')
    expect(at(4, 'paused')).toBe('第 2 版评审中 · 已暂停')
    expect(at(4, 'running', 'summary')).toBe('整理定稿')
    expect(at(4, 'done', 'summary')).toBe('已定稿')
  })
})

