// Modified for Curia; see MODIFICATIONS.md.
import { describe, expect, it } from 'vitest'
import { MAX_DISCUSSION_CONCURRENCY, MAX_DISCUSSION_FILES, DEFAULT_DISCUSSION_REQUIREMENTS, DiscussionCreate, DiscussionFormatAsk, DiscussionMember, MAX_DISCUSSION_REQUIREMENTS, checkAddDiscussionMember, checkDiscussionAction, checkEditDiscussionProjects, checkArchiveDiscussion, checkNewDiscussionTopic, checkRemoveDiscussionMember, checkDiscussionMention, checkDiscussionPost, currentTopic, memberLetter, reviewRound, reviewSteps } from './discussion'
import { rpcSchemas } from './rpc'
import { ParallelQuestion } from './discussion'

describe('discussion requirements', () => {
  const create = { topic: 'Compare caches', projectPaths: [], members: [{ agent: 'claude', name: 'Ann' }, { agent: 'codex', name: 'Bob' }], chair: 0 }

  it('limits temporary questions without restricting existing teams or accepting ambiguous names', () => {
    const question = { ...create, id: '02823444-a3d5-4760-a9f0-321dbf1e2367', summarize: false }
    expect(ParallelQuestion.parse(question)).not.toHaveProperty('projectPaths')
    const routes = Array.from({ length: 6 }, (_, index) => ({ agent: 'codex', name: String(index) }))
    expect(ParallelQuestion.safeParse({ ...question, members: routes.slice(0, 5) }).success).toBe(true)
    expect(DiscussionCreate.safeParse({ ...create, members: routes }).success).toBe(true)
    for (const invalid of [
      { id: 'bad' }, { summarize: undefined }, { topic: '  ' }, { topic: 'a'.repeat(20001) }, { chair: 2 },
      { members: routes.slice(0, 1) }, { members: routes }, { members: [...create.members, { name: ' ann ', agent: 'codex' }] }
    ]) expect(ParallelQuestion.safeParse({ ...question, ...invalid }).success).toBe(false)
  })

  it('preserves older controls and restricts confirmation to a bounded set of distinct attempts', () => {
    const schema = rpcSchemas['discussions.control'].params
    const control = { id: crypto.randomUUID(), action: 'conclude' }
    const ids = Array.from({ length: 5 }, () => crypto.randomUUID())
    expect(schema.parse(control)).toEqual(control)
    expect(schema.parse({ ...control, confirmedAttempts: ids }).confirmedAttempts).toEqual(ids)
    expect(schema.safeParse({ ...control, action: 'resume', confirmedAttempts: ids }).success).toBe(false)
    for (const confirmedAttempts of [[], ids.slice(0, 1), [ids[0], ids[0]], ['bad', ids[0]], [...ids, crypto.randomUUID()]]) {
      expect(schema.safeParse({ ...control, confirmedAttempts }).success).toBe(false)
    }
  })

  it('keeps older requests valid and distinguishes omitted from explicitly empty requirements', () => {
    expect(DiscussionCreate.parse(create).requirements).toBe(DEFAULT_DISCUSSION_REQUIREMENTS)
    expect(DiscussionCreate.parse({ ...create, requirements: '   ' }).requirements).toBe('')
    expect(DiscussionCreate.parse({ ...create, requirements: '  Use tables.  ' }).requirements).toBe('Use tables.')
  })

  it('accepts an attachment-only topic but rejects an empty request or invalid attachment IDs/limits', () => {
    expect(DiscussionCreate.safeParse({ ...create, topic: '', images: ['a'.repeat(64) + '.png'] }).success).toBe(true)
    expect(DiscussionCreate.safeParse({ ...create, topic: '', files: ['/tmp/notes.txt'] }).success).toBe(true)
    expect(DiscussionCreate.safeParse({ ...create, topic: '   ' }).success).toBe(false)
    expect(DiscussionCreate.safeParse({ ...create, images: ['not-an-attachment'] }).success).toBe(false)
    expect(DiscussionCreate.safeParse({ ...create, files: Array(MAX_DISCUSSION_FILES + 1).fill('/tmp/notes.txt') }).success).toBe(false)
  })

  it('rejects oversized or malformed requirements before starting agents', () => {
    expect(DiscussionCreate.safeParse({ ...create, requirements: 'x'.repeat(MAX_DISCUSSION_REQUIREMENTS + 1) }).success).toBe(false)
    expect(DiscussionCreate.safeParse({ ...create, requirements: null }).success).toBe(false)
  })

  it('accepts a model provider for each member without requiring one', () => {
    const parsed = DiscussionCreate.parse({ ...create, members: [
      { agent: 'claude', modelProvider: 'gateway', model: 'large', name: 'Ann' },
      { agent: 'codex', name: 'Bob' }
    ] })
    expect(parsed.members).toMatchObject([{ modelProvider: 'gateway', model: 'large' }, { name: 'Bob' }])
  })

  it('reads members from an older core without a provider', () => {
    expect(DiscussionMember.parse({
      id: crypto.randomUUID(), conversationId: crypto.randomUUID(), agent: 'claude',
      model: null, effort: null, name: 'Ann', role: '', status: 'idle'
    }).modelProvider).toBeUndefined()
  })

  it('keeps the turn capacity independent of the entire roster and named replies', () => {
    const members = Array.from({ length: 40 }, (_, i) => ({ agent: 'codex' as const, name: `Member ${i + 1}` }))
    expect(MAX_DISCUSSION_CONCURRENCY).toBe(5)
    expect(DiscussionCreate.parse({ ...create, members, chair: 39 }).members).toHaveLength(40)
    expect(DiscussionCreate.safeParse({ ...create, members, chair: 40 }).success).toBe(false)
    expect(DiscussionCreate.safeParse({ ...create, members: members.slice(0, 1) }).success).toBe(false)
    const agents = members.map(({ agent }) => ({ agent }))
    expect(DiscussionFormatAsk.parse({ topic: create.topic, agents }).agents).toHaveLength(40)
    const mentions = members.map(() => crypto.randomUUID())
    expect(rpcSchemas['discussions.post'].params.parse({ id: crypto.randomUUID(), text: 'Please answer', mentions }).mentions).toEqual(mentions)
    expect(DiscussionMember.parse({
      id: crypto.randomUUID(), conversationId: crypto.randomUUID(), agent: 'codex',
      model: null, effort: null, name: 'Queued', role: '', status: 'queued'
    }).status).toBe('queued')
  })
})

