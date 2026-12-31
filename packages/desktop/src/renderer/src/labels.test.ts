// Modified for Curia; see MODIFICATIONS.md.
import { describe, expect, it } from 'vitest'
import { getLocale, setLocale } from './i18n'
import { agoText, chatDayAndTime, messageTime, reasonText } from './labels'

it('preserves skill validation and conflict details from core', () => {
  expect(reasonText('skills-name-conflict', 'review · Claude Code：repo-a、repo-b')).toContain('repo-a、repo-b')
  expect(reasonText('skills-none-found', 'skills/tdd：缺少 description')).toContain('缺少 description')
})

it('keeps the source plugin explanation when settings are refused', () => {
  expect(reasonText('source-invalid-settings', '空间地址应以 https:// 开头')).toContain('空间地址应以 https:// 开头')
  expect(reasonText('source-bad-query', 'JQL 有误')).toContain('JQL 有误')
  expect(reasonText('source-auth-failed', 'token secret detail')).not.toContain('secret')
})

it('turns a stale team save into the conflict guidance', () => {
  const previous = getLocale()
  try {
    setLocale('zh-CN')
    expect(reasonText('squad-changed', 'core fallback')).toContain('团队已在其他窗口或设备上更新')
    setLocale('en')
    expect(reasonText('squad-changed', 'core fallback')).toContain('updated elsewhere')
  } finally { setLocale(previous) }
})

it('says a refused memory entry in the user\'s words, with core\'s limits', () => {
  const forAgent = '已有 20 条记忆在等用户确认，先不要再记，等用户处理后再保存'
  expect(reasonText('memory-too-long', forAgent)).toBe('单条记忆最多 400 字，请缩短或拆分。')
  expect(reasonText('memory-pending-full', forAgent)).toBe('有 20 条记忆待确认，请先处理。')
  expect(['memory-full', 'memory-secret', 'memory-off', 'memory-not-found', 'memory-forget-held'].map((reason) => reasonText(reason, forAgent))).not.toContain(forAgent)
  // Git failing on the project's folder: said without the path and git's words core wrote for the agent.
  const unreadable = 'Git 现在读不出 /work/shop-web 属于哪个仓库（fatal: detected dubious ownership），这个项目的记忆暂时不能保存'
  expect(reasonText('memory-project-unreadable', unreadable)).toBe('暂时无法读取项目 Git 仓库，不能保存项目记忆。')
  setLocale('en')
  expect(reasonText('memory-project-unreadable', unreadable)).toBe('Git cannot read this project’s repository right now, so entries for this project cannot be saved.')
  setLocale('zh-CN')
})

describe('messageTime', () => {
  const now = new Date(2026, 9, 3, 10, 30).getTime()

  it('says only the time for a message from today, however early', () => {
    expect(messageTime(new Date(2026, 9, 3, 0, 5).getTime(), now)).toBe('00:05')
    expect(messageTime(new Date(2026, 9, 3, 9, 41).getTime(), now)).toBe('09:41')
  })

  it('adds the day for one from before today, and the year for one from an earlier year', () => {
    expect(messageTime(new Date(2026, 9, 2, 23, 59).getTime(), now)).toBe('10月2日 23:59')
    expect(messageTime(new Date(2026, 0, 15, 8, 0).getTime(), now)).toBe('1月15日 08:00')
    expect(messageTime(new Date(2025, 11, 31, 18, 20).getTime(), now)).toBe('2025年12月31日 18:20')
  })
})

describe('chatDayAndTime', () => {
  const now = new Date(2026, 9, 3, 10, 30).getTime()

  it('always says the day, and the year only for an earlier one', () => {
    expect(chatDayAndTime(new Date(2026, 9, 3, 9, 41).getTime(), now)).toBe('10月3日 09:41')
    expect(chatDayAndTime(new Date(2025, 7, 29, 10, 42).getTime(), now)).toBe('2025年8月29日 10:42')
  })
})

describe('agoText', () => {
  const now = new Date(2026, 9, 14, 15, 30).getTime()
  const at = (...parts: [number, number, number, number, number]) => new Date(...parts).getTime()

  it('counts minutes, then hours within today', () => {
    expect(agoText(now - 20_000, now)).toBe('刚刚')
    expect(agoText(at(2026, 9, 14, 15, 27), now)).toBe('3 分钟前')
    expect(agoText(at(2026, 9, 14, 13, 10), now)).toBe('2 小时前')
    expect(agoText(at(2026, 9, 14, 0, 5), now)).toBe('15 小时前')
  })

  it('counts days and weeks by the calendar, then gives the day', () => {
    expect(agoText(at(2026, 9, 13, 23, 50), now)).toBe('昨天')
    expect(agoText(at(2026, 9, 10, 9, 0), now)).toBe('4 天前')
    expect(agoText(at(2026, 8, 29, 11, 57), now)).toBe('2 周前')
    expect(agoText(at(2026, 7, 2, 8, 0), now)).toBe('8月2日')
    expect(agoText(at(2025, 11, 31, 8, 0), now)).toBe('2025年12月31日')
  })
})
