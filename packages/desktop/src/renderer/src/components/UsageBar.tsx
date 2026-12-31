// Modified for Curia; see MODIFICATIONS.md.
import { getLocale, t, tr } from '../i18n'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import {
  AGENT_KINDS,
  accountUsage,
  agentAdvice,
  agentDescriptor,
  quotaVerdict,
  scheduledQuotaReset,
  tightestWindow,
  usageAccount,
  windowPace,
  usageLevel,
  type AgentAccount,
  type AgentKind,
  type AgentUsage,
  type GlobalResets,
  type QuotaAdvice,
  type ResetCredit,
  type ResetCreditOutcome,
  type ResetCredits,
  type UsageForecast,
  type UsageWindow
} from '@antumi/protocol'
import { activateAccount, openUsageCard, refreshUsage, setSettingsOpen, spendResetCredit, useCore } from '../core-store'
import { useOccludesBrowser } from '../browser-occlusion'
import { accountName, accountsOf } from '../agent-accounts'
import { useInstalledAgents } from '../installed-agents'
import { agentLabel } from '../labels'
import { usePreferences, type Preferences } from '../preferences'
import { adviceText, alternativeAgent, lighterWorkStep, paceText, spacedText } from '../quota-advice-text'
import { clearsText, elapsedPercent, formatClock, formatDuration, globalResetText, percentText, resetText, shownPercent, SPEND_OUTCOME_TEXT, spendNote, useNow, windowLabel } from '../usage-format'
import { AgentIcon, CheckIcon, InfoIcon, WarningIcon } from './icons'
import { Spinner } from './Spinner'
import { forecastRunsOut, useQuotaForecasts } from '../quota-forecast'

function errorText(usage: AgentUsage): string {
  return usage.error === 'auth-expired'
    ? t('UsageBar.signInCredentialsExpiredRunToRefresh', { value1: agentDescriptor(usage.agent).cli })
    : t('UsageBar.failedToLoadRetriesAutomatically')
}

// A credit this close to expiring is worth a nudge.
const EXPIRING_SOON_MS = 24 * 60 * 60_000

const expiresSoon = (expiresAt: number | null, now: number) => expiresAt !== null && expiresAt - now < EXPIRING_SOON_MS

function expiryText(expiresAt: number | null, now: number): string {
  if (expiresAt === null) {
    return t('UsageBar.noExpirationDate')
  }
  if (expiresAt <= now) {
    return t('UsageBar.expired')
  }
  const date = new Date(expiresAt)
  const time = date.toLocaleTimeString(getLocale(), { hour: '2-digit', minute: '2-digit', hour12: false })
  return t('UsageBar.expiresLeft', { value1: date.getMonth() + 1, value2: date.getDate(), time: time })
}

// Spending a reset, from asking first to what came of it: the credit picked by id, or without one
// whichever the service picks. A failed attempt keeps its request id, so retrying it can never
// spend a second one.
type SpendPhase =
  | { phase: 'confirm'; creditId?: string }
  | { phase: 'pending'; creditId?: string; requestId: string }
  | { phase: 'failed'; creditId?: string; requestId: string; error: string }
  | { phase: 'done'; outcome: ResetCreditOutcome }

// A spend belongs to the account whose credit it would use. The card shows the active account,
// so another account's question, failure or outcome must not appear there or hold its buttons.
export type Spending = SpendPhase & { account: string }
export type Spendings = Readonly<Record<string, Spending>>
type SpendChoice = { phase: 'confirm'; creditId?: string }

// Retrying a failed attempt asks about the same card under the same request id, so a reply that
// was slow to fail can never spend a second one. A fresh confirmation gets a new id.
export function spendRequest(spending: Exclude<SpendPhase, { phase: 'done' }>, freshRequestId: string): { requestId: string; creditId?: string } {
  return { requestId: spending.phase === 'failed' ? spending.requestId : freshRequestId, creditId: spending.creditId }
}

export type SpendEvent =
  | { type: 'ask'; account: string; creditId?: string }
  | { type: 'begin'; account: string; requestId: string; creditId?: string }
  | { type: 'settle'; account: string; requestId: string; outcome: ResetCreditOutcome }
  | { type: 'fail'; account: string; requestId: string; error: string; creditId?: string }
  // Leaving an account: a question, failure or finished outcome no longer applies; a request in
  // flight is kept so its result still reports on its own account.
  | { type: 'leave'; account: string }
  | { type: 'cancel'; account: string }
  | { type: 'close' }

// The state of the account on screen: another account's spending is hidden and never makes this
// account's card busy.
export function spendingForAccount(spendings: Spendings, account: string): Spending | null {
  const spending = spendings[account]
  return spending !== undefined && spending.account === account ? spending : null
}

