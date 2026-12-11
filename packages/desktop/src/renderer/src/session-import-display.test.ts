// Modified for Curia; see MODIFICATIONS.md.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'
import type { ExternalSession } from '@antumi/protocol'
import { ResumableSessionList } from './components/ResumableSessions'
import { setLocale } from './i18n'

const session: ExternalSession = { agent: 'cursor', sessionId: 'desktop:composer', cwd: '/project/app', title: 'Fix the app', firstPrompt: 'Investigate', startedAt: 100, updatedAt: 200, status: 'new', conversationId: null, problem: null, source: 'desktop', continuation: 'handoff' }
afterEach(() => setLocale('zh-CN'))
describe('imported session presentation', () => {
  it('shows handoff behavior in the shared onboarding and overview list', () => {
    const html = renderToStaticMarkup(createElement(ResumableSessionList, { sessions: [session] }))
    expect(html).toContain('桌面')
    expect(html).toContain('历史移交')
    expect(html).toContain('接着聊')
    expect(html).toContain('resumable-session-meta"><span>Cursor</span>')
  })
})