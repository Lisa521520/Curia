// Modified for Curia; see MODIFICATIONS.md.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Conversation, type HistoryQuery } from '@antumi/protocol'
import { HistoryConsent, historyUnattended, type HistorySubject } from './history-consent'
import type { Connection } from './rpc-server'

const CHAT = '00000000-0000-4000-8000-000000000001'
const TARGET = '00000000-0000-4000-8000-000000000002'
const list = { kind: 'list', query: 'needle', from: 10, to: 12, limit: 5 } as const
const read = { kind: 'read', id: 'antumi://conversation/' + TARGET, from: 4, to: 7, maxChars: 4700 } as const

function connection() {
  const closing = new Set<() => void>()
  const value: Connection = {
    attached: new Set(), watching: new Set(), browsing: new Set(), wiring: new Set(), usageKinds: new Set(),
    notify() {}, onClose: (fn) => { closing.add(fn); return () => { closing.delete(fn) } },
    close: () => { closing.forEach((fn) => fn()) }
  }
  return value
}

function fixture() {
  let subject: HistorySubject | null = {
    agent: 'dsh', conversationId: CHAT, conversationTitle: '来源会话', stageId: 'stage-1', sessionId: 'session-1',
    turnRef: 'turn-1', providerName: '选中的服务商', model: 'selected-model', unattended: false
  }
  const owner = connection()
  const desktop = connection()
  const desktops = new Set([desktop])
  const changed = vi.fn()
  const dependencies = {
    changed, desktopConnected: (candidate?: Connection) => candidate ? desktops.has(candidate) : desktops.size > 0,
    subject: () => subject, owns: vi.fn(async (_subject: HistorySubject, _pid: number, _signal: AbortSignal): Promise<boolean> => true),
    record: vi.fn((id: string) => id !== TARGET ? null : {
      recordId: TARGET, recordTitle: '目标标题', recordKind: 'conversation' as const, linkedConversationId: null
    }),
    list: vi.fn(() => ({ text: 'list-private' })), read: vi.fn(() => ({ text: 'read-private' }))
  }
  const consent = new HistoryConsent(dependencies, 10_000)
  return {
    consent, owner, desktop, desktops, ...dependencies,
    run: (query: HistoryQuery = read) => consent.query(owner, CHAT, 9001, query),
    update: (patch: Partial<HistorySubject>) => { if (subject) subject = { ...subject, ...patch } }
  }
}

afterEach(() => vi.useRealTimers())

