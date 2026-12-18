// Modified for Curia; see MODIFICATIONS.md.
import { isHelper, shortTaskId, type AgentKind, type AgentProfile, type Conversation, type Discussion, type ExternalSession, type Task } from '@antumi/protocol'
import type { RecentFile } from './recent-files'
import { taskArchived } from './conversation-list-items'
import { isInternalHistorySession } from './resumable-sessions'

// ⌘K: one box for what the user moves between. "all" shows the best of each kind at once, so a few
// letters and Enter are enough; a kind on its own shows more of it.
export const SEARCH_CATEGORIES = ['all', 'conversations', 'actions', 'projects', 'files', 'text', 'tasks', 'agents'] as const
export type SearchCategory = (typeof SEARCH_CATEGORIES)[number]
export type SearchKind = Exclude<SearchCategory, 'all' | 'text'>

// A group chat is found among the conversations, as the sidebar lists it; `discussion` opens its page.
export type SearchEntry = { kind: SearchKind; id: string; title: string; detail: string | null; at: number; score: number; discussion?: true; archived?: boolean; taskChat?: true; external?: ExternalSession; duplicateTitle?: boolean; recentFile?: RecentFile }
export type SearchSection = { kind: SearchKind; entries: SearchEntry[] }

const PER_KIND_IN_ALL = 5
const PER_KIND = 50
const RECENT = 8
const KIND_ORDER: readonly SearchKind[] = ['conversations', 'tasks', 'agents', 'projects', 'files', 'actions']

// Keep literal > searches available in the individual file and conversation tabs.
export function paletteQuery(category: SearchCategory, input: string) {
  const text = input.trim()
  const prefixed = (category === 'all' || category === 'actions') && /^[>＞]/.test(text)
  return { category: prefixed ? 'actions' as const : category, needle: prefixed ? text.slice(1).trimStart() : text, prefixed }
}

export function searchEntryKey(entry: SearchEntry): string {
  if (entry.external) return `external/${entry.external.agent}/${entry.id}`
  return `${entry.kind}/${entry.discussion === true}/${entry.id}`
}

// Only an untouched selection follows the best match. If a chosen row vanishes, Enter must do nothing.
export function selectedSearchIndex(rows: readonly SearchEntry[], key: string | null): number {
  if (key === null) return rows.length ? 0 : -1
  return rows.findIndex((row) => searchEntryKey(row) === key)
}

export function moveSearchSelection(rows: readonly SearchEntry[], key: string | null, step: -1 | 1): string | null {
  if (!rows.length) return key
  const at = selectedSearchIndex(rows, key)
  const start = at < 0 && step < 0 ? 0 : at
  return searchEntryKey(rows[(start + step + rows.length) % rows.length]!)
}

// Each request captures its own query, connection and (for files) roots, even when a query repeats.
export type SearchReply<T> = { request: () => Promise<T>; value: T | null }

export function searchResult<T>(request: (() => Promise<T>) | null, reply: SearchReply<T> | null) {
  const value = reply?.request === request ? reply.value : undefined
  return { value, pending: request !== null && value === undefined, failed: value === null }
}

export function scheduleSearch<T>(request: () => Promise<T>, delay: number, receive: (reply: SearchReply<T>) => void): () => void {
  let current = true
  const timer = setTimeout(async () => {
    let value: T | null
    try { value = await request() } catch { value = null }
    if (current) receive({ request, value })
  }, delay)
  return () => { current = false; clearTimeout(timer) }
}

