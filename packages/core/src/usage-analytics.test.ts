// Modified for Curia; see MODIFICATIONS.md.
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, describe, expect, it } from 'vitest'
import type { AgentAccounts, ConversationStage } from '@antumi/protocol'
import { TaskStore } from './task-store'
import { UsageAnalytics } from './usage-analytics'
import { emptyParser, usageEvent } from './usage-events'

const now = Date.parse('2026-10-22T12:00:00Z')
const accounts: AgentAccounts = { accounts: [{ agent: 'codex', id: 'work', label: null, email: 'work@example.test', plan: null, signedIn: true, createdAt: 0 }], active: { codex: 'work' }, autoSwitch: true }
const stage: ConversationStage = { id: '00000000-0000-4000-8000-000000000001', conversationId: '00000000-0000-4000-8000-000000000002', agent: 'codex', providerSessionId: 'session', sessionId: null,
  receivedSequence: 0, startedAt: now - 2000, endedAt: null, exitCode: null, account: 'work' }
const cleanups: Array<() => Promise<void>> = []
afterEach(async () => { for (const close of cleanups.splice(0)) await close() })
async function setup(stages: ConversationStage[] = []) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'antumi-usage-ledger-')), file = path.join(root, 'antumi.db')
  const tasks = new TaskStore(file)
  const ledger = new UsageAnalytics(file, { roots: () => [{ agent: 'claude', home: root }], opencode: () => [], accounts: () => accounts,
    stages: () => stages, changed: () => {} }, () => now)
  cleanups.push(async () => { await ledger.close(); tasks.close(); await rm(root, { recursive: true, force: true }) })
  return { root, ledger }
}
const event = (id: string, at = now - 1000) => usageEvent('codex', id, at, { session: 'session', model: null, cwd: '/project', turn: 'turn' }, { input: 10, output: 2 })
const filter = { range: 7, timeZone: 'Asia/Shanghai' }

