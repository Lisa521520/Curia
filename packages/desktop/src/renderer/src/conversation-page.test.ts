import { describe, expect, it } from 'vitest'
import { showsHomeDraft } from './conversation-page'

const blank = {
  conversationDraft: true,
  conversationDraftFrom: null,
  conversationDraftMode: 'single' as const,
  conversationDraftCarry: null,
  draftProfileId: null,
  conversationDraftProjects: null,
  conversationDraftIssue: null
}

describe('conversation page identity', () => {
  it('treats the home page and a blank draft opened from it as the same page', () => {
    expect(showsHomeDraft({ ...blank, conversationDraft: false })).toBe(true)
    expect(showsHomeDraft(blank)).toBe(true)
  })

  it('gives every draft that carries something of its own a separate page', () => {
    // Each of these is started from somewhere else, so the draft has to read its state freshly.
    expect(showsHomeDraft({ ...blank, conversationDraftFrom: { key: 'c1' } })).toBe(false)
    expect(showsHomeDraft({ ...blank, conversationDraftCarry: { text: 'hi' } })).toBe(false)
    expect(showsHomeDraft({ ...blank, draftProfileId: 'profile-1' })).toBe(false)
    expect(showsHomeDraft({ ...blank, conversationDraftProjects: { paths: ['/repo'] } })).toBe(false)
    expect(showsHomeDraft({ ...blank, conversationDraftIssue: { provider: 'demo' } })).toBe(false)
    expect(showsHomeDraft({ ...blank, conversationDraftMode: 'group' })).toBe(false)
  })
})
