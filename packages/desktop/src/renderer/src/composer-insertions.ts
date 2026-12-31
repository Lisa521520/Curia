import { useLayoutEffect } from 'react'
import { create } from 'zustand'
import { z } from 'zod'
import { MAX_CHAT_IMAGES, chatReferencesIn, parseQuotes, type ChatImage, type ChatReference } from '@antumi/protocol'
import { saidText } from './chat-state'
import { identifyQuotes, readQuotes, type ChatQuote } from './chat-quotes'
import { composerDraft, saveComposerEdit, type ComposerDraft } from './composer-drafts'
import { useCore } from './core-store'
import { t } from './i18n'
import type { MentionedText } from './chat-mentions'

export type ComposerInsertion = { text: string; images: readonly ChatImage[]; references?: ChatReference[]; draft?: ComposerDraft }
// What can be put back into the composer: a history item carries a stable id, a local send or queued
// message a ref. Either names the message so restoring it twice does not restore two copies.
export type ComposerSource = { id?: string; ref?: string }

export function appendComposerInsertion(current: MentionedText, insertion: ComposerInsertion): MentionedText {
  if (!insertion.text) return current
  const prefix = current.text ? `${current.text}\n\n` : ''
  return { text: prefix + insertion.text, mentions: [...current.mentions, ...(insertion.references ?? []).map((reference) => ({ ...reference, start: reference.start + prefix.length, end: reference.end + prefix.length }))] }
}
const EMPTY: readonly ComposerInsertion[] = []
const useInsertions = create<Record<string, readonly ComposerInsertion[]>>(() => ({}))
const keyOf = (id: string | null) => id === null ? 'new-conversation' : `conversation:${id}`

export function insertIntoComposer(id: string | null, insertion: ComposerInsertion): void {
  const key = keyOf(id)
  useInsertions.setState((state) => ({ [key]: [...(state[key] ?? []), insertion] }))
}

function editImages(id: string, incoming: readonly ChatImage[]): ChatImage[] {
  return [...new Map([...composerDraft(id).images, ...incoming].map((image) => [image.id, image])).values()]
}

export function canEditInComposer(id: string, message: ComposerInsertion): boolean {
  if (editImages(id, message.images).length <= MAX_CHAT_IMAGES) return true
  useCore.setState({ error: t('ChatDelivery.editImagesFull') })
  return false
}

// What one message put back into a draft. Kept per conversation and source, and saved beside the
// drafts so a reload keeps the same rule: pressing the same edit or restore again leaves one copy,
// while another message's identical text is still appended.
type QuoteIdentity = Pick<ChatQuote, 'source' | 'text' | 'note' | 'anchor'>
type RestoredSource = { text: string; images: readonly string[]; quotes: readonly QuoteIdentity[] }
const RestoredQuote = z.object({
  source: z.string().nullable(), text: z.string(), note: z.string(),
  anchor: z.object({ diff: z.string(), rows: z.array(z.string()) }).optional()
})
const RestoredEntry = z.object({ text: z.string(), images: z.array(z.string()), quotes: z.array(RestoredQuote) })
const StoredRestored = z.record(z.string(), z.record(z.string(), RestoredEntry))
const RESTORED_KEY = 'antumi.composer-restored-sources'

function loadRestored(): Map<string, Map<string, RestoredSource>> {
  const loaded = new Map<string, Map<string, RestoredSource>>()
  try {
    const parsed = StoredRestored.safeParse(JSON.parse(localStorage.getItem(RESTORED_KEY) ?? '{}'))
    if (!parsed.success) return loaded
    for (const [key, sources] of Object.entries(parsed.data)) loaded.set(key, new Map(Object.entries(sources)))
  } catch { /* Nothing kept yet, or storage is unavailable. */ }
  return loaded
}

const restored = loadRestored()

function storeRestored(): void {
  try {
    localStorage.setItem(RESTORED_KEY, JSON.stringify(Object.fromEntries([...restored].map(([key, sources]) => [key, Object.fromEntries(sources)]))))
  } catch { /* The in-memory record still covers this window. */ }
}

function sourceKey(message: ComposerSource): string | undefined {
  return message.id ?? (message.ref === undefined ? undefined : `u:${message.ref}`)
}

function identityOf({ source, text, note, anchor }: Omit<ChatQuote, 'id'>): QuoteIdentity {
  return { source, text, note, ...(anchor ? { anchor } : {}) }
}

