// Modified for Curia; see MODIFICATIONS.md.
import { t } from './i18n'
import { agentDescriptor, chatReferencesFor, conversationReference, type ChatReference, type ChatReferenceTarget, type AgentKind, type Conversation, type ProjectFileMatch } from '@antumi/protocol'

const MAX_PROJECTS = 8
// What a copy out of the input carries beside its text: the mentions in it.
export const CLIPBOARD_TYPE = 'application/x-antumi-references'

// The stand-in path of a long paste a draft holds until its conversation exists to keep it.
const HELD_PASTE = 'antumi-held-paste:'
export const heldPastePath = (id: string) => `${HELD_PASTE}${id}`
export const isHeldPaste = (target: MentionTarget) => target.kind === 'file' && target.path.startsWith(HELD_PASTE)

// The @word the caret is in: an @ not right after a letter or digit of a word (an address like
// me@host is no mention, but Chinese runs straight into one: 看看@README), what follows it up to the
// caret being the query. The replaceable range ends at the caret: text after it is existing
// message content (e.g. typing '@' before an already-written sentence) and must survive a pick.
export type MentionRange = { start: number; end: number; query: string }

export function mentionQuery(text: string, caret: number): MentionRange | null {
  const match = /(?:^|[^\w.-])@(\S*)$/.exec(text.slice(0, caret))
  if (!match) return null
  const query = match[1] ?? ''
  return { start: caret - query.length - 1, end: caret, query }
}

// What a mention points at. `relative` is set only inside the agent's working folder, where the
// shorter path reads the same to it.
export type MentionTarget = ChatReferenceTarget

export function fileTarget(match: ProjectFileMatch, cwd: string | null): MentionTarget {
  return { kind: match.kind, path: match.path, relative: match.root === cwd ? match.relative : null }
}

// A file or folder dropped on the input, by its path on disk.
export function pathTarget(path: string, kind: 'file' | 'directory', cwd: string | null): Extract<MentionTarget, { kind: 'file' | 'directory' }> {
  const inside = cwd !== null && (path.startsWith(`${cwd}/`) || path.startsWith(`${cwd}\\`))
  return { kind, path, relative: inside ? path.slice(cwd.length + 1) : null }
}

// Claude Code reads `@path` itself, attaching the file (a folder's listing); Codex has no file
// mentions, so it gets the path to read. A project is only named, for either. A long paste is a
// path for every agent: attached whole, it would be the long message it was taken out of.
export function mentionText(target: MentionTarget, agent: AgentKind): string {
  if (target.kind === 'conversation') return conversationReference(target.id, target.title)
  if (target.kind === 'agent') return `@${target.name}`
  if (target.kind === 'squad') return conversationReference(target.id, `@${target.name}`).replace('antumi://conversation/', 'antumi://squad/')
  const shown = target.relative ?? target.path
  const written = target.kind === 'directory' ? `${shown}/` : shown
  const spaced = /\s/.test(written)
  if (agentDescriptor(agent).capabilities.pathMentions && target.kind !== 'project' && !(target.kind === 'file' && target.pasted)) return spaced ? `@"${written}"` : `@${written}`
  return spaced ? `\`${written}\`` : written
}

// The text with the mention word replaced, and where the caret goes: past the space after it, so
// the menu does not open again on what was just put in. A folder being opened gets no space after.
// A space goes before it too where it follows other text: Claude takes @ only as a word's start.
export function insertMention(text: string, range: MentionRange, inserted: string, closing: boolean): { text: string; caret: number } {
  const before = text.slice(0, range.start)
  const lead = before === '' || /\s$/.test(before) ? before : `${before} `
  const after = text.slice(range.end)
  if (!closing) return { text: lead + inserted + after, caret: lead.length + inserted.length }
  const spaced = /^\s/.test(after) ? after : ` ${after}`
  return { text: lead + inserted + spaced, caret: lead.length + inserted.length + 1 }
}

// A pick as the input holds it: its short name over [start, end) of the text, and what
// it stands for, written out for the agent only as the message goes (see writeMentions).
export type Mention = ChatReference
export type MentionedText = { text: string; mentions: readonly Mention[] }

// The name a pick shows in the input: the file's, folder's or project's own, a folder's with a slash.
export function mentionLabel(target: MentionTarget): string {
  if (target.kind === 'agent' || target.kind === 'squad') return target.name
  if (target.kind === 'conversation') return target.title.replace(/\s+/g, ' ').trim() || target.id
  if (target.kind === 'file' && target.pasted) return t('chatMentions.pastedText', { lines: target.pasted.lines })
  if (target.kind === 'file' && target.uploaded) return target.uploaded.name
  const name = target.path.split(/[\\/]/).filter(Boolean).at(-1) ?? target.path
  return target.kind === 'directory' ? `${name}/` : name
}

// The mentions once [from, to) of the text is replaced by `inserted` characters: those before it
// stay, those after move with it, and any it reaches into go, their name no longer whole.
function spliceMentions(mentions: readonly Mention[], from: number, to: number, inserted: number): Mention[] {
  const delta = inserted - (to - from)
  return mentions.flatMap((mention) => mention.end <= from ? [mention]
    : mention.start >= to ? [{ ...mention, start: mention.start + delta, end: mention.end + delta }]
      : [])
}