describe('checkDiscussionAction', () => {
  it('pauses and stops only what runs, and not the summary', () => {
    expect(checkDiscussionAction({ state: 'running', step: 'round' }, 'pause')).toBeNull()
    expect(checkDiscussionAction({ state: 'running', step: 'summary' }, 'pause')).toBe('summing-up')
    expect(checkDiscussionAction({ state: 'paused', step: 'round' }, 'pause')).toBe('not-running')
    expect(checkDiscussionAction({ state: 'pausing', step: 'round' }, 'stop')).toBeNull()
    expect(checkDiscussionAction({ state: 'done', step: 'summary' }, 'stop')).toBe('not-running')
  })

  it('resumes a pause, adds a round to a pause or a finish, and concludes anything unfinished', () => {
    expect(checkDiscussionAction({ state: 'pausing', step: 'round' }, 'resume')).toBeNull()
    expect(checkDiscussionAction({ state: 'running', step: 'round' }, 'resume')).toBe('not-paused')
    expect(checkDiscussionAction({ state: 'done', step: 'summary' }, 'nextRound')).toBeNull()
    expect(checkDiscussionAction({ state: 'running', step: 'round' }, 'nextRound')).toBe('not-paused')
    expect(checkDiscussionAction({ state: 'paused', step: 'summary' }, 'conclude')).toBeNull()
    expect(checkDiscussionAction({ state: 'done', step: 'summary' }, 'conclude')).toBe('done')
  })

  it('can stop manually named replies without starting a new round in a paused or finished discussion', () => {
    for (const state of ['paused', 'done'] as const) {
      for (const status of ['queued', 'working', 'awaiting'] as const) {
        const discussion = { state, step: 'round' as const, members: [{ status }, { status: 'idle' as const }], format: 'roundtable' as const, round: 2, lastRound: 2 }
        expect(checkDiscussionAction(discussion, 'stop')).toBeNull()
        expect(checkDiscussionAction(discussion, 'resume')).toBe('busy')
        expect(checkDiscussionAction(discussion, 'nextRound')).toBe('busy')
        expect(checkDiscussionAction(discussion, 'conclude')).toBe('busy')
        expect(checkDiscussionPost(discussion)).toBe('discussion-busy')
      }
      const idle = { state, step: 'round' as const, members: [{ status: 'idle' as const }], format: 'roundtable' as const, round: 2, lastRound: 2 }
      expect(checkDiscussionAction(idle, 'stop')).toBe('not-running')
      expect(checkDiscussionPost(idle)).toBeNull()
    }
  })
})