// Each account's spending changes on its own. A reply settles only the pending request it was
// sent for, so an older answer (or one for another account) never replaces current state.
export function spendReducer(spendings: Spendings, event: SpendEvent): Spendings {
  switch (event.type) {
    case 'ask':
      return { ...spendings, [event.account]: { phase: 'confirm', account: event.account, creditId: event.creditId } }
    case 'begin':
      return { ...spendings, [event.account]: { phase: 'pending', account: event.account, creditId: event.creditId, requestId: event.requestId } }
    case 'settle': {
      const pending = spendings[event.account]
      if (pending?.phase !== 'pending' || pending.requestId !== event.requestId) return spendings
      return { ...spendings, [event.account]: { phase: 'done', account: event.account, outcome: event.outcome } }
    }
    case 'fail': {
      const pending = spendings[event.account]
      if (pending?.phase !== 'pending' || pending.requestId !== event.requestId) return spendings
      return { ...spendings, [event.account]: { phase: 'failed', account: event.account, creditId: event.creditId ?? pending.creditId, requestId: event.requestId, error: event.error } }
    }
    case 'leave':
    case 'cancel': {
      const current = spendings[event.account]
      if (current === undefined || current.phase === 'pending') return spendings
      const { [event.account]: _dropped, ...rest } = spendings
      return rest
    }
    case 'close': {
      const inFlight = Object.entries(spendings).filter(([, spending]) => spending.phase === 'pending')
      if (inFlight.length === Object.keys(spendings).length) return spendings
      return Object.fromEntries(inFlight)
    }
  }
}

type SpendProps = {
  spending: SpendPhase | null
  onSpend: (requestId: string, creditId?: string) => void
  onChange: (choice: SpendChoice | null) => void
}

// Under the credit being spent: what it will do, then waiting, or why it did not go through.
function SpendSteps({ usage, credit, spending, onSpend, onChange }: SpendProps & { usage: AgentUsage; credit: ResetCredit | undefined; spending: SpendPhase }) {
  if (spending.phase === 'done') {
    return null
  }
  if (spending.phase === 'pending') {
    return <div className="usage-card-spend-note" role="status">{tr('UsageBar.usingResetCard', { value1: <Spinner /> })}</div>
  }
  const failed = spending.phase === 'failed'
  return (
    <>
      <div className="usage-card-spend-note" role={failed ? 'alert' : undefined} data-failed={failed || undefined}>
        {failed ? spending.error : spendNote(usage, credit?.clears ?? [])}
      </div>
      <div className="usage-card-spend">
        <button type="button" className="button primary" onClick={() => { const request = spendRequest(spending, crypto.randomUUID()); onSpend(request.requestId, request.creditId) }}>
          {failed ? t('ChatContextMenu.retry') : t('UsageBar.confirmUse')}
        </button>
        <button type="button" className="button" onClick={() => onChange(null)}>{t('Common.cancel')}</button>
      </div>
    </>
  )
}

