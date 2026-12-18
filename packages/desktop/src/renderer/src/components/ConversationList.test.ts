import { describe, expect, it } from 'vitest'
import { Conversation } from '@antumi/protocol'
import { t } from '../i18n'
import { metaProjects, rowStatusText } from './ConversationList'

const chat = (patch: Partial<Conversation> = {}): Conversation => Conversation.parse({
  id: '11111111-1111-4111-8111-111111111111', title: '对话', titleLocked: false, agent: 'claude',
  workspacePath: '/w', projectPaths: [], managedWorkspace: false, sessionId: null, createdAt: 1, updatedAt: 1, ...patch
})

describe('metaProjects', () => {
  it('leaves the primary project to its heading, naming only the others it reaches', () => {
    expect(metaProjects(['/code/antumi', '/code/orca', '/code/multica'], true)).toBe('+orca、multica')
    expect(metaProjects(['/code/antumi'], true)).toBeNull()
    expect(metaProjects([], true)).toBeNull()
    expect(metaProjects(['/code/antumi', '/code/orca'], false)).toBe('antumi、orca')
    expect(metaProjects([], false)).toBeNull()
    expect(metaProjects(['/work/Codex/2026-05-10/new-chat'], false)).toBeNull()
    expect(metaProjects(['/work/Codex/2026-05-10/new-chat', '/work/notes'], false)).toBe('notes')
    expect(metaProjects(['/work/new-chat'], false)).toBe('new-chat')
  })
})

describe('compact row labels', () => {
  it('names the status the icon rail shows instead of hiding it behind the title', () => {
    const running = chat({ sessionId: 's', chat: { turn: 'running' } })
    expect(rowStatusText(running, false)).toBe(t('ConversationList.running'))
    // Work in progress outranks an unseen reply, matching the ring.
    expect(rowStatusText(running, true)).toBe(t('ConversationList.running'))
    const idle = chat()
    expect(rowStatusText(idle, true)).toBe(t('ConversationStatus.newActivity'))
    expect(rowStatusText(idle, false)).toBe(t('SquadWorkPanel.idle'))
  })
})
