import { describe, expect, it } from 'vitest'
import type { ExternalSession } from '@antumi/protocol'
import { isInternalHistorySession, resumableSessions } from './resumable-sessions'

function session(title: string, extra: Partial<ExternalSession> = {}): ExternalSession {
  return {
    agent: 'dsh', sessionId: title, cwd: 'C:/w', title, firstPrompt: title, updatedAt: 1,
    status: 'new', problem: null, conversationId: null, source: 'desktop', continuation: 'native', ...extra
  } as ExternalSession
}

describe('resumable history', () => {
  it('leaves out the helper sessions whose title is an internal prompt', () => {
    expect(isInternalHistorySession(session('用户用 @ 点名智能体时，先查找对应智能体并委派…'))).toBe(true)
    expect(isInternalHistorySession(session('此会话还包含以下项目，请按绝对路径访问…'))).toBe(true)
    expect(isInternalHistorySession(session('你是用户配置的智能体「于和」。'))).toBe(true)
    expect(isInternalHistorySession(session('你正在参加 Curia 的一场圆桌讨论…'))).toBe(true)
    expect(isInternalHistorySession(session('本地Curia 和Orca全面对比。'))).toBe(false)
  })
  it('lists only the user chat sessions', () => {
    const history = resumableSessions([
      session('本地Curia 和Orca全面对比。', { updatedAt: 3 }),
      session('此会话还包含以下项目，请按绝对路径访问…', { updatedAt: 4 }),
      session('WB和EMSA是啥来着', { updatedAt: 2 })
    ], () => true)
    expect(history.all.map((entry) => entry.title)).toEqual(['本地Curia 和Orca全面对比。', 'WB和EMSA是啥来着'])
    expect(history.count).toBe(2)
  })
})