export function ResetCreditList({ usage, credits, now, spending, onSpend, onChange }: SpendProps & { usage: AgentUsage; credits: ResetCredits; now: number }) {
  const blocked = credits.blockedBy === 'cli_version'
  // Still being asked, requested or reported; a finished outcome is shown on its own.
  const active = spending !== null && spending.phase !== 'done' ? spending : null
  const unlisted = credits.available - credits.credits.length
  // Spent one by one where the service names them; where it does not, it picks the one to spend.
  const byId = !blocked && credits.usable === true && credits.credits.some((credit) => credit.id)
  const unnamed = !blocked && credits.usable === true && !byId && credits.available > 0
  // An active spend normally shows under its credit's row or the unnamed button. A refresh can take
  // that credit away (spent, expired, used in another window) while its failure or request is still
  // here, so show it below the list rather than leave it without a place and the card without an
  // answer. Another card can be picked once an attempt has failed; asking or waiting still holds
  // the others back, so a second click cannot spend alongside the request in flight.
  const shown = active !== null && byId && active.creditId !== undefined && credits.credits.some((credit) => credit.id === active.creditId)
  const orphan = active !== null && !unnamed && !shown
  const busy = active !== null && active.phase !== 'failed'
  const steps = (credit: ResetCredit | undefined) => spending && <SpendSteps usage={usage} credit={credit} spending={spending} onSpend={onSpend} onChange={onChange} />
  const labels = byId ? [] : [...new Set(credits.credits.flatMap((credit) => (credit.label ? [credit.label] : [])))]
  return (
    <div className="usage-card-credits">
      {blocked ? (
        <div className="muted">{t('UsageBar.upgradeClaudeCodeToSeeAvailableResetCards')}</div>
      ) : <>
        <div className="usage-card-credits-title">{tr('UsageBar.resetCardsAvailable', { value1: credits.available })}</div>
        {labels.map((label) => (
          <div key={label} className="usage-card-credit-label">
            {label}
          </div>
        ))}
        {credits.credits.map((credit, index) => {
          const clears = clearsText(credit.clears)
          if (byId && credit.id) {
            const picked = active !== null && active.creditId === credit.id
            return (
              <div key={credit.id} className="usage-card-credit-item">
                <div className="usage-card-credit-row">
                  <div className="usage-card-credit-text">
                    <div className="usage-card-credit-label">{credit.label ?? (clears || t('UsageBar.resetCards'))}</div>
                    <div className="usage-card-credit-expiry" data-soon={expiresSoon(credit.expiresAt, now) || undefined}>
                      {expiryText(credit.expiresAt, now)}
                    </div>
                  </div>
                  {!picked && (
                    <button type="button" className="button" disabled={busy} onClick={() => onChange({ phase: 'confirm', creditId: credit.id })}>{t('Common.use')}</button>
                  )}
                </div>
                {picked && steps(credit)}
              </div>
            )
          }
          return (
            <div key={index} className="usage-card-credit" data-soon={expiresSoon(credit.expiresAt, now) || undefined}>
              {expiryText(credit.expiresAt, now)}
              {clears && ` · ${clears}`}
            </div>
          )
        })}
        {unlisted > 0 && <div className="usage-card-credit">{tr('UsageBar.moreWithoutExpirationDates', { unlisted: unlisted })}</div>}
        {unnamed && (spending === null || spending.phase === 'done' ? (
          <div className="usage-card-spend">
            <button type="button" className="button" onClick={() => onChange({ phase: 'confirm' })}>{t('UsageBar.useOneResetCard')}</button>
          </div>
        ) : steps(credits.credits[0]))}
        {!credits.usable && <div className="usage-card-credits-hint">{agentDescriptor(usage.agent, getLocale()).usageWhere}</div>}
      </>}
      {/* A failure, question or request whose card left the list still has its place here. */}
      {orphan && <div className="usage-card-credit-item">{steps(undefined)}</div>}
      {spending?.phase === 'done' && (
        <div className="usage-card-spend-note" role="status" data-outcome={spending.outcome}>{SPEND_OUTCOME_TEXT[spending.outcome]}</div>
      )}
    </div>
  )
}

const fullDate = (at: number) => new Date(at).toLocaleString(getLocale(), { hour12: false })

// What the service announced for everyone, from a community tracker: a word that it is not official,
// and the credit the tracker asks for.
export function GlobalResetList({ resets, now }: { resets: GlobalResets; now: number }) {
  const sourceId = useId()
  const quoteId = useId()
  const text = globalResetText(resets, now)
  const source = (url: string | null, label: string) => url && <a className="usage-card-global-source" href={url} target="_blank" rel="noreferrer">{label}</a>
  const attribution = (
    <span className="usage-card-global-attribution" title="">
      <button type="button" className="usage-card-global-info" aria-label={t('UsageBar.dataSources')} aria-describedby={sourceId}><InfoIcon /></button>
      <span id={sourceId} role="tooltip" className="usage-card-global-tooltip">
        {tr('UsageBar.basedOnAnnouncementsOnXUnofficialInformationData', { value1: <a href="https://limitreset.net" target="_blank" rel="noreferrer">LimitReset</a>, value2: <a href="https://codex-resets.com" target="_blank" rel="noreferrer">Codex Resets</a> })}
      </span>
    </span>
  )
  return (
    <div className="usage-card-global">
      <div className="usage-card-credits-title">{t('SettingsPage.serviceWideReset')}{!text.upcoming && !text.latest && !text.chance && attribution}</div>
      {resets.upcoming && text.upcoming && (
        <div className="usage-card-global-upcoming" title={fullDate(resets.upcoming.at)}>
          <div className="usage-card-global-heading">
            <span>{text.upcoming}</span>
            {source(resets.upcoming.sourceUrl, t('UsageBar.upcomingSource'))}
            {!text.latest && !text.chance && attribution}
          </div>
          {resets.upcoming.text && (
            <span className="usage-card-global-quote" tabIndex={0} aria-describedby={quoteId} title="">
              <q>{resets.upcoming.text}</q>
              <span id={quoteId} role="tooltip" className="usage-card-global-tooltip usage-card-global-quote-tooltip">{resets.upcoming.text}</span>
            </span>
          )}
        </div>
      )}
      {resets.latest && text.latest && (
        <div className="usage-card-global-line" title={fullDate(resets.latest.at)}>
          {text.latest}
          {source(resets.latest.sourceUrl, t('UsageBar.latestSource'))}
          {!text.chance && attribution}
        </div>
      )}
      {text.chance && <div className="usage-card-global-line">{text.chance}{attribution}</div>}
    </div>
  )
}

