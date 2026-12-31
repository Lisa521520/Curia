// Modified for Curia; see MODIFICATIONS.md.
import { randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Squad } from '@antumi/protocol'
import { AgentMemoryService } from './agent-memory-service'
import { AgentMemoryStore } from './agent-memory-store'
import { AgentProfileService } from './agent-profile-service'
import { AgentProfileStore } from './agent-profile-store'
import { AttachmentStore } from './attachment-store'
import { ConversationService } from './conversation-service'
import { ConversationStore } from './conversation-store'
import { fakeChatDaemon } from './fake-chat-agent'
import { ProjectRegistry } from './project-registry'
import { Rejection } from './rejection'
import { SquadCallService } from './squad-call-service'
import { SquadCallStore } from './squad-call-store'
import { SquadService } from './squad-service'
import { SquadStore } from './squad-store'
import { TaskService } from './task-service'
import { TaskStore } from './task-store'

const worktreeGate = vi.hoisted(() => ({ hold: null as (() => Promise<void>) | null, entered: false }))
vi.mock('./delegation-worktree', async (original) => {
  const worktree = await original<typeof import('./delegation-worktree')>()
  return {
    ...worktree,
    readWorktreeOutcome: async (dir: string, base: string) => {
      worktreeGate.entered = true
      if (worktreeGate.hold) await worktreeGate.hold()
      return worktree.readWorktreeOutcome(dir, base)
    }
  }
})

