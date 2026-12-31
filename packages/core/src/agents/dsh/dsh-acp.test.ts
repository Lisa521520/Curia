// Modified for Curia; see MODIFICATIONS.md.
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { DSH_MODES, DSH_RUNTIME_VERSION, isPlanApproval, type ChatItem } from '@antumi/protocol'
import type { ChatRecord, ChatStageOptions } from '../../chat-driver'
import { AcpDriver } from '../acp/acp-driver'
import { dshDialect } from './dsh-dialect'

const Request = z.looseObject({ id: z.union([z.string(), z.number()]).optional(), method: z.string().optional(), params: z.unknown().optional() })
const model = JSON.stringify(['test-provider', 'test-model'])
const configs = [
  { id: 'model', category: 'model', name: 'Model', currentValue: model, options: [{ value: model, name: 'Test model' }] },
  { id: 'reasoning_effort', category: 'thought_level', name: 'Reasoning', currentValue: 'high', options: [{ value: 'low', name: 'Low' }, { value: 'high', name: 'High' }] },
  { id: 'antumi.permissionMode', category: 'mode', name: 'Mode', currentValue: 'ask', options: DSH_MODES.map((value) => ({ value, name: value })) }
]
const initialized = { protocolVersion: 1, _meta: { antumiDshRuntime: DSH_RUNTIME_VERSION }, agentCapabilities: { sessionCapabilities: { resume: {}, additionalDirectories: {} } } }
const items = <K extends ChatItem['kind']>(driver: AcpDriver, kind: K) => driver.items.list().filter((item): item is Extract<ChatItem, { kind: K }> => item.kind === kind)

function start(options: Partial<ChatStageOptions> = {}) {
  const stage = { cwd: '/project', extraDirs: [], resume: null, ...options }
  const driver = new AcpDriver(dshDialect, 'stage', stage)
  const records: ChatRecord[] = []
  const apply = (record: ChatRecord) => { records.push(record); driver.apply(record) }
  const receive = (frame: unknown) => apply({ dir: 'in', at: records.length, frame })
  const due = () => driver.due().map((frame) => { apply({ dir: 'out', at: records.length, frame }); return Request.parse(frame) })
  due()
  receive({ id: 'dsh-init', result: initialized })
  const opening = due()
  receive({ id: 'dsh-session', result: { sessionId: 'session', configOptions: configs } })
  due()
  receive({ id: 'dsh-models', result: { models: [{ value: model, name: 'Test model', configOptions: [configs[1]] }] } })
  due()
  return { driver, records, receive, apply, due, opening, stage }
}