describe('changing a group chat midway', () => {
  const member = (id: string, position: number, status: 'idle' | 'queued' | 'working' = 'idle') => ({
    id, conversationId: id, agent: 'claude' as const, model: null, effort: null, name: id, role: '', status, position
  })
  const group = (members: ReturnType<typeof member>[], projectPaths: string[] = ['/repo']) => ({ members, formerMembers: [], chairId: 'a', projectPaths })

  it('lets members join without a roster limit, and leave unless the chair, queued, answering, or two are left', () => {
    expect(checkAddDiscussionMember(group(Array.from({ length: 40 }, (_, i) => member(String(i), i))))).toBeNull()
    expect(checkAddDiscussionMember({ ...group([member('a', 0), member('b', 1)]), format: 'review' })).toBe('format')
    expect(checkAddDiscussionMember(group([member('a', 0), member('b', 1)]))).toBeNull()
    const three = group([member('a', 0), member('b', 1, 'working'), member('c', 2)])
    expect(checkRemoveDiscussionMember(three, 'a')).toBe('chair')
    expect(checkRemoveDiscussionMember(three, 'b')).toBe('busy')
    expect(checkRemoveDiscussionMember(group([member('a', 0), member('b', 1, 'queued'), member('c', 2)]), 'b')).toBe('busy')
    expect(checkRemoveDiscussionMember(three, 'c')).toBeNull()
    expect(checkRemoveDiscussionMember(group([member('a', 0), member('c', 2)]), 'c')).toBe('too-few')
  })

  it('uses stable spreadsheet-style letters even past Z and for former members', () => {
    const large = group([member('current', 26), member('later', 52)])
    expect(memberLetter({ ...large, formerMembers: [member('former', 25)] }, 'former')).toBe('Z')
    expect(memberLetter(large, 'current')).toBe('AA')
    expect(memberLetter(large, 'later')).toBe('BA')
  })

  it('changes projects only where there are some and everyone is idle', () => {
    expect(checkEditDiscussionProjects(group([member('a', 0), member('b', 1)], []))).toBe('no-projects')
    expect(checkEditDiscussionProjects(group([member('a', 0), member('b', 1, 'working')]))).toBe('busy')
    expect(checkEditDiscussionProjects(group([member('a', 0), member('b', 1)]))).toBeNull()
  })

  it('moves on to a new topic only once nothing is out, and knows the topic now discussed', () => {
    const idle = [member('a', 0), member('b', 1)]
    expect(checkNewDiscussionTopic({ state: 'running', members: idle })).toBe('busy')
    expect(checkNewDiscussionTopic({ state: 'pausing', members: idle })).toBe('busy')
    expect(checkNewDiscussionTopic({ state: 'paused', members: [member('a', 0), member('b', 1, 'working')] })).toBe('busy')
    expect(checkNewDiscussionTopic({ state: 'done', members: idle })).toBeNull()
    expect(checkArchiveDiscussion({ state: 'running', members: idle })).toBe('busy')
    expect(checkArchiveDiscussion({ state: 'paused', members: idle })).toBeNull()
    const said = (text: string, topic: boolean) => ({ text, topic })
    expect(currentTopic({ topic: 'first' }, [said('aside', false)])).toBe('first')
    expect(currentTopic({ topic: 'first' }, [said('second', true), said('third', true), said('aside', false)])).toBe('third')
  })

  it('keeps each member\'s letter by when it joined, a former one\'s too', () => {
    const left = { members: [member('a', 0), member('c', 2)], formerMembers: [member('b', 1)] }
    expect(['a', 'b', 'c'].map((id) => memberLetter(left, id))).toEqual(['A', 'B', 'C'])
    expect(memberLetter(left, 'nobody')).toBeNull()
  })
})

