// Modified for Curia; see MODIFICATIONS.md.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import { AGENT_KINDS, createRpcClient, Discussion, Squad, Task, type AgentKind, type Environment, type EnvironmentCheck, type RpcConnection } from '@antumi/protocol'
import { useCore } from '../core-store'
import { discussionDrafts } from '../discussion-drafts'
import { setLocale, t } from '../i18n'
import { agentChoices } from '../installed-agents'
import { agentLabel } from '../labels'
import { DEFAULT_PREFERENCES, usePreferences } from '../preferences'
import { DiscussionDraft } from './DiscussionDraft'
import { MemberForm } from './DiscussionMemberForm'
import { creationAttempt, NewTaskDialog } from './NewTaskDialog'
import { LaunchForm, launchAgentOptions, launchFormModes, singleAgentLaunch, singleAgentStartUpdate, TaskLaunchDialog } from './TaskLaunchDialog'
import { TaskExecutorPicker, executorOptions, executorUpdate } from './TaskExecutorPicker'

vi.hoisted(() => {
  const matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  const values = new Map<string, string>()
  const localStorage = {
    get length() { return values.size },
    key: (index: number) => [...values.keys()][index] ?? null,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, String(value)) },
    removeItem: (key: string) => { values.delete(key) },
    clear: () => { values.clear() }
  }
  vi.stubGlobal('window', { antumi: undefined, matchMedia, localStorage, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true })
  vi.stubGlobal('localStorage', localStorage)
  vi.stubGlobal('matchMedia', matchMedia)
  vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel', languages: ['en-US'] })
})

// Read the live store instead of Zustand's fixed SSR hydration snapshot.
vi.mock('zustand', async (load) => {
  const zustand = await load<typeof import('zustand')>()
  return { ...zustand, create: <T>() => (initializer: StateCreator<T>) => {
    const store = zustand.create(initializer)
    return Object.assign((selector: (state: T) => unknown) => selector(store.getState()), store)
  } }
})

vi.mock('../appearance', () => ({ isDarkTheme: () => false, onThemeChange: () => () => {} }))

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const check = (tool: AgentKind, status: EnvironmentCheck['status']): EnvironmentCheck => ({ tool, status, version: null, path: null, signedIn: null })
const environment = (...checks: EnvironmentCheck[]): Environment => ({ checks, searchPath: [], checkedAt: 0 })
const rpcWith = (features: readonly string[]): RpcConnection => ({ ...createRpcClient(() => {}), features, close() {}, closed: new Promise<void>(() => {}) })
const connected = (features: readonly string[], env: Environment | null = null, error: string | null = null) => {
  useCore.setState({ connection: 'connected', rpc: rpcWith(features), environment: env, environmentError: error })
}
const scanning = () => connected(['environment'])
const failed = () => connected(['environment'], null, 'scan failed')
const legacy = () => connected([])
const scanned = (...kinds: AgentKind[]) => connected(['environment'], environment(...kinds.map((kind) => check(kind, 'ok'))))
const noneFound = () => connected(['environment'], environment(check('claude', 'missing'), check('codex', 'missing')))

const task = (overrides: Partial<Task> = {}): Task => Task.parse({
  id: uuid(10), title: '扫描任务', details: '', status: 'pending',
  repos: [{ path: '/repo', worktreePath: null, branch: null }], dependsOn: [], agent: null, createdAt: 1, updatedAt: 2, ...overrides
})
const setTask = (overrides: Partial<Task> = {}): Task => {
  const value = task(overrides)
  useCore.setState({ tasks: { [value.id]: value } })
  return value
}
const newTaskDraft = (agent: AgentKind | null) => useCore.setState({ newTaskDraft: { title: '扫描任务', repos: ['/repo'], agent } })
const team = (agent: AgentKind): Squad => Squad.parse({
  id: uuid(20), name: '讨论小队', archivedAt: null, createdAt: 1, updatedAt: 1, leaderId: uuid(21),
  members: [
    { id: uuid(21), name: '实现者', agent, capability: 'develop' },
    { id: uuid(22), name: '复核者', agent, capability: 'readOnly' }
  ]
})
const setTeamAndTopic = (agent: AgentKind) => {
  const value = team(agent)
  useCore.setState({ squads: { [value.id]: value } })
  discussionDrafts.update('new:blank', (data) => ({ ...data, text: '扫描讨论' }))
}
const discussion = (): Discussion => Discussion.parse({
  id: uuid(30), title: '审查', topic: '审查', projectPaths: [], chairId: uuid(31), maxRounds: 3, anonymous: false,
  step: null, round: 0, lastRound: 0, pinnedAt: null, createdAt: 1, updatedAt: 1,
  members: [
    { id: uuid(31), conversationId: uuid(41), agent: 'claude', name: '成员甲', model: null, effort: null, role: '', status: 'idle' },
    { id: uuid(32), conversationId: uuid(42), agent: 'claude', name: '成员乙', model: null, effort: null, role: '', status: 'idle' }
  ]
})