// The mentions carried from one text to the next, the change found between their common ends. A
// caret after the change (where typing leaves it) settles which of a run of equal characters was
// the one typed: the change ends at the caret, not further along.
export function shiftMentions(mentions: readonly Mention[], before: string, after: string, caret: number | null): Mention[] {
  if (mentions.length === 0 || before === after) return [...mentions]
  const most = Math.min(before.length, after.length)
  const suffixLimit = caret === null ? most : Math.max(0, Math.min(most, after.length - caret))
  let suffix = 0
  while (suffix < suffixLimit && before[before.length - 1 - suffix] === after[after.length - 1 - suffix]) suffix++
  let prefix = 0
  while (prefix < most - suffix && before[prefix] === after[prefix]) prefix++
  return spliceMentions(mentions, prefix, before.length - suffix, after.length - suffix - prefix)
}

// The input with the @word replaced by a pick's name, as insertMention places text, and where the
// caret goes.
export function placeMention(value: MentionedText, range: MentionRange, target: MentionTarget): { value: MentionedText; caret: number } {
  const label = mentionLabel(target)
  const placed = insertMention(value.text, range, label, true)
  const start = placed.caret - 1 - label.length
  const kept = spliceMentions(value.mentions, range.start, range.end, placed.text.length - value.text.length + (range.end - range.start))
  const mentions = [...kept, { start, end: start + label.length, target }].sort((a, b) => a.start - b.start)
  return { value: { text: placed.text, mentions }, caret: placed.caret }
}

// The input with picks put over [from, to), one after another as placeMention spaces them, and
// where the caret goes: past the last.
export function placeTargets(value: MentionedText, from: number, to: number, targets: readonly MentionTarget[]): { value: MentionedText; caret: number } {
  let placed = { value, caret: from }
  let range: MentionRange = { start: from, end: to, query: '' }
  for (const target of targets) {
    placed = placeMention(placed.value, range, target)
    range = { start: placed.caret, end: placed.caret, query: '' }
  }
  return placed
}

// Text that runs into a mention as a word would read as part of its path; spacing, punctuation,
// another mention and the ends of the text already set it apart. Literal words still keep their
// own space, including Chinese running straight into a name.
const runsIntoMention = /[\p{L}\p{N}_]/u

// The message as the agent reads it: each name written out as mentionText has it, with a space
// where a word would otherwise run into it.
export function writeMentionedText(value: MentionedText, agent: AgentKind, cwd?: string | null): { text: string; references: ChatReference[] } {
  let written = ''
  const references: ChatReference[] = []
  let at = 0
  const mentions = [...value.mentions].sort((a, b) => a.start - b.start)
  for (const [index, mention] of mentions.entries()) {
    written += value.text.slice(at, mention.start)
    const next = value.text[mention.end]
    const beforeMention = index + 1 < mentions.length && mentions[index + 1]!.start === mention.end
    const lead = written === '' || /\s$/.test(written) || !runsIntoMention.test(written.at(-1) ?? '') ? '' : ' '
    const trail = next === undefined || (!beforeMention && !runsIntoMention.test(next)) ? '' : ' '
    written += lead
    const start = written.length
    // A copied chip may come from another project. Its old relative name only made sense there.
    const source = mention.target
    const target = cwd !== undefined && (source.kind === 'file' || source.kind === 'directory') && source.relative !== null
      ? { ...source, relative: pathTarget(source.path, source.kind, cwd).relative }
      : source
    written += mentionText(target, agent)
    references.push({ start, end: written.length, target })
    written += trail
    at = mention.end
  }
  return { text: written + value.text.slice(at), references }
}

export function writeMentions(value: MentionedText, agent: AgentKind): string {
  return writeMentionedText(value, agent).text
}

export function messageReferences(written: { text: string; references: readonly ChatReference[] }, message: string): ChatReference[] {
  return chatReferencesFor(written.text, message, written.references)
}

// Restore short names when a queued message or fork is put back into the composer.
export function readMentionedText(text: string, references: readonly ChatReference[] = []): MentionedText {
  let shown = ''
  let at = 0
  const mentions: Mention[] = []
  for (const reference of references) {
    shown += text.slice(at, reference.start)
    const start = shown.length
    shown += mentionLabel(reference.target)
    mentions.push({ start, end: shown.length, target: reference.target })
    at = reference.end
  }
  return { text: shown + text.slice(at), mentions }
}

// Where the arguments typed after a user's command start in the command text, and where each copy
// of them starts once its prompt has been expanded (see commandExpansionLayout).
export type ExpandedArguments = { argsStart: number; argsLength: number; argCopies: readonly number[] }

