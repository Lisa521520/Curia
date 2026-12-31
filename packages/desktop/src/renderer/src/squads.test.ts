// Modified for Curia; see MODIFICATIONS.md.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AgentProfile, ModelProvider, Squad, SquadRun, Task, createRpcClient, type Conversation, type RpcConnection } from '@antumi/protocol'
import { actionableItems, attentionCount, noticesBetween } from './attention'
import { openAttentionItem, openConversationTarget, selectSquad, useCore } from './core-store'
import { defaultAddedMember, defaultSquadMembers, nextSquadMemberName, rememberSquadMode, resolveSquadMembers, saveSquad, squadProfileIssues, squadProfileIssueText, squadReadOnlyIssueText, squadRosterIssueText, squadUpdateParams } from './squads'
import { adoptSquadFields, clearSquadDraft, finishSquadSave, readSquadDraft, recordSquadDraft, sameSquadEditFields, squadDraftSync, squadEditFields, type SquadEditDraft, type SquadEditFields } from './squad-drafts'
import { getLocale, setLocale } from './i18n'
import { SquadLaunchDialog, launchSquadTask } from './components/SquadLaunchDialog'
import { usePreferences } from './preferences'
import { SquadsEntry, SquadsView } from './components/Squads'
import { SquadWorkPanel } from './components/SquadWorkPanel'

vi.mock('./core-store', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./core-store')>()
  return { ...actual, useSquadsSupported: () => actual.useCore.getState().rpc?.features.includes('squads') ?? false, useCore: Object.assign((selector: (state: import('./core-store').CoreState) => unknown) => selector(actual.useCore.getState()), actual.useCore) }
})

vi.mock('./components/ChatMarkdown', () => ({ ChatMarkdown: ({ text }: { text: string }) => createElement('p', null, text) }))