const labelledButton = (html: string, label: string) => new RegExp(`<button[^>]*aria-label="${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>`).exec(html)?.[0] ?? ''
const submitButton = (html: string) => /<button type="submit"[^>]*>/.exec(html)?.[0] ?? ''
const startButton = (html: string) => /<button[^>]*class="chat-input-button"[^>]*>/.exec(html)?.[0] ?? ''
const renderNewTask = () => renderToStaticMarkup(createElement(NewTaskDialog))
const renderLaunch = (value: Task) => renderToStaticMarkup(createElement(TaskLaunchDialog, { taskId: value.id }))
const renderExecutor = (value: Task) => renderToStaticMarkup(createElement(TaskExecutorPicker, { task: value }))
const renderGroup = () => renderToStaticMarkup(createElement(DiscussionDraft, { from: null }))
const renderMemberForm = () => renderToStaticMarkup(createElement(MemberForm, { discussion: discussion(), onDone: () => {} }))

beforeEach(() => {
  setLocale('zh-CN')
  discussionDrafts.clear('new:blank')
  usePreferences.setState(DEFAULT_PREFERENCES, true)
  useCore.setState({ ...useCore.getInitialState(), connection: 'connected', rpc: rpcWith([]), environment: null, environmentError: null }, true)
})

describe('NewTaskDialog agent scan state', () => {
  it('shows the scan instead of offering the default agent until the scan answers', () => {
    scanning()
    newTaskDraft('claude')
    const html = renderNewTask()
    expect(html).toContain(t('ConversationDraft.scanningAgents'))
    expect(html).not.toContain(agentLabel('claude'))
    expect(labelledButton(html, t('NewTaskDialog.createAndLaunch'))).toContain('disabled=""')
    // Saving without an assignee is still possible; launching is not.
    expect(labelledButton(html, t('NewTaskDialog.saveTask'))).not.toContain('disabled=""')
  })

  it('offers a scanned agent and can launch with it', () => {
    scanned('claude')
    newTaskDraft('claude')
    const html = renderNewTask()
    expect(html).toContain(agentLabel('claude'))
    expect(html).not.toContain(t('ConversationDraft.scanningAgents'))
    expect(html).not.toContain(t('ConversationDraft.noAgentsFound'))
    expect(labelledButton(html, t('NewTaskDialog.createAndLaunch'))).not.toContain('disabled=""')
  })

  it('does not use a carried agent the scan did not find', () => {
    scanned('claude')
    newTaskDraft('codex')
    const html = renderNewTask()
    expect(html).not.toContain(agentLabel('codex'))
    expect(html).toContain(t('TaskExecutorPicker.chooseLater'))
    expect(labelledButton(html, t('NewTaskDialog.createAndLaunch'))).toContain('disabled=""')
  })

  it('says no agents were found instead of restoring every agent', () => {
    noneFound()
    newTaskDraft('claude')
    const html = renderNewTask()
    expect(html).toContain(t('ConversationDraft.noAgentsFound'))
    expect(html).not.toContain(t('ConversationDraft.scanningAgents'))
    expect(html).not.toContain(agentLabel('claude'))
    expect(labelledButton(html, t('NewTaskDialog.createAndLaunch'))).toContain('disabled=""')
  })

  it('reports a failed scan with a retry', () => {
    failed()
    newTaskDraft('claude')
    const html = renderNewTask()
    expect(html).toContain(t('ConversationDraft.agentsScanFailed'))
    expect(html).toContain(t('Common.retry'))
    expect(html).not.toContain(t('ConversationDraft.scanningAgents'))
    expect(html).not.toContain(agentLabel('claude'))
    expect(labelledButton(html, t('NewTaskDialog.createAndLaunch'))).toContain('disabled=""')
  })

  it('keeps the full list and default on a core that cannot scan', () => {
    legacy()
    newTaskDraft('claude')
    const html = renderNewTask()
    expect(html).toContain(agentLabel('claude'))
    expect(html).not.toContain(t('ConversationDraft.scanningAgents'))
    expect(html).not.toContain(t('ConversationDraft.noAgentsFound'))
    expect(labelledButton(html, t('NewTaskDialog.createAndLaunch'))).not.toContain('disabled=""')
  })

  it('retries a form with the same creation id and starts another form with a new one', () => {
    const first = creationAttempt(null, 'title-and-details', 'creation-1')
    expect(first).toEqual({ key: 'title-and-details', id: 'creation-1' })
    expect(creationAttempt(first, 'title-and-details', 'creation-2')).toEqual(first)
    expect(creationAttempt(first, 'another-form', 'creation-3')).toEqual({ key: 'another-form', id: 'creation-3' })
  })
})

