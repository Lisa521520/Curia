import { useEffect, useMemo, useState } from 'react'
import type { AgentKind, UsageFilter, UsageHistory, UsageTotals } from '@antumi/protocol'
import { useCore } from '../core-store'
import { t, getLocale } from '../i18n'
import { agentLabel } from '../labels'
import { CopyButton } from './CopyButton'
import { SlidingSegments } from './SlidingSegments'
import './usage-insights.css'

const number = (value: number) => value.toLocaleString(getLocale())
export const usageTokens = (row: UsageTotals) => row.input + row.output

// Only dates and numbers go to the sheet. Null costs are blank, distinct from zero.
export function dailyUsageTable(days: UsageHistory['days']): string {
  const header = [
    t('UsageInsights.date'), t('UsageInsights.requests'), t('UsageInsights.tokens'), t('UsageInsights.input'),
    t('UsageInsights.output'), t('UsageInsights.cacheRead'), t('UsageInsights.cacheWrite'),
    t('UsageInsights.pricedCount'), t('UsageInsights.cost') + ' (USD)', t('UsageInsights.billed'), t('UsageInsights.estimate')
  ]
  const rows = [...days].sort((a, b) => a.day.localeCompare(b.day)).map(row => [
    /^\d{4}-\d{2}-\d{2}$/.test(row.day) ? row.day : '', row.requests, usageTokens(row), row.input, row.output,
    row.cacheRead, row.cacheWrite, row.priced, row.costUsd, row.reportedUsd, row.estimatedUsd
  ])
  return [header, ...rows].map(row => row.join('\t')).join('\r\n')
}

function money(value: number | null) {
  if (value === null) return '—'
  if (value > 0 && value < 0.000001) return '< $0.000001'
  return value.toLocaleString(getLocale(), {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 6
  })
}

export function usageCost(row: UsageTotals) {
  const partial = row.costUsd !== null && row.priced < row.requests
  return money(row.costUsd) + (partial ? '*' : '')
}

function modelName(agent: AgentKind, model: string | null | undefined) {
  return `${agentLabel(agent)} · ${model ?? t('UsageInsights.unknownModel')}`
}

function period(rows: UsageHistory['days']) {
  const requests = rows.reduce((sum, d) => sum + d.requests, 0)
  const priced = rows.reduce((sum, d) => sum + d.priced, 0)
  const tokens = rows.reduce((sum, d) => sum + usageTokens(d), 0)
  const known = priced > 0 && rows.every(d => d.priced === 0 || d.costUsd !== null)
    ? rows.reduce((sum, d) => sum + (d.priced ? d.costUsd! : 0), 0) : null
  return {
    start: rows[0]!.day, end: rows[rows.length - 1]!.day,
    requests, tokens, meanTokens: requests ? tokens / requests : null,
    priced, known, estimated: rows.some(d => d.estimatedUsd !== null),
    meanCost: known === null ? null : known / priced,
    complete: known !== null && requests === priced
  }
}

// The core emits one bucket per calendar day in the requested time zone, ending
// with today. UTC arithmetic here validates date labels, not local 24-hour spans.
export function usagePeriods(days: UsageHistory['days'], range: number) {
  const span = range === 90 ? 30 : range === 30 ? 14 : range === 7 ? 3 : 0
  if (!span || days.length !== range) return null
  const ordered = [...days].sort((a, b) => a.day.localeCompare(b.day))
  let last: number | undefined
  for (const row of ordered) {
    const stamp = Date.parse(row.day + 'T00:00:00Z')
    if (!Number.isFinite(stamp) || new Date(stamp).toISOString().slice(0, 10) !== row.day ||
        (last !== undefined && stamp !== last + 86400000) || row.priced < 0 || row.priced > row.requests) return null
    last = stamp
  }
  return { span, before: period(ordered.slice(-2 * span - 1, -span - 1)), current: period(ordered.slice(-span - 1, -1)) }
}