describe('DeepSeek Harness ACP', () => {
  it('passes the raw user text for the first turn title and leaves later turns alone', () => {
    const meta = (frame: unknown) => (Request.parse(frame).params as { _meta?: unknown } | undefined)?._meta
    const { driver, apply, receive } = start()
    const first = driver.send('海水为什么会随深度变冷？')
    expect(meta(first.wire)).toEqual({ antumiUserPrompt: '海水为什么会随深度变冷？' })
    apply({ dir: 'out', at: 20, frame: first.logged })
    receive({ id: 'dsh-prompt-1', result: { stopReason: 'end_turn' } })
    expect(meta(driver.send('再解释一下温跃层').wire)).toBeUndefined()

    const resumed = start({ resume: 'persisted' })
    expect(meta(resumed.driver.send('继续').wire)).toBeUndefined()
  })

  it('reports the title DSH generated for the chat model to the conversation', () => {
    const titles: string[] = []
    const { receive } = start({ onTitle: (title) => titles.push(title) })
    receive({ method: 'session/update', params: { sessionId: 'session', update: { sessionUpdate: 'session_info_update', title: '缓存方案分析', _meta: { antumiTitleModel: { provider: 'qwen-token-plan', model: 'qwen4-max' } } } } })
    receive({ method: 'session/update', params: { sessionId: 'session', update: { sessionUpdate: 'session_info_update', title: '   ' } } })
    expect(titles).toEqual(['缓存方案分析'])
  })

  it('negotiates resume and preserves the original id when the response has none', () => {
    const { driver, receive, opening } = start({ resume: 'persisted' })
    expect(opening).toMatchObject([{ method: 'session/resume', params: { sessionId: 'persisted' } }])
    expect(driver.ready()).toBe(true)
    const restoring = new AcpDriver(dshDialect, 'restore', { cwd: '/project', extraDirs: [], resume: 'persisted' })
    for (const frame of restoring.due()) restoring.apply({ dir: 'out', at: 0, frame })
    restoring.apply({ dir: 'in', at: 1, frame: { id: 'dsh-init', result: initialized } })
    for (const frame of restoring.due()) restoring.apply({ dir: 'out', at: 2, frame })
    restoring.apply({ dir: 'in', at: 3, frame: { id: 'dsh-session', result: { configOptions: configs } } })
    expect(restoring.providerSessionId()).toBe('persisted')
    receive({ method: 'session/update', params: { sessionId: 'session', update: { sessionUpdate: 'usage_update', used: 100, size: 32000 } } })
    expect(items(driver, 'state').at(-1)?.models[0]?.id).toBe(model)
  })

  it('starts a fresh session when the recorded workspace no longer matches', () => {
    const driver = new AcpDriver(dshDialect, 'stage', { cwd: '/new', extraDirs: [], resume: 'persisted' })
    const send = (frame: unknown) => driver.apply({ dir: 'out', at: 0, frame })
    for (const frame of driver.due()) send(frame)
    driver.apply({ dir: 'in', at: 1, frame: { id: 'dsh-init', result: initialized } })
    const opening = driver.due().map((frame) => { send(frame); return Request.parse(frame) })
    const open = opening[0]
    if (!open) throw new Error('no opening frame')
    expect(open.method).toBe('session/resume')
    driver.apply({ dir: 'in', at: 2, frame: { id: open.id, error: { code: -32602, message: 'session/resume: Invalid params: session cwd does not match: /old' } } })
    const retry = driver.due().map((frame) => { send(frame); return Request.parse(frame) })
    const fresh = retry[0]
    if (!fresh) throw new Error('no fallback frame')
    expect(fresh.method).toBe('session/new')
    expect((fresh.params as { cwd: string }).cwd).toBe('/new')
    driver.apply({ dir: 'in', at: 3, frame: { id: fresh.id, result: { sessionId: 'fresh', configOptions: configs } } })
    const query = driver.due().map((frame) => { send(frame); return Request.parse(frame) })
    const q = query[0]
    if (!q) throw new Error('no catalog query')
    driver.apply({ dir: 'in', at: 4, frame: { id: q.id, result: { models: [{ value: model, name: 'Test model', configOptions: [configs[1]] }] } } })
    for (const frame of driver.due()) send(frame)
    expect(driver.ready()).toBe(true)
  })

  it('treats a session held by another writer as lost so Curia can hand off', () => {
    const driver = new AcpDriver(dshDialect, 'stage', { cwd: '/project', extraDirs: [], resume: 'session-65f209e7-8bb0-4f9d-8900-f5557857109b' })
    const send = (frame: unknown) => driver.apply({ dir: 'out', at: 0, frame })
    for (const frame of driver.due()) send(frame)
    driver.apply({ dir: 'in', at: 1, frame: { id: 'dsh-init', result: initialized } })
    const opening = driver.due().map((frame) => { send(frame); return Request.parse(frame) })
    const open = opening[0]
    if (!open) throw new Error('no opening frame')
    expect(open.method).toBe('session/resume')
    driver.apply({ dir: 'in', at: 2, frame: { id: open.id, error: { code: -32602, message: 'session/resume: session "session-65f209e7-8bb0-4f9d-8900-f5557857109b" is already owned by an active write handle' } } })
    expect(driver.sessionLost()).toBe(true)
    expect(driver.failure()).toContain('already owned by an active write handle')
  })

  it('does not treat an ordinary resume failure as a lost session', () => {
    const driver = new AcpDriver(dshDialect, 'stage', { cwd: '/project', extraDirs: [], resume: 'persisted' })
    const send = (frame: unknown) => driver.apply({ dir: 'out', at: 0, frame })
    for (const frame of driver.due()) send(frame)
    driver.apply({ dir: 'in', at: 1, frame: { id: 'dsh-init', result: initialized } })
    const opening = driver.due().map((frame) => { send(frame); return Request.parse(frame) })
    const open = opening[0]
    if (!open) throw new Error('no opening frame')
    driver.apply({ dir: 'in', at: 2, frame: { id: open.id, error: { code: -32603, message: 'session/resume: internal error' } } })
    expect(driver.sessionLost()).toBe(false)
  })

  it('refuses an official ACP without the Curia extension before opening a session', () => {
    const driver = new AcpDriver(dshDialect, 'stage', { cwd: '/project', extraDirs: [], resume: null })
    for (const frame of driver.due()) driver.apply({ dir: 'out', at: 0, frame })
    driver.apply({ dir: 'in', at: 1, frame: { id: 'dsh-init', result: { protocolVersion: 1 } } })
    expect(driver.failure()).toMatch(/运行时版本/)
    expect(driver.due()).toEqual([])
  })

  it('keeps project notes off the logged prompt, and reconstructs a completed turn from its log', () => {
    const { driver, records, stage, receive, apply } = start({ extraDirs: ['/extra'] })
    expect(driver.ready()).toBe(true)
    const message = driver.send('hello')
    expect(JSON.stringify(message.wire)).toContain('/extra')
    expect(JSON.stringify(message.logged)).not.toContain('/extra')
    apply({ dir: 'out', at: 20, frame: message.logged })
    receive({ method: 'session/update', params: { sessionId: 'session', update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'done' } } } })
    receive({ id: 'dsh-prompt-1', result: { stopReason: 'end_turn', usage: { inputTokens: 10, outputTokens: 4, cachedReadTokens: 20 } } })
    expect(items(driver, 'turn').at(-1)).toMatchObject({ state: 'completed', usage: { input: 30, output: 4 } })
    const replay = new AcpDriver(dshDialect, 'stage', stage)
    records.forEach((record) => replay.apply(record))
    expect(replay.items.list()).toEqual(driver.items.list())
  })

  it('retains native background state after the model turn and settles from observed job output', () => {
    const { driver, receive, apply } = start()
    apply({ dir: 'out', at: 20, frame: driver.send('background task').logged })
    const update = (entry: unknown) => receive({ method: 'session/update', params: { sessionId: 'session', update: entry } })
    update({ sessionUpdate: 'tool_call', toolCallId: 'shell', title: 'pwsh', name: 'pwsh', kind: 'execute', rawInput: { command: 'echo OK' } })
    update({ sessionUpdate: 'tool_call_update', toolCallId: 'shell', status: 'completed' })
    update({ sessionUpdate: '_antumi_job_snapshot', callId: 'shell', status: 'running', output: 'first' })
    receive({ id: 'dsh-prompt-1', result: { stopReason: 'end_turn' } })
    expect(items(driver, 'tool').at(-1)).toMatchObject({ background: true, status: 'running', output: 'first' })
    expect(driver.activity()).toBe('running')
    expect(driver.betweenTurns()).toBe(true)
    expect(driver.send('follow up').wire).toMatchObject({ method: 'session/prompt' })
    update({ sessionUpdate: '_antumi_job_snapshot', callId: 'shell', status: 'done', output: 'final output' })
    expect(items(driver, 'tool').at(-1)).toMatchObject({ background: true, status: 'done', output: 'final output' })
    expect(driver.activity()).toBe('idle')
    expect(driver.betweenTurns()).toBe(false)
  })

  it('preserves the final lines of long native background output within its own bound', () => {
    const { driver, receive, apply } = start()
    apply({ dir: 'out', at: 20, frame: driver.send('background task').logged })
    const update = (entry: unknown) => receive({ method: 'session/update', params: { sessionId: 'session', update: entry } })
    update({ sessionUpdate: 'tool_call', toolCallId: 'shell', title: 'pwsh', name: 'pwsh', kind: 'execute', rawInput: { command: 'echo OK' } })
    update({ sessionUpdate: 'tool_call_update', toolCallId: 'shell', status: 'completed' })
    const first = 'a'.repeat(30_000) + '\nSTILL_RUNNING'
    update({ sessionUpdate: '_antumi_job_snapshot', callId: 'shell', status: 'running', output: first })
    expect(items(driver, 'tool').at(-1)?.output).toBe(first)
    const final = 'discarded ' + 'b'.repeat(60_000) + '\nFINAL_RESULT'
    update({ sessionUpdate: '_antumi_job_snapshot', callId: 'shell', status: 'done', output: final })
    const output = items(driver, 'tool').at(-1)?.output ?? ''
    expect(output.length).toBeLessThanOrEqual(48_000)
    expect(output.startsWith('[…]\n')).toBe(true)
    expect(output.endsWith('\nFINAL_RESULT')).toBe(true)
  })

  it('uses the shared question and plan cards and switches policy before accepting a plan', () => {
    const { driver, receive, apply } = start()
    apply({ dir: 'out', at: 20, frame: driver.send('plan').logged })
    receive({ id: 'q', method: '_antumi/question', params: { sessionId: 'session', toolCallId: 'q', questions: [{ id: 'choice', prompt: 'Which?', options: [{ id: 'a', label: 'A' }] }] } })
    expect(items(driver, 'question')).toHaveLength(1)
    expect(driver.respond('string:q', { decision: 'allow', answers: { choice: ['a'] } })).toMatchObject([{ result: { outcome: { outcome: 'answered' } } }])
    receive({ id: 'plan', method: '_antumi/plan', params: { sessionId: 'session', toolCallId: 'p', plan: '# Plan' } })
    const plan = items(driver, 'approval').find(isPlanApproval)
    expect(plan).toMatchObject({ runModes: ['acceptEdits'] })
    expect(() => driver.respond('string:plan', { decision: 'allow', mode: 'ask' })).toThrow(expect.objectContaining({ reason: 'chat-option-invalid', message: expect.stringContaining('自动批准') }))
    const [switchMode] = driver.respond('string:plan', { decision: 'allow' })
    expect(switchMode).toMatchObject({ method: 'session/set_config_option', params: { configId: 'antumi.permissionMode', value: 'acceptEdits' } })
  })

  it('cannot approve a plan in a stage that is only allowed to plan', () => {
    const { driver, receive, apply } = start({ planOnly: true })
    // The initial policy change is acknowledged before the first prompt.
    for (const frame of driver.due()) apply({ dir: 'out', at: 20, frame })
    receive({ id: 'dsh-initial-permissionMode', result: { configOptions: configs.map((entry) => entry.category === 'mode' ? { ...entry, currentValue: 'plan' } : entry) } })
    apply({ dir: 'out', at: 21, frame: driver.send('plan').logged })
    receive({ id: 'plan', method: '_antumi/plan', params: { sessionId: 'session', toolCallId: 'p', plan: '# Plan' } })
    expect(() => driver.respond('string:plan', { decision: 'allow' })).toThrow(/只能规划/)
  })
})
