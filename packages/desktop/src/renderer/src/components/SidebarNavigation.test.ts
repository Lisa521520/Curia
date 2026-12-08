import { describe, expect, it, vi } from 'vitest'

vi.hoisted(() => {
  vi.stubGlobal('window', { antumi: undefined, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) })
  vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel' })
})

const { taskUsesConversationList } = await import('./SidebarNavigation')

describe('task conversation list layout', () => {
  const task = { section: 'tasks' as const, selectedId: 'task', settingsOpen: false, overviewOpen: false, inboxOpen: false, worktreesOpen: false, routinesOpen: false }
  it('keeps the conversation list beside a selected task', () => {
    expect(taskUsesConversationList(task)).toBe(true)
  })
  it('retains the full canvas for the task board or other pages', () => {
    expect(taskUsesConversationList({ ...task, selectedId: null })).toBe(false)
    expect(taskUsesConversationList({ ...task, section: 'conversations' })).toBe(false)
    expect(taskUsesConversationList({ ...task, settingsOpen: true })).toBe(false)
  })
})