describe('a chat invoking a team', () => {
  let root: string
  let repo: string
  let db: string
  let tasks: TaskStore
  let conversationStore: ConversationStore
  let projects: ProjectRegistry
  let chats: ConversationService
  let taskService: TaskService
  let squads: SquadService
  let profiles: AgentProfileService
  let calls: SquadCallService
  let store: SquadCallStore
  let daemon: ReturnType<typeof fakeChatDaemon>
  let parentId: string
  let squad: Squad
  let exhausted: boolean
  const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()
  const commit = (cwd: string) => { git(cwd, 'add', '.'); git(cwd, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'test') }
  const waitFor = async (check: () => boolean) => expect.poll(check, { timeout: 5000 }).toBe(true)
  beforeEach(async () => {
    worktreeGate.hold = null
    worktreeGate.entered = false
    root = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'antumi-team-call-')))
    repo = path.join(root, 'app'); mkdirSync(repo)
    git(repo, 'init', '-q'); writeFileSync(path.join(repo, 'initial.txt'), 'initial'); commit(repo)
    git(repo, 'update-ref', 'refs/remotes/origin/main', 'HEAD')
    git(repo, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main')
    git(repo, 'switch', '-qc', 'current-feature')
    writeFileSync(path.join(repo, 'feature.txt'), 'current feature'); commit(repo)
    db = path.join(root, 'antumi.db')
    tasks = new TaskStore(db); projects = new ProjectRegistry(db); conversationStore = new ConversationStore(db)
    daemon = fakeChatDaemon(); daemon.reply = () => {}
    const attachments = new AttachmentStore(path.join(root, 'attachments'))
    chats = new ConversationService(conversationStore, daemon, path.join(root, 'sessions'), (event) => {
      if (event.type === 'changed') { taskService?.chatChanged(event.conversation); squads?.conversationChanged(event.conversation) }
      if (event.type === 'chatItems') squads?.observe(event.conversationId, event.items)
      calls?.tick()
    }, projects, attachments)
    taskService = new TaskService(tasks, projects, path.join(root, 'worktrees'), () => calls?.tick(), attachments, chats)
    squads = new SquadService(new SquadStore(db), taskService, chats, { squad: () => {}, run: () => calls?.tick() })
    profiles = new AgentProfileService(new AgentProfileStore(db), chats, { profile: () => {}, call: () => {} })
    store = new SquadCallStore(db); exhausted = false
    calls = new SquadCallService(store, taskService, squads, chats, profiles, {
      changed: () => {}, trust: async () => {}, disabled: () => [],
      quota: () => ({ state: exhausted ? 'exhausted' : 'ok', window: null, stale: false })
    })
    squads.setProfiles((id) => profiles.get(id))
    squads.registerRunPolicy({ snapshot: (id) => calls.snapshot(id), brief: (id) => calls.brief(id), beforeStart: (id) => calls.beforeStart(id), beforeFinish: (run) => calls.beforeFinish(run), memberAllowed: (member) => calls.memberAllowed(member) })
    taskService.setSquads(squads); taskService.setWorkspaceStarts((id) => calls.starts(id))
    chats.setSquadGuard((conversation) => squads.guardMember(conversation))
    chats.setCapacity({ maxConcurrentAgents: 20, agentConcurrency: { claude: 10 } }, () => { squads.tick(); calls.tick() })
    daemon.deliver = (event) => {
      if (event.event === 'data') chats.handleData(event)
      else if (event.event === 'exit') chats.handleExit(event.sessionId, event.exitCode)
      else chats.handleStderr(event.sessionId, event.data)
    }
    squad = squads.create({ name: 'Delivery', leaderId: '11111111-1111-4111-8111-111111111111', members: [
      { id: '11111111-1111-4111-8111-111111111111', name: 'Leader', agent: 'claude', capability: 'readOnly' },
      { id: '22222222-2222-4222-8222-222222222222', name: 'Developer', agent: 'claude', capability: 'develop' }
    ] })
    parentId = (await chats.create('claude', [repo], false, { permissionMode: 'auto' })).id
  })
  afterEach(async () => {
    await calls.close(); await squads.close(); await profiles.close()
    projects.close(); conversationStore.close(); tasks.close(); rmSync(root, { recursive: true, force: true })
  })
  const dispatch = () => calls.dispatch(parentId, squad.id, 'Implement feature and verify', 'feature-1')
  it('lists a legacy team with an unsupported read-only lead as unavailable and refuses to dispatch it', async () => {
    const legacyStore = new SquadStore(db)
    try {
      legacyStore.update(squad.id, { ...squad, members: squad.members.map((member) =>
        member.id === squad.leaderId ? { ...member, agent: 'gemini' } : member) })
    } finally { legacyStore.close() }
    const reason = expect.stringContaining('主持人「Leader」使用的 Gemini CLI 不支持只读模式')
    expect(calls.targets(parentId)).toEqual([expect.objectContaining({ reason, permissionMode: null })])
    await expect(dispatch()).rejects.toMatchObject({ reason: 'squad-call-forbidden', message: reason })
    expect(store.list()).toEqual([])
    expect(tasks.list()).toEqual([])
  })

  it('creates one linked task, freezes the roster and starts from the actual caller commit', async () => {
    const call = await dispatch()
    squads.update(squad.id, { ...squad, name: 'Edited' })
    expect((await dispatch()).id).toBe(call.id)
    await expect(calls.dispatch(parentId, squad.id, 'Different work', 'feature-1')).rejects.toMatchObject({ reason: 'invalid-params' })
    await waitFor(() => store.get(call.id).state === 'running')
    const task = taskService.get(call.taskId)
    const run = squads.runs(task.id)[0]!
    expect(tasks.list()).toHaveLength(1)
    expect(run.squad.name).toBe('Delivery')
    expect(run.permissionMode).toBe(call.permissionMode)
    expect(task.repos[0]?.start?.commit).toBe(git(repo, 'rev-parse', 'HEAD'))
    expect(readFileSync(path.join(task.repos[0]!.worktreePath!, 'feature.txt'), 'utf8')).toBe('current feature')
    expect(chats.get(run.leaderConversationId!).workspaceReadOnly).toBe(true)
    expect(task.repos[0]!.worktreePath).not.toBe(repo)
  })
  it('rolls back a duplicate task-and-call transaction', async () => {
    const call = await dispatch()
    expect(() => tasks.create('Duplicate', {}, store.link({ ...call, id: randomUUID(), taskId: randomUUID() }))).toThrow()
    expect(tasks.list()).toHaveLength(1)
    expect(store.list()).toHaveLength(1)
  })
  it('isolates multiple writable repositories while preserving read-only references', async () => {
    const other = path.join(root, 'other'); mkdirSync(other)
    git(other, 'init', '-q'); writeFileSync(path.join(other, 'other.txt'), 'other'); commit(other)
    const reference = path.join(root, 'reference'); mkdirSync(reference)
    const parent = await chats.create('claude', [repo, other], false, { permissionMode: 'ask', referencePaths: [reference] })
    const call = await calls.dispatch(parent.id, squad.id, 'Across repositories', 'multi')
    await waitFor(() => store.get(call.id).state === 'running')
    const repos = taskService.get(call.taskId).repos
    expect(repos).toHaveLength(3)
    expect(repos.filter((entry) => !entry.reference).every((entry) => entry.worktreePath && entry.worktreePath !== entry.path)).toBe(true)
    expect(repos.find((entry) => entry.path === reference)).toMatchObject({ reference: true, worktreePath: null, branch: null })
  })
  it('does not silently change a queued call to a newer source commit', async () => {
    chats.setCapacity({ maxConcurrentAgents: 1 }, () => calls.tick())
    const call = await dispatch()
    expect(store.get(call.id).state).toBe('queued')
    writeFileSync(path.join(repo, 'later.txt'), 'later'); commit(repo)
    chats.setCapacity({ maxConcurrentAgents: 20 }, () => calls.tick())
    await waitFor(() => store.get(call.id).state === 'failed')
    expect(store.get(call.id).error).toContain('提交已改变')
    expect(tasks.list()).toHaveLength(1)
    expect(taskService.get(call.taskId).repos[0]?.worktreePath).toBeNull()
  })
  it('starts a queued call with the linked member\'s latest model, keeping the dispatch sources', async () => {
    const profile = profiles.save({ name: 'Linked host', agent: 'claude', capability: 'readOnly', model: 'sonnet' })
    const linked = squads.create({ name: 'Linked', leaderId: '55555555-5555-4555-8555-555555555555', members: [
      { id: '55555555-5555-4555-8555-555555555555', name: 'Linked host', agent: 'claude', capability: 'readOnly', profileId: profile.id },
      { id: '66666666-6666-4666-8666-666666666666', name: 'Builder', agent: 'claude', capability: 'develop' }
    ] })
    chats.setCapacity({ maxConcurrentAgents: 1 }, () => calls.tick())
    const call = await calls.dispatch(parentId, linked.id, 'Implement feature', 'queued-model')
    expect(store.get(call.id).state).toBe('queued')
    profiles.save({ ...profile, model: 'haiku' }, profile.id)
    chats.setCapacity({ maxConcurrentAgents: 20 }, () => calls.tick())
    await waitFor(() => store.get(call.id).state === 'running')
    const run = squads.runs(call.taskId)[0]!
    expect(run.squad.members.find((member) => member.id === run.squad.leaderId)?.model).toBe('haiku')
    expect(chats.get(run.leaderConversationId!).chatOptions?.model).toBe('haiku')
    expect(store.get(call.id).sources).toEqual(call.sources)
    expect(store.get(call.id).permissionMode).toBe(call.permissionMode)
  })
  it('downgrades queued permissions when the parent becomes more restrictive', async () => {
    chats.setCapacity({ maxConcurrentAgents: 1 }, () => calls.tick())
    const call = await dispatch()
    await chats.setOption(parentId, 'permissionMode', 'ask')
    chats.setCapacity({ maxConcurrentAgents: 20 }, () => calls.tick())
    await waitFor(() => store.get(call.id).state === 'running')
    expect(squads.runs(call.taskId)[0]?.permissionMode).toBe('ask')
    expect(store.get(call.id).permissionMode).toBe('ask')
  })
  it.each(['ask', 'acceptEdits', 'bypass'])('passes the parent %s mode to developers while keeping the leader read-only', async (permissionMode) => {
    const parent = await chats.create('claude', [repo], true, { permissionMode })
    const call = await calls.dispatch(parent.id, squad.id, 'Implement feature', 'inherit')
    await waitFor(() => store.get(call.id).state === 'running')
    const run = squads.runs(call.taskId)[0]!
    const leader = chats.get(run.leaderConversationId!)
    expect(leader.workspaceReadOnly).toBe(true)
    expect(chats.allowsBypass(leader.id)).toBe(false)
    await squads.dispatch(leader.id, squad.members[1]!.id, 'Implement the feature', 'develop')
    daemon.emit(leader.sessionId!, { type: 'result', subtype: 'success', is_error: false, result: 'delegated', terminal_reason: 'completed', duration_ms: 5 })
    await waitFor(() => squads.runs(call.taskId)[0]?.works[0]?.state === 'running')
    const work = squads.runs(call.taskId)[0]!.works[0]!
    const developer = chats.get(work.conversationId!)
    expect(developer.workspaceReadOnly).toBe(false)
    expect(developer.chatOptions?.permissionMode).toBe(permissionMode)
    expect(chats.allowsBypass(developer.id)).toBe(permissionMode === 'bypass')
    if (permissionMode === 'bypass') expect(daemon.spawns.at(-1)?.args).toEqual(expect.arrayContaining(['--allow-dangerously-skip-permissions', '--permission-mode', 'bypassPermissions']))
  })
  it('takes a running team along when the calling conversation switches mode, until the run is switched itself', async () => {
    const call = await dispatch()
    await waitFor(() => store.get(call.id).state === 'running')
    const leader = chats.get(squads.runs(call.taskId)[0]!.leaderConversationId!)
    await squads.dispatch(leader.id, squad.members[1]!.id, 'Implement the feature', 'develop')
    daemon.emit(leader.sessionId!, { type: 'result', subtype: 'success', is_error: false, result: 'delegated', terminal_reason: 'completed', duration_ms: 5 })
    await waitFor(() => squads.runs(call.taskId)[0]?.works[0]?.state === 'running')
    const developer = squads.runs(call.taskId)[0]!.works[0]!.conversationId!
    expect(chats.get(developer).chatOptions?.permissionMode).toBe('acceptEdits')

    await chats.setOption(parentId, 'permissionMode', 'ask')
    await waitFor(() => chats.get(developer).chatOptions?.permissionMode === 'ask')
    expect(store.get(call.id).permissionMode).toBe('ask')
    expect(squads.runs(call.taskId)[0]?.permissionMode).toBe('ask')
    expect(chats.get(leader.id).workspaceReadOnly).toBe(true)

    await squads.setPermissionMode(squads.runs(call.taskId)[0]!.id, 'acceptEdits')
    calls.tick()
    await calls.reconcile()
    expect(squads.runs(call.taskId)[0]?.permissionMode).toBe('acceptEdits')
  })
  it('inherits a newly selected bypass mode when a queued team starts', async () => {
    const parent = await chats.create('claude', [repo], true, { permissionMode: 'ask' })
    chats.setCapacity({ maxConcurrentAgents: 1 }, () => calls.tick())
    const call = await calls.dispatch(parent.id, squad.id, 'Implement feature', 'queued-bypass')
    expect(store.get(call.id).state).toBe('queued')
    await chats.setOption(parent.id, 'permissionMode', 'bypass')
    chats.setCapacity({ maxConcurrentAgents: 20 }, () => calls.tick())
    await waitFor(() => store.get(call.id).state === 'running')
    expect(store.get(call.id)).toMatchObject({ permissionMode: 'bypass', allowBypass: true })
    expect(squads.runs(call.taskId)[0]).toMatchObject({ permissionMode: 'bypass', allowBypass: true })
  })
  it('offers and dispatches a team in the caller\'s bypass mode', async () => {
    const parent = await chats.create('claude', [repo], true, { permissionMode: 'bypass' })
    expect(calls.targets(parent.id)[0]).toMatchObject({ reason: null, permissionMode: 'bypass' })
    const call = await calls.dispatch(parent.id, squad.id, 'Implement feature', 'target-bypass')
    expect(call).toMatchObject({ permissionMode: 'bypass', allowBypass: true })
    await waitFor(() => store.get(call.id).state === 'running')
    expect(squads.runs(call.taskId)[0]).toMatchObject({ permissionMode: 'bypass', allowBypass: true })
  })
  it('inherits the caller\'s mode for a team whose developers run on dsh, without widening', async () => {
    const dshSquad = squads.create({ name: 'Harness', leaderId: '33333333-3333-4333-8333-333333333333', members: [
      { id: '33333333-3333-4333-8333-333333333333', name: 'Host', agent: 'claude', capability: 'readOnly' },
      { id: '44444444-4444-4444-8444-444444444444', name: 'Builder', agent: 'dsh', capability: 'develop' }
    ] })
    const bypassed = await chats.create('claude', [repo], true, { permissionMode: 'bypass' })
    expect(calls.targets(bypassed.id).find((entry) => entry.squad.id === dshSquad.id)).toMatchObject({ reason: null, permissionMode: 'bypass' })
    const editing = await chats.create('claude', [repo], false, { permissionMode: 'acceptEdits' })
    expect(calls.targets(editing.id).find((entry) => entry.squad.id === dshSquad.id)).toMatchObject({ reason: null, permissionMode: 'acceptEdits' })
    // Bypass the caller never allowed falls to acceptEdits, never to bypass.
    const untrusted = await chats.create('claude', [repo], true, { permissionMode: 'bypass' })
    conversationStore.setChatOptions(untrusted.id, { allowBypass: false })
    expect(calls.targets(untrusted.id).find((entry) => entry.squad.id === dshSquad.id)).toMatchObject({ reason: null, permissionMode: 'acceptEdits' })
  })
  it('does not keep bypass permission after the parent allowance is revoked', async () => {
    const parent = await chats.create('claude', [repo], true, { permissionMode: 'bypass' })
    chats.setCapacity({ maxConcurrentAgents: 1 }, () => calls.tick())
    const call = await calls.dispatch(parent.id, squad.id, 'Implement feature', 'revoke-bypass')
    conversationStore.setChatOptions(parent.id, { allowBypass: false })
    chats.setCapacity({ maxConcurrentAgents: 20 }, () => calls.tick())
    await waitFor(() => store.get(call.id).state === 'running')
    expect(store.get(call.id)).toMatchObject({ permissionMode: 'acceptEdits', allowBypass: false })
    expect(squads.runs(call.taskId)[0]).toMatchObject({ permissionMode: 'acceptEdits', allowBypass: false })
  })
  it('keeps review work read-only when the parent allows everything', async () => {
    const parent = await chats.create('claude', [repo], true, { permissionMode: 'bypass' })
    const call = await calls.dispatch(parent.id, squad.id, 'Review feature', 'review-bypass')
    await waitFor(() => store.get(call.id).state === 'running')
    const run = squads.runs(call.taskId)[0]!
    const leader = chats.get(run.leaderConversationId!)
    await squads.dispatch(leader.id, squad.members[1]!.id, 'Review only', 'readOnly')
    daemon.emit(leader.sessionId!, { type: 'result', subtype: 'success', is_error: false, result: 'delegated', terminal_reason: 'completed', duration_ms: 5 })
    await waitFor(() => squads.runs(call.taskId)[0]?.works[0]?.state === 'running')
    const reviewer = chats.get(squads.runs(call.taskId)[0]!.works[0]!.conversationId!)
    expect(reviewer.workspaceReadOnly).toBe(true)
    expect(reviewer.chatOptions?.permissionMode).toBe('ask')
    expect(daemon.spawns.at(-1)?.args).not.toContain('--allow-dangerously-skip-permissions')
  })
  it('rejects untracked edits without leaving a task or a call', async () => {
    writeFileSync(path.join(repo, 'draft.txt'), 'uncommitted')
    await expect(dispatch()).rejects.toMatchObject({ reason: 'delegation-dirty' })
    expect(tasks.list()).toHaveLength(0); expect(store.list()).toHaveLength(0)
  })
  it('does not expand planning permissions or permit delegation from a channel', async () => {
    await chats.setOption(parentId, 'permissionMode', 'plan')
    expect(calls.targets(parentId)[0]).toMatchObject({ permissionMode: null, reason: expect.stringContaining('只读') })
    await expect(dispatch()).rejects.toMatchObject({ reason: 'squad-call-forbidden' })
    conversationStore.setChannel(parentId, { channelId: squad.id, platform: 'slack', asker: 'u', place: 'p' })
    expect(calls.targets(parentId)).toEqual([])
    await expect(dispatch()).rejects.toMatchObject({ reason: 'squad-call-forbidden' })
  })
  it('requires an explicit team allow-list on a configured agent', async () => {
    const profile = profiles.save({ name: 'Role', agent: 'claude', capability: 'develop', audience: 'both' })
    const parent = await chats.create('claude', [repo], false, { profile, permissionMode: 'ask' })
    expect(calls.targets(parent.id)).toEqual([])
    const allowed = profiles.save({ ...profile, callableSquads: [squad.id] }, profile.id)
    const another = await chats.create('claude', [repo], false, { profile: allowed, permissionMode: 'ask' })
    expect(calls.targets(another.id).map((entry) => entry.squad.id)).toEqual([squad.id])
  })
  it.each(['auto', 'plan', 'bypass'] as const)('previews the same teams and restrictions for a %s draft', async (permissionMode) => {
    const parent = await chats.create('claude', [repo], true, { permissionMode })
    const before = chats.listAll().length
    expect(calls.draftTargets({ permissionMode, allowBypass: true })).toEqual(calls.targets(parent.id))
    expect(chats.listAll()).toHaveLength(before)
    expect(tasks.list()).toHaveLength(0)
    exhausted = true
    expect(calls.draftTargets({ permissionMode, allowBypass: true })[0]?.reason).toBe('主持人的额度已用完')
  })
  it('applies a draft profile team allow-list and read-only restriction', async () => {
    const profile = profiles.save({ name: 'Planner', agent: 'claude', capability: 'readOnly', callableSquads: [squad.id] })
    const parent = await chats.create('claude', [repo], false, { profile, permissionMode: 'ask' })
    expect(calls.draftTargets({ profileId: profile.id, permissionMode: 'ask' })).toEqual(calls.targets(parent.id))
    expect(calls.draftTargets({ profileId: profile.id })[0]).toMatchObject({ permissionMode: null, reason: expect.stringContaining('只读') })
    profiles.save({ ...profile, callableSquads: [] }, profile.id)
    expect(calls.draftTargets({ profileId: profile.id })).toEqual([])
  })
  it('rejects exhausted leaders before creating a task', async () => {
    exhausted = true
    await expect(dispatch()).rejects.toMatchObject({ reason: 'squad-call-forbidden' })
    expect(tasks.list()).toHaveLength(0)
  })
  it('requires committed work before review and exposes real branches in the result', async () => {
    const call = await dispatch()
    await waitFor(() => store.get(call.id).state === 'running')
    const task = taskService.get(call.taskId)
    const run = squads.runs(task.id)[0]!
    const workspace = task.repos[0]!.worktreePath!
    writeFileSync(path.join(workspace, 'result.txt'), 'implemented')
    await expect(calls.beforeFinish(run)).rejects.toMatchObject({ reason: 'squad-work-uncommitted' })
    commit(workspace)
    await squads.finish(run.leaderConversationId!, 'Implemented and tested')
    const session = chats.get(run.leaderConversationId!).sessionId!
    daemon.emit(session, { type: 'result', subtype: 'success', is_error: false, result: 'done', terminal_reason: 'completed', duration_ms: 5 })
    await waitFor(() => store.get(call.id).state === 'review')
    expect(store.get(call.id)).toMatchObject({ version: 1, deliveredVersion: 0, outcomes: [{ source: repo, outcome: { commits: 1, changes: 0 } }] })
    expect(taskService.get(task.id).status).toBe('review')
    expect(calls.deliverySource().pending(parentId)).toHaveLength(1)
    calls.list(parentId, true)
    expect(calls.deliverySource().pending(parentId)).toHaveLength(0)
    expect(git(repo, 'rev-parse', 'HEAD')).toBe(call.sources[0]!.base)
    git(repo, 'merge', '--ff-only', store.get(call.id).outcomes[0]!.outcome.head!)
    expect(readFileSync(path.join(repo, 'result.txt'), 'utf8')).toBe('implemented')
    expect(taskService.get(task.id).status).toBe('review')
  })
  it('keeps the team task alive when the source conversation is archived or deleted', async () => {
    const call = await dispatch()
    await waitFor(() => store.get(call.id).state === 'running')
    await chats.setArchived(parentId, true)
    expect(taskService.get(call.taskId).status).toBe('running')
    await chats.delete(parentId)
    expect(taskService.get(call.taskId).status).toBe('running')
    expect(squads.runs(call.taskId)[0]?.state).toBe('running')
  })
  it('names the conversation that called a team, so what its saved agents note down is held as that conversation\'s would be', async () => {
    const reviewer = profiles.save({ name: 'Reviewer', agent: 'claude', capability: 'readOnly' })
    const led = squads.create({ name: 'Led', leaderId: '33333333-3333-4333-8333-333333333333', members: [
      { id: '33333333-3333-4333-8333-333333333333', name: 'Lead reviewer', agent: 'claude', capability: 'readOnly', profileId: reviewer.id },
      { id: '44444444-4444-4444-8444-444444444444', name: 'Builder', agent: 'claude', capability: 'develop' }
    ] })
    const memoryStore = new AgentMemoryStore(db)
    const memories = new AgentMemoryService(memoryStore, { chats, profiles, taskFromOutside: () => false, squadRun: (id) => squads.runOf(id), teamCaller: (taskId) => calls.callerOf(taskId), changed: () => {} })
    try {
      const call = await calls.dispatch(parentId, led.id, 'Review the feature', 'review-1')
      await waitFor(() => store.get(call.id).state === 'running')
      const leader = squads.runs(call.taskId)[0]!.leaderConversationId!
      expect(calls.callerOf(call.taskId)).toBe(parentId)
      expect(calls.callerOf(randomUUID())).toBeNull()
      expect(await memories.of(leader)).toMatchObject({ profileId: reviewer.id })
      const status = async (text: string) => (await memories.remember(leader, { text })).memory.status
      expect(await status('调用者有人看着')).toBe('active')
      // A scheduled run called it: nobody watches the team either.
      chats.markUnattended(parentId, 'acceptEdits', 'acceptEdits')
      expect(await status('调用者无人值守')).toBe('pending')
      chats.attend(parentId)
      expect(await status('调用者又有人看着')).toBe('active')
      // The caller read a page, and wrote the team's instructions from it.
      memories.readOutside(parentId)
      expect(await status('调用者读过网页')).toBe('pending')
      // The caller deleted, the team works on, with nothing left to say what it was told.
      memories.forgetConversation(parentId)
      expect(await status('标记去掉后')).toBe('active')
      await chats.delete(parentId)
      expect(calls.callerOf(call.taskId)).toBe(parentId)
      expect(await status('调用者已删除')).toBe('pending')
    } finally { memoryStore.close() }
  })
  it('cancels the task while retaining its worktree and branch', async () => {
    const call = await dispatch()
    await waitFor(() => store.get(call.id).state === 'running')
    const workspace = taskService.get(call.taskId).repos[0]!.worktreePath!
    await calls.cancel(parentId, call.id)
    expect(taskService.get(call.taskId).status).toBe('abandoned')
    expect(readFileSync(path.join(workspace, 'feature.txt'), 'utf8')).toBe('current feature')
    expect(store.get(call.id).state).toBe('cancelled')
  })
  it('cancels a call that is still starting and stops its launch before anything runs', async () => {
    let entered!: () => void
    const atBeforeStart = new Promise<void>((resolve) => { entered = resolve })
    let release!: () => void
    const gate = new Promise<void>((resolve) => { release = resolve })
    const beforeStart = vi.spyOn(calls, 'beforeStart').mockImplementationOnce(async () => { entered(); await gate })
    const patch = vi.spyOn(store, 'patch')
    const spawns = daemon.spawns.length
    const call = await dispatch()
    await atBeforeStart
    expect(store.get(call.id).state).toBe('starting')
    expect(squads.preparing(call.taskId)).toBe(true)

    const cancelled = await calls.cancel(parentId, call.id)

    expect(cancelled).toMatchObject({ state: 'cancelled', error: '团队任务已取消' })
    expect(store.get(call.id).state).toBe('cancelled')
    expect(taskService.get(call.taskId).status).toBe('pending')
    release()
    await waitFor(() => taskService.get(call.taskId).status === 'abandoned')
    await expect.poll(() => squads.preparing(call.taskId)).toBe(false)
    expect(beforeStart).toHaveBeenCalledTimes(1)
    expect(daemon.spawns).toHaveLength(spawns)
    expect(squads.runs(call.taskId)).toEqual([])
    expect(store.get(call.id)).toMatchObject({ state: 'cancelled', error: '团队任务已取消', version: 1, result: null })
    const states = patch.mock.calls.map(([, fields]) => fields.state).filter(Boolean)
    expect(states).toEqual(['starting', 'cancelled'])
  })
  it('returns a call refused for capacity after its pre-check to the queue and starts it on the next tick', async () => {
    chats.setCapacity({ maxConcurrentAgents: 20, agentConcurrency: { claude: 1 } }, () => calls.tick())
    const patch = vi.spyOn(store, 'patch')
    const call = await dispatch()
    expect(store.get(call.id).state).toBe('queued')
    const start = vi.spyOn(squads, 'start').mockRejectedValueOnce(new Rejection('agent-capacity'))
    daemon.exit(chats.get(parentId).sessionId!, 0)
    await waitFor(() => store.get(call.id).state === 'running')
    expect(start).toHaveBeenCalledTimes(2)
    expect(store.get(call.id)).toMatchObject({ state: 'running', error: null, version: 1 })
    const states = patch.mock.calls.map(([, fields]) => fields.state).filter(Boolean)
    expect(states).toEqual(['starting', 'queued', 'starting', 'running'])
  })
  it('starts queued calls oldest first when a single capacity slot frees up', async () => {
    chats.setCapacity({ maxConcurrentAgents: 20, agentConcurrency: { claude: 1 } }, () => calls.tick())
    const patch = vi.spyOn(store, 'patch')
    const first = await calls.dispatch(parentId, squad.id, 'First feature', 'first')
    const second = await calls.dispatch(parentId, squad.id, 'Second feature', 'second')
    expect(store.get(first.id).state).toBe('queued')
    expect(store.get(second.id).state).toBe('queued')
    // The chat lists calls newest first; they still start in the order they were dispatched.
    expect(store.list().map((call) => call.id)).toEqual([second.id, first.id])

    daemon.exit(chats.get(parentId).sessionId!, 0)

    await waitFor(() => store.get(first.id).state === 'running')
    expect(store.get(second.id).state).toBe('queued')
    expect(store.list().filter((call) => call.state === 'failed')).toEqual([])
    const task = taskService.get(first.taskId)
    const run = squads.runs(task.id)[0]!
    writeFileSync(path.join(task.repos[0]!.worktreePath!, 'result.txt'), 'implemented')
    commit(task.repos[0]!.worktreePath!)
    await squads.finish(run.leaderConversationId!, 'Implemented and tested')
    daemon.emit(chats.get(run.leaderConversationId!).sessionId!, { type: 'result', subtype: 'success', is_error: false, result: 'done', terminal_reason: 'completed', duration_ms: 5 })

    await waitFor(() => store.get(first.id).state === 'review')
    await waitFor(() => store.get(second.id).state === 'running')
    expect(store.get(first.id).state).toBe('review')
    expect(store.get(second.id).state).toBe('running')
    expect(store.list().filter((call) => call.state === 'failed')).toEqual([])
    expect(patch.mock.calls.map(([, fields]) => fields.state)).not.toContain('failed')
    // The first call started and finished before the second was allowed to start.
    expect(patch.mock.calls.filter(([, fields]) => fields.state === 'starting').map(([callId]) => callId)).toEqual([first.id, second.id])
    const firstReview = patch.mock.calls.findIndex(([callId, fields]) => callId === first.id && fields.state === 'review')
    const secondStart = patch.mock.calls.findIndex(([callId, fields]) => callId === second.id && fields.state === 'starting')
    expect(firstReview).toBeGreaterThanOrEqual(0)
    expect(secondStart).toBeGreaterThan(firstReview)
  })
  it('keeps a call cancelled while its review result was still being read', async () => {
    const patch = vi.spyOn(store, 'patch')
    const call = await dispatch()
    await waitFor(() => store.get(call.id).state === 'running')
    const task = taskService.get(call.taskId)
    const run = squads.runs(task.id)[0]!
    writeFileSync(path.join(task.repos[0]!.worktreePath!, 'result.txt'), 'implemented')
    commit(task.repos[0]!.worktreePath!)
    await squads.finish(run.leaderConversationId!, 'Implemented and tested')
    let release!: () => void
    const held = new Promise<void>((resolve) => { release = resolve })
    worktreeGate.hold = async () => { await held }
    worktreeGate.entered = false
    daemon.emit(chats.get(run.leaderConversationId!).sessionId!, { type: 'result', subtype: 'success', is_error: false, result: 'done', terminal_reason: 'completed', duration_ms: 5 })
    await waitFor(() => worktreeGate.entered)
    expect(taskService.get(task.id).status).toBe('review')
    expect(store.get(call.id).state).not.toBe('review')

    await calls.cancel(parentId, call.id)
    release()

    await expect.poll(() => store.get(call.id).state).toBe('cancelled')
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(taskService.get(task.id).status).toBe('abandoned')
    expect(store.get(call.id)).toMatchObject({ state: 'cancelled', version: 1, error: '团队任务已取消', result: null, outcomes: [] })
    const states = patch.mock.calls.map(([, fields]) => fields.state).filter(Boolean)
    expect(states).not.toContain('review')
    expect(states).not.toContain('failed')
    const pending = calls.deliverySource().pending(parentId)
    expect(pending.map((entry) => entry.body.state)).toEqual(['cancelled'])
    expect(pending[0]?.version).toBe(1)
  })
})
