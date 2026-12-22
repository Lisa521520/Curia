// Modified for Curia; see MODIFICATIONS.md.
import { afterEach, describe, expect, it } from 'vitest'
import type { SessionStats } from '@antumi/protocol'
import { setLocale } from './i18n'
import {
  cacheHitPercent, cacheHitText, countsText, exactCountText, formatCacheHitPercent, formatExactTokens, formatSpeed,
  formatStatDuration, formatStatTokens, outputSpeed, promptTokens, speedText, totalText, totalTokens
} from './composer-stats'

const stats = (patch: Partial<SessionStats> = {}): SessionStats => ({
  turns: 36, steps: 1335, llmMs: 170 * 60_000 + 18_000, toolMs: 207 * 60_000 + 15_000,
  ttftMs: 2_500 * 10, ttftSteps: 10, decodeMs: 46_000, decodeTokens: 8_050, ...patch,
  uncachedInputTokens: 6_000_000, cacheReadTokens: 598_000_000, cacheWriteTokens: 0, outputTokens: 1_000_000
})

// The figures a real DeepSeek Harness session produced (1 turn, 72 steps, 11.5M billed tokens).
const kimi: SessionStats = {
  turns: 1, steps: 72, llmMs: 208_748, toolMs: 457_636, ttftMs: 41_049, ttftSteps: 72,
  decodeMs: 167_699, decodeTokens: 44_707,
  uncachedInputTokens: 168_771, cacheReadTokens: 11_302_144, cacheWriteTokens: 0, outputTokens: 44_707
}

afterEach(() => setLocale('zh-CN'))

describe('composer session statistics formatting', () => {
  it('reads the bar as DSH does', () => {
    const s = stats()
    expect(countsText(s)).toBe('36 轮 1335 步')
    expect(speedText(s)).toBe('175 tok/s')
    expect(totalText(s)).toBe('605M tok')
    expect(cacheHitText(s)).toBe('缓存命中 99%')
    expect(formatStatDuration(170 * 60_000 + 18_000)).toBe('170分18秒')
    expect(formatStatDuration(2_450)).toBe('2.5秒')
    expect(formatStatDuration(45_230)).toBe('45.2秒')
  })

  it('formats the figures of a real DSH session', () => {
    expect(countsText(kimi)).toBe('1 轮 72 步')
    expect(formatStatDuration(kimi.llmMs)).toBe('3分29秒')
    expect(formatStatDuration(kimi.toolMs)).toBe('7分38秒')
    expect(formatStatDuration(kimi.ttftMs / kimi.ttftSteps)).toBe('0.6秒')
    expect(speedText(kimi)).toBe('267 tok/s')
    expect(totalText(kimi)).toBe('11.5M tok')
    expect(cacheHitText(kimi)).toBe('缓存命中 99%')
    expect(totalTokens(kimi)).toBe(11_515_622)
    expect(exactCountText(totalTokens(kimi))).toBe('11,515,622 tok')
    expect(cacheHitPercent(kimi)).toBe('99')
    expect(promptTokens(kimi)).toBe(11_470_915)
    expect(outputSpeed(kimi)).toBeCloseTo(266.59, 1)
  })

  it('keeps compact token counts and speeds in the same ranges', () => {
    expect(formatStatTokens(517)).toBe('517')
    expect(formatStatTokens(1_234)).toBe('1.2K')
    expect(formatStatTokens(12_345)).toBe('12.3K')
    expect(formatStatTokens(517_000)).toBe('517K')
    expect(formatStatTokens(1_200_000)).toBe('1.2M')
    expect(formatStatTokens(605_000_000)).toBe('605M')
    expect(formatSpeed(2.54)).toBe('2.5')
    expect(formatSpeed(9.96)).toBe('10')
    expect(formatSpeed(174.6)).toBe('175')
    expect(formatExactTokens(11_515_622)).toBe('11,515,622')
  })

  it('never rounds a partial cache hit up to 100%', () => {
    expect(formatCacheHitPercent(0, 1_000)).toBe('0')
    expect(formatCacheHitPercent(999, 1_000)).toBe('99.9')
    expect(formatCacheHitPercent(9999, 10_000)).toBe('99.99')
    expect(formatCacheHitPercent(100, 100)).toBe('100')
    expect(formatCacheHitPercent(0, 0)).toBeNull()
  })

  it('localizes the readings and dialog labels into English', () => {
    setLocale('en')
    expect(countsText(kimi)).toBe('1 turns 72 steps')
    expect(cacheHitText(kimi)).toBe('Cache hit 99%')
    expect(totalText(kimi)).toBe('11.5M tok')
    expect(formatStatDuration(2_450)).toBe('2.5s')
    expect(formatStatDuration(170 * 60_000 + 18_000)).toBe('170m18s')
  })
})
