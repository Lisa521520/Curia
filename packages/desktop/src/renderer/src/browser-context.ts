// Modified for Curia; see MODIFICATIONS.md.
import { MAX_CHAT_IMAGES, type BrowserPageContext, type BrowserTab, type ChatImage } from '@antumi/protocol'
import { t } from './i18n'
import { insertIntoComposer } from './composer-insertions'
import { openConversationDraft, selectConversation, selectTask, showView, useCore, type CoreState } from './core-store'
import { focusChatInput } from './helper-conversations'
import { composerDraft } from './composer-drafts'
import { discussionDrafts } from './discussion-drafts'
import { sendPanelBrowserContext } from './desktop-bridge'
import { panelKindFromHash } from '../../shared/panel-window'

export function browserConversationTarget(state: CoreState, tab: BrowserTab): string | null {
  if (state.section === 'conversations' && state.conversationDraft) return null
  const selectedTask = state.section === 'tasks' && state.selectedId ? state.tasks[state.selectedId] : null
  const selected = state.section === 'conversations' && !state.conversationDraft ? state.selectedConversationId
    // A source investigation task that has not started a chat yet still talks in its origin
    // conversation; captures go there instead of silently opening a new single-chat draft.
    : selectedTask ? selectedTask.conversationId ?? selectedTask.sourceInvestigationConversationId ?? null : null
  const candidate = selected ?? tab.conversationId
  const conversation = candidate ? state.conversations[candidate] : null
  if (!conversation) return candidate && Object.values(state.tasks).some((task) => task.conversationId === candidate) ? candidate : null
  if (conversation.archivedAt != null) return null
  return conversation.parentConversationId ?? conversation.id
}

type ConversationChoice = { id: string; title: string }

// Every chat a page can be shared with, the latest first: a task's chat among the rest by when its
// task last moved, not after them all.
export function browserConversationChoices(state: CoreState): ConversationChoice[] {
  const choices = new Map(Object.values(state.conversations).filter((item) => item.archivedAt == null && !item.parentConversationId).map((item) => [item.id, { id: item.id, title: item.title, at: item.updatedAt }]))
  for (const task of Object.values(state.tasks)) if (task.conversationId && !choices.has(task.conversationId)) choices.set(task.conversationId, { id: task.conversationId, title: task.title, at: task.updatedAt })
  return [...choices.values()].sort((a, b) => b.at - a.at).map(({ id, title }) => ({ id, title }))
}

// The first of them, and how many more there are to show. The picked one stays listed wherever it
// falls, or the select could not show it.
export function shownChoices(choices: readonly ConversationChoice[], count: number, picked: string | null): { shown: ConversationChoice[]; more: number } {
  const shown = choices.slice(0, count)
  const keep = picked && !shown.some((item) => item.id === picked) ? choices.find((item) => item.id === picked) : undefined
  return { shown: keep ? [...shown, keep] : shown, more: Math.max(0, choices.length - count - (keep ? 1 : 0)) }
}

export function browserContextText(context: BrowserPageContext, tabId: string): string {
  return [
    `${t('BrowserActions.page')}: ${context.title || context.url}\n${context.url}\n${t('BrowserActions.tab')}: ${tabId}`,
    context.text && `${t('BrowserActions.selectedText')}:\n${context.text}`,
    context.selector && `${t('BrowserActions.element')}: ${context.selector}`,
    context.html && `HTML:\n${context.html}`,
    Object.keys(context.styles).length > 0 && `CSS:\n${Object.entries(context.styles).map(([key, value]) => `${key}: ${value};`).join('\n')}`
  ].filter(Boolean).join('\n\n')
}

export function mergeComposerImages(current: readonly ChatImage[], incoming: readonly ChatImage[]): ChatImage[] {
  return [...current, ...incoming.filter((image) => !current.some((known) => known.id === image.id))].slice(0, MAX_CHAT_IMAGES)
}

export async function sendBrowserContextToComposer(tab: BrowserTab, text: string, images: readonly ChatImage[] = []): Promise<boolean> {
  if (typeof location === 'undefined' || !panelKindFromHash(location.hash)) return insertBrowserContext(tab, text, images)
  try {
    if (await sendPanelBrowserContext({ tab, text, images: [...images] })) return true
    useCore.setState({ error: t('PanelWindow.sendFailed') })
  } catch (error) {
    useCore.setState({ error: error instanceof Error ? error.message : String(error) })
  }
  return false
}

// Only the main renderer owns composers and their pending insertions.
export function insertBrowserContext(tab: BrowserTab, text: string, images: readonly ChatImage[] = []): boolean {
  const state = useCore.getState()
  const target = browserConversationTarget(state, tab)
  // A group-chat draft keeps its topic in its own store; writing into the single-chat draft would
  // hide the capture and report success for content the group page never shows. Text goes to
  // the active group draft's topic; screenshots have no attachment path here yet.
  if (!target && state.conversationDraft && state.conversationDraftMode === 'group') {
    const key = state.conversationDraftDiscussionKey
    if (!key) {
      useCore.setState({ error: t('BrowserActions.groupDraftUnsupported') })
      return false
    }
    if (images.length > 0) {
      useCore.setState({ error: t('BrowserActions.groupDraftImagesUnsupported') })
      return false
    }
    discussionDrafts.update(key, (data) => ({
      ...data,
      text: data.text.trim() ? `${data.text.replace(/\s+$/, '')}\n\n${text}` : text
    }))
    return true
  }
  if (!target && !state.conversationDraft) openConversationDraft()
  const key = target ?? (state.conversationDraft ? state.conversationDraftFrom?.key ?? null : null)
  const draft = composerDraft(key)
  if (draft.images.length + images.filter((image) => !draft.images.some((known) => known.id === image.id)).length > MAX_CHAT_IMAGES) {
    useCore.setState({ error: t('ChatImages.upToImagesPerMessage', { MAX_CHAT_IMAGES }) })
    return false
  }
  insertIntoComposer(key, { text, images })
  if (target) {
    const task = Object.values(state.tasks).find((task) => task.conversationId === target)
    if (task && (state.section !== 'tasks' || state.selectedId !== task.id)) {
      // Even a finished task opens on its chat here: its detail view has no visible composer,
      // so the captured text would land somewhere the user cannot see.
      selectTask(task.id, 'chat')
    } else if (task && state.view !== 'chat') showView('chat')
    else if (!task && (state.section !== 'conversations' || state.selectedConversationId !== target)) selectConversation(target)
    focusChatInput(target)
  }
  return true
}
