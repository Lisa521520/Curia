import { describe, expect, it } from 'vitest'
import type { AgentUsage, ResetCreditOutcome, UsageWindow } from '@antumi/protocol'
import { readableUsage, UsageService } from './usage-service'
import { UsageFetchError, type UsageReading } from './usage-source'

const window: UsageWindow = { kind: 'session', model: null, usedPercent: 40, windowMinutes: 300, resetsAt: null }

function setup(claude: () => Promise<UsageReading>) {
  let now = 1_000_000
  const events: AgentUsage[] = []
  const service = new UsageService(
    { claude, codex: async () => ({ signedIn: false }) },
    (usage) => events.push(usage),
    () => now
  )
  return { service, events, advance: (ms: number) => (now += ms) }
}

describe('UsageService', () => {
  it('reads every agent and emits each result', async () => {
    const { service, events } = setup(async () => ({ signedIn: true, windows: [window], plan: 'max' }))
    await service.refresh()
    expect(events.map((e) => [e.agent, e.status])).toEqual([
      ['claude', 'ok'],
      ['codex', 'signed-out']
    ])
    expect(service.list().find((u) => u.agent === 'claude')).toMatchObject({ windows: [window], plan: 'max' })
  })

  it('keeps the last numbers, marked stale, when a refresh fails', async () => {
    let fail = false
    const { service, advance } = setup(async () => {
      if (fail) {
        throw new UsageFetchError('auth-expired', '401')
      }
      return { signedIn: true, windows: [window], plan: null, resetCredits: { available: 1, credits: [{ expiresAt: 5, label: null, clears: [] }], blockedBy: null } }
    })
    await service.refresh()
    fail = true
    advance(60_000)
    const [claude] = await service.refresh()
    expect(claude).toMatchObject({
      status: 'error',
      error: 'auth-expired',
      windows: [window],
      updatedAt: 1_000_000,
      resetCredits: { available: 1, credits: [{ expiresAt: 5, label: null, clears: [] }], blockedBy: null }
    })
  })

  it('answers bursts with the numbers it holds instead of refetching', async () => {
    let calls = 0
    const { service, advance } = setup(async () => {
      calls++
      return { signedIn: true, windows: [], plan: null }
    })
    await Promise.all([service.refresh(), service.refresh()])
    await service.refresh()
    expect(calls).toBe(1)
    advance(30_000)
    await service.refresh()
    expect(calls).toBe(2)
  })

  it('reports unexpected failures as request-failed', async () => {
    const { service } = setup(async () => {
      throw new SyntaxError('bad json')
    })
    const [claude] = await service.refresh()
    expect(claude).toMatchObject({ status: 'error', error: 'request-failed', windows: [] })
  })
})

describe('UsageService.useResetCredit', () => {
  const credits = { available: 1, credits: [{ expiresAt: 5, label: null, clears: [] }], blockedBy: null }

  function withResets(use: (requestId: string) => Promise<ResetCreditOutcome>) {
    let reads = 0
    const used: (string | undefined)[][] = []
    const service = new UsageService(
      {
        claude: async () => ({ signedIn: true, windows: [window], plan: null, resetCredits: credits }),
        codex: async () => {
          reads++
          return { signedIn: true, windows: [window], plan: null, resetCredits: credits }
        }
      },
      () => {},
      () => 1_000_000,
      {
        codex: (requestId, creditId) => {
          used.push([requestId, creditId])
          return use(requestId)
        }
      }
    )
    return { service, used, reads: () => reads }
  }

  it('marks the credits core can spend itself', async () => {
    const { service } = withResets(async () => 'reset')
    await service.refresh()
    expect(service.list().map((u) => [u.agent, u.resetCredits?.usable])).toEqual([
      ['claude', false],
      ['codex', true]
    ])
  })

  it('spends one and reads the usage again at once, throttle or not', async () => {
    const { service, used, reads } = withResets(async () => 'reset')
    await service.refresh()
    expect(await service.useResetCredit('codex', 'request-1', 'credit-1')).toBe('reset')
    expect(used).toEqual([['request-1', 'credit-1']])
    expect(reads()).toBe(2)
  })

  it('reads again after a failed attempt too, and says what to do about it', async () => {
    const { service, reads } = withResets(async () => {
      throw new UsageFetchError('auth-expired', '401')
    })
    await expect(service.useResetCredit('codex', 'request-1')).rejects.toThrow('运行一次 codex')
    expect(reads()).toBe(1)
  })

  it('refuses an agent whose resets only its own app can spend', async () => {
    const { service } = withResets(async () => 'reset')
    await expect(service.useResetCredit('claude', 'request-1')).rejects.toThrow('只能在它自己的应用里使用')
  })
})