// What a meter's fill and its time mark stand for, on hover rather than as a legend taking a row.
export function MeterHint({ display }: { display: Preferences['usageDisplay'] }) {
  const id = useId()
  return (
    <span className="usage-card-meter-hint">
      <button type="button" className="usage-card-meter-info" aria-label={t('UsageBar.aboutTheMeters')} aria-describedby={id}><InfoIcon /></button>
      <span id={id} role="tooltip" className="usage-card-meter-tooltip">
        {display === 'remaining' ? t('UsageBar.meterHintRemaining') : t('UsageBar.meterHintUsed')}
      </span>
    </span>
  )
}

// One window in the card: its meter against the clock, when it resets, and what to do about it.
export function UsageWindowRow({ window, now, display, showPace, forecast, advice, alternative, usage }: {
  window: UsageWindow
  now: number
  display: Preferences['usageDisplay']
  showPace: boolean
  forecast: UsageForecast | undefined
  advice: readonly QuotaAdvice[]
  alternative: AgentKind | null
  usage?: AgentUsage
}) {
  const elapsed = elapsedPercent(window, now)
  const mark = elapsed === null ? null : display === 'remaining' ? 100 - elapsed : elapsed
  const planned = scheduledQuotaReset(usage, window, now)
  const resetAt = planned?.kind === 'reset' ? planned.at : window.resetsAt
  const pace = showPace ? windowPace(window, now, resetAt) : null
  const paceLabel = paceText(pace, now)
  // Said only where the window runs out before it resets: that it lasts, the bar already shows.
  const runsOut = showPace && window.usedPercent < 100 ? forecastRunsOut(forecast, usage ? resetAt : undefined) : null
  const hasCredit = advice.some((item) => item.kind === 'reset-option' && item.recovery?.kind === 'credit')
  const forecastText = runsOut ? t('UsageBar.runsOutAt', { value1: formatClock(runsOut.at, now) }) : ''
  const forecastDetail = runsOut ? spacedText(`${forecastText}${resetAt === null ? '' : t(planned?.kind === 'reset' ? 'quotaAdviceText.beforeExpectedReset' : 'quotaAdviceText.beforeReset', { value1: formatDuration(resetAt - runsOut.at) })} · ${runsOut.basis}${hasCredit ? ' · ' + t('UsageBar.creditManual') : ''}`) : ''
  const visibleAdvice = advice.filter((item) => !(runsOut && item.kind === 'reset-option' && item.recovery?.kind === 'credit'))
  return (
    <div className="usage-card-row" data-level={usageLevel(window.usedPercent)}>
      <span className="usage-card-label">{windowLabel(window)}</span>
      <span
        className="usage-meter"
        aria-hidden="true"
        title={elapsed === null ? undefined : t('UsageBar.usedAndElapsed', { used: Math.round(window.usedPercent), elapsed: Math.round(elapsed) })}
      >
        <span style={{ width: `${shownPercent(window, display)}%` }} />
        {mark !== null && <span className="usage-meter-time" style={{ left: `${mark}%` }} />}
      </span>
      <span className="usage-card-value">{percentText(window, display)}</span>
      {(paceLabel || window.resetsAt !== null) && (
        <span className="usage-card-reset">
          {paceLabel && pace && <span className="usage-card-pace" data-pace={pace.pace} title={paceLabel.detail}>{paceLabel.label}</span>}
          {window.resetsAt !== null && <span title={resetText(window, now)}>{window.resetsAt <= now ? t('UsageBar.resettingSoon') : t('UsageBar.resetInShort', { value1: formatDuration(window.resetsAt - now) })}</span>}
        </span>
      )}
      {runsOut && (
        <span className="usage-card-forecast" title={forecastDetail}>
          <WarningIcon />
          {forecastText}
        </span>
      )}
      {visibleAdvice.map((item) => (
        <div key={item.kind} className="usage-card-advice-line" data-kind={item.kind}>
          {item.kind === 'reset-option' && item.recovery?.kind === 'credit' ? t('UsageBar.creditManual') : item.kind === 'slow-down' && runsOut ? lighterWorkStep(alternative) : adviceText(item, now, alternative)}
        </div>
      ))}
    </div>
  )
}

