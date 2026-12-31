// Modified for Curia; see MODIFICATIONS.md.
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import type { AgentKind, AgentUsage, ResetCredits } from '@antumi/protocol'
import { useCore } from '../core-store'
import { DEFAULT_PREFERENCES, usePreferences } from '../preferences'
import { ResetCreditList, UsageBar, cardShouldDismissAfterSpend, spendHoldsCard, spendReducer, spendRequest, spendingForAccount, type Spending } from './UsageBar'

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
  it('closes a hover card once the spend is done or has failed, unless it is pinned or the pointer stayed', () => {
    expect(cardShouldDismissAfterSpend({ phase: 'done' }, false, false)).toBe(true)
    expect(cardShouldDismissAfterSpend({ phase: 'done' }, true, false)).toBe(false)
    expect(cardShouldDismissAfterSpend({ phase: 'done' }, false, true)).toBe(false)
    expect(cardShouldDismissAfterSpend({ phase: 'pending' }, false, false)).toBe(false)
    expect(cardShouldDismissAfterSpend({ phase: 'confirm' }, false, false)).toBe(false)
    // A failure is read while the pointer stays; leaving lets the ordinary hover dismissal run.
    expect(cardShouldDismissAfterSpend({ phase: 'failed' }, false, false)).toBe(true)
    expect(cardShouldDismissAfterSpend({ phase: 'failed' }, true, false)).toBe(false)
    expect(cardShouldDismissAfterSpend({ phase: 'failed' }, false, true)).toBe(false)
    expect(cardShouldDismissAfterSpend(null, false, false)).toBe(false)
  })

  it('holds the card open only while asking or waiting, never after a failure', () => {
    expect(spendHoldsCard({ phase: 'confirm' })).toBe(true)
    expect(spendHoldsCard({ phase: 'pending' })).toBe(true)
    expect(spendHoldsCard({ phase: 'failed' })).toBe(false)
    expect(spendHoldsCard({ phase: 'done' })).toBe(false)
    expect(spendHoldsCard(null)).toBe(false)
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

describe('a reset card that has left the list while its spend is still showing', () => {
  const credit = (id: string, label = 'Full reset') => ({ id, expiresAt: Date.now() + 86_400_000, label, clears: ['weekly' as const] })
  const other: ResetCredits = { available: 1, credits: [credit('other')], blockedBy: null, usable: true }
  const empty: ResetCredits = { available: 0, credits: [], blockedBy: null, usable: true }
  const usageWith = (credits: ResetCredits): AgentUsage => ({ ...reading('codex'), account: 'a', resetCredits: credits })
  const renderCredits = (credits: ResetCredits, spending: Spending | null) => renderToStaticMarkup(createElement(ResetCreditList, {
    usage: usageWith(credits), credits, now: Date.now(), spending, onSpend: () => {}, onChange: () => {}
  }))
  const failed = (creditId: string): Spending => ({ phase: 'failed', creditId, requestId: 'r-failed', error: '请求超时', account: 'a' })
  const useButton = (html: string) => /<button[^>]*>使用<\/button>/.exec(html)?.[0]

  it('shows the failure and its retry below the list, and lets another card be picked', () => {
    const html = renderCredits(other, failed('gone'))
    expect(html).toContain('请求超时')
    expect(html).toMatch(/role="alert"/)
    expect(html).toMatch(/<button[^>]*>重试<\/button>/)
    expect(html).toMatch(/<button[^>]*>取消<\/button>/)
    // The other card is still offered, once, and usable: a failed attempt no longer holds it back.
    expect(html.match(/>使用</g)).toHaveLength(1)
    expect(useButton(html)).not.toContain('disabled')
    expect(html.indexOf('请求超时')).toBeGreaterThan(html.indexOf('>使用</button>'))
  })

  it('keeps the failure visible even when no card at all is left to list', () => {
    const html = renderCredits(empty, failed('gone'))
    expect(html).toContain('请求超时')
    expect(html).toContain('重试')
    expect(html).not.toContain('>使用<')
    // A finished outcome is also shown whether or not its card is still listed.
    expect(renderCredits(empty, { phase: 'done', outcome: 'reset', account: 'a' })).toContain('已使用一张重置卡，额度已恢复')
  })

  it('keeps a vanished card\'s question or in-flight request visible and holds other cards meanwhile', () => {
    const asked = renderCredits(other, { phase: 'confirm', creditId: 'gone', account: 'a' })
    expect(asked).toContain('确认使用')
    expect(asked).toContain('取消')
    expect(asked).toContain('用掉一张，立即恢复额度')
    expect(useButton(asked)).toContain('disabled=""')
    const pending = renderCredits(other, { phase: 'pending', creditId: 'gone', requestId: 'r-in-flight', account: 'a' })
    expect(pending).toContain('正在使用重置卡')
    expect(pending).not.toContain('重试')
    expect(pending).not.toContain('确认使用')
    expect(useButton(pending)).toContain('disabled=""')
  })

  it('leaves the other cards held back while a listed card is asked about or in flight, and usable after it fails', () => {
    const two: ResetCredits = { available: 2, credits: [credit('first'), credit('second')], blockedBy: null, usable: true }
    const asked = renderCredits(two, { phase: 'confirm', creditId: 'first', account: 'a' })
    expect(asked).toContain('确认使用')
    expect(useButton(asked)).toContain('disabled=""')
    const pending = renderCredits(two, { phase: 'pending', creditId: 'first', requestId: 'r-in-flight', account: 'a' })
    expect(pending).toContain('正在使用重置卡')
    expect(useButton(pending)).toContain('disabled=""')
    const failedFirst = renderCredits(two, failed('first'))
    expect(failedFirst).toContain('请求超时')
    expect(failedFirst).toContain('重试')
    expect(failedFirst.match(/>使用</g)).toHaveLength(1)
    expect(useButton(failedFirst)).not.toContain('disabled')
  })

  it('keeps a vanished card\'s failure off another account\'s card, which stays usable', () => {
    const failedOnA = failed('gone')
    expect(spendingForAccount({ a: failedOnA }, 'b')).toBeNull()
    const onB = renderCredits(other, spendingForAccount({ a: failedOnA }, 'b'))
    expect(onB).not.toContain('请求超时')
    expect(onB).not.toContain('重试')
    expect(useButton(onB)).not.toContain('disabled')
  })

  it('retries with the failed request and card saved in the spending, and confirms new ones afresh', () => {
    expect(spendRequest({ phase: 'failed', creditId: 'gone', requestId: 'r-failed', error: '超时' }, 'fresh')).toEqual({ requestId: 'r-failed', creditId: 'gone' })
    expect(spendRequest({ phase: 'failed', requestId: 'r-unnamed', error: '超时' }, 'fresh')).toEqual({ requestId: 'r-unnamed', creditId: undefined })
    expect(spendRequest({ phase: 'confirm', creditId: 'other' }, 'fresh')).toEqual({ requestId: 'fresh', creditId: 'other' })
    expect(spendRequest({ phase: 'confirm' }, 'fresh')).toEqual({ requestId: 'fresh', creditId: undefined })
    expect(spendRequest({ phase: 'pending', creditId: 'other', requestId: 'r-pending' }, 'fresh')).toEqual({ requestId: 'fresh', creditId: 'other' })
  })

  it('wires the card to hold only while asking or waiting, and to place a vanished card\'s steps below the list', () => {
    // No DOM here: the segment's state and hover dismiss are pure helpers above; these guard the wiring.
    const source = readFileSync(new URL('./UsageBar.tsx', import.meta.url), 'utf8')
    expect(source).toContain('const holding = spendHoldsCard(spending)')
    expect(source).toContain('if (anchor && cardShouldDismissAfterSpend(spending, pinned, pointerInside.current)) hide()')
    expect(source).toContain('const orphan = active !== null && !unnamed && !shown')
    expect(source).toContain('{orphan && <div className="usage-card-credit-item">{steps(undefined)}</div>}')
  })
})
