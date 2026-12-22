// Modified for Curia; see MODIFICATIONS.md.
import type { SessionStats } from '@antumi/protocol'
import { t } from './i18n'

// Composer statistics display helpers, following DeepSeek Harness' own formatting: compact K/M
// token counts, token-weighted cache hit that never rounds a partial hit to 100%, compact
// durations (seconds under a minute, whole minutes and seconds above), and TPS to whole numbers
// from 10 up. Pure so the figures can be tested without a DOM.

/** Compact token count: 517 / 12.2K / 517K / 1.2M. */
export function formatStatTokens(value: number): string {
  const scaled = (candidate: number): string => candidate >= 100 ? String(Math.round(candidate)) : String(Math.round(candidate * 10) / 10)
  if (value < 1_000) return String(value)
  if (value < 1_000_000) return t('ComposerStats.thousand', { value: scaled(value / 1_000) })
  return t('ComposerStats.million', { value: scaled(value / 1_000_000) })
}

/** Exact token count with comma grouping, for the dialog rows and headline. */
export function formatExactTokens(value: number): string {
  const digits = String(Math.max(0, Math.round(value)))
  const groups: string[] = []
  for (let end = digits.length; end > 0; end -= 3) groups.unshift(digits.slice(Math.max(0, end - 3), end))
  return groups.join(',')
}

function roundedPercentUnits(cacheReadTokens: number, denominator: number, decimalPlaces: 0 | 1): number {
  const unitsPerPercent = decimalPlaces === 0 ? 1 : 10
  const scale = unitsPerPercent * 100
  const doubledScale = scale * 2
  const denominatorQuotient = Math.floor(denominator / doubledScale)
  const denominatorRemainder = denominator % doubledScale
  let lower = 0
  let upper = scale
  while (lower < upper) {
    const candidate = Math.floor((lower + upper + 1) / 2)
    const factor = candidate * 2 - 1
    const threshold = factor * denominatorQuotient + Math.ceil(factor * denominatorRemainder / doubledScale)
    if (cacheReadTokens >= threshold) lower = candidate
    else upper = candidate - 1
  }
  return lower
}

function displayPercentUnits(units: number, decimalPlaces: 0 | 1): string {
  if (decimalPlaces === 0) return String(units)
  const whole = Math.floor(units / 10)
  const tenths = units % 10
  return tenths === 0 ? String(whole) : `${whole}.${tenths}`
}

/**
 * Display-ready cache-hit share of prompt-side input. Integer text when integer rounding stays
 * below 100; otherwise enough decimals to stay below 100. A full hit is 100, no prompt is null.
 */
export function formatCacheHitPercent(cacheReadTokens: number, promptTokens: number): string | null {
  if (promptTokens <= 0) return null
  const missed = promptTokens - cacheReadTokens
  if (missed <= 0) return '100'
  const roundedUnits = roundedPercentUnits(cacheReadTokens, promptTokens, 0)
  if (roundedUnits < 100) return String(roundedUnits)
  let places = 1
  let gap = missed * 200
  const tens = Math.floor(promptTokens / 10)
  while (gap <= tens) {
    gap *= 10
    places += 1
  }
  const ones = promptTokens % 10
  let roundedLoss = 5
  for (let loss = 1; loss < 5; loss += 1) {
    const factor = loss * 2 + 1
    const threshold = factor * tens + Math.floor(factor * ones / 10)
    if (gap <= threshold) {
      roundedLoss = loss
      break
    }
  }
  return `99.${'9'.repeat(places - 1)}${10 - roundedLoss}`
}

/** Billed prompt-side input: uncached + cache read + cache write. */
export function promptTokens(stats: SessionStats): number {
  return stats.uncachedInputTokens + stats.cacheReadTokens + stats.cacheWriteTokens
}

/** Every token the session was billed for: prompt side plus reply. */
export function totalTokens(stats: SessionStats): number {
  return promptTokens(stats) + stats.outputTokens
}

export function cacheHitPercent(stats: SessionStats): string | null {
  return formatCacheHitPercent(stats.cacheReadTokens, promptTokens(stats))
}

/** Output speed in tokens per second, or null until a step reported both time and tokens. */
export function outputSpeed(stats: SessionStats): number | null {
  if (stats.decodeMs <= 0 || stats.decodeTokens <= 0) return null
  return stats.decodeTokens / (stats.decodeMs / 1_000)
}

export function formatSpeed(value: number): string {
  const clamped = Math.max(0, value)
  return clamped >= 10 ? String(Math.round(clamped)) : String(Math.round(clamped * 10) / 10)
}

/** Compact duration, as DSH's statistics use: 45.2秒 under a minute, then 2分42秒. */
export function formatStatDuration(ms: number): string {
  const seconds = ms / 1_000
  if (seconds < 60) return t('ComposerStats.seconds', { seconds: Math.round(seconds * 10) / 10 })
  const whole = Math.round(seconds)
  return t('ComposerStats.minutesSeconds', { minutes: Math.floor(whole / 60), seconds: whole % 60 })
}

export function countsText(stats: SessionStats): string {
  return t('ComposerStats.counts', { turns: stats.turns, steps: stats.steps })
}

export function totalText(stats: SessionStats): string {
  return t('ComposerStats.tokenCount', { count: formatStatTokens(totalTokens(stats)) })
}

export function cacheHitText(stats: SessionStats): string | null {
  const percent = cacheHitPercent(stats)
  return percent === null ? null : t('ComposerStats.cacheHit', { percent })
}

export function speedText(stats: SessionStats): string | null {
  const speed = outputSpeed(stats)
  return speed === null ? null : t('ComposerStats.tokensPerSecond', { tps: formatSpeed(speed) })
}

export function exactCountText(value: number): string {
  return t('ComposerStats.tokenCount', { count: formatExactTokens(value) })
}
