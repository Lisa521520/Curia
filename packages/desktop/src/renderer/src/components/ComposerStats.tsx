// Modified for Curia; see MODIFICATIONS.md.
import { useCallback, useEffect, useRef, useState, type FocusEvent as ReactFocusEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import type { ChatItem, Conversation, SessionStats } from '@antumi/protocol'
import { useCore } from '../core-store'
import { t } from '../i18n'
import { cacheHitPercent, cacheHitText, countsText, exactCountText, formatStatDuration, formatStatTokens, promptTokens, speedText, totalText } from '../composer-stats'

type StateItem = Extract<ChatItem, { kind: 'state' }>
type StatId = 'activity' | 'usage' | 'context'

// DeepSeek Harness' own session log feeds these figures (conversations.sessionStats); while a turn
// runs the read is refreshed so the counts and speed climb as DSH's own composer does.
function useSessionStats(conversation: Conversation): SessionStats | null {
  const [stats, setStats] = useState<SessionStats | null>(null)
  const rpc = useCore((state) => state.rpc)
  const busy = conversation.chat?.turn === 'running'
  const loadedId = useRef(conversation.id)
  useEffect(() => {
    let current = true
    let timer: ReturnType<typeof setInterval> | null = null
    let inFlight = false
    // Moving to another conversation clears the reading; a turn starting or ending, or a slow
    // refresh, keeps the last numbers and an open card in place instead of flashing the row away.
    if (loadedId.current !== conversation.id) {
      loadedId.current = conversation.id
      setStats(null)
    }
    const load = async () => {
      const connection = useCore.getState().rpc
      if (!connection || inFlight) return
      inFlight = true
      try {
        const next = await connection.call('conversations.sessionStats', { id: conversation.id })
        if (current) setStats((previous) => next ?? previous)
      } catch {
        // A core that predates the method simply shows no composer statistics; a failed refresh
        // keeps the last good reading.
      } finally {
        inFlight = false
      }
    }
    void load()
    if (busy) timer = setInterval(() => void load(), 2000)
    return () => {
      current = false
      if (timer) clearInterval(timer)
    }
  }, [conversation.id, busy, rpc])
  return stats
}

// The gauge and database marks DSH uses for its two statistics pills.
function GaugeStatIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path vectorEffect="non-scaling-stroke" d="M3.4041 13.096C2.49514 12.187 1.87614 11.0288 1.62537 9.76798C1.37459 8.50716 1.50331 7.20028 1.99525 6.01261C2.48719 4.82494 3.32025 3.80981 4.3891 3.09557C5.45795 2.38134 6.71458 2.00008 8.0001 2C9.28563 2.00008 10.5423 2.38134 11.6111 3.09557C12.68 3.80981 13.513 4.82494 14.005 6.01261C14.4969 7.20028 14.6256 8.50716 14.3748 9.76798C14.1241 11.0288 13.5051 12.187 12.5961 13.096" />
      <path vectorEffect="non-scaling-stroke" d="M8 8.49994L11.6114 4.88855" />
      <path d="M8 9.75C8.69036 9.75 9.25 9.19036 9.25 8.5C9.25 7.80964 8.69036 7.25 8 7.25C7.30964 7.25 6.75 7.80964 6.75 8.5C6.75 9.19036 7.30964 9.75 8 9.75Z" fill="currentColor" stroke="none" />
    </svg>
  )
}

function UsageStatIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path vectorEffect="non-scaling-stroke" d="M13.1967 5.1869C13.7232 4.77378 14.0003 4.30517 14.0001 3.82819C14.0003 3.3512 13.7232 2.88259 13.1967 2.46947C12.6702 2.05635 11.9128 1.71328 11.0006 1.47475C10.0885 1.23621 9.05371 1.11062 8.00039 1.1106C6.94707 1.11057 5.9123 1.23612 5.00009 1.47461C4.08742 1.71301 3.32948 2.05604 2.80249 2.46919C2.2755 2.88235 1.99805 3.35106 1.99805 3.82819C1.99805 4.30531 2.2755 4.77402 2.80249 5.18718C3.32948 5.60033 4.08742 5.94336 5.00009 6.18176C5.9123 6.42025 6.94707 6.5458 8.00039 6.54578C9.05371 6.54575 10.0885 6.42016 11.0006 6.18163C11.9128 5.94309 12.6702 5.60002 13.1967 5.1869Z" />
      <path vectorEffect="non-scaling-stroke" d="M2 3.80371V11.7848" />
      <path vectorEffect="non-scaling-stroke" d="M14 3.80371V11.7848" />
      <path vectorEffect="non-scaling-stroke" d="M2 7.81396C2 8.60524 2.63214 9.36411 3.75736 9.92363C4.88258 10.4832 6.4087 10.7975 8 10.7975C9.5913 10.7975 11.1174 10.4832 12.2426 9.92363C13.3679 9.36411 14 8.60524 14 7.81396" />
      <path vectorEffect="non-scaling-stroke" d="M2 11.7847C2 12.6081 2.63214 13.3977 3.75736 13.98C4.88258 14.5622 6.4087 14.8893 8 14.8893C9.5913 14.8893 11.1174 14.5622 12.2426 13.98C13.3679 13.3977 14 12.6081 14 11.7847" />
    </svg>
  )
}

function ContextRingIcon({ percent }: { percent: number }) {
  const radius = 5.5
  const circumference = 2 * Math.PI * radius
  return (
    <svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true">
      <circle cx="7" cy="7" r={radius} className="composer-context-track" />
      <circle cx="7" cy="7" r={radius} className="composer-context-fill" strokeDasharray={`${(circumference * percent) / 100} ${circumference}`} transform="rotate(-90 7 7)" />
    </svg>
  )
}

function reading(first: string, second: string | null): { label: ReactNode; text: string } {
  if (second === null) return { label: first, text: first }
  return {
    label: (
      <>
        {first}
        <span className="composer-stat-sep" aria-hidden>·</span>
        {second}
      </>
    ),
    text: `${first} · ${second}`
  }
}

function DialogRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </>
  )
}

function DialogHead({ icon, title, value }: { icon: ReactNode; title: string; value: string }) {
  return (
    <>
      <div className="composer-stat-dialog-head">
        <span className="composer-stat-dialog-title">{icon}{title}</span>
        <span className="composer-stat-dialog-value">{value}</span>
      </div>
      <div className="composer-stat-dialog-rule" aria-hidden />
    </>
  )
}

