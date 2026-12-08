import { create } from 'zustand'
import { conversationAlert, conversationAsking, conversationWaiting, isHelper, plainTeamMentions, type Conversation } from '@antumi/protocol'
import type { Notice, Snapshot } from './attention'
import { t } from './i18n'

type BellSettings = { turnEnd: boolean; question: boolean; approval: boolean; onlyUnfocused: boolean }
const KEY = 'dsh-session-bell:settings:v1'
const defaults: BellSettings = { turnEnd: true, question: true, approval: true, onlyUnfocused: true }

function savedBell(): BellSettings {
  const settings = { ...defaults }
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    for (const key of Object.keys(defaults) as (keyof BellSettings)[]) if (typeof saved?.[key] === 'boolean') settings[key] = saved[key]
  } catch { /* unavailable storage: defaults apply */ }
  return settings
}

export const useSessionBell = create<BellSettings>(() => savedBell())
export function setSessionBell(key: keyof BellSettings, value: boolean): void {
  useSessionBell.setState({ [key]: value })
  try { localStorage.setItem(KEY, JSON.stringify(useSessionBell.getState())) } catch { /* in-memory setting remains */ }
}

// Previously the original DSH adapter owned these ordinary conversations. Coordinated member and
// crash notifications still use Lite's existing routing.
export function sessionBellOwns(conversation: Conversation): boolean {
  return !isHelper(conversation) && conversation.archivedAt == null && !conversation.parentConversationId
    && !conversation.discussionId && !conversation.squadRunId && !conversation.routineId
}

export function sessionBellNotices(prev: Snapshot, next: Snapshot, settings: BellSettings, lastAssistant: (conversation: Conversation) => string): Notice[] {
  if (prev.conversations === next.conversations) return []
  const notices: Notice[] = []
  for (const conversation of Object.values(next.conversations)) {
    const before = prev.conversations[conversation.id]
    if (!before || before === conversation || !sessionBellOwns(conversation)) continue
    const alert = conversationAlert(before, conversation, id => Boolean(next.tasks[id]?.squadId))
    const request = conversation.chat?.request
    const base = { title: plainTeamMentions(conversation.title).slice(0, 200), target: { kind: 'conversation' as const, id: conversation.id } }
    if (request && (alert === 'waiting' || request.requestId !== before.chat?.request?.requestId) && (conversationWaiting(conversation) || conversationAsking(conversation))) {
      if (request.kind === 'question' && settings.question) {
        notices.push({ ...base, body: clip(request.title ?? '') || t('SessionBell.question') })
      } else if (request.kind === 'approval' && settings.approval) {
        notices.push({ ...base, body: clip(request.tool ?? '') || t('SessionBell.approval') })
      }
      continue
    }
    if ((alert === 'finished' || alert === 'finishedAsking') && settings.turnEnd) {
      notices.push({ ...base, body: clip(lastAssistant(conversation)) || t('SessionBell.turnEnd'), ...(conversation.lastTurn ? { turnKey: `${conversation.id}:${conversation.lastTurn.stageId}:${conversation.lastTurn.id}` } : {}) })
    }
  }
  return notices
}
function clip(text: string): string {
  const flat = String(text).replace(/\s+/gu, ' ').trim()
  return flat.length <= 140 ? flat : flat.slice(0, 139) + '…'
}