function escaped(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// How well text answers a query: 0 when some word of it is missing; then a text that starts with
// the query beats one where a word starts with it, which beats one that only contains it.
export function matchScore(text: string, query: string): number {
  const needle = query.trim().toLowerCase()
  const words = needle.split(/\s+/).filter(Boolean)
  const lower = text.toLowerCase()
  if (words.length === 0 || !words.every((word) => lower.includes(word))) return 0
  if (lower.startsWith(needle)) return 3
  return new RegExp(`(^|[\\s/_.\\-·])${escaped(words[0]!)}`).test(lower) ? 2 : 1
}

// Only a missing, extra, or substituted letter counts as a typo. Full word boundaries
// keep task IDs, version strings and paths out of the fallback.
function differsByOneLetter(left: string, right: string): boolean {
  if (left.length > right.length) return differsByOneLetter(right, left)
  if (right.length - left.length > 1) return false
  let at = 0
  while (at < left.length && left[at] === right[at]) at++
  if (at === right.length) return false
  const next = left.length === right.length ? at + 1 : at
  return left.slice(next) === right.slice(at + 1)
}

export function titleMatchScore(title: string, query: string): number {
  const literal = matchScore(title, query)
  if (literal > 0) return literal
  const words = query.trim().toLowerCase().split(/\s+/)
  if (!words.every(word => /^[a-z]+$/.test(word)) || !words.some(word => word.length >= 4)) return 0
  const lower = title.toLowerCase()
  const missing = words.filter(word => !lower.includes(word))
  const typo = missing[0]
  if (missing.length !== 1 || !typo || typo.length < 4) return 0
  const plainWords = lower.split(/[\s()[\]{}「」【】（）“”‘’，。！？、]+/)
  return plainWords.some(word => /^[a-z]+$/.test(word) && differsByOneLetter(typo, word)) ? 0.125 : 0
}

// The conversations the sidebar lists: not a task's, a helper's, a group chat member's and so on.
export function isListedConversation(conversation: Conversation): boolean {
  return !isHelper(conversation) && !conversation.taskId && !conversation.routineId && !conversation.discussionId && !conversation.squadRunId && !conversation.parentConversationId
}

// A title match first, then the project it is in; a conversation found only by what was said in it
// comes last, with the words that matched. Prefer active conversations on equal matches.
export function conversationEntries(conversations: readonly Conversation[], query: string, snippets: ReadonlyMap<string, string>, projectOf: (conversation: Conversation) => string | null): SearchEntry[] {
  return conversations.filter(isListedConversation).flatMap((conversation) => {
    const project = projectOf(conversation)
    const named = !query ? 1 : Math.max(matchScore(conversation.title, query), project ? matchScore(project, query) - 0.5 : 0)
    const snippet = snippets.get(conversation.id)
    const score = named > 0 ? named : snippet ? 0.5 : titleMatchScore(conversation.title, query)
    if (score === 0) return []
    const archived = conversation.archivedAt != null
    return [{ kind: 'conversations' as const, id: conversation.id, title: conversation.title, detail: named > 0 ? project : snippet ?? project, at: conversation.updatedAt, score: score - (query && archived ? 0.25 : 0), archived }]
  })
}

// Published discussion posts are searched separately from individual member sessions.
export function discussionEntries(discussions: readonly Discussion[], query: string, projectOf: (discussion: Discussion) => string | null, snippets: ReadonlyMap<string, string> = new Map()): SearchEntry[] {
  return discussions.flatMap((discussion) => {
    const project = projectOf(discussion)
    const named = !query ? 1 : Math.max(matchScore(discussion.title, query), project ? matchScore(project, query) - 0.5 : 0)
    const snippet = snippets.get(discussion.id)
    const score = named > 0 ? named : snippet ? 0.5 : titleMatchScore(discussion.title, query)
    if (score === 0) return []
    const archived = discussion.archivedAt != null
    return [{ kind: 'conversations' as const, id: discussion.id, title: discussion.title, detail: named > 0 ? project : snippet ?? project, at: discussion.updatedAt, score: score - (query && archived ? 0.25 : 0), archived, discussion: true as const }]
  })
}

function byMatchThenTime(a: SearchEntry, b: SearchEntry): number {
  return b.score - a.score || b.at - a.at
}

function sessionIdScore(id: string, query: string): number {
  const needle = query.trim().toLowerCase()
  const lower = id.toLowerCase()
  if (lower === needle) return 5
  // Avoid returning incidental IDs on short words or the shared provider prefix alone.
  const withoutPrefix = (value: string) => value.replace(/^(?:session|thread|sess)[_-]/, '')
  const part = withoutPrefix(needle)
  if (!/^[a-z0-9]{8,}(?:[-_][a-z0-9]+)*$/.test(part) || !/\d/.test(part)) return 0
  return withoutPrefix(lower).startsWith(part) ? 4 : 0
}

// External summaries contain a title and the start of the first prompt, not a full-text index.
export function externalSessionEntries(
  sessions: readonly ExternalSession[], query: string, disabled: readonly AgentKind[],
  toolName: (session: ExternalSession) => string, projectOf: (cwd: string) => string
): Array<SearchEntry & { external: ExternalSession }> {
  if (!query.trim()) return []
  const available = sessions.filter(session => session.status === 'new' && !session.conversationId && !session.problem && !disabled.includes(session.agent) && !isInternalHistorySession(session))
  const titleCounts = new Map<string, number>()
  for (const session of available) titleCounts.set(session.title, (titleCounts.get(session.title) ?? 0) + 1)
  return available.flatMap(session => {
    const project = projectOf(session.cwd)
    const score = Math.max(
      sessionIdScore(session.sessionId, query),
      titleMatchScore(session.title, query),
      matchScore(project, query) - 0.5,
      [toolName(session), session.firstPrompt, session.cwd].some(text => matchScore(text, query) > 0) ? 0.5 : 0
    )
    if (!score) return []
    return [{ kind: 'conversations' as const, id: session.sessionId, title: session.title, detail: null,
      external: session, at: session.updatedAt, score: score - 0.1, duplicateTitle: (titleCounts.get(session.title) ?? 0) > 1 }]
  }).sort(byMatchThenTime)
}

// History is browsable past the global palette's recent and per-category limits.
export function historyEntries(
  conversations: readonly Conversation[], discussions: readonly Discussion[],
  projectOf: (item: { projectPaths: readonly string[] }) => string | null,
  query: string, snippets: ReadonlyMap<string, string>, includeArchived: boolean, external: readonly SearchEntry[] = [], discussionSnippets?: ReadonlyMap<string, string>
): SearchEntry[] {
  const entries = [...conversationEntries(conversations, query, snippets, projectOf), ...discussionEntries(discussions, query, projectOf, discussionSnippets), ...external]
  return (includeArchived ? entries : entries.filter(entry => !entry.archived)).sort(byMatchThenTime)
}

// A message match belongs to its task's row, even if the title or project matches too.
export function taskEntries(tasks: readonly Task[], query: string, projectOf: (task: Task) => string | null, snippets?: ReadonlyMap<string, string>): SearchEntry[] {
  return tasks.flatMap((task) => {
    const project = projectOf(task)
    const snippet = task.conversationId ? snippets?.get(task.conversationId) : undefined
    const named = !query.trim() ? 1 : Math.max(matchScore(task.title, query), project ? matchScore(project, query) - 0.5 : 0, matchScore(shortTaskId(task.id), query) === 3 ? 3 : 0)
    const score = named > 0 ? named : snippet ? 0.5 : titleMatchScore(task.title, query)
    if (score === 0) return []
    const archived = taskArchived(task)
    return [{ kind: 'tasks' as const, id: task.id, title: task.title, detail: snippet ?? project, at: task.updatedAt,
      score: score - (archived ? 0.25 : 0), archived, ...(snippet ? { taskChat: true as const } : {}) }]
  })
}

export function actionEntries(actions: readonly {
  id: string; title: string; detail?: string; keywords?: readonly string[]; queryOnly?: boolean
}[], query: string): SearchEntry[] {
  const typed = Boolean(query.trim())
  return actions.flatMap(({ id, title, detail, keywords = [], queryOnly }) => {
    if (!typed && queryOnly) return []
    const score = typed ? Math.max(matchScore(title + ' ' + id, query), ...keywords.map(keyword => matchScore(keyword, query))) : 1
    return score > 0 ? [{ kind: 'actions' as const, id, title, detail: detail ?? null, at: 0, score }] : []
  })
}

// With nothing typed, every agent in use: there are few of them.
export function agentEntries(profiles: readonly AgentProfile[], query: string): SearchEntry[] {
  return profiles.filter((profile) => profile.archivedAt === null).flatMap((profile) => {
    if (!query.trim()) return [{ kind: 'agents' as const, id: profile.id, title: profile.name, detail: profile.description || null, at: profile.updatedAt, score: 0 }]
    const score = Math.max(titleMatchScore(profile.name, query), profile.description ? Math.min(1, matchScore(profile.description, query)) : 0)
    return score > 0 ? [{ kind: 'agents' as const, id: profile.id, title: profile.name, detail: profile.description || null, at: profile.updatedAt, score }] : []
  })
}

// With nothing typed: the conversations, group chats and tasks touched last, to go back to in one key.
export function recentEntries(conversations: readonly Conversation[], tasks: readonly Task[], projectOf: { conversation: (conversation: { projectPaths: readonly string[] }) => string | null; task: (task: Task) => string | null }, discussions: readonly Discussion[] = [], category: 'all' | 'conversations' | 'tasks' = 'all'): SearchEntry[] {
  const open = category === 'tasks' ? [] : conversations.filter((conversation) => isListedConversation(conversation) && conversation.archivedAt == null)
    .map((conversation) => ({ kind: 'conversations' as const, id: conversation.id, title: conversation.title, detail: projectOf.conversation(conversation), at: conversation.updatedAt, score: 0 }))
  const groups = category === 'tasks' ? [] : discussions.filter((discussion) => discussion.archivedAt === null)
    .map((discussion) => ({ kind: 'conversations' as const, id: discussion.id, title: discussion.title, detail: projectOf.conversation(discussion), at: discussion.updatedAt, score: 0, discussion: true as const }))
  const working = category === 'conversations' ? [] : tasks.filter((task) => task.status !== 'done' && task.status !== 'abandoned')
    .map((task) => ({ kind: 'tasks' as const, id: task.id, title: task.title, detail: projectOf.task(task), at: task.updatedAt, score: 0 }))
  return [...open, ...groups, ...working].sort((a, b) => b.at - a.at).slice(0, RECENT)
}

// The entries of each kind, best first and then newest; in "all" a few of each, the kind with the
// best match first, so Enter opens what was most likely meant.
export function searchSections(entries: readonly SearchEntry[], category: SearchCategory): SearchSection[] {
  const limit = category === 'all' ? PER_KIND_IN_ALL : PER_KIND
  const sections = KIND_ORDER.filter((kind) => category === 'all' || kind === category || (category === 'text' && (kind === 'conversations' || kind === 'tasks'))).flatMap((kind) => {
    const found = entries.filter((entry) => entry.kind === kind).sort(byMatchThenTime)
    return found.length > 0 ? [{ kind, entries: found.slice(0, limit) }] : []
  })
  return sections.sort((a, b) => (b.entries[0]?.score ?? 0) - (a.entries[0]?.score ?? 0))
}

// Empty search is a short launcher, never a scan of arbitrary files.
export function searchHome(actions: readonly SearchEntry[], chats: readonly SearchEntry[], files: readonly SearchEntry[], projects: readonly SearchEntry[]): SearchSection[] {
  const sections: SearchSection[] = []
  const quick = actions.filter(entry => entry.id === 'new chat' || entry.id === 'open folder')
  if (quick.length) sections.push({ kind: 'actions', entries: quick })
  const recent = chats.filter(entry => entry.kind === 'conversations' && !entry.archived).slice(0, 5)
  if (recent.length) sections.push({ kind: 'conversations', entries: recent })
  if (files.length) sections.push({ kind: 'files', entries: files.slice(0, 5) })
  else if (projects.length) sections.push({ kind: 'projects', entries: projects.slice(0, 3) })
  return sections
}

// Body-only results still route to the original chat, discussion, or task.
export function textMatches(entries: readonly SearchEntry[], chats: ReadonlyMap<string, string>, discussions: ReadonlyMap<string, string>, tasks: ReadonlyMap<string, string>): SearchEntry[] {
  return entries.flatMap(entry => {
    if (entry.external || (entry.kind !== 'conversations' && entry.kind !== 'tasks')) return []
    const snippet = (entry.kind === 'tasks' ? tasks : entry.discussion ? discussions : chats).get(entry.id)
    return snippet ? [{ ...entry, detail: snippet, score: 1 }] : []
  })
}

// A current match knows the live scope, even if an older chat holding the
// same path has been deleted. Keep the recent timestamp, not that stale owner.
export function mergeFileResults(opened: readonly SearchEntry[], current: readonly SearchEntry[]): SearchEntry[] {
  const rows = new Map(opened.map(entry => [entry.id, entry]))
  for (const item of current) {
    const earlier = rows.get(item.id)
    rows.set(item.id, earlier ? { ...item, at: earlier.at, score: Math.max(item.score, earlier.score) } : item)
  }
  return [...rows.values()]
}

export function shortFolder(path: string): string {
  const parts = path.replace(/\\/g, '/').split('/').filter(Boolean)
  if (parts.length <= 3) return path
  return parts.slice(-3).join('/')
}