describe('a review', () => {
  const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
  const member = (n: number) => ({ id: id(n), conversationId: id(10 + n), agent: 'claude' as const, model: null, effort: null, name: `M${n}`, role: '', status: 'idle' as const })
  const discussion = { members: [member(1), member(2), member(3)], chairId: id(1), state: 'running' as const, format: 'review' as const }
  const post = (round: number, memberId: string, stage: 'draft' | 'review' | 'revise' | 'final', state: 'pending' | 'done' | 'failed', verdict: 'pass' | 'change' | null = null, version: number | null = null) =>
    ({ round, memberId, stage, state, verdict, version })

  it('numbers its rounds: drafts and revisions in the odd ones, reviews in the even ones', () => {
    expect([1, 2, 3, 4, 5].map((round) => reviewRound(round))).toEqual([
      { stage: 'draft', version: 1 }, { stage: 'review', version: 1 }, { stage: 'revise', version: 2 }, { stage: 'review', version: 2 }, { stage: 'revise', version: 3 }
    ])
  })

  it('shows each step with how many reviewers passed, the one under way, and the final draft still to come', () => {
    const steps = reviewSteps(discussion, [
      post(1, id(1), 'draft', 'done'), post(2, id(2), 'review', 'done', 'pass'), post(2, id(3), 'review', 'done', 'change'),
      post(3, id(1), 'revise', 'done'), post(4, id(2), 'review', 'done', 'pass'), post(4, id(3), 'review', 'pending')
    ])
    expect(steps.map((step) => [step.stage, step.version, step.state, step.passed, step.total, step.verdict])).toEqual([
      ['draft', 1, 'done', 0, 1, null], ['review', 1, 'done', 1, 2, 'change'], ['revise', 2, 'done', 0, 1, null], ['review', 2, 'current', 1, 2, null], ['final', 0, 'todo', 0, 0, null]
    ])
    // A reviewer asked again counts by its latest answer.
    const retried = reviewSteps({ ...discussion, state: 'done' }, [
      post(1, id(1), 'draft', 'done'), post(2, id(2), 'review', 'done', 'pass'), post(2, id(3), 'review', 'failed'), post(2, id(3), 'review', 'done', 'pass'), post(2, id(1), 'final', 'done', 'pass', 1)
    ])
    expect(retried.map((step) => [step.stage, step.state, step.verdict])).toEqual([['draft', 'done', null], ['review', 'done', 'pass'], ['final', 'done', 'pass']])
  })

  it('keeps its members and topic, and names wait until nothing is out', () => {
    expect(checkAddDiscussionMember(discussion)).toBe('format')
    expect(checkRemoveDiscussionMember(discussion, id(2))).toBe('format')
    expect(checkNewDiscussionTopic({ ...discussion, state: 'done' })).toBe('format')
    expect(checkDiscussionMention(discussion)).toBe('busy')
    expect(checkDiscussionMention({ ...discussion, state: 'done' })).toBeNull()
    expect(checkDiscussionMention({ ...discussion, format: 'roundtable' })).toBeNull()
    expect(checkArchiveDiscussion({ ...discussion, state: 'done' })).toBeNull()
  })
})

describe('ordinary discussion follow-ups', () => {
  it.each([
    ['roundtable', 'done', 'summary', 3, 3, null],
    ['roundtable', 'running', 'summary', 3, 3, null],
    ['review', 'running', 'round', 1, 4, null],
    ['review', 'running', 'round', 4, 4, 'discussion-summing-up'],
    ['review', 'pausing', 'summary', 2, 4, 'discussion-summing-up'],
    ['review', 'done', 'summary', 4, 4, null],
    ['review', 'paused', 'round', 4, 4, null],
    ['research', 'running', 'round', 2, 3, null],
    ['research', 'running', 'round', 3, 3, 'discussion-summing-up'],
    ['research', 'pausing', 'summary', 3, 3, 'discussion-summing-up'],
    ['research', 'done', 'summary', 3, 3, 'discussion-done'],
    ['research', 'paused', 'round', 3, 3, null]
  ] as const)('%s %s %s round %s/%s → %s', (format, state, step, round, lastRound, expected) => {
    expect(checkDiscussionPost({ format, state, step, round, lastRound })).toBe(expected)
  })
})
