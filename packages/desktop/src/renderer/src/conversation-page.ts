type DraftPageState = {
  conversationDraft: boolean
  conversationDraftFrom: object | null
  conversationDraftMode: 'single' | 'group'
  conversationDraftCarry: object | null
  draftProfileId: string | null
  conversationDraftProjects: object | null
  conversationDraftIssue: object | null
}

// The new-conversation home and a blank single draft are the same page. Starting a draft from home
// has to keep that page mounted: remounting it reset the chosen agent and restarted the model,
// branch and history reads the page had already finished.
export function showsHomeDraft(state: DraftPageState): boolean {
  if (!state.conversationDraft) return true
  return state.conversationDraftMode === 'single' &&
    state.conversationDraftFrom === null &&
    state.conversationDraftCarry === null &&
    state.draftProfileId === null &&
    state.conversationDraftProjects === null &&
    state.conversationDraftIssue === null
}
