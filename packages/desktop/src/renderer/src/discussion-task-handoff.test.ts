import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AgentProfile, Discussion, Squad, Task, MAX_DETAILS_LENGTH, type DiscussionPost, type RpcConnection } from '@antumi/protocol'
import { discussionSquad, rosterFromSquad } from './discussion-rosters'
import { taskFromReply, taskFromSummary } from './discussion-task-handoff'
import { useCore } from './core-store'
import { useDiscussionPosts } from './discussions'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const team = Squad.parse({
  id: id(1), name: 'Team', leaderId: id(2), createdAt: 1, updatedAt: 1, archivedAt: null,
  members: [
    { id: id(2), name: 'Lead', role: 'Lead', agent: 'codex', model: 'gpt-6.2-sol', capability: 'readOnly' },
    { id: id(3), name: 'Dev', role: 'Develop', agent: 'dsh', modelProvider: 'custom-kimi', model: 'kimi', capability: 'develop' }
  ]
})
const twin = { ...team, id: id(4), name: 'Twin' }
const members = rosterFromSquad(team, {})!.members.map((member, i) => ({
  ...member, id: id(10 + i), conversationId: id(20 + i), model: member.model ?? null, effort: member.effort ?? null, status: 'idle' as const
}))
const group = (patch: Partial<Discussion> = {}) => Discussion.parse({
  id: id(30), title: 'Plan', topic: 'topic', projectPaths: ['/example'], members,
  chairId: members[0]!.id, state: 'done', step: 'summary', maxRounds: 2, anonymous: false, round: 2, lastRound: 2,
  pinnedAt: null, createdAt: 1, updatedAt: 1, ...patch
})
const summary: DiscussionPost = {
  id: id(40), discussionId: id(30), sequence: 1, round: 2, memberId: members[0]!.id, kind: 'summary',
  text: 'Summary with acceptance criteria', mentions: [], topic: false, state: 'done', stage: null, version: null, verdict: null, error: null, createdAt: 1, updatedAt: 1
}
const question: DiscussionPost = {
  id: id(41), discussionId: id(30), sequence: 1, round: 2, memberId: null, kind: 'user',
  text: '@Lead Where should the plan start?', mentions: [members[0]!.id], topic: false, state: 'done', stage: null, version: null, verdict: null, error: null, createdAt: 1, updatedAt: 1
}
const reply = (n: number, patch: Partial<DiscussionPost> = {}): DiscussionPost => ({
  id: id(n), discussionId: id(30), sequence: 2, round: 2, memberId: members[0]!.id, kind: 'reply',
  text: 'Start from the task board.', mentions: [], topic: false, state: 'done', stage: null, version: null, verdict: null, error: null, createdAt: 2, updatedAt: 2, ...patch
})
type Deferred<T> = { promise: Promise<T>; resolve: (value: T) => void; reject: (reason: unknown) => void }
function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}
const initial = useCore.getState()
beforeEach(() => {
  useCore.setState({ ...initial, tasks: {}, squads: { [team.id]: team }, agentProfiles: {}, discussions: {} })
  useDiscussionPosts.setState({}, true)
})