// The agent's accounts, each with the window that would stop it first: picking one makes it the
// account the agent's next process starts on.
function AccountList({ accounts, active, now }: { accounts: readonly AgentAccount[]; active: string; now: number }) {
  const readings = useCore((s) => s.accountUsage)
  const display = usePreferences((s) => s.usageDisplay)
  return (
    <div className="usage-card-accounts">
      <div className="usage-card-credits-title">{t('AgentAccounts.title')}</div>
      <div role="radiogroup" aria-label={t('AgentAccounts.title')}>
        {accounts.map((account) => {
          const usage = accountUsage(readings, account.agent, account.id)
          const tightest = tightestWindow(usage?.windows.filter((window) => window.model === null) ?? [])
          const spent = quotaVerdict(usage, now).state === 'exhausted'
          const chosen = account.id === active
          return (
            <button
              key={account.id}
              type="button"
              role="radio"
              aria-checked={chosen}
              className="usage-card-account"
              disabled={!account.signedIn}
              title={chosen ? undefined : t('AgentAccounts.switchTo', { value1: accountName(account) })}
              onClick={() => { if (!chosen) void activateAccount(account.agent, account.id) }}
            >
              <span className="usage-card-account-check" aria-hidden="true">{chosen && <CheckIcon />}</span>
              <span className="usage-card-account-name">{accountName(account)}</span>
              {!account.signedIn ? <span className="usage-card-account-value">{t('InstalledAgentsSettings.notSignedIn')}</span> : tightest ? (
                <>
                  <span className="usage-meter" data-level={usageLevel(tightest.usedPercent)} aria-hidden="true">
                    <span style={{ width: `${shownPercent(tightest, display)}%` }} />
                  </span>
                  <span className="usage-card-account-value" data-level={usageLevel(tightest.usedPercent)}>
                    {spent ? t('AgentAccounts.spent') : `${windowLabel(tightest)} ${percentText(tightest, display)}`}
                  </span>
                </>
              ) : <span className="usage-card-account-value">{t('AgentAccounts.noUsage')}</span>}
            </button>
          )
        })}
      </div>
      <button type="button" className="link-button usage-card-accounts-manage" onClick={() => setSettingsOpen(true, 'accounts')}>{t('AgentAccounts.manage')}</button>
    </div>
  )
}

const CARD_WIDTH = 340
// Hovering past on the way somewhere else should not flash a card.
const CARD_DELAY_MS = 300
const CARD_HIDE_DELAY_MS = 200

// Asking or waiting keeps the card open however the pointer wanders, so a question is not lost and
// an in-flight request still reports where it was asked. A failure or outcome is read while the
// pointer stays and otherwise closes like any hover card.
export function spendHoldsCard(spending: Pick<Spending, 'phase'> | null): boolean {
  return spending?.phase === 'confirm' || spending?.phase === 'pending'
}

// A reset-card request can finish after the pointer has left: while it was pending, mouseleave
// could not start the usual dismissal. Once the outcome (done or failed) is shown, the card goes
// back to the ordinary hover rules unless it is pinned or the pointer is still over trigger or card.
export function cardShouldDismissAfterSpend(spending: Pick<Spending, 'phase'> | null, pinned: boolean, pointerInside: boolean): boolean {
  return spending !== null && !spendHoldsCard(spending) && !pinned && !pointerInside
}