describe('history consent', () => {
  it('asks before opening a body and limits consent to the specified operation, record and date range', async () => {
    const { consent, desktop, changed, run, record, read: body, list: listing, owns } = fixture()
    const first = run()
    const second = run(list)
    await vi.waitFor(() => expect(consent.pending()).toHaveLength(2))
    expect(body).not.toHaveBeenCalled()
    expect(listing).not.toHaveBeenCalled()
    expect(record).toHaveBeenCalledExactlyOnceWith(TARGET)
    const request = consent.pending().find((each) => each.scope.kind === 'read')!
    const other = consent.pending().find((each) => each.scope.kind === 'list')!
    expect(request).toMatchObject({
      conversationId: CHAT, conversationTitle: '来源会话', agent: 'dsh', providerName: '选中的服务商', model: 'selected-model',
      scope: { kind: 'read', recordId: TARGET, recordKind: 'conversation', recordTitle: '目标标题', from: 4, to: 7, maxChars: 4700 }
    })
    expect(other.scope).toEqual({ kind: 'list', searching: true, from: 10, to: 12, limit: 5 })
    expect(JSON.stringify(other)).not.toContain('needle')
    consent.decide(request.requestId, true, desktop)
    consent.decide(other.requestId, false, desktop)
    expect(await first).toEqual({ text: 'read-private' })
    expect(await second).toMatchObject({ isError: true })
    expect(body).toHaveBeenCalledExactlyOnceWith(CHAT, expect.objectContaining({ recordId: TARGET }), read)
    expect(listing).not.toHaveBeenCalled()
    expect(owns).toHaveBeenCalledTimes(3)
    expect(changed).toHaveBeenCalledTimes(4)
    expect(() => consent.decide(request.requestId, true, desktop)).toThrow()
  })

  it('asks for a decision without telling the requester whether an id matches, and never substitutes a later result', async () => {
    const { consent, desktop, run, record, read: body } = fixture()
    record.mockReturnValueOnce(null)
    const initial = run()
    await vi.waitFor(() => expect(consent.pending()).toHaveLength(1))
    expect(consent.pending()[0]?.scope).toMatchObject({ kind: 'read', unresolved: true, recordId: TARGET, recordTitle: '' })
    consent.decide(consent.pending()[0]!.requestId, true, desktop)
    expect(await initial).toMatchObject({ isError: true, text: expect.stringContaining('找不到唯一匹配') })
    expect(record).toHaveBeenCalledExactlyOnceWith(TARGET)
    expect(body).not.toHaveBeenCalled()

    const missing = run({ ...read, id: 'unknown/private/id' })
    const present = run()
    await vi.waitFor(() => expect(consent.pending()).toHaveLength(2))
    for (const each of consent.pending()) consent.decide(each.requestId, false, desktop)
    expect(await missing).toEqual(await present)
    expect(body).not.toHaveBeenCalled()
  })

  it.each(['turn', 'stage', 'stop', 'disable', 'requester-disconnect', 'desktop-disconnect'] as const)('denies pending access after %s', async (reason) => {
    const { consent, desktop, desktops, owner, update, run, read: body } = fixture()
    const result = run()
    await vi.waitFor(() => expect(consent.pending()).toHaveLength(1))
    const request = consent.pending()[0]!
    switch (reason) {
      case 'turn': update({ turnRef: 'later' }); consent.sweep(); break
      case 'stage': update({ stageId: 'later' }); consent.sweep(); break
      case 'stop': consent.cancel(CHAT); break
      case 'disable': consent.setMode('off'); break
      case 'requester-disconnect': owner.close?.(); break
      case 'desktop-disconnect': desktops.delete(desktop); consent.sweep(); break
    }
    expect(await result).toMatchObject({ isError: true })
    expect(consent.pending()).toHaveLength(0)
    expect(() => consent.decide(request.requestId, true, desktop)).toThrow()
    expect(body).not.toHaveBeenCalled()
  })

  it('expires a decision before returning any history', async () => {
    vi.useFakeTimers()
    const { consent, run, read: body } = fixture()
    const result = run()
    await vi.advanceTimersByTimeAsync(0)
    expect(consent.pending()).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(10_001)
    expect(await result).toMatchObject({ isError: true })
    expect(consent.pending()).toHaveLength(0)
    expect(body).not.toHaveBeenCalled()
  })

  it.each(['revoked', 'owner-changed', 'desktop-left'] as const)('revalidates after a decision if %s', async (reason) => {
    const { consent, desktop, desktops, run, owns, read: body } = fixture()
    let resume: ((value: boolean) => void) | undefined
    owns.mockImplementationOnce(async () => true).mockImplementationOnce(() => new Promise((resolve) => { resume = resolve }))
    const result = run()
    await vi.waitFor(() => expect(consent.pending()).toHaveLength(1))
    consent.decide(consent.pending()[0]!.requestId, true, desktop)
    await vi.waitFor(() => expect(resume).toBeDefined())
    if (reason === 'revoked') { consent.setMode('off'); consent.setMode('ask') }
    if (reason === 'desktop-left') desktops.delete(desktop)
    resume?.(reason !== 'owner-changed')
    expect(await result).toMatchObject({ isError: true })
    expect(body).not.toHaveBeenCalled()
  })

  it('shares one deadline between approval and a stalled daemon reply', async () => {
    vi.useFakeTimers()
    const { consent, run, owns, desktop, read: body } = fixture()
    let stopped: AbortSignal | undefined
    owns.mockImplementationOnce(async () => true).mockImplementationOnce((_subject, _pid, signal) => {
      stopped = signal
      return new Promise<boolean>(() => {})
    })
    const result = run()
    await vi.advanceTimersByTimeAsync(7800)
    consent.decide(consent.pending()[0]!.requestId, true, desktop)
    await vi.advanceTimersByTimeAsync(2201)
    expect(await result).toMatchObject({ isError: true })
    expect(stopped?.aborted).toBe(true)
    expect(body).not.toHaveBeenCalled()
  })

  it('returns immediately on revoke even if the first ownership check never answers', async () => {
    const { consent, run, owns, read: body } = fixture()
    const signals: AbortSignal[] = []
    owns.mockImplementation((_subject, _pid, signal) => {
      signals.push(signal)
      return new Promise<boolean>(() => {})
    })
    const result = run()
    consent.setMode('off')
    expect(await result).toMatchObject({ isError: true })
    expect(signals[0]?.aborted).toBe(true)
    expect(body).not.toHaveBeenCalled()
  })

  it('requires owned processes, never queues an unattended request, and disables access on request', async () => {
    const { consent, run, owns, update, record, read: body } = fixture()
    owns.mockResolvedValueOnce(false)
    expect(await run()).toMatchObject({ isError: true })
    update({ unattended: true })
    expect(await run()).toMatchObject({ isError: true })
    expect(consent.pending()).toHaveLength(0)
    expect(record).not.toHaveBeenCalled()
    expect(body).not.toHaveBeenCalled()
    consent.setMode('all')
    expect(await run()).toMatchObject({ text: 'read-private' })
    consent.setMode('off')
    expect(await run()).toMatchObject({ isError: true })
    expect(body).toHaveBeenCalledTimes(1)
  })
})


it('inherits unattended state through delegate parents, squad leadership and the caller of the squad', () => {
  const ids = Array.from({ length: 5 }, (_, i) => '00000000-0000-4000-8000-00000000000' + i)
  const [root, leader, member, delegate, other] = ids
  const make = (id: string | undefined, extra: Record<string, unknown> = {}) => Conversation.parse({
    id, title: 'Test', titleLocked: false, agent: 'dsh', workspacePath: '/tmp', projectPaths: [],
    managedWorkspace: true, sessionId: null, createdAt: 1, updatedAt: 1, ...extra
  })
  const first = make(delegate, { parentConversationId: member })
  const records = [make(root), make(leader, { taskId: 'task' }), make(member, { squadRunId: other }), first]
  const ancestry = {
    get: (id: string) => records.find((record) => record.id === id) ?? null,
    unattended: (id: string) => id === root, squadLeader: () => leader ?? null, teamCaller: () => root ?? null
  }
  expect(historyUnattended(first, ancestry)).toBe(true)
  expect(historyUnattended(first, { ...ancestry, unattended: () => false })).toBe(false)
  expect(historyUnattended(first, { ...ancestry, squadLeader: () => null })).toBe(true)
  expect(historyUnattended(first, { ...ancestry, teamCaller: () => delegate ?? null })).toBe(true)
})
