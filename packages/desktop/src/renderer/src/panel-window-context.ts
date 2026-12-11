// Modified for Curia; see MODIFICATIONS.md.
import type { PanelContext } from '../../shared/panel-window'
import type { CoreState } from './core-store'

export function panelContext(state: CoreState): PanelContext {
  return {
    section: state.section,
    selectedConversationId: state.selectedConversationId,
    selectedId: state.selectedId,
    selectedDiscussionId: state.selectedDiscussionId,
    settingsOpen: state.settingsOpen,
    worktreesOpen: state.worktreesOpen
  }
}
