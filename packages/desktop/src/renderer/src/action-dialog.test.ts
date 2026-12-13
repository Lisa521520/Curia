import { afterEach, expect, it } from 'vitest'
import { createRpcClient, Discussion, type ModelProvider, type ParallelQuestion, type RpcConnection, type TodoGroup, type UsageTotals } from '@antumi/protocol'
import { changePlan, historyPlans, makePlan, reusableRoutes, reviewQuestion, routeNames, submitQuestion, teamPlan } from './parallel-question'
import { loadConversationTodos, receiveTodos, refreshOpenTodos, resetTodos, todoSnapshot, useTodoOverviewState } from './conversation-todos'
import { refreshChatCommands, useCore } from './core-store'
import { dailyUsageTable, relativeChange, usageCost, usagePeriods, usageTokens } from './components/UsageInsights'
import { closeActionDialog, openActionDialog, useActionDialog } from './action-dialog'
import { paletteQuery } from './search-palette'

it('enters local actions only explicitly and leaves literal searches intact', () => {
  expect(paletteQuery('all', ' > ')).toEqual({ category: 'actions', needle: '', prefixed: true })
  expect(paletteQuery('all', '＞ 草稿')).toMatchObject({ category: 'actions', needle: '草稿' })
  expect(paletteQuery('actions', 'usage')).toMatchObject({ category: 'actions', needle: 'usage' })
  expect(paletteQuery('all', '1 > 0')).toMatchObject({ category: 'all', needle: '1 > 0' })
  for (const category of ['files', 'conversations', 'tasks', 'agents'] as const) {
    expect(paletteQuery(category, '> text')).toEqual({ category, needle: '> text', prefixed: false })
  }
})

function connect(features = ['chat-commands', 'todo-overview'], calls?: string[]) {
  const sent: number[] = []
  const client = createRpcClient(frame => {
    const { id, method } = JSON.parse(frame)
    sent.push(id)
    calls?.push(method)
  })
  const rpc: RpcConnection = { ...client, features, close: () => {}, closed: new Promise(() => {}) }
  useCore.setState({ rpc, connection: 'connected' })
  return (index: number, result?: unknown) => {
    const response = result === undefined ? { error: { code: -32000, message: 'failed' } } : { result }
    rpc.receive(JSON.stringify({ jsonrpc: '2.0', id: sent[index], ...response }))
  }
}
afterEach(() => {
  useCore.setState(useCore.getInitialState(), true)
  resetTodos()
  closeActionDialog()
})

const command = { id: '00000000-0000-4000-8000-000000000001', name: 'review', description: '', projectPath: null, prompt: 'Review', createdAt: 1 }
const group: TodoGroup = { id: 'g', title: 'In progress', note: null, items: [{ id: 'a', text: 'A', owner: 'user', done: false, createdAt: 1, doneAt: null }], createdAt: 1, updatedAt: 1 }
const done = { ...group, id: 'finished', items: group.items.map(item => ({ ...item, done: true, doneAt: 2 })) }

const ask: ParallelQuestion = {
  id: command.id, topic: 'test', chair: 0, summarize: false,
  members: ['Ann', 'Bob'].map(name => ({ name, agent: 'dsh', model: 'example' }))
}
const capable = ['discussion-parallel', 'discussion-model-providers']
const catalog = { models: [{ id: 'example', label: 'Example', description: null, isDefault: true, efforts: [] }] }

function previousGroup() {
  const members = ask.members.map((member, i) => ({
    ...member, id: command.id.slice(0, -1) + (i + 2), conversationId: command.id.slice(0, -1) + (i + 4),
    role: 'Angle ' + i, effort: null, status: 'idle'
  }))
  return Discussion.parse({
    id: command.id, members, chairId: members[1]!.id, maxRounds: 1, anonymous: false, state: 'done', step: 'summary',
    title: 'private title', topic: 'private topic', requirements: 'private requirements', projectPaths: ['private path'],
    round: 1, lastRound: 1, pinnedAt: null, createdAt: 0, updatedAt: 5
  })
}