describe('discussion team handoff', () => {
  it('keeps the explicitly selected team instead of a matching duplicate', () => {
    expect(discussionSquad(group({ sourceSquadId: team.id }), { [twin.id]: twin, [team.id]: team }, {})?.id).toBe(team.id)
  })
  it('uses historical discussions only for a unique complete match', () => {
    expect(discussionSquad(group(), { [team.id]: team }, {})?.id).toBe(team.id)
    expect(discussionSquad(group(), { [team.id]: team, [twin.id]: twin }, {})).toBeNull()
  })
  it('does not silently substitute another team if the source was removed, archived, modified or the group roster changed', () => {
    const g = group({ sourceSquadId: team.id })
    expect(discussionSquad(g, { [twin.id]: twin }, {})).toBeNull()
    expect(discussionSquad(g, { [team.id]: { ...team, archivedAt: 2 }, [twin.id]: twin }, {})).toBeNull()
    const changed = { ...team, members: team.members.map(m => m.id === id(3) ? { ...m, model: 'new-model' } : m) }
    expect(discussionSquad(g, { [team.id]: changed, [twin.id]: twin }, {})).toBeNull()
    expect(discussionSquad({ ...g, formerMembers: [g.members[1]!] }, { [team.id]: team }, {})).toBeNull()
    expect(discussionSquad({ ...g, chairId: g.members[1]!.id }, { [team.id]: team }, {})).toBeNull()
  })
  const rpcFor = (discussion: Discussion) => {
    const call = vi.fn(async (_method: string, args: Record<string, unknown>) => Task.parse({
      id: id(50), title: args.title, details: args.details, status: 'pending',
      agent: args.squadId ? 'codex' : null, squadId: args.squadId, dependsOn: [], createdAt: 1, updatedAt: 1,
      repos: discussion.projectPaths.map(path => ({ path, branch: null, worktreePath: null }))
    }))
    useCore.setState({ rpc: { features: ['squads'], call } as unknown as RpcConnection, discussions: { [discussion.id]: discussion } })
    return call
  }
  const rpcForDeferred = (discussion: Discussion) => {
    const requests: Array<{ deferred: Deferred<Task>; args: Record<string, unknown>; task: Task }> = []
    const call = vi.fn((_method: string, args: Record<string, unknown>) => {
      const pending = deferred<Task>()
      const task = Task.parse({
        id: id(50 + requests.length), title: args.title, details: args.details, status: 'pending',
        agent: args.squadId ? 'codex' : null, squadId: args.squadId, dependsOn: [], createdAt: 1, updatedAt: 1,
        repos: (args.repos as string[]).map(path => ({ path, branch: null, worktreePath: null }))
      })
      requests.push({ deferred: pending, args, task })
      return pending.promise
    })
    useCore.setState({ rpc: { features: ['squads'], call } as unknown as RpcConnection, discussions: { [discussion.id]: discussion } })
    return { call, requests }
  }
  // A core that gives one task per creation id, as TaskService.create does. The first answer can
  // be lost after the task was made.
  const rpcForIdempotent = (discussion: Discussion, { loseFirstAnswer = false } = {}) => {
    const made = new Map<string, Task>()
    let lose = loseFirstAnswer
    const call = vi.fn(async (_method: string, args: Record<string, unknown>) => {
      const creationId = String(args.creationId)
      const existing = made.get(creationId)
      if (existing) return existing
      const task = Task.parse({
        id: creationId, title: args.title, details: args.details, status: 'pending',
        agent: args.squadId ? 'codex' : null, squadId: args.squadId, dependsOn: [], createdAt: 1, updatedAt: 1,
        repos: (args.repos as string[]).map(path => ({ path, branch: null, worktreePath: null }))
      })
      made.set(creationId, task)
      if (lose) {
        lose = false
        throw new Error('answer lost')
      }
      return task
    })
    useCore.setState({ rpc: { features: ['squads'], call } as unknown as RpcConnection, discussions: { [discussion.id]: discussion } })
    return { call, made }
  }
  it('creates a task already assigned to the source team and opens direct execution confirmation without calling start', async () => {
    const g = group({ sourceSquadId: team.id })
    const call = rpcFor(g)
    await taskFromSummary(g, 'Original topic', summary)
    expect(call).toHaveBeenCalledTimes(1)
    expect(call).toHaveBeenCalledWith('tasks.create', expect.objectContaining({
      title: g.title, squadId: team.id, repos: g.projectPaths,
      details: expect.stringContaining(summary.text)
    }))
    expect(useCore.getState()).toMatchObject({ taskLaunchId: id(50), taskLaunchDirect: true, selectedId: id(50) })
    expect(useCore.getState().tasks[id(50)]?.squadId).toBe(team.id)
  })
  it('creates an assigned draft without starting when no project is bound', async () => {
    const g = group({ sourceSquadId: team.id, projectPaths: [] })
    const call = rpcFor(g)
    await taskFromSummary(g, g.topic, summary)
    expect(call).toHaveBeenCalledWith('tasks.create', expect.objectContaining({ squadId: team.id, repos: [] }))
    expect(useCore.getState().taskLaunchId).toBeNull()
  })
  it('leaves an oversized conclusion for the user to inspect before launching', async () => {
    const g = group({ sourceSquadId: team.id })
    const call = rpcFor(g)
    await taskFromSummary(g, g.topic, { ...summary, text: 'x'.repeat(MAX_DETAILS_LENGTH + 1) })
    expect(call.mock.calls[0]?.[1].details).toHaveLength(MAX_DETAILS_LENGTH)
    expect(useCore.getState().taskLaunchId).toBeNull()
  })
  it('does not preselect direct execution for an unpassed review or a past conclusion', async () => {
    const review = group({ sourceSquadId: team.id, format: 'review' })
    const call = rpcFor(review)
    await taskFromSummary(review, review.topic, { ...summary, stage: 'final', verdict: 'change' })
    expect(call).toHaveBeenCalledWith('tasks.create', expect.objectContaining({ squadId: team.id }))
    expect(useCore.getState().taskLaunchDirect).toBe(false)
    expect(useCore.getState().taskLaunchId).toBeNull()
    const later = group({ sourceSquadId: team.id, round: 3, lastRound: 3 })
    rpcFor(later)
    await taskFromSummary(later, later.topic, summary)
    expect(useCore.getState().taskLaunchId).toBeNull()
  })
  it('only preselects direct execution for the latest approved review', async () => {
    const review = group({ sourceSquadId: team.id, format: 'review' })
    const final = { ...summary, stage: 'final' as const, verdict: 'pass' as const }
    const newer = { ...final, id: id(41), sequence: 2 }
    useDiscussionPosts.setState({ [review.id]: [final, newer] })
    rpcFor(review)
    await taskFromSummary(review, review.topic, final)
    expect(useCore.getState().taskLaunchId).toBeNull()
    await taskFromSummary(review, review.topic, newer)
    expect(useCore.getState().taskLaunchDirect).toBe(true)
  })
  it('creates an unassigned task from a matching team whose latest linked profile is now read-only', async () => {
    const profile = AgentProfile.parse({
      id: id(60), name: 'Dev', description: 'Review only', agent: 'dsh', modelProvider: 'custom-kimi', model: 'kimi',
      capability: 'readOnly', archivedAt: null, createdAt: 1, updatedAt: 2
    })
    // The stored roster still has a developer, but its linked profile has since been downgraded.
    const saved = Squad.parse({ ...team, members: team.members.map(member => member.id === id(3)
      ? { ...member, profileId: profile.id } : member) })
    const profiles = { [profile.id]: profile }
    const roster = rosterFromSquad(saved, profiles)!
    expect(roster.members).toHaveLength(2)
    const g = group({
      sourceSquadId: saved.id,
      members: roster.members.map((member, i) => ({
        ...members[i]!, ...member, model: member.model ?? null, effort: member.effort ?? null, status: 'idle' as const
      }))
    })
    expect(discussionSquad(g, { [saved.id]: saved }, profiles)?.id).toBe(saved.id)
    useCore.setState({ squads: { [saved.id]: saved }, agentProfiles: profiles })
    const call = rpcFor(g)
    await taskFromSummary(g, g.topic, summary)
    expect(call).toHaveBeenCalledTimes(1)
    expect(call.mock.calls[0]?.[1]).not.toHaveProperty('squadId')
    expect(useCore.getState().tasks[id(50)]?.squadId ?? null).toBeNull()
    expect(useCore.getState().taskLaunchId).toBeNull()
  })
  it('leaves unmatched or unfinished discussions for manual assignment', async () => {
    for (const g of [group({ sourceSquadId: twin.id }), group({ sourceSquadId: team.id, state: 'running' })]) {
      const call = rpcFor(g)
      await taskFromSummary(g, g.topic, summary)
      expect(call.mock.calls[0]?.[1]).not.toHaveProperty('squadId')
      expect(useCore.getState().taskLaunchId).toBeNull()
    }
  })
  it('creates one task when the same reply is handed off twice before the first answer lands', async () => {
    const g = group()
    const answer = reply(42)
    const { call, requests } = rpcForDeferred(g)
    const first = taskFromReply(g, members[0], question, answer)
    const second = taskFromReply(g, members[0], question, answer)
    expect(call).toHaveBeenCalledTimes(1)
    expect(requests).toHaveLength(1)
    expect(requests[0]!.args.creationId).toEqual(expect.any(String))
    expect(requests[0]!.args).toMatchObject({
      title: 'Where should the plan start?', repos: g.projectPaths,
      details: expect.stringContaining(answer.text)
    })
    expect(requests[0]!.args.details).toEqual(expect.stringContaining('Where should the plan start?'))
    expect(useCore.getState().tasks[id(50)]).toBeUndefined()
    expect(useCore.getState().selectedId).not.toBe(id(50))

    requests[0]!.deferred.resolve(requests[0]!.task)
    await Promise.all([first, second])
    expect(call).toHaveBeenCalledTimes(1)
    expect(useCore.getState().tasks[id(50)]).toEqual(requests[0]!.task)
    expect(useCore.getState().selectedId).toBe(id(50))
  })
  it('lets the same reply hand off again after a failed attempt', async () => {
    const g = group()
    const answer = reply(43)
    const { call, requests } = rpcForDeferred(g)
    const first = taskFromReply(g, undefined, undefined, answer)
    expect(call).toHaveBeenCalledTimes(1)
    expect(requests[0]!.args).toMatchObject({ title: g.title, repos: g.projectPaths })
    expect(requests[0]!.args.creationId).toEqual(expect.any(String))
    requests[0]!.deferred.reject(new Error('core offline'))
    await first
    expect(useCore.getState().tasks[id(50)]).toBeUndefined()
    expect(useCore.getState().selectedId).not.toBe(id(50))

    const retry = taskFromReply(g, undefined, undefined, answer)
    expect(call).toHaveBeenCalledTimes(2)
    expect(requests).toHaveLength(2)
    expect(requests[1]!.args.creationId).toBe(requests[0]!.args.creationId)
    requests[1]!.deferred.resolve(requests[1]!.task)
    await retry
    expect(useCore.getState().tasks[id(51)]).toEqual(requests[1]!.task)
    expect(useCore.getState().selectedId).toBe(id(51))
  })
  it('does not block a different reply while a handoff is in flight', async () => {
    const g = group()
    const { call, requests } = rpcForDeferred(g)
    const first = taskFromReply(g, members[0], undefined, reply(44))
    const second = taskFromReply(g, members[0], undefined, reply(45))
    expect(call).toHaveBeenCalledTimes(2)
    expect(requests).toHaveLength(2)
    expect(requests[0]!.args.creationId).not.toBe(requests[1]!.args.creationId)
    requests[0]!.deferred.resolve(requests[0]!.task)
    requests[1]!.deferred.resolve(requests[1]!.task)
    await Promise.all([first, second])
    expect(useCore.getState().tasks[id(50)]).toEqual(requests[0]!.task)
    expect(useCore.getState().tasks[id(51)]).toEqual(requests[1]!.task)
    expect(useCore.getState().selectedId).toBe(id(51))
  })
  it('keeps conclusion handoffs working while a reply handoff is in flight', async () => {
    const g = group({ sourceSquadId: team.id })
    const { call, requests } = rpcForDeferred(g)
    const replyHandoff = taskFromReply(g, members[0], undefined, reply(46))
    const summaryHandoff = taskFromSummary(g, g.topic, summary)
    expect(call).toHaveBeenCalledTimes(2)
    expect(requests[0]!.args.creationId).not.toBe(requests[1]!.args.creationId)
    expect(requests[0]!.args).not.toHaveProperty('squadId')
    expect(requests[1]!.args).toMatchObject({ title: g.title, squadId: team.id })
    requests[0]!.deferred.resolve(requests[0]!.task)
    requests[1]!.deferred.resolve(requests[1]!.task)
    await Promise.all([replyHandoff, summaryHandoff])
    expect(useCore.getState().tasks[id(50)]).toEqual(requests[0]!.task)
    expect(useCore.getState().tasks[id(51)]).toEqual(requests[1]!.task)
  })
  it('keeps one task when the answer to a create is lost after core made it', async () => {
    const g = group()
    const answer = reply(70)
    const { call, made } = rpcForIdempotent(g, { loseFirstAnswer: true })
    await taskFromReply(g, members[0], question, answer)
    expect(call).toHaveBeenCalledTimes(1)
    const creationId = String(call.mock.calls[0]?.[1].creationId)
    expect(made.size).toBe(1)
    expect(made.has(creationId)).toBe(true)
    expect(useCore.getState().tasks).toEqual({})
    expect(useCore.getState().selectedId).not.toBe(creationId)
    expect(useCore.getState().error).toBe('answer lost')

    await taskFromReply(g, members[0], question, answer)
    expect(call).toHaveBeenCalledTimes(2)
    expect(call.mock.calls[1]?.[1].creationId).toBe(creationId)
    expect(made.size).toBe(1)
    expect(Object.keys(useCore.getState().tasks)).toEqual([creationId])
    expect(useCore.getState().tasks[creationId]).toEqual(made.get(creationId))
    expect(useCore.getState().selectedId).toBe(creationId)
  })
  it('reuses the task a reply handoff made when the same answer is handed off again', async () => {
    const g = group()
    const answer = reply(71)
    const { call, made } = rpcForIdempotent(g)
    await taskFromReply(g, members[0], question, answer)
    const creationId = String(call.mock.calls[0]?.[1].creationId)
    expect(made.size).toBe(1)
    expect(useCore.getState().selectedId).toBe(creationId)
    useCore.setState({ selectedId: null })

    await taskFromReply(g, members[0], question, answer)
    expect(call).toHaveBeenCalledTimes(2)
    expect(call.mock.calls[1]?.[1].creationId).toBe(creationId)
    expect(made.size).toBe(1)
    expect(Object.keys(useCore.getState().tasks)).toEqual([creationId])
    expect(useCore.getState().selectedId).toBe(creationId)
    expect(useCore.getState().error).toBeNull()
  })
  it('reuses the task a conclusion made when the same conclusion is handed off again', async () => {
    const g = group({ sourceSquadId: team.id })
    const conclusion = { ...summary, id: id(72) }
    const { call, made } = rpcForIdempotent(g)
    await taskFromSummary(g, 'Repeated conclusion', conclusion)
    const creationId = String(call.mock.calls[0]?.[1].creationId)
    expect(made.size).toBe(1)
    expect(useCore.getState()).toMatchObject({ selectedId: creationId, taskLaunchId: creationId, taskLaunchDirect: true })
    useCore.setState({ selectedId: null, taskLaunchId: null, taskLaunchDirect: false })

    await taskFromSummary(g, 'Repeated conclusion', conclusion)
    expect(call).toHaveBeenCalledTimes(2)
    expect(call.mock.calls[1]?.[1].creationId).toBe(creationId)
    expect(made.size).toBe(1)
    expect(Object.keys(useCore.getState().tasks)).toEqual([creationId])
    expect(useCore.getState()).toMatchObject({ selectedId: creationId, taskLaunchId: creationId, taskLaunchDirect: true })

    // Once the task has started, handing in the conclusion again only brings it back into view.
    const running = Task.parse({ ...made.get(creationId)!, status: 'running' })
    made.set(creationId, running)
    useCore.setState({ tasks: { [creationId]: running }, selectedId: null, taskLaunchId: null, taskLaunchDirect: false })
    await taskFromSummary(g, 'Repeated conclusion', conclusion)
    expect(made.size).toBe(1)
    expect(useCore.getState()).toMatchObject({ selectedId: creationId, taskLaunchId: null, taskLaunchDirect: false })
  })
  it('uses another creation id for another answer, conclusion or changed request', async () => {
    const g = group()
    const { call, made } = rpcForIdempotent(g)
    await taskFromReply(g, members[0], undefined, reply(73))
    await taskFromReply(g, members[0], undefined, reply(74))
    const first = String(call.mock.calls[0]?.[1].creationId)
    const second = String(call.mock.calls[1]?.[1].creationId)
    expect(first).not.toBe(second)

    const conclusion = { ...summary, id: id(75) }
    await taskFromSummary(g, 'First conclusion', conclusion)
    const third = String(call.mock.calls[2]?.[1].creationId)
    expect(third).not.toBe(first)
    expect(third).not.toBe(second)
    await taskFromSummary(g, 'First conclusion', { ...conclusion, id: id(76) })
    const fourth = String(call.mock.calls[3]?.[1].creationId)
    expect(fourth).not.toBe(third)
    await taskFromSummary(g, 'Second conclusion', conclusion)
    const fifth = String(call.mock.calls[4]?.[1].creationId)
    expect(fifth).not.toBe(third)
    expect(made.size).toBe(5)
    expect(Object.keys(useCore.getState().tasks)).toHaveLength(5)
  })
})
