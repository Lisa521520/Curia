import type { ChatItem } from '@antumi/protocol'
import { parseQuotes } from '@antumi/protocol'
import { isAgentCallResult } from './agent-calls'
import { isBackgroundCommand } from './background-work'
import { itemKey, saidText, type ChatPage } from './chat-state'
import { t } from './i18n'
import { maskedCredentialText } from './credential-display'

export type HistoryMessageSource = { key: string; text: string; at: number }
export type HistoryMessage = HistoryMessageSource & { searchText: string }
export type HistoryJob = Extract<ChatItem, { kind: 'tool' }>
export type HistoryIndex = { messages: HistoryMessage[]; jobs: HistoryJob[] }
type Page = { items: readonly ChatItem[]; before: string | null }

// A normal sent message can be 100,000 characters (conversations.send). Keep that
// much masked search data per turn, rather than holding every old raw chat item,
// and shorten only the displayed label. Legacy oversized messages retain both ends.
const MAX_SEARCH_CHARS = 100_000
const MAX_PREVIEW_CHARS = 240

export function historySummary(message: HistoryMessageSource): HistoryMessage {
  const masked = maskedCredentialText(message.text).replace(/\s+/g, ' ').trim()
  const normalized = masked.toLocaleLowerCase()
  const searchData = normalized.length <= MAX_SEARCH_CHARS
    ? normalized
    : normalized.slice(0, MAX_SEARCH_CHARS / 2) + '…' + normalized.slice(-MAX_SEARCH_CHARS / 2 + 1)
  return { ...message, text: masked.slice(0, MAX_PREVIEW_CHARS), searchText: searchData }
}

export function historyMatches(message: HistoryMessage, normalizedQuery: string): boolean {
  return !normalizedQuery || message.searchText.includes(normalizedQuery)
}

export function historyMessage(item: ChatItem): HistoryMessage | null {
  if (item.kind !== 'user' || isAgentCallResult(item)) return null
  const { quotes, body } = parseQuotes(saidText(item.text))
  return historySummary({ key: `item:${itemKey(item)}`, text: `${quotes.length ? t('ChatComposer.quotes', { value1: quotes.length }) : ''}${body || t('ConversationChat.handoff')}`, at: item.at })
}

export function historyIndex(items: readonly ChatItem[]): HistoryIndex {
  return {
    messages: items.flatMap((item) => { const message = historyMessage(item); return message ? [message] : [] }),
    jobs: historyJobs(items)
  }
}

export function historyJobs(items: readonly ChatItem[]): HistoryJob[] {
  return items.filter((item): item is HistoryJob => item.kind === 'tool' && isBackgroundCommand(item))
}

// Read the same scoped history API as chat pagination, but keep only the navigation and
// background-work records. Opening the directory does not mount the whole chat.
export async function readOlderHistory(before: string | null, read: (before: string) => Promise<Page | null>, signal: AbortSignal): Promise<HistoryIndex> {
  const pages: HistoryIndex[] = []
  const visited = new Set<string>()
  while (before && !signal.aborted) {
    if (visited.has(before)) throw new Error('History cursor repeated')
    visited.add(before)
    const page = await read(before)
    if (signal.aborted) break
    if (!page) throw new Error('History unavailable')
    pages.unshift(historyIndex(page.items))
    before = page.before
  }
  return mergeHistory(...pages)
}

// Later records win; a live item must override a potentially older historical copy.
export function mergeHistory(...pages: readonly HistoryIndex[]): HistoryIndex {
  const messages = new Map<string, HistoryMessage>()
  const jobs = new Map<string, HistoryJob>()
  for (const page of pages) {
    for (const message of page.messages) messages.set(message.key, message)
    for (const job of page.jobs) jobs.set(itemKey(job), job)
  }
  return {
    messages: [...messages.values()].sort((a, b) => a.at - b.at),
    jobs: [...jobs.values()].sort((a, b) => a.at - b.at)
  }
}

// Share the page fetched for the directory with ordinary history pagination. Keep this bounded
// because old tool outputs can be large; active-page data is always in the main chat store.
export class HistoryPageCache {
  private readonly pages = new Map<string, Promise<ChatPage | null>>()
  constructor(private readonly readPage: (before: string) => Promise<ChatPage | null>, private readonly limit = 24) {}
  get(before: string): Promise<ChatPage | null> {
    const found = this.pages.get(before)
    if (found) return found
    const promise = this.readPage(before)
    this.pages.set(before, promise)
    void promise.then((page) => {
      if (!page && this.pages.get(before) === promise) this.pages.delete(before)
    }, () => { if (this.pages.get(before) === promise) this.pages.delete(before) })
    // Retain the nearest pages (the first fetched) so a jump normally needs no extra network.
    if (this.pages.size > this.limit) this.pages.delete(before)
    return promise
  }
  consumed(before: string): void { this.pages.delete(before) }
}