it('only reuses valid recent member settings, never history, anonymous or archived rosters', () => {
  const g = previousGroup()
  const old = { ...g, id: 'old', updatedAt: 0 }
  const plans = historyPlans({ old, [g.id]: g })
  expect(plans).toHaveLength(1)
  expect(plans[0]).toMatchObject({ source: { id: g.id }, chair: 1, routes: [{ role: 'Angle 0' }, { model: 'example' }] })
  expect(JSON.stringify(plans)).not.toMatch(/private|conversationId|status|projectPaths|requirements/)
  for (const override of [{ archivedAt: 1 }, { anonymous: true }, { chairId: 'gone' },
    { members: g.members.slice(1) }, { members: [...g.members, ...g.members, ...g.members] },
    { members: g.members.map(m => ({ ...m, role: 'sk-' + '1234567890'.repeat(2) })) }]) {
    expect(historyPlans({ test: { ...g, ...override } })).toHaveLength(0)
  }
})

it('stops reused roles if their group is archived or changed while checking models', async () => {
  const g = previousGroup()
  const plan = historyPlans({ [g.id]: g })[0]!
  const edited = changePlan(plan, 0, { ...plan.routes[0]!, role: 'edited' })
  expect(edited.source).toEqual(plan.source)
  for (const change of [{ archivedAt: 4 }, { chairId: g.members[0]!.id }]) {
    const calls: string[] = []
    const reply = connect(capable, calls)
    useCore.setState({ discussions: { [g.id]: g } })
    const pending = submitQuestion(useCore.getState().rpc!, ask, [], edited.source)
    useCore.setState({ discussions: { [g.id]: { ...g, ...change } } })
    reply(0, catalog)
    await expect(pending).rejects.toThrow()
    expect(calls).toEqual(['conversations.chatCatalog'])
  }
})

it('replaces whole recognized spans in drafts including repeated, URL, name and multiline values', () => {
  const fake = 'sk-' + '1234567890'.repeat(2)
  const plan = makePlan('independent', ['codex'])
  plan.routes[0]!.role = 'check https://test:example@localhost/hidden'
  plan.routes[1]!.name = fake
  const result = reviewQuestion('inspect ' + fake + ' ' + fake, '-----BEGIN TEST PRIVATE KEY-----\nexample\n-----END TEST PRIVATE KEY-----', plan)
  expect(result.count).toBe(5)
  expect(result.topic).toMatch(/^inspect /)
  expect(JSON.stringify(result)).not.toMatch(/sk-123|example|PRIVATE KEY|localhost|hidden/)
  expect(reviewQuestion(result.topic, result.requirements, result.plan).count).toBe(0)
  expect(reusableRoutes(plan.routes)).toBe(false)
  expect(reusableRoutes(result.plan.routes)).toBe(true)
  expect(plan.routes[1]!.name).toBe(fake)
  plan.routes[0]!.model = fake
  expect(reviewQuestion('review', '', plan).invalidRoute).toBe(true)
})

it('keeps a valid chair when removing respondents and copies team roles without changing them', () => {
  const plan = { ...makePlan('decision', ['codex']), chair: 2 }
  expect(new Set(routeNames(plan.routes)).size).toBe(3)
  expect(new Set(plan.routes.map(r => r.role)).size).toBe(3)
  const two = changePlan(plan, 1, null)
  expect(two.chair).toBe(1)
  expect(changePlan(two, 0, null)).toBe(two)
  expect(changePlan(plan, 2, null).chair).toBe(0)
  expect(plan.routes).toHaveLength(3)
  const members = ['Everyone', 'Everyone 2', 'everyone'].map(name => ({ name, role: 'original', agent: 'codex' as const }))
  const reused = teamPlan({ members, chair: 1 }, 'team')
  reused.routes[0]!.role = 'changed'
  expect(members[0]!.role).toBe('original')
  expect(routeNames(reused.routes).map(n => n.toLowerCase())).toEqual(['everyone 3', 'everyone 2', 'everyone 4'])
})

it('never submits a parallel question to a legacy core or a replacement connection', async () => {
  const calls: string[] = []
  connect(['discussions'], calls)
  await expect(submitQuestion(useCore.getState().rpc!, ask, [])).rejects.toThrow()
  expect(calls).toEqual([])
  const reply = connect(capable, calls)
  const pending = submitQuestion(useCore.getState().rpc!, ask, [])
  connect(capable, calls)
  reply(0, catalog)
  await expect(pending).rejects.toThrow()
  expect(calls).toEqual(['conversations.chatCatalog'])
})

it('does not fall back to another model when a catalog is missing or changes during preflight', async () => {
  for (const result of [undefined, { models: [] }, catalog]) {
    const calls: string[] = []
    const reply = connect(capable, calls)
    const question = { ...ask, members: ask.members.map(member => ({ ...member, effort: 'high' })) }
    const pending = submitQuestion(useCore.getState().rpc!, question, [])
    reply(0, result)
    await expect(pending).rejects.toThrow()
    expect(calls).toEqual(['conversations.chatCatalog'])
  }
})