describe('TaskLaunchDialog agent scan state', () => {
  it('offers only the task’s own agent and says it is scanning before the scan answers', () => {
    scanning()
    const value = setTask({ agent: 'codex' })
    const html = renderLaunch(value)
    expect(html).toContain(t('ConversationDraft.scanningAgents'))
    expect(html).toContain(agentLabel('codex'))
    expect(html).not.toContain(agentLabel('claude'))
    expect(submitButton(html)).not.toContain('disabled=""')
  })

  it('cannot launch a task with no agent until the scan answers', () => {
    scanning()
    const value = setTask({ agent: null })
    const html = renderLaunch(value)
    expect(html).toContain(t('ConversationDraft.scanningAgents'))
    expect(submitButton(html)).toContain('disabled=""')
  })

  it('keeps the task’s own agent labelled missing after a scan found others', () => {
    scanned('claude')
    const value = setTask({ agent: 'codex' })
    const html = renderLaunch(value)
    expect(html).toContain(agentLabel('codex'))
    expect(html).not.toContain(t('ConversationDraft.scanningAgents'))
    expect(submitButton(html)).not.toContain('disabled=""')
  })

  it('reports a failed scan and still lets a task with its own agent launch', () => {
    failed()
    const value = setTask({ agent: 'codex' })
    const html = renderLaunch(value)
    expect(html).toContain(t('ConversationDraft.agentsScanFailed'))
    expect(html).toContain(t('Common.retry'))
    expect(html).not.toContain(t('ConversationDraft.scanningAgents'))
    expect(html).toContain(agentLabel('codex'))
    expect(submitButton(html)).not.toContain('disabled=""')
  })

  it('says no agents were found when the scan returned none', () => {
    noneFound()
    const value = setTask({ agent: null })
    const html = renderLaunch(value)
    expect(html).toContain(t('ConversationDraft.noAgentsFound'))
    expect(submitButton(html)).toContain('disabled=""')
  })

  it('keeps the full list on a core that cannot scan', () => {
    legacy()
    const value = setTask({ agent: 'codex' })
    const html = renderLaunch(value)
    expect(html).toContain(agentLabel('codex'))
    expect(html).not.toContain(t('ConversationDraft.scanningAgents'))
    expect(submitButton(html)).not.toContain('disabled=""')
  })
})

describe('TaskExecutorPicker agent scan state', () => {
  it('keeps a pending task’s agent while the scan runs and says it is scanning', () => {
    scanning()
    const html = renderExecutor(setTask({ agent: 'codex' }))
    expect(html).toContain(t('ConversationDraft.scanningAgents'))
    expect(html).toContain(agentLabel('codex'))
    expect(html).not.toContain(agentLabel('claude'))
  })

  it('reports a failed scan with a retry', () => {
    failed()
    const html = renderExecutor(setTask({ agent: 'codex' }))
    expect(html).toContain(t('ConversationDraft.agentsScanFailed'))
    expect(html).toContain(t('Common.retry'))
    expect(html).not.toContain(t('ConversationDraft.scanningAgents'))
    expect(html).toContain(agentLabel('codex'))
  })

  it('offers only scanned agents after the scan', () => {
    scanned('claude')
    const html = renderExecutor(setTask({ agent: 'codex' }))
    expect(html).not.toContain(t('ConversationDraft.scanningAgents'))
    expect(html).not.toContain(agentLabel('codex'))
    expect(html).toContain(t('TaskExecutorPicker.chooseLater'))
  })

  it('shows the scanned agent that is assigned', () => {
    scanned('claude')
    const html = renderExecutor(setTask({ agent: 'claude' }))
    expect(html).toContain(agentLabel('claude'))
    expect(html).not.toContain(t('ConversationDraft.scanningAgents'))
  })

  it('says no agents were found when the scan returned none', () => {
    noneFound()
    const html = renderExecutor(setTask({ agent: null }))
    expect(html).toContain(t('ConversationDraft.noAgentsFound'))
    expect(html).toContain(t('TaskExecutorPicker.chooseLater'))
  })

  it('keeps the full list on a core that cannot scan', () => {
    legacy()
    const html = renderExecutor(setTask({ agent: 'codex' }))
    expect(html).toContain(agentLabel('codex'))
    expect(html).not.toContain(t('ConversationDraft.scanningAgents'))
  })
})