export function relativeChange(before: number | null, current: number | null): number | null {
  if (before === null || current === null || before <= 0) return null
  const result = (current - before) / before
  return Number.isFinite(result) ? result : null
}

function PeriodComparison({ days, range, zone }: { days: UsageHistory['days']; range: number; zone: string }) {
  const pair = usagePeriods(days, range)
  if (!pair) return null
  const { span, before, current } = pair
  const change = (a: number | null, b: number | null) => relativeChange(a, b)?.toLocaleString(getLocale(), {
    style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero'
  }) ?? '—'
  const pricedChange = (a: number | null, b: number | null) => before.complete && current.complete ? change(a, b) : '—'
  const average = (n: number | null) => n === null ? '—' : n.toLocaleString(getLocale(), { maximumFractionDigits: 1 })
  const cost = (p: typeof current, value: number | null) => money(value) + (value !== null && !p.complete ? '*' : '')
  const rows = [
    [t('UsageInsights.requests'), number(before.requests), number(current.requests), change(before.requests, current.requests)],
    [t('UsageInsights.tokens'), number(before.tokens), number(current.tokens), change(before.tokens, current.tokens)],
    [t('UsageInsights.perRequest'), average(before.meanTokens), average(current.meanTokens), change(before.meanTokens, current.meanTokens)],
    [t('UsageInsights.pricedCount'), before.priced + '/' + before.requests, current.priced + '/' + current.requests, '—'],
    [t('UsageInsights.cost'), cost(before, before.known), cost(current, current.known), pricedChange(before.known, current.known)],
    [t('UsageInsights.meanCost'), cost(before, before.meanCost), cost(current, current.meanCost), pricedChange(before.meanCost, current.meanCost)]
  ] as const
  return <details className="uin-compare">
    <summary>{t('UsageInsights.compare', { count: span })}</summary>
    <div className="uin-note">{t('UsageInsights.dates', { from: before.start, to: before.end, start: current.start, end: current.end, zone })}</div>
    <table>
      <thead><tr>
        <th scope="col">{t('UsageInsights.metric')}</th>
        <th scope="col">{t('UsageInsights.before')}</th>
        <th scope="col">{t('UsageInsights.current')}</th>
        <th scope="col">{t('UsageInsights.change')}</th>
      </tr></thead>
      <tbody>{rows.map(([label, a, b, delta]) => <tr key={label}>
        <th scope="row">{label}</th><td>{a}</td><td>{b}</td><td>{delta}</td>
      </tr>)}</tbody>
    </table>
    <div className="uin-note">{t('UsageInsights.comparisonNote')} {(before.estimated || current.estimated) && t('UsageInsights.hasEstimate')}</div>
  </details>
}

function Trend({ days }: { days: UsageHistory['days'] }) {
  const ordered = [...days].sort((a, b) => a.day.localeCompare(b.day))
  const [index, select] = useState(days.length - 1)
  const [cost, setCost] = useState(false)
  const current = ordered[index]
  if (!current) return null
  const value = (row: UsageTotals) => cost ? row.costUsd ?? 0 : usageTokens(row)
  const peak = Math.max(...ordered.map(value)) || 1
  const describe = (row: typeof current) =>
    `${row.day} · ${t('UsageInsights.tokens')} ${number(usageTokens(row))} · ${t('UsageInsights.requests')} ${number(row.requests)} · ${t('UsageInsights.cost')} ${usageCost(row)}`

  return (
    <section className="uin-section">
      <div className="uin-line">
        <strong>{t('UsageInsights.trend')}</strong>
        <SlidingSegments className="uin-options task-workspace-view-switch" selection={cost} role="group" aria-label={t('UsageInsights.trend')}>
          <button type="button" aria-pressed={!cost} onClick={() => setCost(false)}>
            {t('UsageInsights.tokenMetric')}
          </button>
          <button type="button" aria-pressed={cost} onClick={() => setCost(true)}>
            {t('UsageInsights.costMetric')}
          </button>
        </SlidingSegments>
      </div>
      <div className="uin-bars" role="group" aria-label={t('UsageInsights.trendHint')}>
        {ordered.map((row, i) => (
          <button
            type="button"
            key={row.day}
            title={describe(row)}
            aria-label={describe(row)}
            aria-pressed={index === i}
            tabIndex={index === i ? 0 : -1}
            onClick={() => select(i)}
            onFocus={() => select(i)}
            onKeyDown={event => {
              if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
              event.preventDefault()
              const next = event.key === 'ArrowLeft'
                ? event.currentTarget.previousElementSibling
                : event.currentTarget.nextElementSibling
              if (next instanceof HTMLButtonElement) next.focus()
            }}
          >
            <span style={{ height: `${100 * value(row) / peak}%` }} />
          </button>
        ))}
      </div>
      <div className="uin-line uin-note">
        <span>{ordered[0]?.day}</span>
        <span>{t('UsageInsights.trendHint')}</span>
        <span>{ordered[ordered.length - 1]?.day}</span>
      </div>
      <div className="uin-detail" aria-live="polite">{describe(current)}</div>
    </section>
  )
}

