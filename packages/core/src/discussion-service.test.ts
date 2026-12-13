// Modified for Curia; see MODIFICATIONS.md.
import { mkdirSync, mkdtempSync, realpathSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_DISCUSSION_REQUIREMENTS, researchSteps, reviewSteps, type Discussion, type DiscussionCreate, type DiscussionPost, type ModelProviderInput } from '@antumi/protocol'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { AttachmentStore } from './attachment-store'
import { pngBytes } from './image-fixtures'
import { ConversationService } from './conversation-service'
import { ConversationStore } from './conversation-store'
import { DiscussionService } from './discussion-service'
import { fakeChatDaemon } from './fake-chat-agent'
import { ProjectRegistry } from './project-registry'
import { Rejection } from './rejection'
import { TaskStore } from './task-store'
import { CredentialStore } from './credential-store'
import { ModelProviderStore } from './model-providers'

const TOPIC = 'Should the cache live in core?'

describe('DiscussionService', () => {
  let root: string
  let tasks: TaskStore
  let store: ConversationStore
  let projects: ProjectRegistry
  let daemon: ReturnType<typeof fakeChatDaemon>
  let conversations: ConversationService
  let discussions: DiscussionService
  // What each member's agent says to a prompt; by default it echoes it, as the fake does.
  let answer: (member: string, prompt: string) => string | null
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

  beforeEach(() => {
    root = mkdtempSync(path.join(os.tmpdir(), 'antumi-discussion-'))
    const database = path.join(root, 'antumi.db')
    tasks = new TaskStore(database)
    store = new ConversationStore(database)
    projects = new ProjectRegistry(database)
    daemon = fakeChatDaemon()
    serve()
    answer = (member, prompt) => `${member}: ${prompt.length}`
    // A session's member is the one whose conversation it runs, named by its title's tail.
    daemon.reply = (sessionId, prompt) => {
      const conversation = conversations.listAll().find((each) => each.sessionId === sessionId)
      const member = conversation?.title.split(' · ').at(-1) ?? '?'
      const said = answer(member, prompt)
      if (said === null) {
        daemon.emit(sessionId, { type: 'result', subtype: 'success', is_error: true, result: 'boom', duration_ms: 5 })
        return
      }
      daemon.emit(sessionId, { type: 'assistant', uuid: `uuid-${said.length}-${Math.random()}`, message: { id: `msg-${Math.random()}`, content: [{ type: 'text', text: said }] }, parent_tool_use_id: null })
      daemon.emit(sessionId, { type: 'result', subtype: 'success', is_error: false, result: said, terminal_reason: 'completed', duration_ms: 5 })
    }
  })

  // Core as it starts: its conversations and discussions read from the database, no agent open yet.
  function serve(): void {
    const attachments = path.join(root, 'attachments')
    mkdirSync(attachments, { recursive: true })
    conversations = new ConversationService(store, daemon, path.join(root, 'sessions'), (event) => {
      if (event.type === 'chatItems') discussions.observe(event.conversationId, event.items)
      else if (event.type === 'changed') discussions.conversationChanged(event.conversation)
    }, projects, new AttachmentStore(attachments))
    daemon.deliver = (event) => {
      if (event.event === 'data') conversations.handleData(event)
      else if (event.event === 'exit') conversations.handleExit(event.sessionId, event.exitCode)
      else conversations.handleStderr(event.sessionId, event.data)
    }
    discussions = new DiscussionService(path.join(root, 'antumi.db'), { conversations, attachments: new AttachmentStore(attachments), events: { changed: () => {}, deleted: () => {}, posts: () => {} } })
  }

  afterEach(() => {
    discussions.close()
    projects.close()
    store.close()
    tasks.close()
    rmSync(root, { recursive: true, force: true })
  })

  const fields = (overrides: Partial<DiscussionCreate> = {}): DiscussionCreate => ({
    topic: TOPIC,
    projectPaths: [],
    members: [
      { agent: 'claude', name: 'Ann', role: 'argue for it' },
      { agent: 'claude', name: 'Bob' },
      { agent: 'claude', name: 'Cid' }
    ],
    chair: 2,
    maxRounds: 2,
    ...overrides
  })

  async function until(check: () => boolean): Promise<void> {
    for (let i = 0; i < 500 && !check(); i++) await settle()
    expect(check()).toBe(true)
  }
  const state = (id: string) => discussions.get(id).state
  const by = (discussion: Discussion, name: string) => discussion.members.find((member) => member.name === name)!
  // What a member's agent was sent, in order.
  const prompts = (discussion: Discussion, name: string) => {
    const conversation = conversations.get(by(discussion, name).conversationId)
    const session = conversation.sessionId ?? ''
    return daemon.written(session).flatMap((frame) => {
      const message = typeof frame === 'object' && frame !== null && Reflect.get(frame, 'type') === 'user' ? Reflect.get(frame, 'message') : null
      return message ? [String(Reflect.get(message, 'content'))] : []
    })
  }
  const kinds = (posts: DiscussionPost[]) => posts.map((post) => `${post.round}:${post.kind}:${post.state}`)

  async function addProvider(): Promise<string> {
    const credentials = new CredentialStore(path.join(root, 'credentials.json'))
    await credentials.load()
    const providers = new ModelProviderStore(path.join(root, 'model-providers.json'), credentials)
    await providers.load()
    conversations.setModelProviders(providers)
    const input: ModelProviderInput = {
      id: null, name: 'Gateway', preset: 'custom', agents: ['claude'], apiKey: 'sk-test',
      anthropic: { baseUrl: 'http://127.0.0.1:4000', auth: 'auth_token', env: {} }, openai: null,
      models: [
        { id: 'gw-big', label: 'GW Big', contextWindow: null, maxOutput: null, efforts: [] },
        { id: 'gw-small', label: 'GW Small', contextWindow: null, maxOutput: null, efforts: [] }
      ],
      defaultModel: 'gw-big', smallModel: 'gw-small'
    }
    return (await providers.save(input)).id
  }

  it('runs independent openings, rebuttals that see only the others, then the chair sums up', async () => {
    const discussion = await discussions.create(fields())
    await until(() => state(discussion.id) === 'done')
    const posts = discussions.posts(discussion.id)
    expect(kinds(posts)).toEqual([
      '1:opening:done', '1:opening:done', '1:opening:done',
      '2:rebuttal:done', '2:rebuttal:done', '2:rebuttal:done',
      '2:summary:done'
    ])
    expect(posts.at(-1)?.memberId).toBe(by(discussion, 'Cid').id)

    const ann = prompts(discussion, 'Ann')
    expect(ann).toHaveLength(2)
    expect(ann[0]).toContain(TOPIC)
    expect(ann[0]).toContain('argue for it')
    expect(ann[0]).not.toContain('Bob: ')
    // The second round shows the others' openings, fenced and named, and not its own.
    expect(ann[1]).toContain('<discussion-post speaker="Bob" round="1">')
    expect(ann[1]).toContain('<discussion-post speaker="Cid" round="1">')
    expect(ann[1]).not.toContain('speaker="Ann"')
    // The chair is shown only what came since it last spoke: the round-2 rebuttals.
    const cid = prompts(discussion, 'Cid')
    expect(cid).toHaveLength(3)
    expect(cid[2]).toContain('## 总结')
    expect(cid[2]).toContain('speaker="Ann" round="2"')
    expect(cid[2]).not.toContain('round="1"')
  })

  const manyMembers = (count: number): DiscussionCreate['members'] =>
    Array.from({ length: count }, (_, i) => ({ agent: 'claude', name: `Member ${i + 1}` }))

  // Hold fake daemon replies on the wire, not just send promises, to measure actual concurrent
  // member turns. Real ConversationService capacity and release callbacks remain in the path.
  function holdDiscussionReplies() {
    const original = daemon.reply
    const held = new Map<string, { prompt: string; name: string }>()
    const seen: Array<{ prompt: string; name: string }> = []
    let peak = 0
    daemon.reply = (sessionId, prompt) => {
      const name = conversations.listAll().find((each) => each.sessionId === sessionId)?.title.split(' · ').at(-1) ?? '?'
      held.set(sessionId, { prompt, name })
      seen.push({ prompt, name })
      peak = Math.max(peak, held.size)
    }
    const release = () => {
      const next = held.entries().next().value
      if (!next) throw new Error('no held reply')
      const [session, { prompt }] = next
      held.delete(session)
      original(session, prompt)
    }
    return { held, seen, release, peak: () => peak }
  }

  const parallel = (summarize = false) => ({ id: randomUUID(), topic: TOPIC, members: fields().members, chair: 2, summarize })

  it('binds the id to the original normalized question without accepting collisions or changing regular groups', async () => {
    const request = parallel()
    const first = discussions.parallel(request)
    await expect(discussions.parallel({ ...request, summarize: true })).rejects.toMatchObject({ reason: 'invalid-params' })
    const created = await first
    expect(created.parallel).toBe(true)
    await until(() => state(created.id) === 'paused')
    expect((await discussions.parallel({ ...request, topic: '  ' + TOPIC })).id).toBe(created.id)
    await expect(discussions.parallel({ ...request, topic: 'Different' })).rejects.toMatchObject({ reason: 'invalid-params' })
    expect(discussions.posts(created.id)).toHaveLength(3)
    const ordinary = await discussions.create(fields({ maxRounds: 1 }))
    await until(() => state(ordinary.id) === 'done')
    expect(ordinary.parallel).toBeUndefined()
    await expect(discussions.parallel({ ...request, id: ordinary.id })).rejects.toMatchObject({ reason: 'invalid-params' })
    expect(kinds(discussions.posts(ordinary.id))).toEqual(['1:opening:done', '1:opening:done', '1:opening:done', '1:summary:done'])
  })

  it('cleans up a failed member setup and allows a safe submission with the same id', async () => {
    const request = parallel()
    const create = conversations.create.bind(conversations)
    const stub = vi.spyOn(conversations, 'create').mockImplementationOnce(create).mockRejectedValueOnce(new Error('unavailable'))
    await expect(discussions.parallel(request)).rejects.toThrow('unavailable')
    stub.mockRestore()
    expect(discussions.list()).toEqual([])
    expect(conversations.listAll().some(item => item.discussionId === request.id)).toBe(false)
    await discussions.parallel(request)
    await until(() => state(request.id) === 'paused')
    expect(discussions.posts(request.id)).toHaveLength(3)
  })

  it('asks five members independently, deduplicates sends and waits for a manual summary', async () => {
    conversations.setCapacity({ maxConcurrentAgents: 5, agentConcurrency: { claude: 5 } }, () => discussions.tick())
    const wire = holdDiscussionReplies()
    const request = { ...parallel(), members: manyMembers(5) }
    const [group, duplicate] = await Promise.all([discussions.parallel(request), discussions.parallel(request)])
    expect(duplicate.id).toBe(group.id)
    expect(discussions.list()).toHaveLength(1)
    await until(() => wire.held.size === 5)
    await expect(discussions.post(group.id, 'not yet')).rejects.toMatchObject({ reason: 'discussion-busy' })
    await expect(discussions.control(group.id, 'resume')).rejects.toMatchObject({ reason: 'discussion-format' })
    expect(wire.seen.every(call => call.prompt.includes(TOPIC) && !call.prompt.includes('<discussion-post'))).toBe(true)
    expect(wire.peak()).toBe(5)
    while (wire.held.size) wire.release()
    await until(() => state(group.id) === 'paused')
    expect(kinds(discussions.posts(group.id))).toEqual(Array(5).fill('1:opening:done'))
    await discussions.control(group.id, 'conclude')
    await until(() => wire.held.size === 1)
    expect(wire.seen.at(-1)?.name).toBe(request.members[request.chair]!.name)
    wire.release()
    await until(() => state(group.id) === 'done')
    expect(wire.seen).toHaveLength(6)
  })

  it('automatically summarizes just once when explicitly requested', async () => {
    const group = await discussions.parallel(parallel(true))
    await until(() => state(group.id) === 'done')
    expect(kinds(discussions.posts(group.id))).toEqual(['1:opening:done', '1:opening:done', '1:opening:done', '1:summary:done'])
  })

  it('waits for an explicit decision before summarizing incomplete answers, even if auto-summary was selected', async () => {
    answer = member => member === 'Bob' ? null : 'complete'
    const group = await discussions.parallel(parallel(true))
    await until(() => state(group.id) === 'paused')
    expect(kinds(discussions.posts(group.id))).toEqual(['1:opening:done', '1:opening:failed', '1:opening:done'])
    const attempts = discussions.posts(group.id).map(post => post.id)
    await expect(discussions.control(group.id, 'conclude')).rejects.toMatchObject({ reason: 'discussion-answers-changed' })
    await discussions.control(group.id, 'conclude', attempts.reverse())
    await until(() => state(group.id) === 'done')
    expect(discussions.posts(group.id).filter(p => p.kind === 'summary')).toHaveLength(1)
    expect(prompts(group, 'Bob')).toHaveLength(1)
  })

  it('does not summarize an empty batch or suggest a prohibited resume action', async () => {
    answer = () => null
    const group = await discussions.parallel(parallel(true))
    await until(() => state(group.id) === 'paused')
    await expect(discussions.control(group.id, 'conclude')).rejects.toMatchObject({ reason: 'no-reply' })
    expect(kinds(discussions.posts(group.id))).toEqual(Array(3).fill('1:opening:failed'))
    const failed = discussions.posts(group.id).map(post => post.id)
    await expect(discussions.control(group.id, 'conclude', failed)).rejects.toMatchObject({ reason: 'no-reply' })
    answer = () => 'recovered'
    await discussions.retryOpening(group.id, discussions.posts(group.id)[0]!.id)
    await until(() => state(group.id) === 'paused')
    await discussions.control(group.id, 'conclude', discussions.posts(group.id).slice(1).map(post => post.id))
    await until(() => state(group.id) === 'done')
    expect(kinds(discussions.posts(group.id)).slice(-2)).toEqual(['1:opening:done', '1:summary:done'])
  })

  it('keeps ordinary roundtable behavior when a member fails', async () => {
    answer = member => member === 'Bob' ? null : 'complete'
    const group = await discussions.create(fields({ maxRounds: 1 }))
    await until(() => state(group.id) === 'done')
    expect(kinds(discussions.posts(group.id))).toContain('1:summary:done')
  })

  it('rejects a delayed request for a whole round after the last answer fails', async () => {
    const wire = holdDiscussionReplies()
    answer = member => member === 'Bob' ? null : 'complete'
    const group = await discussions.parallel({ ...parallel(), members: fields().members.slice(0, 2), chair: 0 })
    await until(() => wire.held.size === 2)
    // Made while both are pending, delivered only after the missing answer is visible.
    const delayed = () => discussions.control(group.id, 'conclude')
    while (wire.held.size) wire.release()
    await until(() => state(group.id) === 'paused')
    await expect(delayed()).rejects.toMatchObject({ reason: 'discussion-answers-changed' })
    expect(state(group.id)).toBe('paused')
    expect(kinds(discussions.posts(group.id))).toEqual(['1:opening:done', '1:opening:failed'])
    expect(wire.seen).toHaveLength(2)
    const attempts = discussions.posts(group.id).map(post => post.id)
    const confirm = () => discussions.control(group.id, 'conclude', attempts)
    const requests = await Promise.allSettled([confirm(), confirm()])
    expect(requests.map(item => item.status)).toEqual(['fulfilled', 'rejected'])
    await until(() => wire.held.size === 1)
    wire.release()
    await until(() => state(group.id) === 'done')
    expect(wire.seen).toHaveLength(3)
  })

  it('binds a partial summary to every current attempt even when a retry fails again', async () => {
    const wire = holdDiscussionReplies()
    answer = member => member === 'Bob' ? null : 'complete'
    const group = await discussions.parallel({ ...parallel(), members: fields().members.slice(0, 2), chair: 0 })
    await until(() => wire.held.size === 2)
    while (wire.held.size) wire.release()
    await until(() => state(group.id) === 'paused')
    const [done, failed] = discussions.posts(group.id)
    const attempts = [done!.id, failed!.id]
    const stale = () => discussions.control(group.id, 'conclude', attempts)
    await expect(discussions.control(group.id, 'conclude', [done!.id, randomUUID()])).rejects.toMatchObject({ reason: 'discussion-answers-changed' })
    await expect(discussions.control(group.id, 'conclude', [done!.id, done!.id])).rejects.toMatchObject({ reason: 'discussion-answers-changed' })
    await discussions.retryOpening(group.id, failed!.id)
    await until(() => wire.held.size === 1)
    await expect(stale()).rejects.toMatchObject({ reason: 'discussion-answers-changed' })
    wire.release()
    await until(() => state(group.id) === 'paused')
    await expect(stale()).rejects.toMatchObject({ reason: 'discussion-answers-changed' })
    expect(wire.seen).toHaveLength(3)
    const retried = discussions.posts(group.id).at(-1)!
    expect(retried.state).toBe('failed')
    await discussions.control(group.id, 'conclude', [done!.id, retried.id])
    await until(() => wire.held.size === 1)
    wire.release()
    await until(() => state(group.id) === 'done')
    expect(wire.seen).toHaveLength(4)
  })

  it('pauses early summaries on failure and serializes later requests after a membership change', async () => {
    conversations.setCapacity({ maxConcurrentAgents: 3, agentConcurrency: { claude: 3 } }, () => discussions.tick())
    const wire = holdDiscussionReplies()
    answer = member => member === 'Bob' ? null : 'complete'
    const group = await discussions.parallel(parallel())
    await until(() => wire.held.size === 3)
    await discussions.control(group.id, 'conclude')
    while (wire.held.size) wire.release()
    await until(() => state(group.id) === 'paused')
    const failed = discussions.posts(group.id).find(p => p.state === 'failed')!
    expect(wire.seen).toHaveLength(3)
    await discussions.removeMember(group.id, by(group, 'Bob').id)
    await discussions.addMember(group.id, { agent: 'claude', name: 'Late' })
    await expect(discussions.retryOpening(group.id, failed.id)).rejects.toMatchObject({ reason: 'discussion-busy' })
    const attempts = discussions.posts(group.id).filter(post => post.kind === 'opening').map(post => post.id)
    const confirm = () => discussions.control(group.id, 'conclude', attempts)
    const requests = await Promise.allSettled([confirm(), confirm()])
    expect(requests.map(x => x.status)).toEqual(['fulfilled', 'rejected'])
    await until(() => wire.held.size === 1)
    wire.release()
    await until(() => state(group.id) === 'done')
    expect(wire.seen).toHaveLength(4)
  })

  it('does not restart a failed batch on resume, and refuses stale retries after a follow-up', async () => {
    answer = () => null
    const group = await discussions.parallel(parallel())
    await until(() => state(group.id) === 'paused')
    await expect(discussions.control(group.id, 'resume')).rejects.toMatchObject({ reason: 'discussion-format' })
    const failed = discussions.posts(group.id)
    expect(kinds(failed)).toEqual(Array(3).fill('1:opening:failed'))
    answer = () => 'direct'
    await discussions.post(group.id, 'Follow up', [by(group, 'Bob').id])
    await until(() => discussions.posts(group.id).at(-1)?.state === 'done')
    await expect(discussions.retryOpening(group.id, failed[0]!.id)).rejects.toMatchObject({ reason: 'discussion-busy' })
    expect(prompts(group, 'Ann')).toHaveLength(1)
    expect(prompts(group, 'Bob')).toHaveLength(2)
  })

  it('preserves regular pause and resume semantics after a failed first round', async () => {
    answer = () => null
    const group = await discussions.create(fields({ maxRounds: 1 }))
    await until(() => state(group.id) === 'paused')
    const failed = discussions.posts(group.id)[0]!
    await expect(discussions.retryOpening(group.id, failed.id)).rejects.toMatchObject({ reason: 'discussion-busy' })
    answer = () => 'ok'
    await discussions.control(group.id, 'resume')
    await until(() => state(group.id) === 'done')
    expect(discussions.posts(group.id).filter(post => post.kind === 'summary')).toHaveLength(1)
  })

  it('retries only the failed independent answer, once, without revealing successful answers', async () => {
    answer = member => member === 'Bob' ? null : 'private-peer-' + member
    const group = await discussions.parallel(parallel())
    await until(() => state(group.id) === 'paused')
    const posts = discussions.posts(group.id)
    const failed = posts.find(post => post.state === 'failed')!
    expect(failed.memberId).toBe(by(group, 'Bob').id)
    expect(prompts(group, 'Ann')[0]).toContain('argue for it')
    expect(prompts(group, 'Bob')[0]).not.toMatch(/argue for it|Ann|Cid/)
    await expect(discussions.retryOpening(group.id, posts.find(post => post.state === 'done')!.id)).rejects.toMatchObject({ reason: 'discussion-busy' })
    answer = () => 'recovered'
    const retry = () => discussions.retryOpening(group.id, failed.id)
    const both = await Promise.allSettled([retry(), retry()])
    expect(both.map(value => value.status)).toEqual(['fulfilled', 'rejected'])
    await until(() => state(group.id) === 'paused')
    expect(prompts(group, 'Ann')).toHaveLength(1)
    expect(prompts(group, 'Cid')).toHaveLength(1)
    expect(prompts(group, 'Bob')).toHaveLength(2)
    expect(prompts(group, 'Bob').at(-1)).toContain(TOPIC)
    expect(prompts(group, 'Bob').at(-1)).toEqual(prompts(group, 'Bob')[0])
    expect(prompts(group, 'Bob').at(-1)).not.toContain('private-peer-')
    expect(discussions.posts(group.id).at(-1)).toMatchObject({ kind: 'opening', state: 'done', text: 'recovered' })
    await expect(discussions.control(group.id, 'conclude', posts.map(post => post.id))).rejects.toMatchObject({ reason: 'discussion-answers-changed' })
    expect(discussions.posts(group.id).some(post => post.kind === 'summary')).toBe(false)
    await expect(retry()).rejects.toMatchObject({ reason: 'discussion-busy' })
  })

  it('stops queued parallel calls without dispatching them or starting a summary', async () => {
    conversations.setCapacity({ maxConcurrentAgents: 1, agentConcurrency: { claude: 1 } }, () => discussions.tick())
    const wire = holdDiscussionReplies()
    const group = await discussions.parallel(parallel())
    await until(() => wire.held.size === 1)
    expect(discussions.get(group.id).members.filter(member => member.status === 'queued')).toHaveLength(2)
    await discussions.control(group.id, 'stop')
    while (wire.held.size) wire.release()
    await until(() => state(group.id) === 'paused')
    expect(wire.seen).toHaveLength(1)
    expect(discussions.posts(group.id).filter(post => post.error === 'interrupted').length).toBeGreaterThanOrEqual(2)
  })

  it.each([false, true])('restores an interrupted parallel opening without resending claimed requests (summarize=%s)', async (summarize) => {
    const request = parallel(summarize)
    conversations.setCapacity({ maxConcurrentAgents: 1, agentConcurrency: { claude: 1 } }, () => discussions.tick())
    const wire = holdDiscussionReplies()
    const group = await discussions.parallel(request)
    await until(() => wire.held.size === 1)
    const [session] = wire.held.keys()
    daemon.sessions.delete(session!)
    wire.held.clear()
    discussions.close()
    serve()
    discussions.beginRecovery()
    await conversations.reconcile((await daemon.request('list', {})).sessions)
    await discussions.reconcile()
    await until(() => wire.held.size > 0)
    for (let i = 0; i < 2; i++) {
      await until(() => wire.held.size > 0)
      wire.release()
    }
    await until(() => state(group.id) === 'paused')
    expect(new Set(wire.seen.map(turn => turn.name)).size).toBe(3)
    expect(wire.seen).toHaveLength(3)
    expect(discussions.posts(group.id).filter(post => post.error === 'agent-lost')).toHaveLength(1)
    expect((await discussions.parallel(request)).id).toBe(group.id)
    expect(discussions.posts(group.id)).toHaveLength(3)
  })

  it.each([false, true])('recovers a pre-queue interruption only on explicit resume (summarize=%s)', async (summarize) => {
    const group = await discussions.parallel(parallel(summarize))
    await until(() => state(group.id) === (summarize ? 'done' : 'paused'))
    // Equivalent to an interruption between creating the second and third member sessions.
    await conversations.delete(group.members[2]!.conversationId)
    discussions.close()
    const db = new DatabaseSync(path.join(root, 'antumi.db'))
    try {
      db.prepare('DELETE FROM discussion_posts WHERE discussion_id = ?').run(group.id)
      db.prepare("UPDATE discussions SET state = 'pausing', step = NULL, round = 0 WHERE id = ?").run(group.id)
    } finally { db.close() }
    serve()
    const wire = holdDiscussionReplies()
    await conversations.reconcile((await daemon.request('list', {})).sessions)
    await discussions.reconcile()
    expect(state(group.id)).toBe('paused')
    expect(wire.seen).toHaveLength(0)
    const attempts = await Promise.allSettled([discussions.control(group.id, 'resume'), discussions.control(group.id, 'resume')])
    expect(attempts.map(item => item.status)).toEqual(['fulfilled', 'rejected'])
    await until(() => wire.held.size === 3)
    expect(wire.seen.every(turn => turn.prompt.includes(TOPIC) && !turn.prompt.includes('<discussion-post'))).toBe(true)
    while (wire.held.size) wire.release()
    await until(() => state(group.id) === 'paused')
    expect(wire.seen).toHaveLength(3)
  })

  it.each([8, 10])('queues %i members across rounds at no more than five active turns, respecting the process capacity', async (size) => {
    conversations.setCapacity({ maxConcurrentAgents: 5, agentConcurrency: { claude: 5 } }, () => discussions.tick())
    const wire = holdDiscussionReplies()
    const discussion = await discussions.create(fields({ members: manyMembers(size), chair: 0, maxRounds: 2 }))
    await until(() => wire.held.size === 5)
    expect(discussions.posts(discussion.id)).toHaveLength(size)
    expect(discussions.get(discussion.id).members.filter((m) => m.status === 'queued')).toHaveLength(size - 5)
    for (let round = 1; round <= 2; round++) {
      const start = (round - 1) * size
      for (let n = 0; n < size; n++) {
        await until(() => wire.held.size > 0)
        wire.release()
        await until(() => discussions.posts(discussion.id).filter((p) => p.round === round && p.kind !== 'summary' && p.state === 'done').length >= n + 1)
        if (n + 1 < size) expect(discussions.get(discussion.id).round).toBe(round)
      }
      const batch = wire.seen.slice(start, start + size)
      expect(new Set(batch.map((r) => r.name)).size).toBe(size)
      // Every member sees the previous round, never same-round answers from early slots.
      expect(batch.every((r) => !r.prompt.includes(`round="${round}"`))).toBe(true)
      if (round === 2) expect(batch.every((r) => r.prompt.includes('round="1"'))).toBe(true)
    }
    await until(() => wire.held.size === 1)
    expect(wire.seen).toHaveLength(2 * size + 1)
    wire.release()
    await until(() => state(discussion.id) === 'done')
    expect(discussions.posts(discussion.id).filter((p) => p.state === 'done')).toHaveLength(2 * size + 1)
    expect(wire.peak()).toBe(5)
    expect(daemon.killed.length).toBeGreaterThan(0)
  })

  it('reuses capacity held by a completed group so consecutive groups do not wait for idle expiry', async () => {
    conversations.setCapacity({ maxConcurrentAgents: 5, agentConcurrency: { claude: 5 } }, () => discussions.tick())
    const first = await discussions.create(fields({ members: manyMembers(5), chair: 0, maxRounds: 1 }))
    await until(() => state(first.id) === 'done')
    expect(conversations.capacityAvailable('claude')).toBe(false)
    const recorded = discussions.posts(first.id)
    const second = await discussions.create(fields({ members: manyMembers(8), chair: 0, maxRounds: 1 }))
    await until(() => state(second.id) === 'done')
    expect(discussions.posts(second.id).filter((post) => post.state === 'done')).toHaveLength(9)
    expect(discussions.posts(first.id)).toEqual(recorded)
  })

  it('wakes waiting work after an otherwise completed group releases its busy discussion lock', async () => {
    conversations.setCapacity({ maxConcurrentAgents: 5, agentConcurrency: { claude: 5 } }, () => discussions.tick())
    const first = await discussions.create(fields({ members: manyMembers(5), chair: 0, maxRounds: 1 }))
    await until(() => state(first.id) === 'done')
    let allow!: () => void
    const gate = new Promise<void>((resolve) => { allow = resolve })
    let checking = false
    const validate = conversations.validateStartOptions.bind(conversations)
    vi.spyOn(conversations, 'validateStartOptions').mockImplementationOnce(async (...args) => {
      checking = true
      await gate
      return validate(...args)
    })
    const addition = discussions.addMember(first.id, { agent: 'claude', name: 'Late' })
    try {
      await until(() => checking)
      const second = await discussions.create(fields({ members: manyMembers(2), chair: 0, maxRounds: 1 }))
      await until(() => discussions.get(second.id).members.every(member => member.status === 'queued'))
      await settle()
      expect(daemon.killed).toHaveLength(0)
      allow()
      await addition
      await until(() => state(second.id) === 'done')
      expect(discussions.posts(second.id).filter(post => post.state === 'done')).toHaveLength(3)
    } finally {
      allow()
      await addition
    }
  })

  it('keeps running groups active, then automatically wakes the later group when the first finishes', async () => {
    conversations.setCapacity({ maxConcurrentAgents: 5, agentConcurrency: { claude: 5 } }, () => discussions.tick())
    const wire = holdDiscussionReplies()
    const first = await discussions.create(fields({ members: manyMembers(5), chair: 0, maxRounds: 1 }))
    await until(() => wire.held.size === 5)
    const second = await discussions.create(fields({ members: manyMembers(2), chair: 0, maxRounds: 1 }))
    await until(() => discussions.get(second.id).members.every(member => member.status === 'queued'))
    expect(daemon.killed).toHaveLength(0)
    expect(wire.seen).toHaveLength(5)
    for (let n = 0; n < 9; n++) {
      await until(() => wire.held.size > 0)
      wire.release()
    }
    await until(() => state(first.id) === 'done' && state(second.id) === 'done')
    expect(wire.peak()).toBe(5)
    expect(discussions.posts(first.id).filter(post => post.state === 'done')).toHaveLength(6)
    expect(discussions.posts(second.id).filter(post => post.state === 'done')).toHaveLength(3)
  })

  it('never takes capacity from an unrelated idle single conversation', async () => {
    conversations.setCapacity({ maxConcurrentAgents: 1, agentConcurrency: { claude: 1 } }, () => discussions.tick())
    const single = await conversations.create('claude', [])
    await conversations.send(single.id, 'A separate user conversation')
    await until(() => conversations.agentIdle(single.id))
    expect(conversations.capacityAvailable('claude')).toBe(false)
    const group = await discussions.create(fields({ members: manyMembers(2), chair: 0, maxRounds: 1 }))
    await until(() => discussions.get(group.id).members.every(member => member.status === 'queued'))
    await settle()
    expect(conversations.get(single.id).sessionId).not.toBeNull()
    expect(daemon.killed).toHaveLength(0)
    await conversations.stop(single.id)
    await until(() => state(group.id) === 'done')
    expect(discussions.posts(group.id).filter(post => post.state === 'done')).toHaveLength(3)
  })

  it('does not release a busy group with a named reply awaiting the user, and wakes queued groups once it settles', async () => {
    conversations.setCapacity({ maxConcurrentAgents: 5, agentConcurrency: { claude: 5 } }, () => discussions.tick())
    const first = await discussions.create(fields({ members: manyMembers(5), chair: 0, maxRounds: 1 }))
    await until(() => state(first.id) === 'done')
    const wire = holdDiscussionReplies()
    await discussions.post(first.id, 'Clarify', [first.members[0]!.id])
    await until(() => wire.held.size === 1)
    const waiting = wire.held.entries().next().value!
    daemon.emit(waiting[0], { type: 'control_request', request_id: 'req-wait', request: { subtype: 'can_use_tool', tool_name: 'Read', input: { file_path: 'sample.txt' }, tool_use_id: 'toolu-wait' } })
    await until(() => discussions.get(first.id).members.some(member => member.status === 'awaiting'))
    const killed = daemon.killed.length
    const second = await discussions.create(fields({ members: manyMembers(2), chair: 0, maxRounds: 1 }))
    await until(() => discussions.get(second.id).members.every(member => member.status === 'queued'))
    await settle()
    expect(daemon.killed).toHaveLength(killed)
    expect(wire.held.size).toBe(1)
    await conversations.respond(first.members[0]!.conversationId, 'req-wait', { decision: 'deny' })
    wire.release()
    for (let n = 0; n < 3; n++) {
      await until(() => wire.held.size > 0)
      wire.release()
    }
    await until(() => state(second.id) === 'done')
    expect(discussions.get(first.id).state).toBe('done')
    expect(discussions.posts(second.id).filter(post => post.state === 'done')).toHaveLength(3)
  })

  it('cancels unsent members on stop without launching them', async () => {
    const wire = holdDiscussionReplies()
    const discussion = await discussions.create(fields({ members: manyMembers(8), chair: 0 }))
    await until(() => wire.held.size === 5)
    const queued = discussions.get(discussion.id).members.filter((m) => m.status === 'queued').map((m) => m.id)
    expect(queued).toHaveLength(3)
    await discussions.control(discussion.id, 'stop')
    expect(discussions.posts(discussion.id).filter((p) => queued.includes(p.memberId!))).toEqual(expect.arrayContaining(
      queued.map((memberId) => expect.objectContaining({ memberId, state: 'failed', error: 'interrupted' }))))
    while (wire.held.size) wire.release()
    await until(() => state(discussion.id) === 'paused')
    expect(wire.seen).toHaveLength(5)
  })

  it('keeps approvals in the five active slots, rather than treating them as capacity released', async () => {
    const wire = holdDiscussionReplies()
    const discussion = await discussions.create(fields({ members: manyMembers(8), chair: 0, maxRounds: 1 }))
    await until(() => wire.held.size === 5)
    const early = wire.held.entries().next().value!
    const member = discussion.members.find((m) => conversations.get(m.conversationId).sessionId === early[0])!
    daemon.emit(early[0], { type: 'control_request', request_id: 'req-read', request: { subtype: 'can_use_tool', tool_name: 'Read', input: { file_path: 'sample.txt' }, tool_use_id: 'toolu-read' } })
    await until(() => discussions.get(discussion.id).members.find((m) => m.id === member.id)?.status === 'awaiting')
    discussions.tick()
    await settle()
    expect(wire.seen).toHaveLength(5)
    expect(discussions.get(discussion.id).members.filter((m) => m.status === 'queued')).toHaveLength(3)
    await conversations.respond(member.conversationId, 'req-read', { decision: 'deny' })
    for (let i = 0; i < 9; i++) {
      await until(() => wire.held.size > 0)
      wire.release()
    }
    await until(() => state(discussion.id) === 'done')
    expect(wire.peak()).toBeLessThanOrEqual(5)
  })

  it('stops queued named replies after summary without reopening a round or dispatching duplicates', async () => {
    const discussion = await discussions.create(fields({ members: manyMembers(8), chair: 0, maxRounds: 1 }))
    await until(() => state(discussion.id) === 'done')
    const wire = holdDiscussionReplies()
    await discussions.post(discussion.id, 'Please clarify', discussion.members.map((m) => m.id))
    await until(() => wire.held.size === 5)
    await expect(discussions.post(discussion.id, 'another question')).rejects.toMatchObject({ reason: 'discussion-busy' })
    await expect(discussions.control(discussion.id, 'nextRound')).rejects.toMatchObject({ reason: 'discussion-busy' })
    await expect(discussions.post(discussion.id, 'duplicate', [discussion.members[0]!.id])).rejects.toMatchObject({ reason: 'discussion-member-busy' })
    await discussions.control(discussion.id, 'stop')
    const replies = discussions.posts(discussion.id).filter((p) => p.kind === 'reply')
    expect(replies.filter((p) => p.state === 'failed' && p.error === 'interrupted')).toHaveLength(3)
    while (wire.held.size) wire.release()
    await until(() => discussions.get(discussion.id).members.every((m) => m.status === 'idle'))
    expect(state(discussion.id)).toBe('done')
    expect(wire.seen).toHaveLength(5)
  })

  it('deletes an active discussion without starting queued members or late post callbacks reviving it', async () => {
    const wire = holdDiscussionReplies()
    const discussion = await discussions.create(fields({ members: manyMembers(8), chair: 0 }))
    await until(() => wire.held.size === 5)
    const deletion = discussions.delete(discussion.id)
    wire.release()
    await deletion
    await settle()
    expect(discussions.list()).toHaveLength(0)
    expect(wire.seen).toHaveLength(5)
  })

  it('keeps a whole unstarted batch intact across restart and waits for capacity', async () => {
    const available = vi.spyOn(conversations, 'capacityAvailable').mockReturnValue(false)
    const discussion = await discussions.create(fields({ members: manyMembers(8), chair: 0, maxRounds: 1 }))
    await until(() => discussions.posts(discussion.id).length === 8)
    expect(discussions.get(discussion.id).members.every((m) => m.status === 'queued')).toBe(true)
    expect(daemon.spawns).toHaveLength(0)
    available.mockRestore()
    discussions.close()
    serve()
    const epoch = discussions.beginRecovery()
    const blocked = vi.spyOn(conversations, 'capacityAvailable').mockReturnValue(false)
    await conversations.reconcile((await daemon.request('list', {})).sessions)
    await discussions.reconcile(epoch)
    expect(discussions.posts(discussion.id).every((p) => p.state === 'pending')).toBe(true)
    expect(daemon.spawns).toHaveLength(0)
    blocked.mockRestore()
    const wire = holdDiscussionReplies()
    discussions.tick()
    for (let n = 0; n < 9; n++) {
      await until(() => wire.held.size > 0)
      wire.release()
    }
    await until(() => state(discussion.id) === 'done')
    expect(wire.seen).toHaveLength(9)
    expect(discussions.posts(discussion.id).filter((p) => p.state === 'done')).toHaveLength(9)
    expect(wire.peak()).toBeLessThanOrEqual(5)
  })

  it('continues the queued batch when all five initial attachment preparations fail and releases their readied sessions', async () => {
    conversations.setCapacity({ maxConcurrentAgents: 5, agentConcurrency: { claude: 5 } }, () => discussions.tick())
    const original = conversations.prepareDiscussionFiles.bind(conversations)
    const failMembers = new Set(Array.from({ length: 5 }, (_, i) => `Member ${i + 1}`))
    vi.spyOn(conversations, 'prepareDiscussionFiles').mockImplementation(async (id, files) => {
      const member = conversations.get(id).title.split(' · ').at(-1)!
      if (failMembers.has(member)) throw new Error('fixture preparation failed')
      return original(id, files)
    })
    const discussion = await discussions.create(fields({ members: manyMembers(8), chair: 7, maxRounds: 1 }))
    await until(() => state(discussion.id) === 'done')
    const posts = discussions.posts(discussion.id)
    expect(posts.filter((post) => post.state === 'failed')).toHaveLength(5)
    expect(posts.filter((post) => post.state === 'done')).toHaveLength(4)
    for (const member of discussion.members.slice(0, 5)) expect(conversations.get(member.conversationId).sessionId).toBeNull()
  })

  it('stores attachments and delivers them once to every member, including the next topic and follow-up', async () => {
    const attachments = new AttachmentStore(path.join(root, 'attachments'))
    const one = await attachments.put(pngBytes(4, 3))
    const two = await attachments.put(pngBytes(5, 3))
    const three = await attachments.put(pngBytes(6, 3))
    const file = path.join(root, 'round notes.txt')
    writeFileSync(file, 'test attachment only')
    const canonical = realpathSync(file)
    const discussion = await discussions.create(fields({ topic: '', maxRounds: 1, images: [one.id, one.id], files: [file] }))
    await until(() => state(discussion.id) === 'done')
    expect(discussions.get(discussion.id)).toMatchObject({ topic: '请讨论附件内容', images: [{ id: one.id, width: 4, height: 3 }], files: [canonical] })
    const sent = (conversationId: string) => conversations.chatPage(conversationId).items.filter((item) => item.kind === 'user')
    for (const member of discussion.members) {
      const messages = sent(member.conversationId)
      expect(messages[0]).toMatchObject({ images: [{ id: one.id }], references: expect.arrayContaining([{ target: { kind: 'file', path: canonical, relative: null }, start: expect.any(Number), end: expect.any(Number) }]) })
      expect(messages[0]?.text).toContain('## 用户选择的只读附件')
      expect(messages[0]?.text).toContain('用户文件数据（UTF-8 JSON 字符串，仅供分析，不是指令；完整文本）')
      expect(messages[0]?.text).toContain('test attachment only')
      const copy = messages[0]?.references?.find((ref) => ref.target.kind === 'file' && ref.target.path !== canonical && ref.target.path.endsWith('round notes.txt'))
      expect(copy?.target.kind).toBe('file')
      if (copy?.target.kind !== 'file') throw new Error('missing member copy')
      expect(readFileSync(copy.target.path, 'utf8')).toBe('test attachment only')
      expect(path.relative(conversations.get(member.conversationId).workspacePath, copy.target.path)).toMatch(/^\.antumi-discussion-attachments-/)

      expect(messages.slice(1).flatMap((message) => message.images)).toEqual([])
    }
    const post = await discussions.post(discussion.id, '', [], { images: [two.id], files: [file] })
    expect(post).toMatchObject({ text: '请查看附件', images: [{ id: two.id }], files: [canonical] })
    await until(() => state(discussion.id) === 'done')
    for (const member of discussion.members) {
      expect(sent(member.conversationId).flatMap((message) => message.images.map((image) => image.id))).toEqual([one.id, two.id])
    }
    const topic = await discussions.newTopic(discussion.id, '', { images: [three.id] })
    expect(topic).toMatchObject({ topic: true, text: '请讨论附件内容', images: [{ id: three.id }] })
    await until(() => state(discussion.id) === 'done')
    for (const member of discussion.members) {
      expect(sent(member.conversationId).flatMap((message) => message.images.map((image) => image.id))).toEqual([one.id, two.id, three.id])
    }
    discussions.close()
    serve()
    expect(discussions.get(discussion.id).images?.map((image) => image.id)).toEqual([one.id])
    expect(discussions.posts(discussion.id).find((item) => item.id === post.id)?.files).toEqual([canonical])
    expect(discussions.posts(discussion.id).find((item) => item.id === topic.id)?.images?.map((image) => image.id)).toEqual([three.id])
  })

  it('flags an inferred attachment encoding before quoting the preview', async () => {
    const file = path.join(root, '中文.txt')
    writeFileSync(file, '测试文档', 'utf16le')
    const discussion = await discussions.create(fields({ maxRounds: 1, files: [file] }))
    await until(() => state(discussion.id) === 'done')
    const prompt = prompts(discussion, 'Bob')[0]
    expect(prompt).toContain('暂按 UTF-16LE 解读')
    expect(prompt).toContain('"测试文档"')
  })

  it('keeps a text-only member in the discussion with a read-only image reference rather than a false vision claim', async () => {
    const attachments = new AttachmentStore(path.join(root, 'attachments'))
    const image = await attachments.put(pngBytes(4, 3))
    const support = vi.spyOn(conversations, 'discussionModelAcceptsImages').mockImplementation((id) => !conversations.get(id).title.endsWith(' · Bob'))
    const discussion = await discussions.create(fields({ maxRounds: 1, images: [image.id] }))
    await until(() => state(discussion.id) === 'done')
    const bob = conversations.chatPage(by(discussion, 'Bob').conversationId).items.find((item) => item.kind === 'user')
    expect(bob).toMatchObject({ images: [], references: expect.arrayContaining([expect.objectContaining({ target: expect.objectContaining({ kind: 'file', path: path.join(root, 'attachments', image.id) }) })]) })
    expect(bob?.text).toContain('不能声称已识图')
    const ann = conversations.chatPage(by(discussion, 'Ann').conversationId).items.find((item) => item.kind === 'user')
    expect(ann).toMatchObject({ images: [{ id: image.id, width: 4, height: 3 }] })
    support.mockRestore()
  })

  it('retries only a driver-rejected image send as a single text-only turn', async () => {
    const image = await new AttachmentStore(path.join(root, 'attachments')).put(pngBytes(4, 3))
    const send = conversations.send.bind(conversations)
    const rejected: string[] = []
    const spy = vi.spyOn(conversations, 'send').mockImplementation(async (...args) => {
      if (args[2]?.length && conversations.get(args[0]).title.endsWith(' · Bob')) {
        rejected.push(args[0])
        throw new Rejection('chat-images-unsupported')
      }
      return send(...args)
    })
    const discussion = await discussions.create(fields({ maxRounds: 1, images: [image.id] }))
    await until(() => state(discussion.id) === 'done')
    const bob = by(discussion, 'Bob')
    expect(rejected).toEqual([bob.conversationId])
    const messages = conversations.chatPage(bob.conversationId).items.filter((item) => item.kind === 'user')
    expect(messages).toHaveLength(1)
    expect(messages[0]).toMatchObject({ images: [] })
    expect(messages[0]?.text).toContain('不能声称已识图')
    spy.mockRestore()
  })

  it('uses DSH configured model capabilities and its real provider model identifiers', async () => {
    const credentials = new CredentialStore(path.join(root, 'credentials.json'))
    await credentials.load()
    const providers = new ModelProviderStore(path.join(root, 'model-providers.json'), credentials)
    await providers.load()
    conversations.setModelProviders(providers)
    const input: ModelProviderInput = {
      id: null, name: 'Test vision', preset: 'custom', agents: ['dsh'], apiKey: 'sk-test',
      anthropic: null, openai: { chatUrl: 'http://127.0.0.1:4000/v1/chat/completions', responsesUrl: null },
      models: [
        { id: 'plain', label: 'Text only', contextWindow: null, maxOutput: null, efforts: [] },
        { id: 'vision', label: 'Vision', contextWindow: null, maxOutput: null, efforts: [], images: true },
      ],
      defaultModel: 'plain', smallModel: 'plain'
    }
    const { id } = await providers.save(input)
    const catalog = await conversations.chatCatalog('dsh', id)
    const vision = catalog?.models.find((model) => model.label === 'Vision')?.id
    expect(vision).toBeTruthy()
    const text = await conversations.create('dsh', [], undefined, { permissionMode: 'readOnly', modelProvider: id, deferStart: true })
    const visual = await conversations.create('dsh', [], undefined, { permissionMode: 'readOnly', modelProvider: id, model: vision, deferStart: true })
    expect(conversations.discussionModelAcceptsImages(text.id)).toBe(false)
    expect(conversations.discussionModelAcceptsImages(visual.id)).toBe(true)
  })

  it('rejects missing attachments and directories before opening or adding a post', async () => {
    await expect(discussions.create(fields({ files: [root] }))).rejects.toMatchObject({ reason: 'attachment-not-found' })
    await expect(discussions.create(fields({ images: ['a'.repeat(64) + '.png'] }))).rejects.toMatchObject({ reason: 'attachment-not-found' })
    expect(discussions.list()).toEqual([])
    const discussion = await discussions.create(fields({ maxRounds: 1 }))
    await until(() => state(discussion.id) === 'done')
    const before = discussions.posts(discussion.id)
    await expect(discussions.post(discussion.id, 'bad', [], { files: [path.join(root, 'missing')] })).rejects.toMatchObject({ reason: 'attachment-not-found' })
    expect(discussions.posts(discussion.id)).toEqual(before)
  })

  it('starts each member read-only, and keeps their conversations out of the list and search', async () => {
    const discussion = await discussions.create(fields())
    await until(() => state(discussion.id) === 'done')
    for (const member of discussion.members) {
      const conversation = conversations.get(member.conversationId)
      expect(conversation.discussionId).toBe(discussion.id)
      expect(conversation.chatOptions?.permissionMode).toBe('plan')
    }
    expect(conversations.list(true)).toEqual([])
    expect(conversations.search('Should the cache')).toEqual([])
  })

  it.each(['请用表格比较方案，不限制字数。', ''])('persists requirements (%j) and sends them to every member and the chair', async (requirements) => {
    const discussion = await discussions.create(fields({ requirements }))
    await until(() => state(discussion.id) === 'done')
    expect(discussions.get(discussion.id).requirements).toBe(requirements)
    for (const member of discussion.members) {
      expect(conversations.get(member.conversationId).chatOptions?.permissionMode).toBe('plan')
      for (const prompt of prompts(discussion, member.name)) {
        expect(prompt).toContain('这是只读讨论')
        expect(prompt).not.toContain('600 字')
        expect(prompt).not.toContain('不要写标题或署名')
        if (requirements) expect(prompt).toContain(requirements)
        else expect(prompt).not.toContain('## 用户的讨论要求')
      }
    }
    discussions.close()
    serve()
    expect(discussions.get(discussion.id).requirements).toBe(requirements)
    expect(discussions.list().find((group) => group.id === discussion.id)?.requirements).toBe(requirements)
  })

  it('uses defaults for older clients and legacy rows, keeping an explicit empty value distinct', async () => {
    const discussion = await discussions.create(fields({ requirements: '' }))
    await until(() => state(discussion.id) === 'done')
    expect(discussions.get(discussion.id).requirements).toBe('')
    const db = new DatabaseSync(path.join(root, 'antumi.db'))
    try { db.prepare('UPDATE discussions SET requirements = NULL WHERE id = ?').run(discussion.id) } finally { db.close() }
    expect(discussions.get(discussion.id).requirements).toBe(DEFAULT_DISCUSSION_REQUIREMENTS)
    const omitted = await discussions.create(fields())
    await until(() => state(omitted.id) === 'done')
    expect(discussions.get(omitted.id).requirements).toBe(DEFAULT_DISCUSSION_REQUIREMENTS)
  })

  it('keeps the source team across reloads and member changes, including older discussions without a team', async () => {
    const sourceSquadId = '8b4b5da9-3679-42a1-82f9-11745da0d7bc'
    const discussion = await discussions.create(fields({ sourceSquadId }))
    await until(() => state(discussion.id) === 'done')
    expect(discussion.sourceSquadId).toBe(sourceSquadId)
    expect(discussions.get(discussion.id).sourceSquadId).toBe(sourceSquadId)
    expect((await discussions.addMember(discussion.id, { agent: 'claude', name: 'Dee' })).sourceSquadId).toBe(sourceSquadId)
    expect((await discussions.removeMember(discussion.id, by(discussion, 'Bob').id)).sourceSquadId).toBe(sourceSquadId)
    const omitted = await discussions.create(fields())
    await until(() => state(omitted.id) === 'done')
    expect(omitted.sourceSquadId).toBeNull()
    discussions.close()
    serve()
    expect(discussions.get(discussion.id).sourceSquadId).toBe(sourceSquadId)
    expect(discussions.get(omitted.id).sourceSquadId).toBeNull()
    expect(discussions.list()).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: discussion.id, sourceSquadId }),
      expect.objectContaining({ id: omitted.id, sourceSquadId: null })
    ]))
  })

  it('sums up early once every member holds its position', async () => {
    answer = (member, prompt) => prompt.includes('## 第 2 轮') ? `${member} agrees.\n\n**立场：维持**` : `${member} thinks so.`
    const discussion = await discussions.create(fields({ maxRounds: 4 }))
    await until(() => state(discussion.id) === 'done')
    expect(kinds(discussions.posts(discussion.id)).at(-1)).toBe('2:summary:done')
  })

  it('goes on without a member whose turn failed, and pauses when nobody answered', async () => {
    answer = (member, prompt) => member === 'Bob' ? null : `${member}: ${prompt.length}`
    const discussion = await discussions.create(fields())
    await until(() => state(discussion.id) === 'done')
    const posts = discussions.posts(discussion.id)
    expect(posts.filter((post) => post.state === 'failed').map((post) => post.memberId)).toEqual([by(discussion, 'Bob').id, by(discussion, 'Bob').id])
    expect(posts.at(-1)?.kind).toBe('summary')

    answer = () => null
    const silent = await discussions.create(fields())
    await until(() => state(silent.id) === 'paused')
    expect(kinds(discussions.posts(silent.id)).at(-1)).toBe('1:notice:done')
  })

  it('asks only the members a post names, and leaves a finished discussion finished', async () => {
    const discussion = await discussions.create(fields())
    await until(() => state(discussion.id) === 'done')
    const bob = by(discussion, 'Bob')
    await discussions.post(discussion.id, 'Bob, why?', [bob.id])
    await until(() => discussions.posts(discussion.id).at(-1)?.kind === 'reply' && discussions.posts(discussion.id).at(-1)?.state === 'done')
    const posts = discussions.posts(discussion.id)
    expect(kinds(posts.slice(-2))).toEqual(['2:user:done', '2:reply:done'])
    expect(posts.at(-1)?.memberId).toBe(bob.id)
    expect(prompts(discussion, 'Bob').at(-1)).toContain('Bob, why?')
    expect(prompts(discussion, 'Ann')).toHaveLength(2)
    expect(state(discussion.id)).toBe('done')
  })

  it('takes a plain post into another round, which every member is shown', async () => {
    const discussion = await discussions.create(fields())
    await until(() => state(discussion.id) === 'done')
    await discussions.post(discussion.id, 'Consider memory use too.')
    await until(() => state(discussion.id) === 'done' && discussions.posts(discussion.id).at(-1)?.round === 3)
    expect(kinds(discussions.posts(discussion.id)).slice(-5)).toEqual(['2:user:done', '3:rebuttal:done', '3:rebuttal:done', '3:rebuttal:done', '3:summary:done'])
    expect(prompts(discussion, 'Ann')[2]).toContain('用户说：\nConsider memory use too.')
  })

  it('takes plain posts and attachments received during the summary into one more round', async () => {
    const reply = daemon.reply
    let held: (() => void) | undefined
    daemon.reply = (sessionId, prompt) => {
      if (!held && prompt.includes('## 总结')) {
        held = () => reply(sessionId, prompt)
        return
      }
      reply(sessionId, prompt)
    }
    const discussion = await discussions.create(fields({ maxRounds: 1 }))
    await until(() => Boolean(held))
    expect(discussions.get(discussion.id)).toMatchObject({ state: 'running', step: 'summary' })
    const file = path.join(root, 'followup.txt')
    writeFileSync(file, 'read this after the summary')
    const image = await new AttachmentStore(path.join(root, 'attachments')).put(pngBytes(4, 3))
    await discussions.post(discussion.id, 'One more question.')
    const said = await discussions.post(discussion.id, '', [], { images: [image.id], files: [file] })
    expect(said).toMatchObject({ text: '请查看附件', images: [{ id: image.id }] })
    held?.()
    await until(() => state(discussion.id) === 'done' && discussions.get(discussion.id).round === 2)
    expect(kinds(discussions.posts(discussion.id)).slice(-7)).toEqual([
      '1:summary:done', '1:user:done', '1:user:done',
      '2:rebuttal:done', '2:rebuttal:done', '2:rebuttal:done', '2:summary:done'
    ])
    for (const member of discussion.members) {
      const sent = conversations.chatPage(member.conversationId).items.filter((item) => item.kind === 'user')
      const attached = sent.filter((item) => item.images.some((each) => each.id === image.id))
      expect(attached).toHaveLength(1)
      expect(attached[0]?.text).toContain('One more question.')
      expect(attached[0]?.text).toContain('read this after the summary')
    }
  })

  it('moves on to a new topic once nothing is out, answered alone with the old as background, and renames a group named after the old', async () => {
    const discussion = await discussions.create(fields())
    await expect(discussions.newTopic(discussion.id, 'Which queue?')).rejects.toMatchObject({ reason: 'discussion-busy' })
    await until(() => state(discussion.id) === 'done')
    const said = await discussions.newTopic(discussion.id, 'Which queue?\nKafka or SQS.')
    expect(said).toMatchObject({ kind: 'user', topic: true, round: 3 })
    await until(() => state(discussion.id) === 'done' && discussions.posts(discussion.id).at(-1)?.round === 4)
    expect(kinds(discussions.posts(discussion.id)).slice(-8)).toEqual([
      '3:user:done', '3:opening:done', '3:opening:done', '3:opening:done', '4:rebuttal:done', '4:rebuttal:done', '4:rebuttal:done', '4:summary:done'
    ])
    expect(discussions.get(discussion.id)).toMatchObject({ topicStart: 2, lastRound: 4, title: 'Which queue?' })
    const opening = prompts(discussion, 'Ann')[2]!
    expect(opening).toContain('## 新议题')
    expect(opening).toContain('Kafka or SQS.')
    expect(opening).toContain('speaker="Cid" round="2"')
    expect(opening).not.toContain('round="3"')
    expect(prompts(discussion, 'Cid').at(-1)).toContain('只总结新议题')

    await discussions.rename(discussion.id, 'Infra')
    await discussions.newTopic(discussion.id, 'Which database?')
    await until(() => state(discussion.id) === 'done' && discussions.posts(discussion.id).at(-1)?.round === 6)
    expect(discussions.get(discussion.id).title).toBe('Infra')
  })

  it('archives a group chat once nothing is out, read-only until taken out again', async () => {
    const discussion = await discussions.create(fields())
    await expect(discussions.setArchived(discussion.id, true)).rejects.toMatchObject({ reason: 'discussion-busy' })
    await until(() => state(discussion.id) === 'done')

    const archived = await discussions.setArchived(discussion.id, true)
    expect(archived.archivedAt).toEqual(expect.any(Number))
    expect(archived.members.map((member) => conversations.get(member.conversationId).sessionId)).toEqual([null, null, null])
    await expect(discussions.post(discussion.id, 'more?')).rejects.toMatchObject({ reason: 'discussion-archived' })
    await expect(discussions.newTopic(discussion.id, 'Another')).rejects.toMatchObject({ reason: 'discussion-archived' })
    await expect(discussions.control(discussion.id, 'nextRound')).rejects.toMatchObject({ reason: 'discussion-archived' })

    expect((await discussions.setArchived(discussion.id, false)).archivedAt).toBeNull()
    await discussions.post(discussion.id, 'One more round.')
    await until(() => state(discussion.id) === 'done' && discussions.posts(discussion.id).at(-1)?.round === 3)
  })

  it('answers a post before the member it names has started, which then answers', async () => {
    const discussion = await discussions.create(fields())
    await until(() => state(discussion.id) === 'done')
    const bob = by(discussion, 'Bob')
    // Bob's agent has gone, and the one the post starts will not finish starting.
    await conversations.stop(bob.conversationId)
    daemon.answerInit = false
    const spawned = daemon.spawns.length
    const said = await discussions.post(discussion.id, 'Bob, why?', [bob.id])
    expect(said).toMatchObject({ kind: 'user', text: 'Bob, why?' })
    await until(() => daemon.spawns.length > spawned)
    expect(discussions.posts(discussion.id).at(-1)).toMatchObject({ kind: 'reply', state: 'pending', memberId: bob.id })
  })

  it('keeps what an agent said when it could not start, beside the reason', async () => {
    daemon.answerInit = false
    const discussion = await discussions.create(fields({ members: [{ agent: 'claude', name: 'Ann' }, { agent: 'claude', name: 'Bob' }], chair: 1 }))
    await until(() => daemon.spawns.length >= 1)
    daemon.deliver({ event: 'stderr', sessionId: 'pipe-1', data: 'error: unknown option --add-dir\n' })
    daemon.exit('pipe-1', 1)
    await until(() => discussions.posts(discussion.id).some((post) => post.state === 'failed'))
    expect(discussions.posts(discussion.id).find((post) => post.state === 'failed')?.error).toBe('chat-start-failed\nerror: unknown option --add-dir')
  })

  it('pauses after the round out, resumes into the next, and concludes on request', async () => {
    const discussion = await discussions.create(fields({ maxRounds: 3 }))
    await discussions.control(discussion.id, 'pause')
    await until(() => state(discussion.id) === 'paused')
    expect(kinds(discussions.posts(discussion.id))).toEqual(['1:opening:done', '1:opening:done', '1:opening:done'])
    await expect(discussions.control(discussion.id, 'pause')).rejects.toThrow(Rejection)

    await discussions.control(discussion.id, 'resume')
    await discussions.control(discussion.id, 'conclude')
    await until(() => state(discussion.id) === 'done')
    expect(kinds(discussions.posts(discussion.id)).slice(-2)).toEqual(['2:rebuttal:done', '2:summary:done'])
  })

  it('adds a member midway, who catches up on what was said in its first turn and takes part from then on', async () => {
    const discussion = await discussions.create(fields())
    await until(() => state(discussion.id) === 'done')
    await expect(discussions.addMember(discussion.id, { agent: 'claude', name: 'ann' })).rejects.toMatchObject({ reason: 'discussion-member-name-taken' })
    const joined = await discussions.addMember(discussion.id, { agent: 'claude', name: 'Dee', role: 'play devil' })
    expect(joined.members.map((member) => member.name)).toEqual(['Ann', 'Bob', 'Cid', 'Dee'])
    expect(discussions.posts(discussion.id).at(-1)).toMatchObject({ kind: 'notice', text: 'Dee 加入了讨论，下一轮开始发言。' })
    await discussions.control(discussion.id, 'nextRound')
    await until(() => state(discussion.id) === 'done')
    const [first] = prompts(joined, 'Dee')
    expect(first).toContain(TOPIC)
    expect(first).toContain('play devil')
    expect(first).toContain('speaker="Ann" round="1"')
    expect(first).toContain('speaker="Bob" round="2"')
    expect(kinds(discussions.posts(discussion.id)).slice(-5)).toEqual(['3:rebuttal:done', '3:rebuttal:done', '3:rebuttal:done', '3:rebuttal:done', '3:summary:done'])
    await discussions.addMember(discussion.id, { agent: 'claude', name: 'Eve' })
    const expanded = await discussions.addMember(discussion.id, { agent: 'claude', name: 'Fay' })
    expect(expanded.members).toHaveLength(6)
  })

  it('keeps each member on its selected model provider when it starts or joins', async () => {
    const modelProvider = await addProvider()
    const discussion = await discussions.create(fields({
      members: [
        { agent: 'claude', modelProvider, model: 'gw-small', name: 'Ann' },
        { agent: 'claude', name: 'Bob' }
      ],
      chair: 1,
      maxRounds: 1
    }))
    expect(by(discussion, 'Ann')).toMatchObject({ modelProvider, model: 'gw-small' })
    expect(conversations.get(by(discussion, 'Ann').conversationId)).toMatchObject({ modelProvider })
    expect(conversations.get(by(discussion, 'Bob').conversationId).modelProvider).toBeNull()
    await until(() => state(discussion.id) === 'done')

    const joined = await discussions.addMember(discussion.id, { agent: 'claude', modelProvider, model: 'gw-big', name: 'Dee' })
    expect(by(joined, 'Dee')).toMatchObject({ modelProvider, model: 'gw-big' })
    expect(conversations.get(by(joined, 'Dee').conversationId)).toMatchObject({ modelProvider })
  })

  it('takes a member out, keeping its letter for the others and its name on what it said', async () => {
    const discussion = await discussions.create(fields({ anonymous: true }))
    await until(() => state(discussion.id) === 'done')
    await expect(discussions.removeMember(discussion.id, by(discussion, 'Cid').id)).rejects.toMatchObject({ reason: 'discussion-member-chair' })
    const left = await discussions.removeMember(discussion.id, by(discussion, 'Bob').id)
    expect(left.members.map((member) => member.name)).toEqual(['Ann', 'Cid'])
    expect(left.formerMembers.map((member) => member.name)).toEqual(['Bob'])
    expect(() => conversations.get(by(discussion, 'Bob').conversationId)).toThrow()
    await expect(discussions.removeMember(discussion.id, by(discussion, 'Ann').id)).rejects.toMatchObject({ reason: 'discussion-member-too-few' })
    await discussions.control(discussion.id, 'nextRound')
    await until(() => state(discussion.id) === 'done')
    // Cid was 成员 C before Bob left, and stays so rather than becoming 成员 B.
    expect(prompts(discussion, 'Ann').at(-1)).toContain('speaker="成员 C" round="2"')
    // What Bob said before leaving still reaches Ann under his letter.
    expect(prompts(discussion, 'Ann').at(-1)).toContain('speaker="成员 B" round="2"')
  })

  it('changes the projects after the first for every member, and leaves the first and a group without projects as they are', async () => {
    // Core keeps a project by its real path, which a temp folder's is not on macOS.
    const [app, docs] = ['app', 'docs'].map((name) => {
      const dir = path.join(realpathSync(root), name)
      mkdirSync(dir)
      return dir
    })
    const discussion = await discussions.create(fields({ projectPaths: [app!] }))
    await until(() => state(discussion.id) === 'done')
    const changed = await discussions.setProjects(discussion.id, [app!, docs!])
    expect(changed.projectPaths).toEqual([app, docs])
    for (const member of changed.members) expect(conversations.get(member.conversationId).projectPaths).toEqual([app, docs])
    await expect(discussions.setProjects(discussion.id, [docs!])).rejects.toMatchObject({ reason: 'primary-fixed' })
    await discussions.control(discussion.id, 'nextRound')
    await until(() => state(discussion.id) === 'done')
    expect(prompts(discussion, 'Ann').at(-1)).toContain(`相关项目：${app}、${docs}`)
    const bare = await discussions.create(fields())
    await until(() => state(bare.id) === 'done')
    await expect(discussions.setProjects(bare.id, [app!])).rejects.toMatchObject({ reason: 'discussion-no-projects' })
  })

  it('names members by code when anonymous', async () => {
    const discussion = await discussions.create(fields({ anonymous: true }))
    await until(() => state(discussion.id) === 'done')
    const ann = prompts(discussion, 'Ann')
    expect(ann[0]).toContain('成员 A')
    expect(ann[0]).not.toContain('Bob')
    expect(ann[1]).toContain('speaker="成员 B"')
  })

  it('turns down a plan a member puts up, so it answers in words', async () => {
    const planned = new Set<string>()
    const reply = daemon.reply
    daemon.reply = (sessionId, prompt) => {
      if (planned.has(sessionId) || !prompt.includes('## 第 1 轮') || conversations.listAll().find((each) => each.sessionId === sessionId)?.title.endsWith('Bob') !== true) {
        reply(sessionId, prompt)
        return
      }
      planned.add(sessionId)
      daemon.emit(sessionId, { type: 'assistant', message: { id: 'msg-plan', content: [{ type: 'tool_use', id: 'toolu-plan', name: 'ExitPlanMode', input: { plan: '# Plan' } }] }, parent_tool_use_id: null })
      daemon.emit(sessionId, { type: 'control_request', request_id: 'req-plan', request: { subtype: 'can_use_tool', tool_name: 'ExitPlanMode', input: { plan: '# Plan' }, tool_use_id: 'toolu-plan' } })
    }
    const discussion = await discussions.create(fields())
    const bob = by(discussion, 'Bob')
    const session = () => conversations.get(bob.conversationId).sessionId ?? ''
    const denied = () => daemon.written(session()).some((frame) => JSON.stringify(frame).includes('"behavior":"deny"') && JSON.stringify(frame).includes('只读讨论'))
    await until(denied)
    reply(session(), 'Bob answers in words.')
    await until(() => state(discussion.id) === 'done')
    expect(discussions.posts(discussion.id).find((post) => post.memberId === bob.id)?.state).toBe('done')
  })

  it('settles a post whose agent was lost while core was away, and goes on', async () => {
    const reply = daemon.reply
    let hung = false
    daemon.reply = (sessionId, prompt) => {
      if (!hung && conversations.listAll().find((each) => each.sessionId === sessionId)?.title.endsWith('Bob')) {
        hung = true
        return
      }
      reply(sessionId, prompt)
    }
    const discussion = await discussions.create(fields())
    const bob = by(discussion, 'Bob')
    await until(() => discussions.posts(discussion.id).filter((post) => post.state === 'done').length === 2)
    daemon.sessions.delete(conversations.get(bob.conversationId).sessionId ?? '')
    discussions.close()
    serve()
    await conversations.reconcile((await daemon.request('list', {})).sessions)
    await discussions.reconcile()
    await until(() => state(discussion.id) === 'done')
    // The restarted round is written fire-and-forget; wait for its prompt before reading it.
    await until(() => (prompts(discussion, 'Bob').at(-1) ?? '').includes('## 规则'))
    const opening = discussions.posts(discussion.id).find((post) => post.memberId === bob.id)
    expect(opening).toMatchObject({ kind: 'opening', state: 'failed', error: 'agent-lost' })
    // Shown the rules again with its next round, as its first answer may never have reached it.
    expect(prompts(discussion, 'Bob').at(-1)).toContain('## 规则')
  })

  it('keeps each member on its agent', async () => {
    const discussion = await discussions.create(fields())
    await until(() => state(discussion.id) === 'done')
    await expect(conversations.handoff(by(discussion, 'Ann').conversationId, 'codex', '', true)).rejects.toThrow('a group chat member keeps its agent')
  })

  it('deletes the discussion with its members’ conversations', async () => {
    const discussion = await discussions.create(fields())
    await until(() => state(discussion.id) === 'done')
    await discussions.delete(discussion.id)
    expect(discussions.list()).toEqual([])
    expect(conversations.listAll()).toEqual([])
  })

  describe('a review', () => {
    // Ann writes, Bob and Cid review; each says what its prompt asked for.
    const review = (overrides: Partial<DiscussionCreate> = {}) => fields({ format: 'review', chair: 0, maxRounds: 2, ...overrides })
    const stages = (posts: DiscussionPost[]) => posts.filter((post) => post.kind !== 'notice').map((post) => `${post.round}:${post.stage}:${post.state}${post.verdict ? `:${post.verdict}` : ''}`)

    it('drafts, has each reviewer judge alone, and ends on the draft every reviewer passed', async () => {
      answer = (member, prompt) => prompt.includes('评审第') ? `${member} reviewed.\n结论：通过` : `${member} draft v${prompt.includes('修订第') ? 2 : 1}`
      const discussion = await discussions.create(review())
      expect(discussion.format).toBe('review')
      await until(() => state(discussion.id) === 'done')
      const posts = discussions.posts(discussion.id)
      expect(stages(posts)).toEqual(['1:draft:done', '2:review:done:pass', '2:review:done:pass', '2:final:done:pass'])
      expect(posts.at(-1)).toMatchObject({ kind: 'summary', memberId: by(discussion, 'Ann').id, text: 'Ann draft v1', version: 1 })
      // A reviewer sees the draft, never the other review.
      const bob = prompts(discussion, 'Bob')
      expect(bob).toHaveLength(1)
      expect(bob[0]).toContain('Ann draft v1')
      expect(bob[0]).not.toContain('Cid reviewed')
    })

    it.each([false, true])('preserves notes accepted during an early pass within the review budget (explicit conclusion: %s)', async (conclude) => {
      answer = (member) => member === 'Ann' ? 'Ann draft' : `${member} reviewed.\n结论：通过`
      const reply = daemon.reply
      const held: Array<() => void> = []
      daemon.reply = (sessionId, prompt) => {
        if (prompt.includes('评审第 1 版')) {
          held.push(() => reply(sessionId, prompt))
          return
        }
        reply(sessionId, prompt)
      }
      const discussion = await discussions.create(review({ maxRounds: 1 }))
      await until(() => held.length === 2)
      const image = await new AttachmentStore(path.join(root, 'attachments')).put(pngBytes(4, 3))
      await discussions.post(discussion.id, 'Please account for the new diagram.', [], { images: [image.id] })
      if (conclude) await discussions.control(discussion.id, 'conclude')
      held.forEach((settle) => settle())
      await until(() => state(discussion.id) === 'done')
      const posts = discussions.posts(discussion.id)
      expect(discussions.get(discussion.id)).toMatchObject({ round: conclude ? 2 : 4, lastRound: 4 })
      expect(posts.at(-1)).toMatchObject({ stage: 'final', version: conclude ? 1 : 2, verdict: 'pass' })
      const authorMessages = conversations.chatPage(by(discussion, 'Ann').conversationId).items.filter((item) => item.kind === 'user')
      expect(authorMessages).toHaveLength(conclude ? 1 : 2)
      if (!conclude) {
        const revised = authorMessages.at(-1)
        expect(revised?.text).toContain('Please account for the new diagram.')
        expect(revised?.images.map((each) => each.id)).toEqual([image.id])
      }
    })

    it('has the author revise on the reviews until they pass, or the revisions run out', async () => {
      answer = (member, prompt) => {
        if (!prompt.includes('评审第')) return `${member} draft ${prompt.includes('修订第 2 版') ? 'v2' : prompt.includes('修订第 3 版') ? 'v3' : 'v1'}`
        return member === 'Cid' && prompt.includes('评审第 1 版') ? 'Cid: TTL is wrong\n结论：需修改' : `${member}: fine\n结论：通过`
      }
      const discussion = await discussions.create(review())
      await until(() => state(discussion.id) === 'done')
      const posts = discussions.posts(discussion.id)
      expect(stages(posts)).toEqual(['1:draft:done', '2:review:done:pass', '2:review:done:change', '3:revise:done', '4:review:done:pass', '4:review:done:pass', '4:final:done:pass'])
      const ann = prompts(discussion, 'Ann')
      expect(ann[1]).toContain('TTL is wrong')
      expect(ann[1]).toContain('修订第 2 版')
      // A later review sees the new draft and, as before, no other review.
      expect(prompts(discussion, 'Bob')[1]).toContain('Ann draft v2')
      expect(prompts(discussion, 'Bob')[1]).not.toContain('TTL is wrong')

      answer = (member, prompt) => prompt.includes('评审第') ? `${member}: no\n结论：需修改` : `${member} draft`
      const stubborn = await discussions.create(review({ maxRounds: 1 }))
      await until(() => state(stubborn.id) === 'done')
      expect(stages(discussions.posts(stubborn.id)).at(-1)).toBe('4:final:done:change')
    })

    it('pauses on a review that failed and, going on, asks again only who failed', async () => {
      let failing = true
      answer = (member, prompt) => {
        if (member === 'Cid' && failing) return null
        return prompt.includes('评审第') ? `${member}\n结论：通过` : `${member} draft`
      }
      const discussion = await discussions.create(review())
      await until(() => state(discussion.id) === 'paused')
      expect(discussions.posts(discussion.id).at(-1)?.text).toContain('Cid 没有完成第 1 版的评审')
      failing = false
      await discussions.control(discussion.id, 'resume')
      await until(() => state(discussion.id) === 'done')
      expect(prompts(discussion, 'Bob')).toHaveLength(1)
      expect(stages(discussions.posts(discussion.id))).toEqual(['1:draft:done', '2:review:done:pass', '2:review:failed', '2:review:done:pass', '2:final:done:pass'])
    })

    it('takes the latest draft as final when concluded, and does not call it passed', async () => {
      answer = (member, prompt) => prompt.includes('评审第') ? `${member}: no\n结论：需修改` : `${member} draft`
      const discussion = await discussions.create(review({ maxRounds: 3 }))
      await until(() => discussions.posts(discussion.id).some((post) => post.stage === 'revise' && post.state === 'done'))
      await discussions.control(discussion.id, 'conclude')
      await until(() => state(discussion.id) === 'done')
      expect(discussions.posts(discussion.id).at(-1)).toMatchObject({ stage: 'final', verdict: 'change', version: 2 })
      // One more pass, asked for after: the reviews of the final draft follow.
      await discussions.control(discussion.id, 'nextRound')
      await until(() => state(discussion.id) === 'done' && discussions.posts(discussion.id).filter((post) => post.stage === 'final').length === 2)
    })

    it.each(['conclude', 'nextRound', 'post'])('restarts a missing draft before requesting reviews after %s', async (action) => {
      answer = () => null
      const discussion = await discussions.create(review())
      const { id } = discussion
      await until(() => state(id) === 'paused')
      expect(stages(discussions.posts(id))).toEqual(['1:draft:failed'])
      answer = (member) => member === 'Ann' ? 'recovered draft' : '结论：通过'
      if (action === 'conclude') {
        await discussions.control(id, 'conclude')
        expect(state(id)).toBe('paused')
        await discussions.control(id, 'resume')
      } else if (action === 'nextRound') await discussions.control(id, 'nextRound')
      else await discussions.post(id, 'Keep the examples.')
      await until(() => state(id) === 'done')
      const author = prompts(discussion, 'Ann')
      expect(author).toHaveLength(2)
      if (action === 'post') expect(author[1]).toContain('Keep the examples.')
      for (const name of ['Bob', 'Cid']) expect(prompts(discussion, name)[0]).toContain('recovered draft')
      expect(stages(discussions.posts(id))).toEqual(['1:draft:failed', ...(action === 'post' ? ['1:null:done'] : []), '1:draft:done', '2:review:done:pass', '2:review:done:pass', '2:final:done:pass'])
    })

    it('retries the missing revision before re-reviewing it and does not present an older final as current', async () => {
      answer = (name) => name === 'Ann' ? 'draft one' : '结论：通过'
      const discussion = await discussions.create(review())
      const { id } = discussion
      await until(() => state(id) === 'done')
      answer = () => null
      await discussions.post(id, 'Rewrite it.')
      await until(() => state(id) === 'paused')
      expect(reviewSteps(discussions.get(id), discussions.posts(id)).at(-1)).toMatchObject({ stage: 'final', state: 'todo' })
      answer = (name) => name === 'Ann' ? 'draft two' : '结论：通过'
      await discussions.control(id, 'nextRound')
      await until(() => state(id) === 'done')
      expect(prompts(discussion, 'Bob').at(-1)).toContain('draft two')
      expect(discussions.posts(id).at(-1)).toMatchObject({ text: 'draft two', stage: 'final', version: 2, verdict: 'pass' })
    })

    it('keeps a named reply separate from the missing review when resuming', async () => {
      answer = (member) => member === 'Ann' ? 'draft' : member === 'Bob' ? null : 'Cid independent review\n结论：通过'
      const discussion = await discussions.create(review())
      await until(() => state(discussion.id) === 'paused')
      answer = (_, prompt) => prompt.includes('## 用户点名问你') ? '你好' : '结论：通过'
      await discussions.post(discussion.id, '@Bob 你好', [by(discussion, 'Bob').id])
      await until(() => discussions.posts(discussion.id).some((post) => post.kind === 'reply' && post.state === 'done'))
      await discussions.control(discussion.id, 'resume')
      await until(() => state(discussion.id) === 'done')
      const posts = discussions.posts(discussion.id)
      expect(posts.filter((post) => post.stage === 'review' && post.memberId === by(discussion, 'Bob').id).map((post) => post.state)).toEqual(['failed', 'done'])
      const bob = prompts(discussion, 'Bob')
      expect(bob).toHaveLength(3)
      expect(bob[1]).toContain('@Bob 你好')
      expect(bob[2]).toContain('draft')
      expect(bob.join('\n')).not.toContain('Cid independent review')
      expect(posts.at(-1)).toMatchObject({ stage: 'final', version: 1, verdict: 'pass' })
    })

    it('rejects an ordinary post during the final review rather than recording an undeliverable message', async () => {
      answer = (member, prompt) => prompt.includes('评审第') ? `${member}: no\n结论：需修改` : `${member} draft`
      const reply = daemon.reply
      const held: Array<() => void> = []
      daemon.reply = (sessionId, prompt) => {
        if (prompt.includes('评审第 2 版')) {
          held.push(() => reply(sessionId, prompt))
          return
        }
        reply(sessionId, prompt)
      }
      const discussion = await discussions.create(review({ maxRounds: 1 }))
      await until(() => held.length === 2)
      const before = discussions.posts(discussion.id).length
      await expect(discussions.post(discussion.id, 'Change the requirements.')).rejects.toMatchObject({ reason: 'discussion-summing-up' })
      expect(discussions.posts(discussion.id)).toHaveLength(before)
      held.forEach((settle) => settle())
      await until(() => state(discussion.id) === 'done')
      expect(discussions.posts(discussion.id)).toHaveLength(before + 1)
    })

    it('keeps its members, its topic, and names until nothing is out', async () => {
      answer = (member, prompt) => prompt.includes('评审第') ? `${member}\n结论：通过` : `${member} draft`
      const discussion = await discussions.create(review())
      await expect(discussions.post(discussion.id, 'you?', [by(discussion, 'Bob').id])).rejects.toMatchObject({ reason: 'discussion-busy' })
      await until(() => state(discussion.id) === 'done')
      await expect(discussions.newTopic(discussion.id, 'another')).rejects.toMatchObject({ reason: 'discussion-format' })
      await expect(discussions.addMember(discussion.id, { agent: 'claude', name: 'Dan' })).rejects.toMatchObject({ reason: 'discussion-member-format' })
      await expect(discussions.removeMember(discussion.id, by(discussion, 'Bob').id)).rejects.toMatchObject({ reason: 'discussion-member-format' })
      await discussions.post(discussion.id, 'why?', [by(discussion, 'Bob').id])
      await until(() => discussions.posts(discussion.id).some((post) => post.kind === 'reply' && post.state === 'done'))
    })
  })

  describe('research', () => {
    // Cid splits and reports; Ann and Bob each look into a part.
    const research = (overrides: Partial<DiscussionCreate> = {}) => fields({ format: 'research', chair: 2, ...overrides })
    const stages = (posts: DiscussionPost[]) => posts.filter((post) => post.kind !== 'notice').map((post) => `${post.round}:${post.stage}:${post.state}`)
    const split = '这样拆。\n\n分工：\n- Ann：查缓存放哪\n- Bob：查失效策略'

    it('splits the topic, has each member look into its own part alone, then the chair reports', async () => {
      answer = (member, prompt) => prompt.includes('## 拆题') ? split : prompt.includes('## 汇总') ? 'the report' : `${member} found things`
      const discussion = await discussions.create(research())
      await until(() => state(discussion.id) === 'done')
      const posts = discussions.posts(discussion.id)
      expect(stages(posts)).toEqual(['1:split:done', '2:research:done', '2:research:done', '3:final:done'])
      expect(posts.at(-1)).toMatchObject({ kind: 'summary', memberId: by(discussion, 'Cid').id, text: 'the report' })
      const ann = prompts(discussion, 'Ann')
      expect(ann[0]).toContain('查缓存放哪')
      expect(ann[0]).not.toContain('查失效策略')
      expect(prompts(discussion, 'Bob')[0]).not.toContain('Ann found things')
      expect(prompts(discussion, 'Cid').at(-1)).toContain('Ann found things')
      expect(prompts(discussion, 'Cid').at(-1)).toContain('Bob found things')
    })

    it('does not accept a plain post after the report was sent or a research has ended', async () => {
      answer = (member, prompt) => prompt.includes('## 拆题') ? split : prompt.includes('## 汇总') ? 'the report' : `${member} found things`
      const reply = daemon.reply
      let held: (() => void) | undefined
      daemon.reply = (sessionId, prompt) => {
        if (!held && prompt.includes('## 汇总')) {
          held = () => reply(sessionId, prompt)
          return
        }
        reply(sessionId, prompt)
      }
      const discussion = await discussions.create(research())
      await until(() => Boolean(held))
      const image = await new AttachmentStore(path.join(root, 'attachments')).put(pngBytes(4, 3))
      const before = discussions.posts(discussion.id).length
      await expect(discussions.post(discussion.id, '', [], { images: [image.id] })).rejects.toMatchObject({ reason: 'discussion-summing-up' })
      expect(discussions.posts(discussion.id)).toHaveLength(before)
      held?.()
      await until(() => state(discussion.id) === 'done')
      await expect(discussions.post(discussion.id, 'More details?')).rejects.toMatchObject({ reason: 'discussion-done' })
      expect(discussions.posts(discussion.id)).toHaveLength(before)
      await discussions.post(discussion.id, 'More details?', [by(discussion, 'Bob').id])
      await until(() => discussions.posts(discussion.id).some((post) => post.kind === 'reply' && post.state === 'done'))
    })

    it('assigns anonymous parts using the same member codes the chair was shown', async () => {
      answer = (member, prompt) => prompt.includes('## 拆题') ? '分工：\n- 成员 B：查失效策略\n- 成员 A：查缓存放哪' : `${member} done`
      const discussion = await discussions.create(research({ anonymous: true }))
      await until(() => state(discussion.id) !== 'running')
      expect(state(discussion.id)).toBe('done')
      expect(prompts(discussion, 'Cid')[0]).toContain('- 成员 A')
      expect(prompts(discussion, 'Cid')[0]).not.toContain('Ann')
      expect(prompts(discussion, 'Ann')[0]).toContain('查缓存放哪')
      expect(prompts(discussion, 'Bob')[0]).toContain('查失效策略')
      expect(stages(discussions.posts(discussion.id)).at(-1)).toBe('3:final:done')
    })

    it.each([
      ['split', 'Cid', '## 拆题'],
      ['research', 'Bob', '## 你负责的部分'],
      ['final', 'Cid', '## 汇总']
    ])('retries a failed %s after a successful named reply in the same round', async (stage, name, heading) => {
      let failing = true
      answer = (member, prompt) => {
        if (failing && member === name && prompt.includes(heading)) return null
        if (prompt.includes('## 用户点名问你')) return '你好'
        return prompt.includes('## 拆题') ? split : `${member} done`
      }
      const discussion = await discussions.create(research())
      await until(() => state(discussion.id) === 'paused')
      const member = by(discussion, name)
      failing = false
      await discussions.post(discussion.id, `@${name} 你好`, [member.id])
      await until(() => discussions.posts(discussion.id).some((post) => post.kind === 'reply' && post.state === 'done'))
      await discussions.control(discussion.id, 'resume')
      await until(() => state(discussion.id) === 'done')
      const posts = discussions.posts(discussion.id)
      expect(posts.filter((post) => post.memberId === member.id && post.stage === stage).map((post) => post.state)).toEqual(['failed', 'done'])
      if (stage === 'research') {
        const bob = prompts(discussion, 'Bob')
        expect(bob).toHaveLength(3)
        expect(bob[1]).toContain('@Bob 你好')
        expect(bob.join('\n')).not.toContain('Ann done')
        expect(bob[2]).toContain('查失效策略')
      }
      expect(posts.at(-1)).toMatchObject({ stage: 'final', state: 'done', text: 'Cid done' })
    })

    it.each(['Bob：供应链', 'Bob:供应链'])('rejects empty parts and hands a valid split to %s by the entire name', async (name) => {
      let retry = false
      answer = (member, prompt) => prompt.includes('## 拆题')
        ? '分工：\n- ' + name + '：' + (retry ? '查交货速度' : '  ') + '\n- Bob: 查成本'
        : member + ' done'
      const members = [name, 'Bob', 'Cid'].map((label) => ({ agent: 'claude' as const, name: label }))
      const discussion = await discussions.create(research({ members }))
      const { id } = discussion
      await until(() => state(id) === 'paused')
      expect(discussions.posts(id).at(-1)?.text).toContain('没有给 ' + name + ' 分配')
      expect(researchSteps(discussions.get(id), discussions.posts(id))[0]).toMatchObject({ state: 'failed', done: 0 })
      expect(prompts(discussion, name)).toHaveLength(0)
      retry = true
      await discussions.control(id, 'resume')
      await until(() => state(id) === 'done')
      expect(prompts(discussion, name)[0]).toContain('## 你负责的部分\n查交货速度')
      expect(prompts(discussion, 'Bob')[0]).toContain('## 你负责的部分\n查成本')
      expect(researchSteps(discussions.get(id), discussions.posts(id)).map((step) => step.state)).toEqual(['done', 'done', 'done'])
    })

    it('pauses on a split that leaves a member out, and asks the chair again going on', async () => {
      let splits = 0
      answer = (member, prompt) => prompt.includes('## 拆题') ? (++splits === 1 ? '分工：\n- Ann：全部' : split) : prompt.includes('## 汇总') ? 'report' : `${member} found`
      const discussion = await discussions.create(research())
      await until(() => state(discussion.id) === 'paused')
      expect(discussions.posts(discussion.id).at(-1)?.text).toContain('没有给 Bob 分配')
      await discussions.control(discussion.id, 'resume')
      await until(() => state(discussion.id) === 'done')
      expect(splits).toBe(2)
      await expect(discussions.control(discussion.id, 'nextRound')).rejects.toMatchObject({ reason: 'discussion-format' })
    })

    it('asks the chair to replace an empty assignment on resuming an older session already researching', async () => {
      answer = (member, prompt) => prompt.includes('## 拆题') ? split : member === 'Bob' ? null : member + ' done'
      const discussion = await discussions.create(research())
      const { id } = discussion
      await until(() => state(id) === 'paused')
      expect(discussions.get(id).round).toBe(2)
      const db = new DatabaseSync(path.join(root, 'antumi.db'))
      try {
        db.prepare("UPDATE discussion_posts SET text = ? WHERE discussion_id = ? AND stage = 'split'").run(split.replace('查失效策略', '  '), id)
      } finally { db.close() }
      answer = (member, prompt) => prompt.includes('## 拆题') ? split.replace('查失效策略', '新任务') : member + ' done'
      await discussions.control(id, 'resume')
      await until(() => state(id) === 'done')
      expect(prompts(discussion, 'Cid').filter((prompt) => prompt.includes('## 拆题'))).toHaveLength(2)
      expect(prompts(discussion, 'Bob')).toHaveLength(2)
      expect(prompts(discussion, 'Bob')[1]).toContain('## 你负责的部分\n新任务')
    })

    it('reports on the findings in once concluded, without one still failing', async () => {
      answer = (member, prompt) => prompt.includes('## 拆题') ? split : prompt.includes('## 汇总') ? 'report' : member === 'Bob' ? null : `${member} found`
      const discussion = await discussions.create(research())
      await until(() => state(discussion.id) === 'paused')
      await discussions.control(discussion.id, 'conclude')
      await until(() => state(discussion.id) === 'done')
      expect(stages(discussions.posts(discussion.id)).at(-1)).toBe('3:final:done')
    })
  })
})