describe('UsageService.setGlobalResets', () => {
  const resets = { latest: { kind: 'reset' as const, at: 5, text: 'Done', sourceUrl: null, scheduledFor: null }, upcoming: null, chance48h: 0.2, checkedAt: 6 }

  it("shows the tracker's word with the reading, and keeps it on the readings after", async () => {
    const { service, events, advance } = setup(async () => ({ signedIn: true, windows: [window], plan: null }))
    await service.refresh()
    events.length = 0
    service.setGlobalResets('claude', resets)
    expect(events).toEqual([expect.objectContaining({ agent: 'claude', windows: [window], globalResets: resets })])
    advance(60_000)
    const [claude] = await service.refresh()
    expect(claude?.globalResets).toEqual(resets)
    service.setGlobalResets('claude', null)
    expect(service.list().find((u) => u.agent === 'claude')?.globalResets).toBeNull()
  })
})

describe('UsageService.report', () => {
  it('ignores a report older than the reading it holds, refresh and all', async () => {
    let reads = 0
    const { service, events, advance } = setup(async () => {
      reads++
      return { signedIn: true, windows: [window], plan: 'max' }
    })
    await service.refresh()
    events.length = 0
    advance(60_000)
    // As a stage replayed from its log would report the limit it hit an hour ago.
    service.report('claude', 'default', { at: 1_000_000 - 3_600_000, windows: [{ ...window, usedPercent: 100 }], refresh: true })
    expect(events).toEqual([])
    expect(service.list().find((u) => u.agent === 'claude')?.windows).toEqual([window])
    expect(reads).toBe(1)
  })

  const weekly: UsageWindow = { kind: 'weekly', model: null, usedPercent: 10, windowMinutes: 10_080, resetsAt: null }
  const opus: UsageWindow = { kind: 'weekly', model: 'Opus', usedPercent: 20, windowMinutes: 10_080, resetsAt: null }

  it('replaces only the windows the agent named, and stamps the reading fresh', async () => {
    const { service, events, advance } = setup(async () => ({ signedIn: true, windows: [window, weekly, opus], plan: 'max' }))
    await service.refresh()
    events.length = 0
    advance(5_000)
    const session = { ...window, usedPercent: 55 }
    service.report('claude', 'default', { at: 1_004_000, windows: [session] })
    // Stamped with when the agent said so, not when core passed it on.
    expect(events).toEqual([expect.objectContaining({ agent: 'claude', status: 'ok', plan: 'max', updatedAt: 1_004_000 })])
    // In the place the poll gave it, so the rows a client shows keep their order.
    expect(service.list().find((u) => u.agent === 'claude')?.windows).toEqual([session, weekly, opus])
  })

  it('adds a window the reading did not have after the ones it did', async () => {
    const { service, advance } = setup(async () => ({ signedIn: true, windows: [window, weekly], plan: 'max' }))
    await service.refresh()
    advance(5_000)
    service.report('claude', 'default', { at: 1_004_000, windows: [{ ...opus, usedPercent: 30 }, { ...window, usedPercent: 60 }] })
    expect(service.list().find((u) => u.agent === 'claude')?.windows).toEqual([{ ...window, usedPercent: 60 }, weekly, { ...opus, usedPercent: 30 }])
  })

  it('shows a report from an agent no poll has read yet', () => {
    const { service, events } = setup(async () => ({ signedIn: false }))
    service.report('codex', 'default', { at: 1_000_000, windows: [weekly], plan: 'plus' })
    expect(events).toEqual([expect.objectContaining({ agent: 'codex', status: 'ok', windows: [weekly], plan: 'plus', resetCredits: null })])
  })

  it('asks for a full reading when the report says so, within the usual throttle', async () => {
    let reads = 0
    const { service, events } = setup(async () => {
      reads++
      return { signedIn: true, windows: [window], plan: null }
    })
    service.report('claude', 'default', { at: 1_000_000, windows: [], refresh: true })
    // Joins the refresh the report started rather than reading again.
    await service.refresh()
    expect(reads).toBe(1)
    expect(events.filter((e) => e.agent === 'claude')).toHaveLength(1)
  })

  it('does not revive an account forgotten after a reading, and reports again once a poll reads it anew', async () => {
    let reads = 0
    const { service, events, advance } = setup(async () => {
      reads++
      return { signedIn: true, windows: [window], plan: 'max' }
    })
    await service.refresh()
    events.length = 0
    advance(60_000)
    service.forget('claude', 'default')
    // The stage outlives the account and reports later than the reading that was dropped.
    service.report('claude', 'default', { at: 1_060_000, windows: [{ ...window, usedPercent: 100 }], refresh: true })
    expect(service.list().find((usage) => usage.agent === 'claude')).toBeUndefined()
    expect(events).toEqual([])
    expect(reads).toBe(1)

    // A fresh read brings it back, and its stage may report again.
    advance(60_000)
    await service.refresh()
    expect(service.list().find((usage) => usage.agent === 'claude')).toMatchObject({ updatedAt: 1_120_000, windows: [window] })
    events.length = 0
    advance(5_000)
    service.report('claude', 'default', { at: 1_125_000, windows: [{ ...window, usedPercent: 70 }] })
    expect(events).toEqual([expect.objectContaining({ updatedAt: 1_125_000, windows: [{ ...window, usedPercent: 70 }] })])
  })

  it('drops a late report for an account removed and forgotten, even with no reading held', async () => {
    let accounts = [
      { agent: 'claude' as const, id: 'default', home: undefined as string | undefined },
      { agent: 'claude' as const, id: 'work', home: '/accounts/work' as string | undefined }
    ]
    const reads: Array<string | undefined> = []
    const events: AgentUsage[] = []
    let now = 1_000_000
    const service = new UsageService(
      { claude: async (home) => { reads.push(home); return { signedIn: true, windows: [window], plan: null } } },
      (usage) => events.push(usage),
      () => now,
      {},
      () => accounts
    )
    await service.refresh()
    events.length = 0
    accounts = accounts.filter((account) => account.id !== 'work')
    service.forget('claude', 'work')
    now += 60_000
    // The stage running on the removed account reports on its own time, newer than the dropped reading.
    service.report('claude', 'work', { at: now, windows: [{ ...window, usedPercent: 100 }], refresh: true })
    expect(service.list().map((usage) => usage.account)).toEqual(['default'])
    expect(events).toEqual([])
    expect(reads).toEqual([undefined, '/accounts/work'])

    // Listed again, the account may report again.
    accounts = [...accounts, { agent: 'claude' as const, id: 'work', home: '/accounts/work' as string | undefined }]
    now += 5_000
    service.report('claude', 'work', { at: now, windows: [{ ...window, usedPercent: 35 }] })
    expect(events).toEqual([expect.objectContaining({ agent: 'claude', account: 'work', updatedAt: now, windows: [{ ...window, usedPercent: 35 }] })])
  })

  it('does not let a report recreate a reading for an account a poll no longer keeps', async () => {
    let accounts = [
      { agent: 'claude' as const, id: 'default', home: undefined as string | undefined },
      { agent: 'claude' as const, id: 'work', home: '/accounts/work' as string | undefined }
    ]
    const events: AgentUsage[] = []
    let now = 1_000_000
    const service = new UsageService(
      { claude: async (home) => ({ signedIn: true, windows: [{ ...window, usedPercent: home ? 20 : 10 }], plan: null }) },
      (usage) => events.push(usage),
      () => now,
      {},
      () => accounts
    )
    await service.refresh()
    events.length = 0
    accounts = accounts.filter((account) => account.id !== 'work')
    now += 60_000
    await service.refresh()
    expect(service.list().map((usage) => usage.account)).toEqual(['default'])
    events.length = 0
    service.report('claude', 'work', { at: now, windows: [{ ...window, usedPercent: 100 }], refresh: true })
    expect(service.list().map((usage) => usage.account)).toEqual(['default'])
    expect(events).toEqual([])
  })

  it('lets a still-valid account report late, update, and still ask for a refresh', async () => {
    let reads = 0
    const { service, events, advance } = setup(async () => {
      reads++
      return { signedIn: true, windows: [window], plan: 'max' }
    })
    await service.refresh()
    events.length = 0
    advance(60_000)
    service.report('claude', 'default', { at: 1_060_000, windows: [{ ...window, usedPercent: 80 }], refresh: true })
    expect(events).toEqual([expect.objectContaining({ agent: 'claude', updatedAt: 1_060_000, windows: [{ ...window, usedPercent: 80 }], plan: 'max' })])
    // Joins the refresh the report asked for.
    await service.refresh()
    expect(reads).toBe(2)
  })
})

