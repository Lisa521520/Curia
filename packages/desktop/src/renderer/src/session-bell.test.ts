import { describe, expect, it } from 'vitest'
import type { Conversation } from '@antumi/protocol'
import { sessionBellNotices } from './session-bell'
import type { Snapshot } from './attention'
const base: Conversation = { id: 'test', title: 'Conversation', titleLocked: false, agent: 'codex', workspacePath: '/test', projectPaths: [], managedWorkspace: true, sessionId: 's', createdAt: 0, updatedAt: 0, chat: { turn: 'running' } }
const snapshot = (conversation: Conversation): Snapshot => ({ conversations: { [conversation.id]: conversation }, tasks: {}, unseen: {} })
const settings = { turnEnd: true, question: true, approval: true, onlyUnfocused: true }
const noText = () => ''
const question = { requestId: 'r1', kind: 'question' as const, tool: null, title: 'Question?', decisions: [], open: 1 }
const approval = { ...question, kind: 'approval' as const, tool: 'Read', decisions: ['allow' as const] }
describe('session notifications', () => {
  it('uses the right notification category and honors each switch', () => {
    const asked = snapshot({ ...base, chat: { turn: 'awaiting', request: question } })
    const needsApproval = snapshot({ ...base, chat: { turn: 'awaiting', request: approval } })
    expect(sessionBellNotices(snapshot(base), asked, settings, noText)).toEqual([{ title: 'Conversation', body: 'Question?', target: { kind: 'conversation', id: 'test' } }])
    expect(sessionBellNotices(snapshot(base), asked, { ...settings, question: false }, noText)).toEqual([])
    expect(sessionBellNotices(snapshot(base), needsApproval, settings, noText)).toHaveLength(1)
    expect(sessionBellNotices(snapshot(base), needsApproval, { ...settings, approval: false }, noText)).toEqual([])
    expect(sessionBellNotices(needsApproval, needsApproval, settings, noText)).toEqual([])
  })
  it('notifies completed turns exactly once by their turn key, and honors the completion switch', () => {
    const running = { ...base, lastTurn: null }
    const done = { ...running, chat: { turn: 'idle' as const }, lastTurn: { stageId: 'stage', id: 'turn', state: 'completed' as const } }
    expect(sessionBellNotices(snapshot(running), snapshot(done), settings, () => 'Reply')).toEqual([
      { title: 'Conversation', body: 'Reply', target: { kind: 'conversation', id: 'test' }, turnKey: 'test:stage:turn' }
    ])
    expect(sessionBellNotices(snapshot(running), snapshot(done), { ...settings, turnEnd: false }, noText)).toEqual([])
    expect(sessionBellNotices(snapshot(done), snapshot({ ...done }), settings, noText)).toEqual([])
  })
  it('leaves group members to existing routing', () => {
    const member = { ...base, discussionId: 'group' }
    expect(sessionBellNotices(snapshot(member), snapshot({ ...member, chat: { turn: 'awaiting', request: question } }), settings, noText)).toEqual([])
  })
})