// Every window in full, above the segment. Rendered into <body> at a fixed position: inside the
// status bar it would be clipped, and a button may not contain it.
function UsageCard({ usage, accounts, accountLabel, now, advice, alternative, showPace, anchor, id, cardRef, onPointerEnter, onPointerLeave, onFocus, onBlur, onRefresh, refreshing, spending, onSpend, onSpendingChange }: {
  usage: AgentUsage
  // The agent's accounts, where it has more than one to switch between; the shown one's name.
  accounts: readonly AgentAccount[]
  accountLabel: string | null
  now: number
  // Empty, and no pace beside the windows, while the user has quota advice off.
  advice: readonly QuotaAdvice[]
  alternative: AgentKind | null
  showPace: boolean
  anchor: DOMRect
  id: string
  cardRef: RefObject<HTMLDivElement | null>
  onPointerEnter: () => void
  onPointerLeave: () => void
  onFocus: () => void
  onBlur: () => void
  onRefresh: () => void
  refreshing: boolean
  spending: Spending | null
  onSpend: (requestId: string, creditId?: string) => void
  onSpendingChange: (choice: SpendChoice | null) => void
}) {
  const width = Math.min(CARD_WIDTH, Math.max(0, window.innerWidth - 16))
  const left = Math.max(8, Math.min(anchor.left, window.innerWidth - width - 8))
  const display = usePreferences((s) => s.usageDisplay)
  // Read against its time mark, a meter's fill shows the pace at a glance.
  const timed = usage.windows.some((window) => elapsedPercent(window, now) !== null)
  const forecasts = useQuotaForecasts().filter((entry) => entry.agent === usage.agent && entry.account === usageAccount(usage))
  const bottom = window.innerHeight - anchor.top + 6
  useLayoutEffect(() => {
    const card = cardRef.current
    if (!card) return
    const update = () => {
      const last = card.lastElementChild
      if (!last) return
      const paddingBottom = Number.parseFloat(getComputedStyle(card).paddingBottom) || 0
      const contentBottom = last.getBoundingClientRect().bottom - card.getBoundingClientRect().top
        + card.scrollTop + paddingBottom - card.clientTop
      card.toggleAttribute('data-scrollable', contentBottom > card.clientHeight + 1)
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(card)
    for (const child of card.children) observer.observe(child)
    return () => observer.disconnect()
  })
  const footer =
    usage.status === 'error'
      ? `${errorText(usage)}${usage.windows.length > 0 ? t('UsageBar.dataAsOf', { value1: formatClock(usage.updatedAt, now) }) : ''}`
      : t('UsageBar.updatedAgo', { value1: formatDuration(now - usage.updatedAt) })
  return (
    <div
      id={id}
      ref={cardRef}
      role="dialog"
      aria-label={t('UsageBar.usageQuota', { value1: agentLabel(usage.agent) })}
      className="usage-card"
      style={{ left, bottom, width, maxHeight: Math.max(0, anchor.top - 14) }}
      onMouseEnter={onPointerEnter}
      onMouseLeave={onPointerLeave}
      onFocusCapture={onFocus}
      onBlurCapture={onBlur}
    >
      <div className="usage-card-title">
        <span>
          {agentLabel(usage.agent)}
          {accountLabel && <span className="muted"> · {accountLabel}</span>}
          {usage.plan && <span className="muted"> · {usage.plan}</span>}
        </span>
        {timed && <MeterHint display={display} />}
      </div>
      {usage.windows.map((window) => (
        <UsageWindowRow
          key={`${window.kind}-${window.model}`}
          window={window}
          now={now}
          display={display}
          showPace={showPace}
          forecast={forecasts.find((forecast) => forecast.window.kind === window.kind && forecast.window.model === window.model)}
          advice={advice.filter((item) => item.window.kind === window.kind && item.window.model === window.model)}
          alternative={alternative}
          usage={usage}
        />
      ))}
      {usage.resetCredits && (usage.resetCredits.available > 0 || usage.resetCredits.blockedBy || spending) && (
        <ResetCreditList usage={usage} credits={usage.resetCredits} now={now} spending={spending} onSpend={onSpend} onChange={onSpendingChange} />
      )}
      {usage.globalResets && <GlobalResetList resets={usage.globalResets} now={now} />}
      {accounts.length > 1 && <AccountList accounts={accounts} active={usageAccount(usage)} now={now} />}
      <div className="usage-card-footer">
        <span>{footer}</span>
        <button type="button" className="link-button usage-card-refresh" disabled={refreshing} onClick={onRefresh}>
          {refreshing ? t('UsageBar.refreshing') : t('UsageBar.refreshNow')}
        </button>
      </div>
    </div>
  )
}

// Model-specific caps only take footer space once they are the ones about to bite.
function inlineWindows(windows: readonly UsageWindow[]): UsageWindow[] {
  return windows.filter((window) => window.model === null || usageLevel(window.usedPercent) !== 'normal')
}

function UsageSegment({ usage, now }: { usage: AgentUsage; now: number }) {
  const display = usePreferences((s) => s.usageDisplay)
  const adviceOn = usePreferences((s) => s.quotaAdvice)
  const allUsage = useCore((s) => s.usage)
  const installed = useInstalledAgents()
  const requested = useCore((s) => s.usageCardAgent === usage.agent)
  const allAccounts = useCore((s) => s.accounts)
  const accounts = accountsOf(allAccounts, usage.agent)
  const shownAccount = accounts.length > 1 ? accounts.find((account) => account.id === usageAccount(usage)) : undefined
  const accountLabel = shownAccount ? accountName(shownAccount) : null
  const advice = adviceOn ? agentAdvice(usage, now) : []
  const usages = AGENT_KINDS.map((agent) => allUsage?.[agent]).filter((entry) => entry !== undefined)
  const alternative = advice.length > 0 ? alternativeAgent(usage.agent, usages, installed, now) : null
  // Worth a mark on the status bar: quota about to go unused, or running out early.
  const nudge = advice.find((item) => item.kind === 'use-more' || item.kind === 'slow-down')
  const windows = inlineWindows(usage.windows)
  // The meter follows the numbers beside it, so a model's cap moves it once it is shown.
  const tightest = tightestWindow(windows)
  const cardId = useId()
  const [anchor, setAnchor] = useState<DOMRect | null>(null)
  useOccludesBrowser(anchor !== null)
  const [pinned, setPinned] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [spendings, setSpendings] = useState<Spendings>({})
  const currentAccount = usageAccount(usage)
  const spending = spendingForAccount(spendings, currentAccount)
  const dispatch = (event: SpendEvent) => setSpendings((all) => spendReducer(all, event))
  // Switching accounts stays possible: each account keeps its own spending, so a question,
  // failure or outcome left behind is dropped, and a request in flight still reports only on the
  // account that asked, never on the one now shown.
  const previousAccount = useRef(currentAccount)
  useEffect(() => {
    if (previousAccount.current === currentAccount) return
    const left = previousAccount.current
    previousAccount.current = currentAccount
    setSpendings((all) => spendReducer(all, { type: 'leave', account: left }))
  }, [currentAccount])
  // Asking or waiting: the card stays put however the pointer wanders. A failure can close with the
  // pointer, so it never pins the card open after the error has been read.
  const holding = spendHoldsCard(spending)
  // The pointer can leave while a reset request is pending; mouseleave then cannot close the
  // card, so remember whether it is still over either part when the outcome arrives.
  const pointerInside = useRef(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const close = useCallback(() => {
    clearTimeout(timer.current)
    pointerInside.current = false
    setPinned(false)
    setAnchor(null)
  }, [])
  const show = (element: HTMLElement, delay: number) => {
    if (pinned) return
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setAnchor(element.getBoundingClientRect()), delay)
  }
  const hide = () => {
    clearTimeout(timer.current)
    if (!pinned && !holding) timer.current = setTimeout(() => setAnchor(null), CARD_HIDE_DELAY_MS)
  }
  const keepOpen = () => clearTimeout(timer.current)
  const cardEnter = () => { pointerInside.current = true; keepOpen() }
  const cardLeave = () => { pointerInside.current = false; hide() }
  const refresh = async () => {
    if (refreshing) return
    setRefreshing(true)
    try {
      await refreshUsage()
    } finally {
      setRefreshing(false)
    }
  }
  // The account is the one whose card asked, not whatever account is shown when the reply lands.
  const spend = async (account: string, requestId: string, creditId?: string) => {
    dispatch({ type: 'begin', account, requestId, creditId })
    try {
      const outcome = await spendResetCredit(usage.agent, requestId, creditId, account)
      dispatch({ type: 'settle', account, requestId, outcome })
    } catch (error) {
      dispatch({ type: 'fail', account, requestId, creditId, error: error instanceof Error ? error.message : String(error) })
    }
  }
  const changeSpending = (choice: SpendChoice | null) => {
    if (choice === null) dispatch({ type: 'cancel', account: currentAccount })
    else dispatch({ type: 'ask', account: currentAccount, creditId: choice.creditId })
  }
  useEffect(() => () => clearTimeout(timer.current), [])
  // A closed card starts over, but one still spending reports when it is next opened.
  useEffect(() => {
    if (!anchor) setSpendings((all) => spendReducer(all, { type: 'close' }))
  }, [anchor])
  // A reset request may finish after the pointer left. `hide` could not start its timer while
  // the request was pending; start the ordinary delayed dismissal now that the outcome is shown.
  useEffect(() => {
    if (anchor && cardShouldDismissAfterSpend(spending, pinned, pointerInside.current)) hide()
  }, [anchor, spending, pinned])
  useEffect(() => {
    if (!anchor) return
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !trigger.current?.contains(event.target) && !card.current?.contains(event.target)) close()
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      close()
      trigger.current?.focus()
    }
    const reposition = () => { if (trigger.current) setAnchor(trigger.current.getBoundingClientRect()) }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    window.addEventListener('resize', reposition)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('resize', reposition)
    }
  }, [anchor, close])
  useEffect(() => {
    // Past the info buttons: focused, one would open its tooltip over the card unasked.
    if (pinned) card.current?.querySelector<HTMLButtonElement>('button:not(.usage-card-meter-info, .usage-card-global-info)')?.focus()
  }, [pinned])
  // A quota notification clicked: open this card as a click on it would.
  useEffect(() => {
    if (!requested || !trigger.current) return
    clearTimeout(timer.current)
    setAnchor(trigger.current.getBoundingClientRect())
    setPinned(true)
    openUsageCard(null)
  }, [requested])
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="usage-segment"
        data-stale={usage.status === 'error' || undefined}
        aria-haspopup="dialog"
        aria-expanded={anchor !== null}
        aria-controls={anchor ? cardId : undefined}
        onMouseEnter={(event) => { pointerInside.current = true; show(event.currentTarget, CARD_DELAY_MS) }}
        onMouseLeave={() => { pointerInside.current = false; hide() }}
        onClick={(event) => {
          if (pinned) close()
          else {
            clearTimeout(timer.current)
            setAnchor(event.currentTarget.getBoundingClientRect())
            setPinned(true)
          }
        }}
      >
        {/* Just the mark: the card that opens on hover leads with the full name. */}
        <span className="usage-agent" role="img" aria-label={agentLabel(usage.agent)}>
          <AgentIcon agent={usage.agent} />
        </span>
        {accountLabel && <span className="usage-account">{accountLabel}</span>}
        {tightest && (
          <span className="usage-meter" data-level={usageLevel(tightest.usedPercent)} aria-hidden="true">
            <span style={{ width: `${shownPercent(tightest, display)}%` }} />
          </span>
        )}
        {windows.map((window, index) => (
          <span key={`${window.kind}-${window.model}`} className="usage-window" data-level={usageLevel(window.usedPercent)}>
            {index > 0 && <span className="usage-separator">·</span>}
            {windowLabel(window)} {percentText(window, display)}
          </span>
        ))}
        {usage.resetCredits && usage.resetCredits.available > 0 && (
          <span className="usage-credits" data-soon={expiresSoon(usage.resetCredits.credits[0]?.expiresAt ?? null, now) || undefined}>{tr('UsageBar.resetCards_2190', { value1: usage.resetCredits.available })}</span>
        )}
        {usage.globalResets?.upcoming && <span className="usage-global-soon">{t('UsageBar.resettingSoon')}</span>}
        {nudge && <span className="usage-advice-dot" data-kind={nudge.kind} role="img" aria-label={t('UsageBar.quotaAdviceAvailable')} />}
        {usage.status === 'error' && (
          <span className="usage-stale" role="img" aria-label={errorText(usage)}>
            ⚠
          </span>
        )}
      </button>
      {anchor && createPortal(
        <UsageCard
          usage={usage}
          accounts={accounts}
          accountLabel={accountLabel}
          now={now}
          advice={advice}
          alternative={alternative}
          showPace={adviceOn}
          anchor={anchor}
          id={cardId}
          cardRef={card}
          onPointerEnter={cardEnter}
          onPointerLeave={cardLeave}
          onFocus={keepOpen}
          onBlur={hide}
          onRefresh={() => void refresh()}
          refreshing={refreshing}
          spending={spending}
          onSpend={(requestId, creditId) => void spend(currentAccount, requestId, creditId)}
          onSpendingChange={changeSpending}
        />,
        document.body
      )}
    </>
  )
}

