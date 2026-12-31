// Modified for Curia; see MODIFICATIONS.md.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import type { AgentKind, AgentUsage, ResetCredits } from '@antumi/protocol'
import { useCore } from '../core-store'
import { DEFAULT_PREFERENCES, usePreferences } from '../preferences'
import { ResetCreditList, UsageBar, cardShouldDismissAfterSpend, spendReducer, spendingForAccount, type Spending } from './UsageBar'

vi.hoisted(() => {
  vi.stubGlobal('window', { antumi: undefined, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel' })
})

vi.mock('zustand', async (importOriginal) => {
  const zustand = await importOriginal<typeof import('zustand')>()
  return { ...zustand, create: <T>() => (initializer: StateCreator<T>) => {
    const store = zustand.create(initializer)
    return Object.assign((selector: (state: T) => unknown) => selector(store.getState()), store)
  } }
})

const reading = (agent: AgentKind, status: AgentUsage['status'] = 'ok'): AgentUsage => ({ agent, status, plan: null, error: null, updatedAt: Date.now(), resetCredits: null, windows: [] })
const render = () => renderToStaticMarkup(createElement(UsageBar))

beforeEach(() => {
  useCore.setState({ ...useCore.getInitialState(), usage: { claude: reading('claude'), codex: reading('codex') } }, true)
  usePreferences.setState({ ...DEFAULT_PREFERENCES, quotaAdvice: false }, true)
})

describe('status bar usage visibility', () => {
  it('shows every reported Agent by default and hides only the selected one', () => {
    expect(render()).toContain('aria-label="Claude Code"')
    expect(render()).toContain('aria-label="Codex"')
    const usage = useCore.getState().usage
    usePreferences.setState({ hiddenUsageAgents: ['claude'] })
    expect(render()).not.toContain('Claude Code')
    expect(render()).toContain('aria-label="Codex"')
    expect(useCore.getState().usage).toBe(usage)
  })

  it('renders nothing when every reported Agent is hidden, without a sign-in warning', () => {
    usePreferences.setState({ hiddenUsageAgents: ['claude', 'codex'] })
    expect(render()).toBe('')
  })

  it('keeps individual choices when the main switch is turned off and back on', () => {
    usePreferences.setState({ showUsage: false, hiddenUsageAgents: ['claude'] })
    expect(render()).toBe('')
    usePreferences.setState({ showUsage: true })
    expect(render()).not.toContain('Claude Code')
    expect(render()).toContain('aria-label="Codex"')
  })

  it('does not display a stale quota error for a missing or disabled runner', () => {
    useCore.setState({
      usage: { claude: reading('claude', 'error'), codex: reading('codex') },
      environment: { checks: [{ tool: 'claude', status: 'missing', path: null, version: null, signedIn: null }, { tool: 'codex', status: 'ok', path: 'codex', version: null, signedIn: null }], searchPath: [], checkedAt: 0 }
    })
    expect(render()).not.toContain('Claude Code')
    expect(render()).toContain('Codex')
    usePreferences.setState({ disabledAgents: ['codex'] })
    expect(render()).toBe('')
  })

  it('only names visible Agents in a sign-in hint', () => {
    useCore.setState({ usage: { claude: reading('claude', 'signed-out'), codex: reading('codex', 'signed-out') } })
    usePreferences.setState({ hiddenUsageAgents: ['claude'] })
    expect(render()).toContain('未检测到 Codex 的登录')
    expect(render()).not.toContain('Claude Code')
  })
})

describe('dismissing the usage card after a reset card is spent', () => {
  it('closes a hover card once the spend is done, unless it is pinned or the pointer stayed', () => {
    expect(cardShouldDismissAfterSpend({ phase: 'done' }, false, false)).toBe(true)
    expect(cardShouldDismissAfterSpend({ phase: 'done' }, true, false)).toBe(false)
    expect(cardShouldDismissAfterSpend({ phase: 'done' }, false, true)).toBe(false)
    expect(cardShouldDismissAfterSpend({ phase: 'pending' }, false, false)).toBe(false)
    expect(cardShouldDismissAfterSpend({ phase: 'confirm' }, false, false)).toBe(false)
    expect(cardShouldDismissAfterSpend({ phase: 'failed' }, false, false)).toBe(false)
    expect(cardShouldDismissAfterSpend(null, false, false)).toBe(false)
  })
})

describe('reset-card spending stays with its account', () => {
  const creditsFor = (id: string): ResetCredits => ({
    available: 1,
    credits: [{ id, expiresAt: Date.now() + 86_400_000, label: 'Full reset', clears: ['weekly'] }],
    blockedBy: null,
    usable: true
  })
  const accountUsage = (account: string): AgentUsage => ({ ...reading('codex'), account, resetCredits: creditsFor(`credit-${account}`) })
  const renderCredits = (usage: AgentUsage, spending: Spending | null) => renderToStaticMarkup(createElement(ResetCreditList, {
    usage, credits: usage.resetCredits ?? creditsFor('credit-a'), now: Date.now(), spending, onSpend: () => {}, onChange: () => {}
  }))

  it("keeps A's question off B's card and leaves B usable", () => {
    const asked = spendReducer({}, { type: 'ask', account: 'a', creditId: 'credit-a' })
    expect(spendingForAccount(asked, 'b')).toBeNull()
    expect(renderCredits(accountUsage('a'), spendingForAccount(asked, 'a'))).toContain('确认使用')
    const onB = renderCredits(accountUsage('b'), spendingForAccount(asked, 'b'))
    expect(onB).not.toContain('确认使用')
    expect(onB).not.toContain('disabled=""')
    expect(onB.match(/>使用</g)).toHaveLength(1)
    // Leaving A drops the question; returning to A does not bring it back.
    const left = spendReducer(asked, { type: 'leave', account: 'a' })
    expect(spendingForAccount(left, 'a')).toBeNull()
    expect(renderCredits(accountUsage('a'), spendingForAccount(left, 'a'))).not.toContain('确认使用')
  })

  it("keeps A's failure off B's card, and retry stays with A", () => {
    const attempted = spendReducer({}, { type: 'begin', account: 'a', requestId: 'r-a', creditId: 'credit-a' })
    const failed = spendReducer(attempted, { type: 'fail', account: 'a', requestId: 'r-a', error: 'card spend failed', creditId: 'credit-a' })
    const onA = renderCredits(accountUsage('a'), spendingForAccount(failed, 'a'))
    expect(onA).toContain('card spend failed')
    expect(onA).toContain('重试')
    const onB = renderCredits(accountUsage('b'), spendingForAccount(failed, 'b'))
    expect(onB).not.toContain('card spend failed')
    expect(onB).not.toContain('重试')
    expect(onB).not.toContain('disabled=""')
    expect(onB.match(/>使用</g)).toHaveLength(1)
    // A late failure from the previous attempt cannot replace a newer one.
    const retried = spendReducer(failed, { type: 'begin', account: 'a', requestId: 'r-a2', creditId: 'credit-a' })
    expect(spendReducer(retried, { type: 'fail', account: 'a', requestId: 'r-a', error: 'too late' })).toBe(retried)
    // Switching away drops the failure instead of leaving a stale retry for A.
    expect(spendingForAccount(spendReducer(failed, { type: 'leave', account: 'a' }), 'a')).toBeNull()
  })

  it("settles A's in-flight spend on A, never on B", () => {
    const pending = spendReducer({}, { type: 'begin', account: 'a', requestId: 'r-a', creditId: 'credit-a' })
    expect(renderCredits(accountUsage('a'), spendingForAccount(pending, 'a'))).toContain('正在使用重置卡')
    const onB = renderCredits(accountUsage('b'), spendingForAccount(pending, 'b'))
    expect(onB).not.toContain('正在使用重置卡')
    expect(onB).not.toContain('disabled=""')
    // B can ask about its own card while A's request is still in flight.
    const askedB = spendReducer(pending, { type: 'ask', account: 'b', creditId: 'credit-b' })
    expect(spendingForAccount(askedB, 'a')).toMatchObject({ phase: 'pending', account: 'a', requestId: 'r-a' })
    expect(spendingForAccount(askedB, 'b')).toMatchObject({ phase: 'confirm', account: 'b', creditId: 'credit-b' })
    const settled = spendReducer(askedB, { type: 'settle', account: 'a', requestId: 'r-a', outcome: 'reset' })
    expect(spendingForAccount(settled, 'a')).toMatchObject({ phase: 'done', account: 'a', outcome: 'reset' })
    expect(spendingForAccount(settled, 'b')).toMatchObject({ phase: 'confirm', account: 'b', creditId: 'credit-b' })
    const onBAfter = renderCredits(accountUsage('b'), spendingForAccount(settled, 'b'))
    expect(onBAfter).not.toContain('已使用一张重置卡，额度已恢复')
    expect(onBAfter).toContain('确认使用')
    expect(renderCredits(accountUsage('a'), spendingForAccount(settled, 'a'))).toContain('已使用一张重置卡，额度已恢复')
    // Replies for another request or another account leave current state untouched.
    expect(spendReducer(settled, { type: 'settle', account: 'a', requestId: 'other', outcome: 'reset' })).toBe(settled)
    expect(spendReducer(settled, { type: 'settle', account: 'b', requestId: 'r-a', outcome: 'reset' })).toBe(settled)
  })

  it('keeps a finished outcome only until its card closes, while an in-flight request survives reopening', () => {
    // A reply without a pending request to settle is ignored.
    expect(spendReducer({}, { type: 'settle', account: 'a', requestId: 'r-a', outcome: 'reset' })).toEqual({})
    const settled = spendReducer(spendReducer({}, { type: 'begin', account: 'a', requestId: 'r-a', creditId: 'credit-a' }), { type: 'settle', account: 'a', requestId: 'r-a', outcome: 'reset' })
    expect(renderCredits(accountUsage('a'), spendingForAccount(settled, 'a'))).toContain('已使用一张重置卡，额度已恢复')
    expect(spendingForAccount(spendReducer(settled, { type: 'close' }), 'a')).toBeNull()
    const pending = spendReducer({}, { type: 'begin', account: 'a', requestId: 'r-a' })
    expect(spendingForAccount(spendReducer(pending, { type: 'close' }), 'a')).toMatchObject({ phase: 'pending', account: 'a', requestId: 'r-a' })
    // Cancelling clears a question, and never drops a request already in flight.
    const asked = spendReducer({}, { type: 'ask', account: 'a', creditId: 'credit-a' })
    expect(spendReducer(asked, { type: 'cancel', account: 'a' })).toEqual({})
    expect(spendingForAccount(spendReducer(pending, { type: 'cancel', account: 'a' }), 'a')).toMatchObject({ phase: 'pending' })
  })
})
