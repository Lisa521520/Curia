import { describe, expect, it } from 'vitest'
import { metaProjects } from './ConversationList'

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