export function UsageInsights() {
  const rpc = useCore(s => s.rpc)
  const [filter, setFilter] = useState<UsageFilter>(() => ({
    source: 'antumi',
    range: 30,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone
  }))
  const supported = rpc?.features.includes('usage-analytics')
  const query = useMemo(() => ({ rpc, filter, supported }), [rpc, filter, supported])
  const [result, setResult] = useState<{ query: typeof query; data: UsageHistory | null }>()

  useEffect(() => {
    if (!query.rpc || !query.supported) return
    let active = true
    const finish = (data: UsageHistory | null) => {
      if (active) setResult({ query, data })
    }
    void query.rpc.call('usage.history', query.filter).then(finish, () => finish(null))
    return () => { active = false }
  }, [query])

  if (!rpc) {
    return <p role="status">{t('WorkQueue.waiting')}</p>
  }
  if (!supported) return <p role="status">{t('UsageInsights.unsupported')}</p>

  const data = result?.query === query ? result.data : undefined
  const sources = [
    ['antumi', t('UsageInsights.antumi')],
    ['external', t('UsageInsights.external')],
    ['all', t('UsageInsights.all')]
  ] as const
  const source = filter.source ?? 'all'
  const selected = filter.agent === undefined ? undefined : modelName(filter.agent, filter.model)
  const total = data?.totals
  const stats = total ? [
    [t('UsageInsights.requests'), number(total.requests)],
    [t('UsageInsights.tokens'), number(usageTokens(total))],
    [t('UsageInsights.activeDays'), number(data?.days.filter(day => day.requests > 0).length ?? 0)],
    [t('UsageInsights.cost'), usageCost(total)],
    [t('UsageInsights.input'), number(total.input)],
    [t('UsageInsights.output'), number(total.output)],
    [t('UsageInsights.cacheRead'), number(total.cacheRead)],
    [t('UsageInsights.cacheWrite'), number(total.cacheWrite)]
  ] as const : []
  const extra = data?.unallocated
  const separate = extra && extra.requests > 0 ? t('UsageInsights.unallocated', {
    count: extra.requests, tokens: number(usageTokens(extra)), cost: usageCost(extra)
  }) : ''
  const warning = data?.scan.errors.length ? t('UsageInsights.incomplete') : ''
  const summary = [
    sources.find(([key]) => key === source)?.[1],
    t('UsageInsights.days', { count: filter.range }),
    selected,
    ...stats.map(([label, value]) => `${label} ${value}`),
    separate,
    warning,
    t('UsageInsights.pricingNote')
  ].filter(Boolean).join('\n')

  return (
    <div className="uin">
      <div className="uin-line">
        <SlidingSegments className="uin-options task-workspace-view-switch" selection={source} role="group" aria-label={t('UsageInsights.source')}>
          {sources.map(([key, label]) => (
            <button type="button" key={key} aria-pressed={source === key}
              onClick={() => setFilter({ ...filter, source: key === 'all' ? undefined : key })}>
              {label}
            </button>
          ))}
        </SlidingSegments>
        <SlidingSegments className="uin-options task-workspace-view-switch" selection={String(filter.range)} role="group" aria-label={t('UsageInsights.range')}>
          {[7, 30, 90].map(range => (
            <button type="button" key={range} aria-pressed={filter.range === range}
              onClick={() => setFilter({ ...filter, range })}>
              {t('UsageInsights.days', { count: range })}
            </button>
          ))}
        </SlidingSegments>
        <button className="link-button" type="button" onClick={() => setFilter({ ...filter })}>
          {t('UsageInsights.refresh')}
        </button>
      </div>
      {selected && (
        <button type="button" className="link-button uin-back"
          aria-label={t('UsageInsights.removeFilter', { group: t('UsageInsights.model'), name: selected })}
          onClick={() => {
            const next = { ...filter }
            delete next.agent
            delete next.model
            setFilter(next)
          }}>
          ← {selected} ×
        </button>
      )}
      {data === undefined && <p role="status">{t('UsageInsights.loading')}</p>}
      {data === null && <p role="alert">{t('UsageInsights.failed')}</p>}
      {data && total && (
        <>
          {warning && <p role="status">{warning}</p>}
          {total.requests === 0 ? <p>{t('UsageInsights.empty')}</p> : (
            <>
              <dl className="uin-stats">
                {stats.map(([label, value]) => (
                  <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
                ))}
              </dl>
              <div className="uin-note">{t('UsageInsights.cacheHint')}</div>
              <div className="uin-line uin-note">
                <span>{t('UsageInsights.priced', { priced: total.priced, count: total.requests })}</span>
                <span>{t('UsageInsights.reported', { amount: money(total.reportedUsd) })}</span>
                <span>{t('UsageInsights.estimated', { amount: money(total.estimatedUsd) })}</span>
              </div>
              <Trend days={data.days} />
              <PeriodComparison days={data.days} range={filter.range} zone={filter.timeZone} />
            </>
          )}
          {separate && <p className="uin-separate">{separate}</p>}
          <div className="uin-line uin-note">
            <span>{t('UsageInsights.pricingNote')}</span>
            <div className="wb-tools">
              {data.days.length > 0 && <CopyButton text={dailyUsageTable(data.days)} label={t('UsageInsights.copyDaily')}>{t('UsageInsights.copyDaily')}</CopyButton>}
              <CopyButton text={summary} label={t('UsageInsights.copy')}>{t('UsageInsights.copy')}</CopyButton>
            </div>
          </div>
          {!selected && data.models.length > 0 && (
            <section className="uin-section">
              <div className="uin-model uin-note">
                <span>{t('UsageInsights.model')}</span>
                <span>{t('UsageInsights.share')}</span>
                <span>{t('UsageInsights.tokenMetric')}</span>
                <span>{t('UsageInsights.costMetric')}</span>
              </div>
              {[...data.models].sort((a, b) => usageTokens(b) - usageTokens(a)).map(row => {
                const name = modelName(row.agent, row.model)
                const share = usageTokens(row) / (usageTokens(total) || 1)
                return (
                  <button type="button" className="uin-model" key={JSON.stringify([row.agent, row.model])}
                    title={t('UsageInsights.filter', { group: t('UsageInsights.model'), name })}
                    onClick={() => setFilter({ ...filter, agent: row.agent, model: row.model })}>
                    <span>{name}</span>
                    <span>{share.toLocaleString(getLocale(), { style: 'percent', maximumFractionDigits: 1 })}</span>
                    <span>{number(usageTokens(row))}</span>
                    <span>{usageCost(row)}</span>
                  </button>
                )
              })}
            </section>
          )}
        </>
      )}
    </div>
  )
}