export function ComposerStats({ conversation, state }: { conversation: Conversation; state: StateItem | null }) {
  const stats = useSessionStats(conversation)
  const context = state?.context ?? conversation.context ?? null
  const [open, setOpen] = useState<StatId | null>(null)
  const [clipped, setClipped] = useState<Record<StatId, boolean>>({ activity: false, usage: false, context: false })
  const root = useRef<HTMLDivElement>(null)
  const labels = useRef<Record<StatId, HTMLSpanElement | null>>({ activity: null, usage: null, context: null })
  const openTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Escape hides a card until the pointer leaves or the reading is chosen again.
  const dismissed = useRef<StatId | null>(null)
  // A click on the card (not a focusable element) blurs its button with no related target; the
  // pointer still being in the row or card must keep the card open.
  const pointerInside = useRef(false)

  const cancelOpen = useCallback(() => {
    if (openTimer.current !== null) { clearTimeout(openTimer.current); openTimer.current = null }
  }, [])
  const cancelClose = useCallback(() => {
    if (closeTimer.current !== null) { clearTimeout(closeTimer.current); closeTimer.current = null }
  }, [])
  const close = useCallback(() => {
    cancelOpen()
    cancelClose()
    setOpen(null)
  }, [cancelOpen, cancelClose])
  // Leaving a reading or its card closes it after a short grace, so crossing a small gap on the
  // way to the next reading still swaps directly instead of flickering.
  const closeSoon = useCallback(() => {
    cancelOpen()
    cancelClose()
    closeTimer.current = setTimeout(() => {
      closeTimer.current = null
      setOpen(null)
    }, 180)
  }, [cancelOpen, cancelClose])

  useEffect(() => {
    close()
    dismissed.current = null
    setClipped({ activity: false, usage: false, context: false })
  }, [conversation.id, close])
  useEffect(() => () => { cancelOpen(); cancelClose() }, [cancelOpen, cancelClose])
  useEffect(() => {
    if (!stats && (open === 'activity' || open === 'usage')) close()
  }, [stats, open, close])
  useEffect(() => {
    if (open === null) return
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && root.current?.contains(event.target)) return
      close()
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      dismissed.current = open
      close()
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, close])
  useEffect(() => {
    // Even a pending open timer must not show a card after the window loses focus.
    const onWindowBlur = () => {
      pointerInside.current = false
      dismissed.current = null
      close()
    }
    window.addEventListener('blur', onWindowBlur)
    return () => window.removeEventListener('blur', onWindowBlur)
  }, [close])

  const measure = useCallback((id: StatId) => {
    const element = labels.current[id]
    if (!element) return
    const next = element.scrollWidth > element.clientWidth + 1
    setClipped((current) => current[id] === next ? current : { ...current, [id]: next })
  }, [])
  // Know which readings are shortened before the first hover, so their full value is available
  // to the tooltip from the start.
  useEffect(() => {
    measure('activity')
    measure('usage')
    measure('context')
    const observer = new ResizeObserver(() => {
      measure('activity')
      measure('usage')
      measure('context')
    })
    for (const id of ['activity', 'usage', 'context'] as const) {
      if (labels.current[id]) observer.observe(labels.current[id])
    }
    return () => observer.disconnect()
  }, [stats, measure])
  const hover = (id: StatId) => {
    cancelOpen()
    cancelClose()
    if (dismissed.current === id || open === id) return
    const label = labels.current[id]
    // A shortened reading first shows its complete value as a tooltip; give that its 300ms before
    // the card replaces it.
    const shortened = label !== null && label.scrollWidth > label.clientWidth + 1
    openTimer.current = setTimeout(() => {
      openTimer.current = null
      dismissed.current = null
      setOpen(id)
    }, shortened ? 430 : 140)
  }
  // Moving to another reading or into the card hands over; moving anywhere else — including the
  // empty parts of the row — closes.
  const leave = (event: ReactPointerEvent<HTMLElement>) => {
    const to = event.relatedTarget
    if (to instanceof Element) {
      if (to.closest('.composer-stat-dialog')) return
      const stat = to.closest('.composer-stat')
      if (stat) {
        if (stat !== event.currentTarget) dismissed.current = null
        // Only a reading that can open its own card takes the hover over; a plain reading lets
        // the current card close.
        if (stat.querySelector('button[aria-haspopup="dialog"]')) return
      }
    }
    dismissed.current = null
    closeSoon()
  }
  const rootEnter = () => { pointerInside.current = true; cancelClose() }
  const rootLeave = () => { pointerInside.current = false; dismissed.current = null; closeSoon() }
  const dialogEnter = () => { cancelOpen(); cancelClose() }
  const dialogLeave = (event: ReactPointerEvent<HTMLElement>) => {
    dismissed.current = null
    const to = event.relatedTarget
    if (to instanceof Element) {
      if (to.closest('.composer-stat-dialog')) return
      const stat = to.closest('.composer-stat')
      if (stat?.querySelector('button[aria-haspopup="dialog"]')) return
    }
    closeSoon()
  }
  // Keyboard focus (Tab / Enter) opens the card too; a pointer click never pins it open.
  const focus = (id: StatId, event: ReactFocusEvent<HTMLButtonElement>) => {
    if (!event.currentTarget.matches(':focus-visible')) return
    cancelOpen()
    cancelClose()
    dismissed.current = null
    setOpen(id)
  }
  const blur = (event: ReactFocusEvent<HTMLButtonElement>) => {
    const to = event.relatedTarget
    if (to instanceof Node && root.current?.contains(to)) return
    if (to === null && pointerInside.current) return
    dismissed.current = null
    closeSoon()
  }
  const select = (id: StatId) => {
    cancelOpen()
    cancelClose()
    dismissed.current = null
    setOpen(id)
  }

  const speed = stats ? speedText(stats) : null
  const activity = stats && stats.steps > 0
    ? { icon: <GaugeStatIcon />, ...reading(countsText(stats), speed) }
    : null
  const cacheHit = stats ? cacheHitText(stats) : null
  const usage = stats && (promptTokens(stats) > 0 || stats.outputTokens > 0)
    ? { icon: <UsageStatIcon />, ...reading(totalText(stats), cacheHit) }
    : null
  const activityRows = stats !== null && (stats.llmMs > 0 || stats.toolMs > 0 || stats.ttftSteps > 0 || speed !== null)
  const activityDialog = open === 'activity' && activity && stats !== null && activityRows
  const contextMeter = context && context.window !== null && context.window > 0
    ? { percent: Math.min(100, Math.round((context.used / context.window) * 100)), used: context.used, window: context.window }
    : null
  const breakdown = stats?.contextBreakdown
  const breakdownTotal = breakdown ? breakdown.systemTokens + breakdown.toolsTokens + breakdown.messageTokens : 0
  const contextSegments = contextMeter
    ? breakdown && breakdownTotal > 0
      ? ([
          { part: 'system', tokens: breakdown.systemTokens },
          { part: 'tools', tokens: breakdown.toolsTokens },
          { part: 'messages', tokens: breakdown.messageTokens }
        ] as const).filter((segment) => segment.tokens > 0).map((segment) => ({ ...segment, width: (contextMeter.percent * segment.tokens) / breakdownTotal }))
      : [{ part: 'used' as const, tokens: contextMeter.used, width: contextMeter.percent }]
    : []

  const pill = (id: StatId, content: { icon: ReactNode; label: ReactNode; text: string }, interactive: boolean, tooltip = true) => {
    if (!interactive) {
      return (
        <span className="composer-stat" data-composer-stat={id}>
          <span className="composer-stat-pill">{content.icon}<span className="composer-stat-label">{content.label}</span></span>
        </span>
      )
    }
    return (
      <span
        className="composer-stat"
        data-composer-stat={id}
        onPointerEnter={() => { measure(id); hover(id) }}
        onPointerLeave={leave}
      >
        <button
          type="button"
          className="composer-stat-pill"
          aria-haspopup="dialog"
          aria-expanded={open === id}
          aria-label={content.text}
          data-tooltip={tooltip && clipped[id] && open !== id ? content.text : undefined}
          data-tooltip-side="top"
          onClick={() => select(id)}
          onFocus={(event) => focus(id, event)}
          onBlur={blur}
        >
          {content.icon}
          <span className="composer-stat-label" ref={(element) => { labels.current[id] = element }}>{content.label}</span>
        </button>
      </span>
    )
  }

  return (
    <div className="composer-stats" ref={root} role="group" aria-label={t('ComposerStats.dialogTitle')} data-composer-stats
      onPointerEnter={rootEnter} onPointerLeave={rootLeave}>
      {activity && pill('activity', activity, activityRows)}
      {usage && pill('usage', usage, true)}
      {contextMeter && pill('context', {
        icon: <ContextRingIcon percent={contextMeter.percent} />,
        label: `${contextMeter.percent}%`,
        text: t('ComposerStats.contextUsed', { percent: `${contextMeter.percent}%` })
      }, true, false)}
      {activityDialog && (
        <div
          className="composer-stat-dialog"
          role="dialog"
          aria-label={t('ComposerStats.dialogTitle')}
          data-composer-stat-dialog="activity"
          onPointerEnter={dialogEnter}
          onPointerLeave={dialogLeave}
        >
          <DialogHead icon={<GaugeStatIcon />} title={t('ComposerStats.dialogTitle')} value={countsText(stats)} />
          <dl className="composer-stat-dialog-rows">
            {stats.llmMs > 0 && <DialogRow label={t('ComposerStats.llmTime')}>{formatStatDuration(stats.llmMs)}</DialogRow>}
            {stats.toolMs > 0 && <DialogRow label={t('ComposerStats.toolTime')}>{formatStatDuration(stats.toolMs)}</DialogRow>}
            {stats.ttftSteps > 0 && <DialogRow label={t('ComposerStats.ttft')}>{formatStatDuration(stats.ttftMs / stats.ttftSteps)}</DialogRow>}
            {speed !== null && <DialogRow label={t('ComposerStats.speed')}>{speed}</DialogRow>}
          </dl>
        </div>
      )}
      {open === 'usage' && usage && stats && (
        <div
          className="composer-stat-dialog"
          role="dialog"
          aria-label={t('ComposerStats.usageTitle')}
          data-composer-stat-dialog="usage"
          onPointerEnter={dialogEnter}
          onPointerLeave={dialogLeave}
        >
          <DialogHead icon={<UsageStatIcon />} title={t('ComposerStats.usageTitle')} value={exactCountText(promptTokens(stats) + stats.outputTokens)} />
          <dl className="composer-stat-dialog-rows">
            {cacheHitPercent(stats) !== null && <DialogRow label={t('ComposerStats.cacheHitLabel')}>{`${cacheHitPercent(stats)}%`}</DialogRow>}
            <DialogRow label={t('ComposerStats.uncachedInput')}>{exactCountText(stats.uncachedInputTokens)}</DialogRow>
            <DialogRow label={t('ComposerStats.cacheRead')}>{exactCountText(stats.cacheReadTokens)}</DialogRow>
            {stats.cacheWriteTokens !== 0 && <DialogRow label={t('ComposerStats.cacheWrite')}>{exactCountText(stats.cacheWriteTokens)}</DialogRow>}
            <DialogRow label={t('ComposerStats.output')}>{exactCountText(stats.outputTokens)}</DialogRow>
          </dl>
        </div>
      )}
      {open === 'context' && contextMeter && (
        <div
          className="composer-stat-dialog composer-context-dialog"
          role="dialog"
          aria-label={t('ComposerStats.contextUsed', { percent: `${contextMeter.percent}%` })}
          data-composer-stat-dialog="context"
          onPointerEnter={dialogEnter}
          onPointerLeave={dialogLeave}
        >
          <div className="composer-context-head">
            <span className="composer-context-headline">{t('ComposerStats.contextHeadline')}</span>
            <span className="composer-context-percent">{contextMeter.percent}%</span>
            <span className="composer-context-figures">{`~${formatStatTokens(contextMeter.used)} / ${formatStatTokens(contextMeter.window)}`}</span>
          </div>
          <div className="composer-context-bar" aria-hidden="true">
            {contextSegments.map((segment) => (
              <span key={segment.part} className="composer-context-segment" data-part={segment.part} style={{ width: `${segment.width}%` }} />
            ))}
          </div>
          {breakdown && breakdownTotal > 0 && (
            <dl className="composer-context-rows">
              <div className="composer-context-row">
                <dt><span className="composer-context-swatch" data-part="system" aria-hidden="true" />{t('ComposerStats.contextSystem')}</dt>
                <dd>{`~${formatStatTokens(breakdown.systemTokens)}`}</dd>
              </div>
              <div className="composer-context-row">
                <dt><span className="composer-context-swatch" data-part="tools" aria-hidden="true" />{t('ComposerStats.contextTools')}</dt>
                <dd>{`~${formatStatTokens(breakdown.toolsTokens)}`}</dd>
              </div>
              <div className="composer-context-row">
                <dt><span className="composer-context-swatch" data-part="messages" aria-hidden="true" />{t('ComposerStats.contextMessages')}</dt>
                <dd>{`~${formatStatTokens(breakdown.messageTokens)}`}</dd>
              </div>
            </dl>
          )}
        </div>
      )}
    </div>
  )
}
