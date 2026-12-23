import { describe, expect, it } from 'vitest'
import { claudeLoginNotice, noticeSummary, readableNotice } from './chat-notices'

describe('readableNotice', () => {
  it('says when a Claude usage limit lifts in local time', () => {
    const at = new Date()
    at.setHours(15, 4, 0, 0)
    const seconds = Math.floor(at.getTime() / 1000)
    expect(readableNotice(`Claude AI usage limit reached|${seconds}`)).toBe('Claude 的用量到了上限，15:04 恢复')
    expect(readableNotice('Not logged in · Please run /login')).toContain('Claude Code 还没有登录')
    expect(readableNotice('something else')).toBe('something else')
    expect(readableNotice('Error: RetriableError: [deadline_exceeded] bidi_append_deadline_exceeded: append seqno=14 (6 bytes) exceeded 60001ms deadline')).toBe('Cursor 连接超时，回复没有写完')
  })

  it('translates only Claude Code’s exact logged-out reply, not /login documentation or another agent', () => {
    expect(claudeLoginNotice('claude', 'Not logged in · Please run /login')).toContain('Claude Code 还没有登录')
    expect(claudeLoginNotice('codex', 'Not logged in · Please run /login')).toBeNull()
    expect(claudeLoginNotice('claude', 'To authenticate, Please run /login in the terminal')).toBeNull()
    expect(claudeLoginNotice('claude', 'Not logged in · Please run /login\nMore detail')).toBeNull()
  })
})

describe('noticeSummary', () => {
  it('keeps a notice to its first line, saying when there is more', () => {
    expect(noticeSummary('Claude Code 异常退出（code 1）：\nstack\ntrace')).toEqual({ first: 'Claude Code 异常退出（code 1）：', more: true })
    expect(noticeSummary('对话上下文已压缩')).toEqual({ first: '对话上下文已压缩', more: false })
  })
})