export function UsageBar() {
  const usage = useCore((s) => s.usage)
  const visible = usePreferences((s) => s.showUsage)
  const hidden = usePreferences((s) => s.hiddenUsageAgents)
  const disabled = usePreferences((s) => s.disabledAgents)
  const environment = useCore((s) => s.environment)
  const now = useNow(60_000)

  // An older core has no usage methods: show nothing rather than a dead segment.
  if (usage === null || !visible) {
    return null
  }
  const known = AGENT_KINDS.map((agent) => usage[agent]).filter((entry) => entry !== undefined)
  // A CLI that is not installed or is explicitly disabled has no usable local quota.
  // Keep unknown agents on older cores, but don't show stale error indicators for known absences.
  const selected = known.filter((entry) => !hidden.includes(entry.agent) && !disabled.includes(entry.agent)
    && !environment?.checks.some((check) => check.tool === entry.agent && check.status === 'missing'))
  if (known.length > 0 && selected.length === 0) return null
  const shown = selected.filter((entry) => entry.status !== 'signed-out')

  return (
    <div className="statusbar-group" aria-label={t('UsageBar.agentUsageQuota')}>
      {known.length === 0 && <span className="statusbar-hint">{t('UsageBar.loadingUsageQuota')}</span>}
      {known.length > 0 && shown.length === 0 && (
        <span className="statusbar-hint">{tr('UsageBar.noSignInDetectedForUsageQuotaAppears', { value1: new Intl.ListFormat(getLocale(), { type: 'disjunction' }).format(selected.map((entry) => agentLabel(entry.agent))) })}</span>
      )}
      {shown.map((entry) => (
        <UsageSegment key={entry.agent} usage={entry} now={now} />
      ))}
    </div>
  )
}