function sameQuote(left: QuoteIdentity, right: QuoteIdentity): boolean {
  return left.source === right.source && left.text === right.text && left.note === right.note &&
    JSON.stringify(left.anchor ?? null) === JSON.stringify(right.anchor ?? null)
}

function stillInDraft(content: RestoredSource, draft: ComposerDraft, quotes: readonly ChatQuote[]): boolean {
  return (content.text !== '' && draft.text.includes(content.text)) ||
    content.images.some((id) => draft.images.some((image) => image.id === id)) ||
    content.quotes.some((kept) => quotes.some((quote) => sameQuote(identityOf(quote), kept)))
}

// A source whose restored content is no longer anywhere in the draft (cleared, sent, or removed by
// hand) can be restored again; until then its record keeps the next press from adding another copy.
function restoredSourcesIn(key: string, draft: ComposerDraft, quotes: readonly ChatQuote[]): Map<string, RestoredSource> {
  const sources = restored.get(key)
  if (!sources) return new Map()
  let changed = false
  for (const [source, content] of [...sources]) if (!stillInDraft(content, draft, quotes)) { sources.delete(source); changed = true }
  if (!sources.size) restored.delete(key)
  if (changed) storeRestored()
  return sources
}

export function editInComposer(id: string, message: ComposerInsertion & ComposerSource, queuedRef?: string): boolean {
  if (!canEditInComposer(id, message)) return false
  const { body, quotes } = parseQuotes(saidText(message.text))
  const references = chatReferencesIn(message.text, body, message.references)
  const current = composerDraft(id)
  const key = keyOf(id)
  const existing = current.quotes ?? readQuotes(id)
  const source = sourceKey(message)
  const sources = restoredSourcesIn(key, current, existing)
  const prior = source === undefined ? undefined : sources.get(source)
  const textRestored = prior !== undefined && body === prior.text && (body === '' || current.text.includes(body))
  const quotesRestored = prior !== undefined && quotes.every((quote) => {
    const identity = identityOf(quote)
    return prior.quotes.some((kept) => sameQuote(kept, identity)) && existing.some((each) => sameQuote(identityOf(each), identity))
  })
  const imagesRestored = prior !== undefined && message.images.every((image) => current.images.some((each) => each.id === image.id))
  if (prior !== undefined && textRestored && quotesRestored && imagesRestored) {
    // The draft already holds what this message restored. A pending withdrawal is still consumed,
    // as the caller expects the edit's receipt to clear; nothing else changes.
    if (queuedRef !== undefined && !saveComposerEdit(id, current, queuedRef)) {
      useCore.setState({ error: t('ChatDelivery.editStorageUnavailable') })
      return false
    }
    return true
  }
  const addedQuotes = quotes.filter((quote) => {
    if (prior === undefined) return true
    const identity = identityOf(quote)
    // Keep one copy of a quote this source already put here; another source's identical quote still gets its own.
    return !(prior.quotes.some((kept) => sameQuote(kept, identity)) && existing.some((each) => sameQuote(identityOf(each), identity)))
  })
  const draft = {
    // Restoring again after the text was removed puts it back without duplicating the parts still here.
    ...(textRestored ? current : appendComposerInsertion(current, { text: body, images: message.images, references })),
    images: editImages(id, message.images),
    quotes: [...existing, ...identifyQuotes(addedQuotes)]
  }
  if (!saveComposerEdit(id, draft, queuedRef)) {
    useCore.setState({ error: t('ChatDelivery.editStorageUnavailable') })
    return false
  }
  if (source !== undefined) {
    sources.set(source, { text: body, images: message.images.map((image) => image.id), quotes: quotes.map(identityOf) })
    restored.set(key, sources)
    storeRestored()
  }
  insertIntoComposer(id, { text: '', images: [], draft })
  return true
}

export function takeComposerInsertions(id: string | null): readonly ComposerInsertion[] {
  const key = keyOf(id)
  const pending = useInsertions.getState()[key] ?? EMPTY
  if (pending.length) useInsertions.setState({ [key]: EMPTY })
  return pending
}

// Append to the live input; never replace what the user has typed or automatically send it.
export function useComposerInsertions(id: string | null, receive: (insertion: ComposerInsertion) => void): void {
  const pending = useInsertions((state) => state[keyOf(id)] ?? EMPTY)
  useLayoutEffect(() => {
    if (!pending.length) return
    for (const insertion of takeComposerInsertions(id)) receive(insertion)
  }, [id, pending, receive])
}