it('rechecks the selected provider revision after the shared catalog resolves', async () => {
  const provider: ModelProvider = {
    id: 'custom-af317f', name: 'Example', preset: 'custom', hasKey: true, agents: ['dsh'],
    anthropic: null, openai: { chatUrl: 'https://example.invalid/', responsesUrl: null },
    models: [], defaultModel: 'example', smallModel: 'example', createdAt: 1, updatedAt: 1, revision: 1
  }
  const calls: string[] = []
  const reply = connect(capable, calls)
  const question = { ...ask, members: ask.members.map(member => ({ ...member, modelProvider: provider.id })) }
  useCore.setState({ modelProviders: [provider] })
  const pending = submitQuestion(useCore.getState().rpc!, question, [provider])
  useCore.setState({ modelProviders: [{ ...provider, revision: 2 }] })
  reply(0, catalog)
  await expect(pending).rejects.toThrow()
  expect(calls).toEqual(['conversations.chatCatalog'])
})

it('makes exactly one catalog lookup per route and one explicit creation attempt without fallback', async () => {
  const calls: string[] = []
  const reply = connect(capable, calls)
  const pending = submitQuestion(useCore.getState().rpc!, ask, [])
  reply(0, catalog)
  await new Promise(resolve => setTimeout(resolve, 0))
  expect(calls).toEqual(['conversations.chatCatalog', 'discussions.parallel'])
  reply(1)
  await expect(pending).rejects.toThrow('failed')
  expect(calls).toHaveLength(2)
})

it('keeps the most recent command load, even if two requests resolve in reverse order', async () => {
  const reply = connect()
  const first = refreshChatCommands()
  const second = refreshChatCommands()
  reply(1, [command])
  await second
  reply(0, [])
  await first
  expect(useCore.getState().chatCommands).toEqual([command])
  const late = refreshChatCommands()
  useCore.setState({ chatCommandsStatus: 'ready', chatCommands: [] })
  reply(2, [command])
  await late
  expect(useCore.getState().chatCommands).toEqual([])
})

it('offers retry on failure and ignores a command snapshot after a connection change', async () => {
  const reply = connect()
  const bad = refreshChatCommands()
  reply(0)
  await bad
  expect(useCore.getState().chatCommandsStatus).toBe('failed')
  const stale = refreshChatCommands()
  const other = connect()
  const good = refreshChatCommands()
  reply(1, [command])
  await stale
  expect(useCore.getState().chatCommandsStatus).toBe('loading')
  other(0, [])
  await good
  expect(useCore.getState()).toMatchObject({ chatCommandsStatus: 'ready', chatCommands: [] })
})

it('invalidates vanished open lists but keeps completed history and fresher notifications', async () => {
  const reply = connect()
  receiveTodos('gone', [group])
  receiveTodos('archived', [done])
  const reload = refreshOpenTodos()
  receiveTodos('recent', [done])
  reply(0, [{ conversationId: 'recent', groups: [group] }, { conversationId: 'mixed', groups: [group, done] }])
  await reload
  expect(todoSnapshot()).toEqual({ archived: [done], recent: [done], mixed: [group, done] })
  expect(useTodoOverviewState.getState().status).toBe('ready')
})

it('does not restore stale open items when a previous inspector load arrives after an empty overview', async () => {
  const reply = connect()
  const oldList = loadConversationTodos('c')
  const overview = refreshOpenTodos()
  reply(1, [])
  await overview
  reply(0, [group])
  await oldList
  expect(todoSnapshot()).toEqual({})
  const history = loadConversationTodos('c')
  reply(2, [done])
  await history
  expect(todoSnapshot()).toEqual({ c: [done] })
})

it('ignores an obsolete list even while the overview is loading, and reads history again after failure', async () => {
  const reply = connect()
  const list = loadConversationTodos('c')
  const overview = refreshOpenTodos()
  reply(0, [group])
  await list
  expect(todoSnapshot()).toEqual({})
  await loadConversationTodos('c')
  reply(1)
  await overview
  const retry = loadConversationTodos('c')
  receiveTodos('c', [done])
  reply(2, [group])
  await retry
  expect(todoSnapshot()).toEqual({ c: [done] })
})