describe('usage ledger', () => {
  it('deduplicates shared and forked transcripts and attributes separate stages within the same session', async () => {
    const old = { ...stage, id: 'old-stage', account: 'personal', startedAt: now - 10_000, endedAt: now - 5000 }
    const { ledger } = await setup([old, stage])
    ledger.put('one', [event('old', now - 7000), event('new')])
    ledger.put('copy', [event('old', now - 7000), event('new')])
    expect(ledger.history(filter).totals).toMatchObject({ requests: 2, input: 20, output: 4, costUsd: null, priced: 0 })
    expect(ledger.history(filter).accounts.map((row) => row.account).sort()).toEqual(['personal', 'work'])
    expect(ledger.history({ ...filter, source: 'external' }).totals.requests).toBe(0)
  })
  it('does not change old external usage when the session is later imported or resumed', async () => {
    const { ledger } = await setup([stage])
    ledger.put('history', [event('outside', now - 20_000), event('inside')])
    expect(ledger.history({ ...filter, source: 'external' }).accounts).toMatchObject([{ account: null, input: 10 }])
    expect(ledger.history({ ...filter, source: 'antumi' }).accounts).toMatchObject([{ account: 'work', input: 10 }])
  })
  it('keeps the final streamed usage when an earlier fork copy sorts before the original', async () => {
    const { ledger } = await setup()
    ledger.put('a-copy', [{ ...event('request'), output: 1 }])
    ledger.put('z-original', [{ ...event('request'), output: 5 }])
    expect(ledger.history(filter).totals).toMatchObject({ requests: 1, output: 5 })
  })
  it('reconciles a live turn with its eventual native events without adding both', async () => {
    const { ledger } = await setup([stage])
    ledger.observe(stage, [{ kind: 'turn', id: 'turn:one', at: now, stageId: stage.id, revision: 1, state: 'completed', error: null, durationMs: 2000,
      providerRef: 'turn', metering: { models: [{ model: null, input: 20, output: 4, cacheRead: null, cacheWrite: null, cacheWrite1h: null, costUsd: null }], calls: 2, callsEstimated: false, reportedCostUsd: null } }])
    ledger.put('native', [event('one')])
    expect(ledger.history(filter).totals).toMatchObject({ input: 20, output: 4 })
    ledger.put('native', [event('two', now - 500)])
    expect(ledger.history(filter).totals).toMatchObject({ requests: 2, input: 20, output: 4 })
  })
  it.each([true, false])('never uses the second turn’s native usage to replace the first (matching IDs: %s)', async (matchingIds) => {
    const earlier = { ...stage, startedAt: now - 6000 }
    const { ledger } = await setup([earlier])
    ledger.observe(earlier, [100, 200].map((input, index) => ({
      kind: 'turn' as const, id: `live-${index}`, at: now - 3000 + index * 2000,
      stageId: stage.id, revision: 1, state: 'completed' as const, error: null, durationMs: 1750,
      providerRef: `turn-${index}`, metering: {
        models: [{ model: null, input, output: 10, cacheRead: null, cacheWrite: null, cacheWrite1h: null, costUsd: null }],
        calls: 1, callsEstimated: false, reportedCostUsd: null
      }
    })))
    const transcript = (index: number, at: number, input: number) => usageEvent('codex', `native-${index}`, at, {
      session: 'session', model: null, cwd: '/project', turn: matchingIds ? `turn-${index}` : `provider-${index}`
    }, { input, output: 10 })
    ledger.put('history', [transcript(1, now - 1200, 200)])
    expect(ledger.history(filter).totals).toMatchObject({ requests: 2, input: 300, output: 20 })
    expect(ledger.events(0).map(({ id }) => id).sort()).toEqual([`live:${stage.id}/live-0/0`, 'native-1'])
    ledger.put('history', [transcript(0, now - 3100, 100)])
    expect(ledger.events(0).map(({ id }) => id).sort()).toEqual(['native-0', 'native-1'])
    expect(ledger.history(filter).totals).toMatchObject({ requests: 2, input: 300, output: 20 })
  })
  it('excludes session aggregates from time and model totals rather than assigning them to the last day', async () => {
    const { ledger } = await setup()
    ledger.put('session-db', [{ ...event('aggregate'), precision: 'session', input: 1000 }])
    expect(ledger.history(filter)).toMatchObject({ totals: { input: 0, requests: 0 }, unallocated: { input: 1000 }, models: [] })
  })
  it('groups filtered requests at local midnight and keeps empty days and session totals separate', async () => {
    const { ledger } = await setup()
    const midnight = Date.parse('2026-10-21T16:00:00Z')
    const before = { ...event('before', midnight - 1), costUsd: 0.25, costKind: 'reported' as const, cacheRead: 3 }
    const after = { ...event('after', midnight), costUsd: 0, costKind: 'estimated' as const, cacheWrite: 4 }
    ledger.put('history', [
      before, after, { ...event('aggregate'), precision: 'session', input: 1000 },
      event('too-early', Date.parse('2026-10-19T15:59:59.999Z')),
      { ...event('account'), account: 'work' }, { ...event('identity'), identity: 'other' },
      { ...event('model'), model: 'other' }, { ...event('source'), source: 'antumi' }, { ...event('agent'), agent: 'claude' }
    ])
    ledger.put('copy', [after])
    const selected = { range: 3, agent: 'codex', account: null, identity: null, model: null, source: 'external' } as const
    const local = ledger.history({ ...selected, timeZone: 'Asia/Shanghai' })
    expect(local.totals).toEqual({ requests: 2, input: 20, output: 4, cacheRead: 3, cacheWrite: 4, costUsd: 0.25, reportedUsd: 0.25, estimatedUsd: 0, priced: 2 })
    expect(local.unallocated).toMatchObject({ requests: 1, input: 1000 })
    expect(local.days).toMatchObject([
      { day: '2026-10-20', requests: 0, costUsd: null },
      { day: '2026-10-21', requests: 1, reportedUsd: 0.25, estimatedUsd: null, cacheRead: 3 },
      { day: '2026-10-22', requests: 1, reportedUsd: null, estimatedUsd: 0, cacheWrite: 4 }
    ])
    expect(local.models).toEqual([{ agent: 'codex', model: null, ...local.totals }])
    expect(local.accounts).toEqual([{ agent: 'codex', account: null, identity: null, ...local.totals }])
    expect(local.sessions).toEqual([{ agent: 'codex', session: 'session', cwd: '/project', at: midnight, ...local.totals }])
    const utc = ledger.history({ ...selected, timeZone: 'UTC' })
    expect(utc.days.map((day) => day.requests)).toEqual([0, 2, 0])
    expect(utc.totals).toEqual(local.totals)
  })
  it('keeps an unambiguous reported amount even when the model cannot be priced, but never prices a provider route', async () => {
    const { ledger } = await setup()
    const metering = { models: [{ model: null, input: 10, output: 2, cacheRead: null, cacheWrite: null, cacheWrite1h: null, costUsd: null }], reportedCostUsd: 0.2, calls: 1, callsEstimated: false }
    ledger.quick({ id: 'one', agent: 'codex', account: null, identity: null, startedAt: now, metering, unpriced: false })
    ledger.quick({ id: 'two', agent: 'codex', account: null, identity: null, startedAt: now, metering, unpriced: true })
    expect(ledger.history(filter).totals).toMatchObject({ requests: 2, priced: 1, reportedUsd: 0.2, costUsd: 0.2, input: 20 })
  })
  it('trims records past the retention window on scan, keeping everything the views can still show', async () => {
    const { ledger } = await setup()
    const day = 86_400_000
    ledger.put('old', [event('ancient', now - 120 * day)])
    ledger.put('edge', [event('within', now - 89 * day)])
    ledger.put('recent', [event('fresh')])
    await ledger.scan()
    expect(ledger.events(0).map((each) => each.id).sort()).toEqual(['fresh', 'within'])
  })
  it('reclaims checkpoints of files that are gone while keeping live ones', async () => {
    const { root, ledger } = await setup()
    const db = new DatabaseSync(path.join(root, 'antumi.db'))
    const checkpoint = { size: 1, mtime: 1, fileId: '1/1', offset: 1, head: '', boundary: '', state: emptyParser(), skipping: false }
    db.prepare('INSERT INTO usage_scan_files(file,data) VALUES (?,?)').run(path.join(root, 'gone.jsonl'), JSON.stringify(checkpoint))
    db.close()
    await mkdir(path.join(root, 'projects'), { recursive: true })
    await writeFile(path.join(root, 'projects', 'live.jsonl'), `${JSON.stringify({ type: 'assistant', sessionId: 'outside', timestamp: new Date(now).toISOString(),
      message: { id: 'msg', model: 'claude-sonnet-5-5', usage: { input_tokens: 7, output_tokens: 3 } } })}\n`)
    await ledger.scan()
    const check = new DatabaseSync(path.join(root, 'antumi.db'), { readOnly: true })
    try {
      expect(check.prepare('SELECT file FROM usage_scan_files').all().map((row) => String(row.file))).toEqual([path.join(root, 'projects', 'live.jsonl')])
    } finally { check.close() }
  })
  it('runs the packaged-worker entry contract against an isolated transcript home', async () => {
    const { root, ledger } = await setup()
    await mkdir(path.join(root, 'projects'), { recursive: true })
    await writeFile(path.join(root, 'projects', 'test.jsonl'), `${JSON.stringify({ type: 'assistant', sessionId: 'outside', timestamp: new Date(now).toISOString(),
      message: { id: 'msg', model: 'claude-sonnet-5-5', usage: { input_tokens: 7, output_tokens: 3 } } })}\n`)
    await ledger.scan()
    expect(ledger.status().errors).toEqual([])
    expect(ledger.history(filter).totals).toMatchObject({ input: 7, output: 3 })
    await ledger.scan()
    expect(ledger.history(filter).totals.requests).toBe(1)
  })
})
