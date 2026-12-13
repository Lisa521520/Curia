// Modified for Curia; see MODIFICATIONS.md.
import { z } from 'zod'
import { useCallback, useSyncExternalStore } from 'react'
import { ChatImage, ChatQueued, ChatReference } from '@antumi/protocol'
import type { ChatQuote } from './chat-quotes'
import type { MentionedText } from './chat-mentions'

// Unsent input belongs to the conversation it was written in. The new-conversation page has its
// own slot. Kept locally so changing pages, closing the window, or a renderer reload loses none of
// what the user has typed or attached; a successful send removes it. Images are kept by their ids
// in core's attachment store, which holds them already once uploaded.

// Drafts kept before images were have none.
const Quote = z.object({
  id: z.string(), source: z.string().nullable(), text: z.string(), note: z.string(),
  anchor: z.object({ diff: z.string(), rows: z.array(z.string()) }).optional()
})
const Draft = z.object({
  text: z.string(), mentions: z.array(ChatReference), images: z.array(ChatImage).default([]),
  quotes: z.array(Quote).optional(), queueEdits: z.array(ChatQueued).optional()
}).refine(
  (draft) => draft.mentions.every((mention) => mention.start <= mention.end && mention.end <= draft.text.length)
)
const Drafts = z.record(z.string(), z.unknown())

const STORAGE_KEY = 'antumi.composer-drafts'
const NEW_CONVERSATION = 'new-conversation'
export type ComposerDraft = MentionedText & { images: readonly ChatImage[]; quotes?: readonly ChatQuote[] }
type StoredDraft = ComposerDraft & { queueEdits?: readonly ChatQueued[] }
const NO_EDITS: readonly ChatQueued[] = []
const listeners = new Set<() => void>()
export function subscribeComposerDrafts(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export const EMPTY_DRAFT: ComposerDraft = { text: '', mentions: [], images: [] }

function keyOf(conversationId: string | null): string {
  return conversationId === null ? NEW_CONVERSATION : `conversation:${conversationId}`
}

function load(): Record<string, StoredDraft> {
  try {
    const parsed = Drafts.safeParse(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}'))
    if (!parsed.success) return {}
    return Object.fromEntries(Object.entries(parsed.data).flatMap(([key, value]) => {
      const draft = Draft.safeParse(value)
      return draft.success ? [[key, draft.data]] : []
    }))
  } catch {
    return {}
  }
}

let drafts = load()

export function composerDraft(conversationId: string | null): ComposerDraft {
  return drafts[keyOf(conversationId)] ?? EMPTY_DRAFT
}

// The work queue only needs presence for the chats loaded from the current backend.
export function useHasComposerDraft(): (id: string) => boolean {
  const current = useSyncExternalStore(subscribeComposerDrafts, () => drafts, () => drafts)
  return useCallback((id: string) => {
    const draft = current[keyOf(id)]
    return Boolean(draft && (draft.text.trim() || draft.images.length || draft.quotes?.length || draft.queueEdits?.length))
  }, [current])
}

export function draftReferencesFile(path: string): boolean {
  return Object.values(drafts).some((draft) => draft.mentions.some(({ target }) => target.kind === 'file' && target.path === path))
}

export function useComposerDraft(conversationId: string | null | undefined): ComposerDraft {
  const snapshot = () => conversationId === undefined ? EMPTY_DRAFT : composerDraft(conversationId)
  return useSyncExternalStore(subscribeComposerDrafts, snapshot, snapshot)
}

export function queueEditsOf(conversationId: string | null): readonly ChatQueued[] {
  return drafts[keyOf(conversationId)]?.queueEdits ?? NO_EDITS
}

export function useQueuedEdits(conversationId: string): readonly ChatQueued[] {
  const snapshot = () => queueEditsOf(conversationId)
  return useSyncExternalStore(subscribeComposerDrafts, snapshot, snapshot)
}

function storeDraft(conversationId: string | null, value: ComposerDraft, queueEdits: readonly ChatQueued[], durable: boolean): boolean {
  const key = keyOf(conversationId)
  const { [key]: _removed, ...next } = drafts
  if (value.text || value.images.length || value.quotes?.length || queueEdits.length) {
    next[key] = { text: value.text, mentions: value.mentions, images: value.images, quotes: value.quotes, ...(queueEdits.length ? { queueEdits } : {}) }
  }
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)) } catch {
    if (durable) return false
  }
  const previous = drafts[key]
  if (previous?.text === next[key]?.text && previous?.mentions === next[key]?.mentions &&
      previous?.images === next[key]?.images && previous?.quotes === next[key]?.quotes &&
      previous?.queueEdits === next[key]?.queueEdits) return true
  drafts = next
  publish()
  return true
}

