// Modified for Curia; see MODIFICATIONS.md.
import { describe, expect, it, afterEach } from 'vitest'
import { workingPlaceholder } from './composer-placeholder'
import { setLocale } from './i18n'

describe('workingPlaceholder', () => {
  afterEach(() => setLocale('zh-CN'))

  it('keeps a running turn’s placeholder concise; the send card owns its shortcuts', () => {
    const text = workingPlaceholder({ awaiting: false })
    expect(text).toBe('输入下一条消息…')
    expect(text).not.toMatch(/Enter|Esc|Ctrl|⌘|F[0-9]|{.+}/)
  })

  it('asks the user to handle the pending request first', () => {
    const text = workingPlaceholder({ awaiting: true })
    expect(text).toBe('请先处理待确认请求')
    expect(text).not.toContain('下一条')
  })

  it('provides the same distinct states in English', () => {
    setLocale('en')
    expect(workingPlaceholder({ awaiting: false })).toBe('Enter the next message…')
    expect(workingPlaceholder({ awaiting: true })).toBe('Respond to the pending request first')
  })
})