describe('UsageService accounts', () => {
  it('reads each account in its own folder, tells them apart, and reports to the one a stage ran on', async () => {
    const homes: Array<string | undefined> = []
    const service = new UsageService(
      { claude: async (home) => { homes.push(home); return { signedIn: true, windows: [{ ...window, usedPercent: home ? 90 : 10 }], plan: null } } },
      () => {},
      () => 1_000_000,
      {},
      () => [{ agent: 'claude', id: 'default', home: undefined }, { agent: 'claude', id: 'work', home: '/accounts/claude/work' }]
    )
    await service.refresh()
    expect(homes).toEqual([undefined, '/accounts/claude/work'])
    expect(service.list().map((usage) => [usage.account, usage.windows[0]?.usedPercent])).toEqual([['default', 10], ['work', 90]])
    service.report('claude', 'work', { at: 1_000_000, windows: [{ ...window, usedPercent: 100 }] })
    expect(service.list().map((usage) => [usage.account, usage.windows[0]?.usedPercent])).toEqual([['default', 10], ['work', 100]])
    service.forget('claude', 'work')
    expect(service.list().map((usage) => usage.account)).toEqual(['default'])
  })
})

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((res) => { resolve = res })
  return { promise, resolve }
}

describe('UsageService latest read wins', () => {
  const signedIn = (plan: string): UsageReading => ({ signedIn: true, windows: [window], plan })

  function withPendingReads() {
    const reads: Array<ReturnType<typeof deferred<UsageReading>>> = []
    const { service, events } = setup(() => {
      const read = deferred<UsageReading>()
      reads.push(read)
      return read.promise
    })
    const claudeEvents = () => events.filter((event) => event.agent === 'claude')
    return { service, reads, claudeEvents }
  }

  it('does not let a refresh already under way overwrite the account read that superseded it', async () => {
    const { service, reads, claudeEvents } = withPendingReads()
    const refreshing = service.refresh()
    const reading = service.readAccount('claude', 'default')
    // The sign-in read started second and answers first; the old refresh answers last, signed out.
    reads[1]!.resolve(signedIn('max'))
    await reading
    expect(service.list().find((usage) => usage.agent === 'claude')).toMatchObject({ status: 'ok', plan: 'max', windows: [window] })
    expect(claudeEvents().map((event) => [event.status, event.plan])).toEqual([['ok', 'max']])
    reads[0]!.resolve({ signedIn: false })
    const held = await refreshing
    expect(service.list().find((usage) => usage.agent === 'claude')).toMatchObject({ status: 'ok', plan: 'max', windows: [window] })
    expect(held.find((usage) => usage.agent === 'claude')).toMatchObject({ status: 'ok', plan: 'max' })
    expect(claudeEvents().map((event) => [event.status, event.plan])).toEqual([['ok', 'max']])
  })

  it('lets a refresh started after an account read win when the older read answers last', async () => {
    const { service, reads, claudeEvents } = withPendingReads()
    const reading = service.readAccount('claude', 'default')
    const refreshing = service.refresh()
    reads[1]!.resolve(signedIn('max'))
    const held = await refreshing
    expect(service.list().find((usage) => usage.agent === 'claude')).toMatchObject({ status: 'ok', plan: 'max' })
    expect(held.find((usage) => usage.agent === 'claude')).toMatchObject({ status: 'ok', plan: 'max' })
    reads[0]!.resolve(signedIn('stale'))
    await reading
    expect(service.list().find((usage) => usage.agent === 'claude')).toMatchObject({ status: 'ok', plan: 'max' })
    expect(claudeEvents().map((event) => [event.status, event.plan])).toEqual([['ok', 'max']])
  })

  it('drops a read that answers after a newer read of the same account has started', async () => {
    const { service, reads, claudeEvents } = withPendingReads()
    const reading = service.readAccount('claude', 'default')
    const refreshing = service.refresh()
    // The read started first answers first, before the refresh it was superseded by: it changes nothing.
    reads[0]!.resolve(signedIn('stale'))
    await reading
    expect(service.list().find((usage) => usage.agent === 'claude')).toBeUndefined()
    expect(claudeEvents()).toEqual([])
    reads[1]!.resolve(signedIn('max'))
    await refreshing
    expect(service.list().find((usage) => usage.agent === 'claude')).toMatchObject({ status: 'ok', plan: 'max' })
    expect(claudeEvents().map((event) => [event.status, event.plan])).toEqual([['ok', 'max']])
  })

  it('drops a read still under way when its account is forgotten, and reads it again only when asked anew', async () => {
    let accounts = [{ agent: 'claude' as const, id: 'default', home: undefined as string | undefined }, { agent: 'claude' as const, id: 'work', home: '/accounts/work' as string | undefined }]
    const reads: Array<ReturnType<typeof deferred<UsageReading>>> = []
    const events: AgentUsage[] = []
    const service = new UsageService(
      { claude: () => { const read = deferred<UsageReading>(); reads.push(read); return read.promise } },
      (usage) => events.push(usage),
      () => 1_000_000,
      {},
      () => accounts
    )
    const refreshing = service.refresh()
    accounts = accounts.filter((account) => account.id !== 'work')
    service.forget('claude', 'work')
    reads[1]!.resolve(signedIn('max'))
    reads[0]!.resolve({ signedIn: true, windows: [window], plan: null })
    const held = await refreshing
    expect(held.map((usage) => usage.account)).toEqual(['default'])
    expect(service.list().map((usage) => usage.account)).toEqual(['default'])
    expect(events.map((event) => event.account)).toEqual(['default'])

    // The account comes back: a read asked for now is kept, but one forgotten while under way is not.
    accounts = [...accounts, { agent: 'claude' as const, id: 'work', home: '/accounts/work' as string | undefined }]
    const again = service.readAccount('claude', 'work')
    reads[2]!.resolve(signedIn('max'))
    await again
    expect(service.list().map((usage) => usage.account)).toEqual(['default', 'work'])
    const forgotten = service.readAccount('claude', 'work')
    service.forget('claude', 'work')
    reads[3]!.resolve(signedIn('max'))
    await forgotten
    expect(service.list().map((usage) => usage.account)).toEqual(['default'])
    expect(events.map((event) => event.account)).toEqual(['default', 'work'])
  })
})

describe('readableUsage', () => {
  const monthly: UsageWindow = { kind: 'monthly', model: null, usedPercent: 9, windowMinutes: 43_200, resetsAt: null }
  const entry = (agent: AgentUsage['agent'], windows: UsageWindow[]): AgentUsage => ({ agent, status: 'ok', windows, plan: null, error: null, updatedAt: 0, resetCredits: null })
  const list = [entry('claude', [window]), entry('cursor', [monthly])]

  it("keeps a reading in a kind the client never named from it, and remembers what it named", () => {
    const older = new Set(['session', 'weekly'])
    expect(readableUsage(older, undefined, list).map((e) => e.agent)).toEqual(['claude'])
    const newer = new Set(['session', 'weekly'])
    expect(readableUsage(newer, ['session', 'weekly', 'monthly'], list).map((e) => e.agent)).toEqual(['claude', 'cursor'])
    // A later call that names nothing (usage.refresh from the same client) keeps what it named.
    expect(readableUsage(newer, undefined, list).map((e) => e.agent)).toEqual(['claude', 'cursor'])
  })
})