describe('executor menus built from scan-aware agents', () => {
  it('offers no agents while scanning or after a failure', () => {
    expect(executorOptions(agentChoices(null, [], true, false).agents, {}, null).map((option) => option.value)).toEqual([''])
    expect(executorOptions(agentChoices(null, [], true, true).agents, {}, null).map((option) => option.value)).toEqual([''])
  })

  it('offers only scanned agents, and every agent on a legacy core', () => {
    const scannedChoice = agentChoices(environment(check('claude', 'ok'), check('codex', 'missing')), [], true, false)
    expect(executorOptions(scannedChoice.agents, {}, null).map((option) => option.value)).toEqual(['', 'claude'])
    const legacyChoice = agentChoices(null, [], false, false)
    expect(executorOptions(legacyChoice.agents, {}, null).map((option) => option.value)).toEqual(['', ...AGENT_KINDS])
  })

  it('does not label the task’s agent missing while the scan is unconfirmed', () => {
    const options = launchAgentOptions(['codex'], [], null, true)
    expect(options.map((option) => option.value)).toEqual(['codex'])
    expect(options[0]?.description).toBeNull()
  })

  it('keeps every agent on a legacy core and scanned agents plus an absent task agent otherwise', () => {
    const legacyChoice = agentChoices(null, [], false, false)
    const all = launchAgentOptions(legacyChoice.agents, legacyChoice.agents, null, false)
    expect(all.map((option) => option.value)).toEqual(AGENT_KINDS)
    expect(all.every((option) => option.description === null)).toBe(true)
    const scannedChoice = agentChoices(environment(check('claude', 'ok')), [], true, false)
    const mixed = launchAgentOptions(['codex', ...scannedChoice.agents], scannedChoice.agents, null, false)
    expect(mixed.map((option) => option.value)).toEqual(['codex', 'claude'])
    expect(mixed[0]?.description).toBe(t('AgentPicker.notInstalled'))
    expect(mixed[1]?.description).toBeNull()
  })
})

describe('changing the task executor', () => {
  it('clears the team launch when a squad task returns to one agent, including its leader', () => {
    expect(executorUpdate('squad-1', 'claude', ['claude', 'codex'])).toEqual({ squadId: null, agent: 'claude', launch: {} })
    expect(executorUpdate('squad-1', 'codex', ['claude', 'codex'])).toEqual({ squadId: null, agent: 'codex', launch: {} })
    expect(executorUpdate('squad-1', '', ['claude', 'codex'])).toEqual({ squadId: null, agent: null, launch: {} })
  })

  it('keeps the current launch when only the agent changes, and picks a squad by id', () => {
    expect(executorUpdate(null, 'codex', ['claude', 'codex'])).toEqual({ squadId: null, agent: 'codex' })
    expect(executorUpdate(null, 'squad:squad-9', ['claude'])).toEqual({ squadId: 'squad-9' })
  })
})

describe('TaskLaunchDialog default mode', () => {
  const submitLabel = (html: string) => /<button type="submit"[^>]*>([^<]*)<\/button>/.exec(html)?.[1] ?? ''
  const launchWithOptions = (value: Task) => {
    useCore.setState({
      connection: 'connected',
      rpc: rpcWith(['environment', 'task-launch-options']),
      environment: environment(check('claude', 'ok')),
      environmentError: null
    })
    return renderLaunch(value)
  }
  const renderSingleForm = (value: Task) => {
    useCore.setState({
      connection: 'connected',
      rpc: rpcWith(['environment', 'task-launch-options']),
      environment: environment(check('claude', 'ok')),
      environmentError: null
    })
    return renderToStaticMarkup(createElement(LaunchForm, { task: value, onSquad: () => {} }))
  }

  it('plans first when the task has no launch mode left, and keeps an explicit one', () => {
    const unset = setTask({ agent: 'claude', launch: {} })
    expect(submitLabel(launchWithOptions(unset))).toBe(t('SquadLaunchDialog.startPlanning'))
    const chosen = setTask({ agent: 'claude', launch: { permissionMode: 'ask' } })
    expect(submitLabel(launchWithOptions(chosen))).toBe(t('TaskActions.startExecution'))
  })

  it('starts a single agent from planning while the task still belongs to a team', () => {
    const value = setTask({ agent: 'claude', squadId: uuid(20), launch: { permissionMode: 'ask' } })
    // The team's launch is ignored until the start leaves the team, and the update clears both.
    expect(singleAgentLaunch(value)).toEqual({})
    expect(launchFormModes(singleAgentLaunch(value), 'claude')).toEqual({})
    expect(singleAgentStartUpdate(value, 'claude')).toEqual({ agent: 'claude', squadId: null, launch: {} })
    expect(submitLabel(renderSingleForm(value))).toBe(t('SquadLaunchDialog.startPlanning'))
  })

  it('keeps an explicit launch for a task that is not assigned to a team', () => {
    const value = setTask({ agent: 'claude', launch: { permissionMode: 'ask' } })
    expect(singleAgentLaunch(value)).toEqual({ permissionMode: 'ask' })
    expect(launchFormModes(singleAgentLaunch(value), 'claude')).toEqual({ claude: 'ask' })
    expect(singleAgentStartUpdate(value, 'claude')).toEqual({ agent: 'claude' })
    expect(submitLabel(renderSingleForm(value))).toBe(t('TaskActions.startExecution'))
  })
})