// The prompt a user's command expands into, as the input shows it: every mention written out in the
// arguments goes back under its short label at each copy the prompt made of them. Writing this value
// again puts each target's path in once, whether $ARGUMENTS sits at the prompt's end or middle, or
// the arguments were appended after it. `written` is the command as the agent reads it, and `shown`
// the value the input held; the two differ when no agent is picked yet in a draft.
export function expandedMentionedText(
  expanded: string,
  written: { text: string; references: readonly ChatReference[] },
  layout: ExpandedArguments,
  shown?: MentionedText
): MentionedText {
  // Without a written form the input's own text is what the command expanded from.
  const source = written.references.length === 0 && shown && shown.text === written.text && shown.mentions.length > 0
    ? { text: shown.text, references: shown.mentions }
    : written
  const sorted = [...source.references].sort((a, b) => a.start - b.start)
  // Keep the input's own chip for a target the written form only rebased for its working folder.
  // A held paste resolved to its kept file has another path, so it keeps the written one.
  const chips = shown && shown.mentions.length === sorted.length ? [...shown.mentions].sort((a, b) => a.start - b.start) : []
  const references: ChatReference[] = []
  for (const [index, reference] of sorted.entries()) {
    const start = reference.start - layout.argsStart
    const end = reference.end - layout.argsStart
    if (start < 0 || end > layout.argsLength) continue
    const chip = chips[index]?.target
    const target = chip && sameMentionTarget(chip, reference.target) ? chip : reference.target
    for (const copy of layout.argCopies) references.push({ start: copy + start, end: copy + end, target })
  }
  return readMentionedText(expanded, references.sort((a, b) => a.start - b.start))
}

function sameMentionTarget(first: MentionTarget, second: MentionTarget): boolean {
  if (first.kind === 'file' && second.kind === 'file') return first.path === second.path
  if (first.kind === 'directory' && second.kind === 'directory') return first.path === second.path
  if (first.kind === 'project' && second.kind === 'project') return first.path === second.path
  if (first.kind === 'conversation' && second.kind === 'conversation') return first.id === second.id
  if (first.kind === 'agent' && second.kind === 'agent') return first.id === second.id
  if (first.kind === 'squad' && second.kind === 'squad') return first.id === second.id
  return false
}

// Where a caret come to rest inside a mention (a click, a word's step) goes, as a mention is one
// piece: to its nearer end.
export function caretOutside(mentions: readonly Mention[], caret: number): number {
  const inside = mentions.find((mention) => mention.start < caret && caret < mention.end)
  if (!inside) return caret
  return caret - inside.start <= inside.end - caret ? inside.start : inside.end
}

// The mention a step from the caret (forward: to the right) would go into, which an arrow key steps
// over and Backspace or Delete takes whole.
export function mentionBeside(mentions: readonly Mention[], caret: number, forward: boolean): Mention | null {
  return mentions.find((mention) => (forward ? mention.start : mention.end) === caret) ?? null
}

// The text in runs for drawing: each a mention's name, part of what an input method is composing
// (`composing`, which the input marks itself only while its own text shows), or neither.
export type MarkedRun = { text: string; mention: boolean; composing: boolean }

export function markedRuns(text: string, mentions: readonly Mention[], composing: { start: number; end: number } | null): MarkedRun[] {
  const clamp = (at: number) => Math.max(0, Math.min(text.length, at))
  const edges = new Set([0, text.length])
  for (const mention of mentions) edges.add(clamp(mention.start)).add(clamp(mention.end))
  if (composing) edges.add(clamp(composing.start)).add(clamp(composing.end))
  const sorted = [...edges].sort((a, b) => a - b)
  const runs: MarkedRun[] = []
  for (let index = 0; index < sorted.length - 1; index++) {
    const from = sorted[index]!
    const to = sorted[index + 1]!
    if (from === to) continue
    runs.push({
      text: text.slice(from, to),
      mention: mentions.some((mention) => mention.start <= from && to <= mention.end),
      composing: composing !== null && composing.start <= from && to <= composing.end
    })
  }
  return runs
}

// Projects whose folder name starts with the query, then those with it anywhere in their path.
export function matchProjects(paths: readonly string[], query: string): string[] {
  const needle = query.toLowerCase()
  const rank = (projectPath: string) => {
    const name = (projectPath.split(/[\\/]/).filter(Boolean).at(-1) ?? projectPath).toLowerCase()
    if (name.startsWith(needle)) return 0
    return projectPath.toLowerCase().includes(needle) ? 1 : -1
  }
  return paths
    .map((projectPath, index) => ({ projectPath, index, rank: rank(projectPath) }))
    .filter((each) => each.rank >= 0)
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .slice(0, MAX_PROJECTS)
    .map((each) => each.projectPath)
}

// Match only conversations history_read can resolve; private member chats belong to their owner.
export function matchConversations(conversations: readonly Conversation[], query: string, self?: string): Conversation[] {
  const needle = query.toLocaleLowerCase()
  return conversations.filter((conversation) => conversation.id !== self && !conversation.taskId && !conversation.discussionId
    && !conversation.squadRunId && !conversation.parentConversationId && !conversation.helperOf
    && `${conversation.title} ${conversation.id} ${agentDescriptor(conversation.agent).label} ${conversation.projectPaths.join(' ')}`.toLocaleLowerCase().includes(needle))
    .sort((a, b) => b.updatedAt - a.updatedAt || a.id.localeCompare(b.id))
    .slice(0, 50)
}