function publish(): void {
  listeners.forEach((listener) => listener())
}

export function saveComposerDraft(conversationId: string | null, value: ComposerDraft): void {
  if (value === EMPTY_DRAFT) invalidateComposerWork(conversationId)
  storeDraft(conversationId, value, queueEditsOf(conversationId), false)
}

export function updateComposerDraft(conversationId: string | null, change: (draft: ComposerDraft) => ComposerDraft): void {
  const current = composerDraft(conversationId)
  storeDraft(conversationId, change(current), queueEditsOf(conversationId), false)
}

// Pending uploads, pastes and submissions are runtime-only; results are persisted as ordinary draft references.
type ComposerPending = { uploading: number; pasting: number; sending: number }
type PendingEntry = ComposerPending & { epoch: symbol }
type WorkToken = { id: string | null; kind: keyof ComposerPending; count: number; epoch: symbol; done?: boolean }
const EMPTY_PENDING: ComposerPending = { uploading: 0, pasting: 0, sending: 0 }
const pendingWork = new Map<string, PendingEntry>()

export function composerPending(id: string | null): ComposerPending {
  return pendingWork.get(keyOf(id)) ?? EMPTY_PENDING
}
export function useComposerPending(id: string | null | undefined): ComposerPending {
  const snapshot = () => id === undefined ? EMPTY_PENDING : composerPending(id)
  return useSyncExternalStore(subscribeComposerDrafts, snapshot, snapshot)
}
export function beginComposerWork(id: string | null, kind: keyof ComposerPending, count: number): WorkToken {
  const key = keyOf(id)
  const before = pendingWork.get(key) ?? { ...EMPTY_PENDING, epoch: Symbol() }
  pendingWork.set(key, { ...before, [kind]: before[kind] + count })
  publish()
  return { id, kind, count, epoch: before.epoch }
}

export function finishComposerWork(token: WorkToken, change?: (draft: ComposerDraft) => ComposerDraft): boolean {
  if (token.done) return false
  token.done = true
  const key = keyOf(token.id)
  const before = pendingWork.get(key)
  if (!before || before.epoch !== token.epoch) return false
  if (change) updateComposerDraft(token.id, change)
  const entry = pendingWork.get(key)
  if (!entry || entry.epoch !== token.epoch) return true
  const next = { ...entry, [token.kind]: Math.max(0, entry[token.kind] - token.count) }
  if (next.uploading || next.pasting || next.sending) pendingWork.set(key, next)
  else pendingWork.delete(key)
  publish()
  return true
}

export function invalidateComposerWork(id: string | null): void {
  if (pendingWork.delete(keyOf(id))) publish()
}

export function forgetComposerDraft(id: string): void {
  invalidateComposerWork(id)
  storeDraft(id, EMPTY_DRAFT, NO_EDITS, false)
}

export function rememberQueuedEdit(id: string, entry: ChatQueued): boolean {
  const pending = queueEditsOf(id)
  return pending.some(({ ref }) => ref === entry.ref) || storeDraft(id, composerDraft(id), [...pending, entry], true)
}

export function forgetQueuedEdit(id: string, ref: string): void {
  const pending = queueEditsOf(id)
  if (pending.some((entry) => entry.ref === ref)) storeDraft(id, composerDraft(id), pending.filter((entry) => entry.ref !== ref), true)
}

// Inserting the recovered content and consuming the withdrawal ref are one storage write.
export function saveComposerEdit(id: string, draft: ComposerDraft, ref?: string): boolean {
  const pending = queueEditsOf(id)
  if (ref === undefined) return storeDraft(id, draft, pending, true)
  if (!pending.some((entry) => entry.ref === ref)) return false
  return storeDraft(id, draft, pending.filter((entry) => entry.ref !== ref), true)
}