describe('DiscussionDraft agent scan state', () => {
  it('waits for the scan before a group can start', () => {
    scanning()
    setTeamAndTopic('claude')
    const html = renderGroup()
    expect(html).toContain(t('ConversationDraft.scanningAgents'))
    expect(startButton(html)).toContain('disabled=""')
  })

  it('reports a failed scan with a retry and keeps the start closed', () => {
    failed()
    setTeamAndTopic('claude')
    const html = renderGroup()
    expect(html).toContain(t('ConversationDraft.agentsScanFailed'))
    expect(html).toContain(t('Common.retry'))
    expect(html).not.toContain(t('ConversationDraft.scanningAgents'))
    expect(startButton(html)).toContain('disabled=""')
  })

  it('says no agents were found instead of offering an empty team start', () => {
    noneFound()
    setTeamAndTopic('claude')
    const html = renderGroup()
    expect(html).toContain(t('ConversationDraft.noAgentsFound'))
    expect(html).toContain(t('ConversationDraft.checkAgentsInSettings'))
    expect(startButton(html)).toContain('disabled=""')
  })

  it('starts once the scan found an agent', () => {
    scanned('claude')
    setTeamAndTopic('claude')
    const html = renderGroup()
    expect(html).not.toContain(t('ConversationDraft.scanningAgents'))
    expect(html).not.toContain(t('ConversationDraft.noAgentsFound'))
    expect(startButton(html)).not.toContain('disabled=""')
  })

  it('keeps the old full list on a core that cannot scan', () => {
    legacy()
    setTeamAndTopic('claude')
    const html = renderGroup()
    expect(html).not.toContain(t('ConversationDraft.scanningAgents'))
    expect(html).not.toContain(t('ConversationDraft.noAgentsFound'))
    expect(startButton(html)).not.toContain('disabled=""')
  })
})

describe('DiscussionMemberForm agent scan state', () => {
  it('shows the scan in place of the member form until it answers', () => {
    scanning()
    const html = renderMemberForm()
    expect(html).toContain(t('ConversationDraft.scanningAgents'))
    expect(html).toContain(t('Common.cancel'))
    expect(html).not.toContain(t('DiscussionMemberForm.join'))
    expect(html).not.toContain(agentLabel('claude'))
  })

  it('reports a failed scan with a retry and no member form', () => {
    failed()
    const html = renderMemberForm()
    expect(html).toContain(t('ConversationDraft.agentsScanFailed'))
    expect(html).toContain(t('Common.retry'))
    expect(html).toContain(t('Common.cancel'))
    expect(html).not.toContain(t('DiscussionMemberForm.join'))
  })

  it('says no agents were found when none were scanned', () => {
    noneFound()
    const html = renderMemberForm()
    expect(html).toContain(t('ConversationDraft.noAgentsFound'))
    expect(html).not.toContain(t('DiscussionMemberForm.join'))
  })

  it('starts a new member on a scanned agent', () => {
    scanned('codex')
    const html = renderMemberForm()
    expect(html).not.toContain(t('ConversationDraft.scanningAgents'))
    expect(html).toContain(agentLabel('codex'))
    expect(html).not.toContain(agentLabel('claude'))
    expect(submitButton(html)).not.toContain('disabled=""')
  })

  it('keeps the old full list on a core that cannot scan', () => {
    legacy()
    const html = renderMemberForm()
    expect(html).toContain(agentLabel('claude'))
    expect(html).not.toContain(t('ConversationDraft.scanningAgents'))
    expect(submitButton(html)).not.toContain('disabled=""')
  })
})