it('reports a failed overview, then ignores stale results after disconnect', async () => {
  const reply = connect()
  const bad = refreshOpenTodos()
  reply(0)
  await bad
  expect(useTodoOverviewState.getState().status).toBe('failed')
  const stale = refreshOpenTodos()
  resetTodos()
  connect()
  reply(1, [{ conversationId: 'old', groups: [group] }])
  await stale
  expect(todoSnapshot()).toEqual({})
})

it('prevents a second launch from replacing an open command draft', () => {
  openActionDialog({ kind: 'commands', prompt: 'typed' })
  openActionDialog({ kind: 'focus' })
  expect(useActionDialog.getState().request).toEqual({ kind: 'commands', prompt: 'typed' })
  closeActionDialog()
  expect(useActionDialog.getState().request).toBeNull()
  openActionDialog({ kind: 'focus', filter: 'draft' })
  expect(useActionDialog.getState().request).toEqual({ kind: 'focus', filter: 'draft' })
})

it('includes cache in input just once and distinguishes unknown, zero and partial costs', () => {
  const data: UsageTotals = { input: 10, output: 2, cacheRead: 4, cacheWrite: 5, costUsd: null, reportedUsd: null, estimatedUsd: null, requests: 2, priced: 0 }
  expect(usageTokens(data)).toBe(12)
  expect(usageCost(data)).toBe('—')
  expect(usageCost({ ...data, costUsd: 0, priced: 2 })).toMatch(/0\.00$/)
  expect(usageCost({ ...data, costUsd: 0.0000001, priced: 1 })).toBe('< $0.000001*')
})

it('compares adjacent full days across a DST boundary, omitting today and using priced denominators', () => {
  const rows = Array.from({ length: 7 }, (_, i) => ({
    day: '2026-03-' + String(i + 5).padStart(2, '0'), requests: i === 6 ? 2000 : 2,
    input: 30, output: 10, cacheRead: 15, cacheWrite: 5,
    priced: i < 3 ? 0 : 1, costUsd: i < 3 ? null : 2, estimatedUsd: i < 3 ? null : 2, reportedUsd: null
  }))
  const pair = usagePeriods([...rows].reverse(), 7)!
  expect(pair.before).toMatchObject({ start: '2026-03-05', end: '2026-03-07', requests: 6, meanCost: null, known: null, estimated: false })
  expect(pair.current).toMatchObject({ start: '2026-03-08', end: '2026-03-10', requests: 6, priced: 3, tokens: 120, meanTokens: 20, meanCost: 2, known: 6, estimated: true, complete: false })
  expect(usagePeriods(rows.slice(1), 7)).toBeNull()
  expect(usagePeriods([rows[1]!, ...rows.slice(1)], 7)).toBeNull()
  expect(usagePeriods([{ ...rows[0]!, day: '2026-02-31' }, ...rows.slice(1)], 7)).toBeNull()
  expect(usagePeriods(rows.map(row => ({ ...row, requests: 0, priced: 0, costUsd: null })), 7)!.current.meanTokens).toBeNull()
  expect(usagePeriods(rows.map(row => ({ ...row, requests: 2, priced: 2, costUsd: 0 })), 7)!.current).toMatchObject({ known: 0, meanCost: 0, complete: true })
  expect(relativeChange(null, 100)).toBeNull()
  expect(relativeChange(0, 10)).toBeNull()
  expect(relativeChange(5, 0)).toBe(-1)
  expect(relativeChange(100, 150)).toBe(0.5)
  for (const [range, span] of [[30, 14], [90, 30]] as const) {
    const full = Array.from({ length: range }, (_, i) => ({ ...rows[0]!, day: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10) }))
    const pair = usagePeriods(full, range)!
    expect(pair.span).toBe(span)
    expect(pair.current.requests).toBe(span * 2)
    expect(pair.before.end).toBe(full[range - span - 2]!.day)
  }
})

it('copies filtered daily figures in date order with numeric cells and no user strings', () => {
  const totals = { input: 10000, output: 50, cacheRead: 200, cacheWrite: 40, costUsd: null, reportedUsd: null, estimatedUsd: null, requests: 2, priced: 0 }
  const table = dailyUsageTable([{ ...totals, day: '2026-12-11', costUsd: 0 }, { ...totals, day: '2026-12-10' }])
  expect(table.split('\r\n').slice(1)).toEqual([
    '2026-12-10\t2\t10050\t10000\t50\t200\t40\t0\t\t\t',
    '2026-12-11\t2\t10050\t10000\t50\t200\t40\t0\t0\t\t'
  ])
  expect(dailyUsageTable([{ ...totals, day: '=TODAY()\tprivate' }])).not.toContain('TODAY')
})