const id = (n: number) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`
const squad = Squad.parse({ id: id(5), name: 'Delivery', leaderId: id(1), archivedAt: null, createdAt: 0, updatedAt: 0, members: [
  { id: id(1), name: 'Lead', agent: 'claude', capability: 'readOnly' }, { id: id(2), name: 'Build', agent: 'codex', capability: 'develop', role: 'implement and test' }
] })
const run = SquadRun.parse({ id: id(6), taskId: 'task', squad, leaderConversationId: id(7), state: 'running', permissionMode: 'ask', allowBypass: false, summary: null, createdAt: 0, updatedAt: 0, works: [
  { id: id(8), memberId: id(2), conversationId: id(9), instruction: 'Implement export', capability: 'develop', state: 'awaiting', result: null, error: null, delivered: false, createdAt: 0, updatedAt: 0 }
] })
const task = Task.parse({ id: 'task', title: 'Export', details: '', status: 'running', agent: 'claude', squadId: squad.id, repos: [], dependsOn: [], conversationId: id(7), awaitingInput: true, createdAt: 0, updatedAt: 0 })
const conversation: Conversation = { id: id(9), title: 'Build', titleLocked: true, agent: 'codex', workspacePath: '/wt', projectPaths: ['/wt'], managedWorkspace: false, sessionId: 'worker', createdAt: 0, updatedAt: 0, squadRunId: run.id, chat: { turn: 'awaiting', request: { kind: 'approval', requestId: 'approve', title: 'Run tests', tool: 'shell', open: 1, decisions: ['allow', 'deny'] } } }

const labels = { leader: 'Lead', leaderRole: 'Coordinate', developer: 'Build', developerRole: 'Implement', reviewer: 'Review', reviewerRole: 'Verify' }
const members = (installed: Parameters<typeof defaultSquadMembers>[0]) => {
  let next = 0
  return defaultSquadMembers(installed, () => null, labels, () => id(++next))
}
const linkedRole = AgentProfile.parse({ id: id(10), name: 'Linked role', agent: 'gemini', model: 'flash', effort: 'high', modelProvider: 'gateway', capability: 'develop',
  archivedAt: null, createdAt: 0, updatedAt: 0 })

beforeEach(() => useCore.setState(useCore.getInitialState(), true))
describe('squad member settings', () => {
  it('prefills the lead and reviewer with read-only engines and preserves the first installed developer', () => {
    expect(members(['gemini', 'codex', 'codebuddy', 'antigravity']).map(({ agent, capability }) => [agent, capability])).toEqual([
      ['codex', 'readOnly'], ['gemini', 'develop'], ['antigravity', 'readOnly']
    ])
    expect(members(['kimi']).map(({ agent }) => agent)).toEqual(['claude', 'kimi', 'claude'])
    expect(members([]).map(({ agent }) => agent)).toEqual(['claude', 'claude', 'claude'])
    const remembered = defaultSquadMembers(['gemini', 'codex'], (agent) => agent === 'codex' ? 'gateway' : null, labels)
    expect(remembered.map(({ agent, modelProvider }) => [agent, modelProvider])).toEqual([['codex', 'gateway'], ['gemini', null], ['codex', 'gateway']])
  })

  it('adds a read-only member when supported and a developer otherwise', () => {
    const add = (installed: Parameters<typeof defaultAddedMember>[0]) => defaultAddedMember(installed, () => null, 'Extra', () => id(6))
    expect(add(['codebuddy', 'antigravity'])).toMatchObject({ id: id(6), name: 'Extra', agent: 'antigravity', capability: 'readOnly' })
    expect(add(['gemini', 'kimi'])).toMatchObject({ agent: 'gemini', capability: 'develop' })
    expect(add([])).toMatchObject({ agent: 'claude', capability: 'develop' })
  })

  it('overlays all linked profile fields and preserves member identity and independent slots', () => {
    const linked = members(['claude']).map((member) => ({ ...member, profileId: member.capability === 'readOnly' ? linkedRole.id : id(11) }))
    const resolved = resolveSquadMembers(linked, { [linkedRole.id]: linkedRole })
    expect(resolved[0]).toMatchObject({ name: linkedRole.name, role: linkedRole.description, id: linked[0]!.id, agent: linkedRole.agent, model: 'flash', effort: 'high', modelProvider: 'gateway', capability: 'develop' })
    expect(resolved[1]).toBe(linked[1])
    expect(resolved[2]).toMatchObject({ name: linkedRole.name, role: linkedRole.description, id: linked[2]!.id, agent: linkedRole.agent, model: 'flash', effort: 'high', capability: 'develop' })
  })

  it('keeps generated slot names unique after members are removed or renamed', () => {
    const previous = getLocale()
    try {
      setLocale('zh-CN')
      expect(nextSquadMemberName([{ name: '队长' }, { name: '开发' }, { name: '成员 4' }])).toBe('成员 5')
      setLocale('en')
      expect(nextSquadMemberName([{ name: 'Lead' }, { name: ' mEmBeR 3 ' }])).toBe('Member 4')
    } finally { setLocale(previous) }
  })

  it('checks linked slot availability without treating a permission downgrade as a binding mismatch', () => {
    const member = { ...squad.members[1]!, profileId: linkedRole.id }
    const roster = { members: [member] }
    expect(squadProfileIssues(roster, {})).toEqual([{ memberId: member.id, memberName: member.name, reason: 'missing' }])
    const check = (profile: AgentProfile) => squadProfileIssues(roster, { [profile.id]: profile }).map((issue) => issue.reason)
    expect(check({ ...linkedRole, archivedAt: 1 })).toEqual(['archived'])
    expect(check({ ...linkedRole, audience: 'channels' })).toEqual(['channels'])
    expect(check({ ...linkedRole, capability: 'readOnly' })).toEqual([])
    expect(check({ ...linkedRole, audience: 'both' })).toEqual([])
    expect(squadProfileIssues({ members: [{ ...member, capability: 'readOnly' }] }, { [linkedRole.id]: { ...linkedRole, capability: 'readOnly' } })).toEqual([])
    expect(squadProfileIssues({ members: [{ ...member, profileId: null }] }, {})).toEqual([])
  })

  it('detects new effective duplicate names and a roster with no developer without changing the source snapshot', () => {
    const source = members(['codex']).map((member) => member.capability === 'develop' ? { ...member, profileId: linkedRole.id } : member)
    const roster = { members: source, leaderId: source[0]!.id }
    const downgraded = { ...linkedRole, name: 'Lead', capability: 'readOnly' as const }
    const resolved = resolveSquadMembers(source, { [linkedRole.id]: downgraded })
    expect(resolved[1]).toMatchObject({ name: 'Lead', capability: 'readOnly' })
    expect(squadRosterIssueText({ ...roster, members: resolved })).toBeTruthy()
    const duplicate = resolveSquadMembers(source, { [linkedRole.id]: { ...downgraded, capability: 'develop' } })
    expect(squadRosterIssueText({ ...roster, members: duplicate })).toBeTruthy()
    expect(source[1]).toMatchObject({ name: 'Build', capability: 'develop', agent: 'codex' })
  })

  it('formats leader and member guidance in Chinese and English', () => {
    const previous = getLocale()
    try {
      const issue = { memberId: id(1), memberName: 'Lead', agent: 'gemini', leader: true } as const
      setLocale('zh-CN')
      expect(squadReadOnlyIssueText(issue)).toBe('主持人「Lead」的 Gemini CLI 不支持只读，请更换智能体。')
      expect(squadReadOnlyIssueText({ ...issue, leader: false, memberName: 'Review' })).toBe('「Review」的 Gemini CLI 不支持只读，请更换智能体或改为开发测试。')
      setLocale('en')
      expect(squadReadOnlyIssueText(issue)).toContain('Lead, the team lead, uses Gemini CLI')
      expect(squadReadOnlyIssueText({ ...issue, leader: false, memberName: 'Review' })).toContain('Read-only member Review uses Gemini CLI')
    } finally { setLocale(previous) }
  })
})

describe('squad read-only warnings', () => {
  const pending = Task.parse({ ...task, status: 'pending', conversationId: null, repos: [{ path: '/project', branch: null, worktreePath: null }] })
  const renderLaunch = () => renderToStaticMarkup(createElement(SquadLaunchDialog, { task: pending, onSingle: () => {} }))
  const renderOverview = () => renderToStaticMarkup(createElement(SquadsView))
  const submit = (html: string) => html.match(/<button type="submit"[^>]*>/)?.[0]

  beforeEach(() => {
    const rpc: RpcConnection = { ...createRpcClient(() => {}), features: ['squads', 'squad-leader-planning'], close() {}, closed: new Promise(() => {}) }
    useCore.setState({ rpc, tasks: { [pending.id]: pending }, selectedSquadId: squad.id })
  })

  it.each([[id(1), '主持人「Lead」的 Gemini CLI 不支持只读，请更换智能体。'], [id(3), '「Review」的 Gemini CLI 不支持只读，请更换智能体或改为开发测试。']] as const)('blocks a legacy read-only assignment in the launch dialog and team overview', (memberId, message) => {
    const saved = { ...squad, members: members(['claude']).map((member) => member.id === memberId ? { ...member, agent: linkedRole.agent } : member) }
    useCore.setState({ squads: { [squad.id]: saved }, error: 'Earlier error' })
    const launch = renderLaunch()
    const overview = renderOverview()
    expect(launch).toContain(message)
    expect(launch).toContain('>去修改团队</button>')
    expect(launch).not.toContain('Earlier error')
    expect(submit(launch)).toContain('disabled')
    expect(overview).toContain(message)
    expect(overview).toContain('data-kind="error">不支持只读</span>')
  })

  it('validates the updated capability and engine of a linked member, not the old seat capability', () => {
    const saved = { ...squad, members: members(['claude']).map((member) => member.id === id(3) ? { ...member, profileId: linkedRole.id } : member) }
    useCore.setState({ squads: { [squad.id]: saved }, agentProfiles: { [linkedRole.id]: linkedRole } })
    const launch = renderLaunch()
    expect(launch).not.toContain('不支持只读')
    expect(submit(launch)).not.toContain('disabled')
    useCore.setState({ agentProfiles: { [linkedRole.id]: { ...linkedRole, capability: 'readOnly' } } })
    const downgraded = renderLaunch()
    expect(downgraded).toContain('「Linked role」的 Gemini CLI 不支持只读，请更换智能体或改为开发测试。')
    expect(submit(downgraded)).toContain('disabled')
  })

  it('allows Antigravity as squad lead, disabling plan-first on managed-acp and keeping both options on agy-cli', () => {
    const saved = { ...squad, members: members(['antigravity', 'claude']) }
    useCore.setState({
      squads: { [squad.id]: saved },
      environment: { checkedAt: 0, searchPath: [], checks: [{ tool: 'antigravity', status: 'ok', version: '1.4.1', path: '/bin/agy_acp_server', signedIn: true, runtime: { active: 'managed-acp', available: ['managed-acp'] } }] }
    })
    const managedLaunch = renderLaunch()
    expect(managedLaunch).not.toContain('不支持只读')
    expect(managedLaunch).toContain('当前后端不支持规划。')
    expect(managedLaunch).toContain('开始团队开发</button>')
    expect(submit(managedLaunch)).toBe('<button type="submit" class="button primary">')
    expect(renderOverview()).not.toContain('data-kind="error"')

    useCore.setState({
      environment: { checkedAt: 0, searchPath: [], checks: [{ tool: 'antigravity', status: 'ok', version: '1.5.17', path: '/bin/agy', signedIn: true, runtime: { active: 'agy-cli', available: ['agy-cli', 'managed-acp'] } }] }
    })
    const agyLaunch = renderLaunch()
    expect(agyLaunch).not.toContain('当前后端不支持规划。')
    expect(agyLaunch).toContain('开始规划</button>')
    expect(submit(agyLaunch)).toBe('<button type="submit" class="button primary">')
  })

  it('allows launch with Gemini assigned development and testing', () => {
    const saved = { ...squad, members: members(['gemini', 'claude']) }
    useCore.setState({ squads: { [squad.id]: saved } })
    const launch = renderLaunch()
    expect(launch).not.toContain('不支持只读')
    expect(launch).not.toContain('去修改团队')
    expect(submit(launch)).toBe('<button type="submit" class="button primary">')
    expect(renderOverview()).not.toContain('data-kind="error"')
  })
})

describe('development squad user paths', () => {
  it('waits for successful creation before opening the saved squad', async () => {
    const sent: Array<{ id: number; method: string; params: unknown }> = []
    const client = createRpcClient((frame) => sent.push(JSON.parse(frame)))
    const rpc: RpcConnection = { ...client, features: ['squads'], close: () => {}, closed: new Promise(() => {}) }
    useCore.setState({ rpc, settingsOpen: true, section: 'tasks' })
    const saving = saveSquad(squad)
    expect(useCore.getState().section).toBe('tasks')
    expect(sent[0]?.method).toBe('squads.create')
    rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[0]?.id, result: squad }))
    await saving
    expect(useCore.getState()).toMatchObject({ section: 'squads', selectedSquadId: squad.id, settingsOpen: false, squads: { [squad.id]: squad } })
  })
  it('shows a dedicated management section, editable roles and member work access', () => {
    const client = createRpcClient(() => {})
    const rpc: RpcConnection = { ...client, features: ['squads'], close: () => {}, closed: new Promise(() => {}) }
    useCore.setState({ rpc, squads: { [squad.id]: squad } })
    selectSquad(null)
    // The sidebar holds an entry only; the squads are listed on their page.
    const sidebar = renderToStaticMarkup(createElement(SquadsEntry))
    expect(sidebar).toContain('<span class="sidebar-navigation-label">团队</span>')
    expect(sidebar).not.toContain('Delivery')
    const list = renderToStaticMarkup(createElement(SquadsView))
    expect(list).toContain('Delivery')
    // A card a squad, its leader first and marked, and a card to start another.
    expect(list).toContain('data-lead="true" title="Lead · Claude Code')
    expect(list).toContain('新建团队')
    selectSquad(squad.id)
    const overview = renderToStaticMarkup(createElement(SquadsView))
    expect(overview).toContain('主持人 · 只读')
    expect(overview).toContain('开发 / 测试')
    expect(overview).toContain('implement and test')
    expect(overview.match(/class="squad-member-lines"/g)).toHaveLength(1)
    expect(overview.match(/class="squad-member-line"/g)).toHaveLength(2)
    expect(overview).toContain('编辑')
    const panel = renderToStaticMarkup(createElement(SquadWorkPanel, { runs: [run], onConversation: () => {} }))
    expect(panel).toContain('等你回答')
    expect(panel).toContain('看会话')
    expect(panel).toContain('Implement export')
  })
  it('reflects task acceptance and cancellation without changing the delivered run', () => {
    const delivered = { ...run, state: 'review' as const }
    const renderPanel = () => renderToStaticMarkup(createElement(SquadWorkPanel, { runs: [delivered], onConversation: () => {} }))
    const heading = (html: string) => html.match(/<header class="squad-run-heading">.*?<\/header>/)?.[0]

    useCore.setState({ tasks: { [task.id]: { ...task, status: 'review' } } })
    expect(heading(renderPanel())).toContain('待验收')
    useCore.setState({ tasks: { [task.id]: { ...task, status: 'done' } } })
    expect(heading(renderPanel())).toContain('已完成')
    expect(heading(renderPanel())).not.toContain('待验收')
    useCore.setState({ tasks: { [task.id]: { ...task, status: 'abandoned' } } })
    expect(heading(renderPanel())).toContain('已取消')
    expect(delivered.state).toBe('review')
  })

  it('keeps submitted runs from before a redo historical instead of marking them accepted', () => {
    const delivered = { ...run, state: 'review' as const }
    const redone = { ...task, status: 'done' as const, attempts: [{ reason: null, branches: [], at: 5 }] }
    useCore.setState({ tasks: { [task.id]: redone } })
    const newer = { ...delivered, id: id(12), createdAt: 10, updatedAt: 10 }
    const renderPanel = (runs: SquadRun[]) => renderToStaticMarkup(createElement(SquadWorkPanel, { runs, onConversation: () => {} }))
    const historical = renderPanel([delivered])
    expect(historical).toContain('历史运行')
    expect(historical).not.toContain('待验收')
    expect(historical).not.toContain('已完成')
    const headings = renderPanel([newer, delivered]).match(/<header class="squad-run-heading">.*?<\/header>/g) ?? []
    expect(headings).toHaveLength(2)
    expect(headings[0]).toContain('已完成')
    expect(headings[1]).toContain('历史运行')
  })

  it('makes all team member fields visible without expanding duplicate member summaries', () => {
    const client = createRpcClient(() => {})
    const rpc: RpcConnection = { ...client, features: ['squads', 'provider-selection-v2'], close: () => {}, closed: new Promise(() => {}) }
    useCore.setState({ rpc, squads: { [squad.id]: squad } })
    selectSquad(null, true)
    const editor = renderToStaticMarkup(createElement(SquadsView))
    expect(editor.match(/class="squad-member-fields"/g)).toHaveLength(3)
    expect(editor.match(/class="squad-member-head"/g)).toHaveLength(1)
    expect(editor.match(/name="squad-host"/g)).toHaveLength(3)
    expect(editor.match(/class="squad-field squad-host-choice"/g)).toHaveLength(3)
    expect(editor.match(/aria-label="能力[:：]/g)).toHaveLength(3)
    expect(editor.match(/class="squad-member-role-row"/g)).toHaveLength(3)
    expect(editor).not.toContain('class="squad-member-toggle"')
    expect(editor.match(/class="squad-editor-members"|class="squad-member-lines squad-editor-members"/g)).toHaveLength(1)
  })
  it('has only one creation entry with no saved teams', () => {
    useCore.setState({ squads: {} })
    selectSquad(null)
    const html = renderToStaticMarkup(createElement(SquadsView))
    expect(html).toContain('暂无团队。')
    expect(html).not.toContain('squad-card-new')
    expect(html).toContain('class="button primary"')
  })
  it('shows a configured provider default and its model brand in the team list and overview', () => {
    const provider = ModelProvider.parse({ id: 'test-qwen', name: 'Qwen', preset: 'custom', anthropic: null,
      openai: { chatUrl: 'https://example.invalid/v1', responsesUrl: null }, models: [{ id: 'qwen4-max', label: null, contextWindow: null, maxOutput: null, efforts: [] }],
      defaultModel: 'qwen4-max', smallModel: 'qwen4-max', agents: ['dsh'], hasKey: true, revision: 1, createdAt: 0, updatedAt: 0 })
    const saved = { ...squad, members: squad.members.map((member) => member.id === id(2) ? { ...member, agent: 'dsh' as const, model: null, modelProvider: provider.id } : member) }
    useCore.setState({ squads: { [saved.id]: saved }, modelProviders: [provider] })
    selectSquad(null)
    const list = renderToStaticMarkup(createElement(SquadsView))
    expect(list).toContain('qwen4-max')
    expect(list).toContain('data-model-brand="qwen"')
    selectSquad(saved.id)
    const overview = renderToStaticMarkup(createElement(SquadsView))
    expect(overview).toContain('qwen4-max')
    expect(overview).toContain('data-model-brand="qwen"')
  })

  it('marks an unavailable linked member in the team overview', () => {
    const saved = { ...squad, members: squad.members.map((member) => member.id === id(2) ? { ...member, profileId: linkedRole.id } : member) }
    useCore.setState({ squads: { [saved.id]: saved }, agentProfiles: { [linkedRole.id]: { ...linkedRole, archivedAt: 1 } } })
    selectSquad(saved.id)
    const overview = renderToStaticMarkup(createElement(SquadsView))
    const issue = squadProfileIssues(saved, { [linkedRole.id]: { ...linkedRole, archivedAt: 1 } })[0]!
    expect(overview).toContain(squadProfileIssueText(issue))
  })
  it('routes member approvals to the task and opens the exact member conversation', () => {
    const snapshot = { tasks: { [task.id]: task }, conversations: { [conversation.id]: conversation }, squadRuns: { [run.id]: run }, unseen: {} }
    const items = actionableItems(snapshot)
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({ target: { kind: 'task', id: task.id }, conversationId: conversation.id, primaryReason: 'awaiting' })
    expect(attentionCount(snapshot)).toBe(1)
    useCore.setState(snapshot)
    openAttentionItem(items[0]!)
    expect(useCore.getState()).toMatchObject({ section: 'tasks', selectedId: task.id, view: 'chat', taskMemberConversationId: conversation.id, taskInspectorTab: 'squad' })
    const before = { ...conversation, chat: { turn: 'running' as const } }
    expect(noticesBetween({ ...snapshot, conversations: { [conversation.id]: before } }, snapshot)).toEqual([
      { title: squad.name, body: '团队成员在等你确认或回答', target: { kind: 'conversation', id: conversation.id } }
    ])
    useCore.setState({ taskMemberConversationId: null })
    openConversationTarget(conversation.id)
    expect(useCore.getState()).toMatchObject({ selectedId: task.id, view: 'chat', taskMemberConversationId: conversation.id, taskInspectorTab: 'squad' })
  })

  it('reports a team delivery once when the team task reaches review', () => {
    const working = { ...conversation, chat: { turn: 'running' as const } }
    const settled = { ...conversation, chat: { turn: 'idle' as const } }
    const before = { tasks: { [task.id]: task }, conversations: { [conversation.id]: working }, squadRuns: { [run.id]: run }, unseen: {} }
    const intermediate = { ...before, conversations: { [conversation.id]: settled }, squadRuns: { [run.id]: { ...run, state: 'review' as const } } }
    const review = { ...intermediate, tasks: { [task.id]: { ...task, status: 'review' as const } } }
    expect(noticesBetween(before, intermediate)).toEqual([])
    expect(noticesBetween(intermediate, review, true, false)).toEqual([
      { title: squad.name, body: '已提交成果，待验收', target: { kind: 'task', id: task.id } }
    ])
    expect(noticesBetween(review, review)).toEqual([])
    expect(noticesBetween({ ...before, tasks: {} }, review)).toEqual([])
  })

  it('closes the launch modal before squads.start resolves and opens the squad tab without clobbering utility panels', async () => {
    const sent: Array<{ id: number; method: string; params: unknown }> = []
    const client = createRpcClient((frame) => sent.push(JSON.parse(frame)))
    const rpc: RpcConnection = { ...client, features: ['squads', 'squad-leader-planning'], close: () => {}, closed: new Promise(() => {}) }
    const pending = Task.parse({ ...task, status: 'pending', conversationId: null, squadId: null, repos: [{ path: '/project', branch: null, worktreePath: null }] })
    useCore.setState({ rpc, tasks: { [pending.id]: pending }, squads: { [squad.id]: squad }, taskLaunchId: pending.id, squadLaunch: true, error: 'Stale error' })
    usePreferences.setState({ squadModes: {} })

    const launched = launchSquadTask({ taskId: pending.id, squadId: squad.id, mode: 'bypass', plan: null, planning: false })
    // Dialog closes and chat opens immediately while worktree setup / agent startup is still running.
    expect(useCore.getState()).toMatchObject({
      taskLaunchId: null,
      squadLaunch: false,
      squadPlan: null,
      error: null,
      section: 'tasks',
      selectedId: pending.id,
      view: 'chat',
      startingTasks: [pending.id]
    })
    expect(sent).toHaveLength(1)
    expect(sent[0]?.method).toBe('squads.start')

    // A duplicate trigger while starting is ignored.
    expect(await launchSquadTask({ taskId: pending.id, squadId: squad.id, mode: 'bypass', plan: null, planning: false })).toBe(false)
    expect(sent).toHaveLength(1)

    // User opened the terminal to watch project setup; finishing keeps the terminal panel open.
    useCore.setState({ terminalPanelOpen: true })
    rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[0]?.id, result: { ...pending, status: 'running', squadId: squad.id, conversationId: id(7) } }))
    expect(await launched).toBe(true)
    expect(useCore.getState()).toMatchObject({ startingTasks: [], taskInspectorTab: 'squad', inspectorOpen: false, terminalPanelOpen: true })
    expect(usePreferences.getState().squadModes[squad.id]).toBe('bypass')
  })

  it('opens the squad inspector when squads.start resolves with no utility panel open, and falls back to detail on pre-start error', async () => {
    const sent: Array<{ id: number; method: string; params: unknown }> = []
    const client = createRpcClient((frame) => sent.push(JSON.parse(frame)))
    const rpc: RpcConnection = { ...client, features: ['squads', 'squad-leader-planning'], close: () => {}, closed: new Promise(() => {}) }
    const pending = Task.parse({ ...task, status: 'pending', conversationId: null, squadId: null, repos: [{ path: '/project', branch: null, worktreePath: null }] })
    useCore.setState({ rpc, tasks: { [pending.id]: pending }, squads: { [squad.id]: squad }, taskLaunchId: pending.id, squadLaunch: true })

    const ok = launchSquadTask({ taskId: pending.id, squadId: squad.id, mode: 'acceptEdits', plan: null, planning: false })
    rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[0]?.id, result: { ...pending, status: 'running', squadId: squad.id, conversationId: id(7) } }))
    expect(await ok).toBe(true)
    expect(useCore.getState()).toMatchObject({ inspectorOpen: true, taskInspectorTab: 'squad', startingTasks: [] })

    // Failed pre-start returns to task detail with an app-level error and closed dialog.
    useCore.setState({ taskLaunchId: pending.id, squadLaunch: true, inspectorOpen: false, error: null })
    const failed = launchSquadTask({ taskId: pending.id, squadId: squad.id, mode: 'ask', plan: null, planning: false })
    rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[1]?.id, error: { code: -32000, message: 'busy', data: { reason: 'agent-capacity' } } }))
    expect(await failed).toBe(false)
    expect(useCore.getState()).toMatchObject({ taskLaunchId: null, view: 'detail', startingTasks: [] })
    expect(useCore.getState().error).toBeTruthy()
  })

  it('preserves a newer squad permission preference switched mid-setup and respects navigating to detail before failure', async () => {
    const sent: Array<{ id: number; method: string; params: unknown }> = []
    const client = createRpcClient((frame) => sent.push(JSON.parse(frame)))
    const rpc: RpcConnection = { ...client, features: ['squads'], close: () => {}, closed: new Promise(() => {}) }
    const pending = Task.parse({ ...task, status: 'pending', conversationId: null, squadId: null, repos: [{ path: '/project', branch: null, worktreePath: null }] })
    useCore.setState({ rpc, tasks: { [pending.id]: pending }, squads: { [squad.id]: squad }, taskLaunchId: pending.id, squadLaunch: true })
    usePreferences.setState({ squadModes: { [squad.id]: 'ask' } })

    const launching = launchSquadTask({ taskId: pending.id, squadId: squad.id, mode: 'bypass', plan: null, planning: false })
    // User switches the live run directly back to 'ask' (same as the previously remembered value) while setup runs.
    rememberSquadMode(squad.id, 'ask')
    rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[0]?.id, result: { ...pending, status: 'running', squadId: squad.id, conversationId: id(7) } }))
    expect(await launching).toBe(true)
    expect(usePreferences.getState().squadModes[squad.id]).toBe('ask')

    // If the user switched to detail before a post-running failure arrives, do not yank them back to chat.
    const runningTask = Task.parse({ ...pending, status: 'running', squadId: squad.id, conversationId: id(7) })
    useCore.setState({ tasks: { [runningTask.id]: runningTask }, inspectorOpen: false })
    const failed = launchSquadTask({ taskId: runningTask.id, squadId: squad.id, mode: 'ask', plan: null, planning: false })
    useCore.setState({ view: 'detail' })
    rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[1]?.id, error: { code: -32000, message: 'failed' } }))
    expect(await failed).toBe(false)
    expect(useCore.getState()).toMatchObject({ view: 'detail', inspectorOpen: false, startingTasks: [] })
  })
})

describe('squad edit drafts', () => {
  const squadFields = squadEditFields(squad)
  const localFields = (): SquadEditFields => ({
    ...squadFields,
    name: 'Local delivery',
    members: squad.members.map((member) => member.id === id(2) ? { ...member, name: 'Local build' } : member)
  })
  const draftAt = (updatedAt: number, values: SquadEditFields = localFields()): SquadEditDraft => ({ ...values, base: squadFields, baseUpdatedAt: updatedAt })
  const cleanDraftAt = (updatedAt: number): SquadEditDraft => ({ ...squadFields, base: squadFields, baseUpdatedAt: updatedAt })
  const serverSquad = (updatedAt: number) => ({ ...squad, name: 'Server delivery', updatedAt })

  beforeEach(() => { clearSquadDraft(squad.id); clearSquadDraft('new') })
  afterEach(() => { clearSquadDraft(squad.id); clearSquadDraft('new') })

  it('never promotes a base-1 draft to a newer server revision through the autosave path', () => {
    const draft = draftAt(1)
    expect(recordSquadDraft(squad.id, draft, 1)).toBe(true)
    const server = serverSquad(2)
    const dirty = !sameSquadEditFields(localFields(), draft.base)
    expect(dirty).toBe(true)
    expect(squadDraftSync(server, draft.baseUpdatedAt, dirty)).toBe('conflict')
    // Autosave still runs from the editor's original base: the old local values must not be
    // recorded under revision 2.
    expect(recordSquadDraft(squad.id, draft, 2)).toBe(false)
    // Nor may a stale caller promote the base itself.
    expect(recordSquadDraft(squad.id, { ...draft, baseUpdatedAt: 2 }, 2)).toBe(false)
    expect(readSquadDraft(squad.id, 1)).toMatchObject({ baseUpdatedAt: 1, name: 'Local delivery' })
    expect(readSquadDraft(squad.id, 2)).toBeUndefined()
    expect(readSquadDraft(squad.id, 1)).toBeUndefined()
  })

  it('adopts the newer server values when the editor has no local edits', () => {
    const clean = cleanDraftAt(1)
    expect(recordSquadDraft(squad.id, clean, 1)).toBe(true)
    expect(sameSquadEditFields(squadFields, clean.base)).toBe(true)
    const server = serverSquad(2)
    expect(squadDraftSync(server, 1, false)).toBe('adopt-server')
    // Adopting clears the old draft and rebases only on the server snapshot.
    expect(adoptSquadFields(squad.id, server)).toEqual({ ...squadFields, name: 'Server delivery' })
    expect(readSquadDraft(squad.id, 2)).toBeUndefined()
    const adopted = squadEditFields(server)
    expect(recordSquadDraft(squad.id, { ...adopted, base: adopted, baseUpdatedAt: 2 }, 2)).toBe(true)
    expect(readSquadDraft(squad.id, 2)).toMatchObject({ name: 'Server delivery', baseUpdatedAt: 2, base: adopted })
    expect(readSquadDraft(squad.id, 1)).toBeUndefined()
  })

  it('keeps a failed save retryable and clears the draft only after a successful save', () => {
    const draft = draftAt(0)
    expect(recordSquadDraft(squad.id, draft, 0)).toBe(true)
    finishSquadSave(squad.id, false)
    expect(readSquadDraft(squad.id, 0)?.name).toBe('Local delivery')
    expect(recordSquadDraft(squad.id, { ...draft, name: 'Retried delivery' }, 0)).toBe(true)
    expect(readSquadDraft(squad.id, 0)?.name).toBe('Retried delivery')
    finishSquadSave(squad.id, true)
    expect(readSquadDraft(squad.id, 0)).toBeUndefined()
  })

  it('reopens the editor for a draft at the current revision but never for a stale draft under a newer one', () => {
    const client = createRpcClient(() => {})
    const rpc: RpcConnection = { ...client, features: ['squads'], close: () => {}, closed: new Promise(() => {}) }
    useCore.setState({ rpc, squads: { [squad.id]: squad } })
    selectSquad(squad.id)
    expect(recordSquadDraft(squad.id, draftAt(0), 0)).toBe(true)
    const editing = renderToStaticMarkup(createElement(SquadsView))
    expect(editing).toContain('class="squad-page-body squad-editor-form"')
    expect(editing).toContain('value="Local delivery"')
    expect(editing).toContain('value="Local build"')

    // Returning after an external edit must not revive the old draft under revision 2.
    clearSquadDraft(squad.id)
    expect(recordSquadDraft(squad.id, draftAt(0), 0)).toBe(true)
    const updated = serverSquad(2)
    useCore.setState({ squads: { [updated.id]: updated } })
    const overview = renderToStaticMarkup(createElement(SquadsView))
    expect(overview).not.toContain('squad-editor-form')
    expect(overview).not.toContain('Local delivery')
    expect(overview).toContain('Server delivery')
    expect(readSquadDraft(squad.id, 2)).toBeUndefined()
  })
})

describe('squad save revisions', () => {
  const fields = squadEditFields(squad)
  const changed = (updatedAt: number) => ({ ...squad, name: 'Server delivery', updatedAt })
  const connect = (features: string[]) => {
    const sent: Array<{ id: number; method: string; params: unknown }> = []
    const client = createRpcClient((frame) => sent.push(JSON.parse(frame)))
    const rpc: RpcConnection = { ...client, features, close: () => {}, closed: new Promise(() => {}) }
    useCore.setState({ rpc, squads: { [squad.id]: squad }, error: null })
    return { rpc, sent }
  }
  beforeEach(() => { clearSquadDraft(squad.id); clearSquadDraft('new') })
  afterEach(() => { clearSquadDraft(squad.id); clearSquadDraft('new') })

  it('adds the edit base only when core advertises squad revisions', () => {
    expect(squadUpdateParams(fields, squad.id, 7, true)).toMatchObject({ id: squad.id, baseUpdatedAt: 7 })
    expect(squadUpdateParams(fields, squad.id, 7, false)).not.toHaveProperty('baseUpdatedAt')
    expect(squadUpdateParams(fields, squad.id, undefined, true)).not.toHaveProperty('baseUpdatedAt')
  })

  it('carries the base on updates, keeps old cores on the old request, and never sends it on create', async () => {
    const current = connect(['squads', 'squad-revisions'])
    const saving = saveSquad(fields, squad.id, 0)
    expect(current.sent[0]).toMatchObject({ method: 'squads.update', params: { id: squad.id, baseUpdatedAt: 0 } })
    current.rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: current.sent[0]?.id, result: squad }))
    expect(await saving).toEqual({ status: 'saved', squad })

    const legacy = connect(['squads'])
    const legacySaving = saveSquad(fields, squad.id, 0)
    expect(legacy.sent[0]).toMatchObject({ method: 'squads.update' })
    expect(legacy.sent[0]?.params).not.toHaveProperty('baseUpdatedAt')
    legacy.rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: legacy.sent[0]?.id, result: squad }))
    expect((await legacySaving).status).toBe('saved')

    const creating = connect(['squads', 'squad-revisions'])
    const created = { ...squad, id: id(20), name: 'New team' }
    const createSaving = saveSquad({ ...fields, name: 'New team' })
    expect(creating.sent[0]).toMatchObject({ method: 'squads.create' })
    expect(creating.sent[0]?.params).not.toHaveProperty('baseUpdatedAt')
    creating.rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: creating.sent[0]?.id, result: created }))
    expect(await createSaving).toEqual({ status: 'saved', squad: created })
  })

  it('turns a stale-save rejection into a reloadable conflict rather than a plain failure', async () => {
    const latest = changed(7)
    const { rpc, sent } = connect(['squads', 'squad-revisions'])
    const draft = { ...fields, name: 'Local delivery', base: fields, baseUpdatedAt: 0 }
    expect(recordSquadDraft(squad.id, draft, 0)).toBe(true)
    const saving = saveSquad({ ...fields, name: 'Local delivery' }, squad.id, 0)
    rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[0]?.id, error: { code: -32000, message: 'team changed', data: { reason: 'squad-changed' } } }))
    await expect.poll(() => sent.length).toBe(2)
    expect(sent[1]).toMatchObject({ method: 'squads.list' })
    rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[1]?.id, result: [latest] }))
    expect(await saving).toEqual({ status: 'conflict', latest })
    // It is a conflict to reload, not an error banner; the fresh revision is already in the store.
    expect(useCore.getState().error).toBeNull()
    expect(useCore.getState().squads[squad.id]).toEqual(latest)
    expect(squadDraftSync(useCore.getState().squads[squad.id]!, 0, true)).toBe('conflict')
    // A refused save keeps the draft at its old base so the edit remains retryable after reload.
    finishSquadSave(squad.id, false)
    expect(readSquadDraft(squad.id, 0)?.name).toBe('Local delivery')
  })

  it('clears the draft after core confirms the save', async () => {
    const { rpc, sent } = connect(['squads', 'squad-revisions'])
    const draft = { ...fields, name: 'Local delivery', base: fields, baseUpdatedAt: 0 }
    expect(recordSquadDraft(squad.id, draft, 0)).toBe(true)
    const saved = { ...squad, name: 'Local delivery', updatedAt: 9 }
    const saving = saveSquad({ ...fields, name: 'Local delivery' }, squad.id, 0)
    expect(sent[0]?.params).toMatchObject({ baseUpdatedAt: 0 })
    rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[0]?.id, result: saved }))
    const outcome = await saving
    expect(outcome).toEqual({ status: 'saved', squad: saved })
    finishSquadSave(squad.id, outcome.status === 'saved')
    expect(readSquadDraft(squad.id, 0)).toBeUndefined()
  })
})
