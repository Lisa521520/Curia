// Modified for Curia; see MODIFICATIONS.md.
import { localized, t } from './i18n'
import { create } from 'zustand'
import { researchRound, reviewRound, type AgentKind, type Discussion, type DiscussionAction, type DiscussionCreate, type DiscussionFormat, type DiscussionMemberFields, type DiscussionMemberStatus, type DiscussionPermissionMode, type DiscussionPost, type DiscussionState } from '@antumi/protocol'
import { perform, useCore } from './core-store'
import { askConfirm } from './confirm-dialog'
import { agentLabel } from './labels'
import { discussionDraftKey, discussionDrafts, type DiscussionMentionPick } from './discussion-drafts'
import { discussionModelId } from './discussion-model-identity'

// Each open group chat's posts, by discussion id: fetched when its page opens, kept up by
// discussions.posts after. A chat nobody has opened yet has no entry, so a post or two arriving
// for it is not mistaken for all of them.
export const useDiscussionPosts = create<Record<string, DiscussionPost[]>>()(() => ({}))

// How the first read of a group chat's posts is going, by discussion id; no entry means it has
// not been asked for yet. A read keeps its attempt so an answer for a superseded read is ignored.
export type DiscussionPostsLoad = 'loading' | 'failed' | 'loaded'
export type DiscussionPostLoad = { status: DiscussionPostsLoad; attempt: number }
export type DiscussionPostLoads = Readonly<Record<string, DiscussionPostLoad>>
export const useDiscussionPostLoads = create<DiscussionPostLoads>()(() => ({}))

type DiscussionPostLoadAction =
  | { kind: 'start'; id: string; attempt: number }
  | { kind: 'settled'; id: string; attempt: number; loaded: boolean }
  | { kind: 'received'; id: string }
  | { kind: 'forget'; id: string }

// Only the newest read may settle a chat. A push that arrives while its read is loading or after
// that read failed ends the wait; the read's own answer still merges in if it lands afterwards.
export function discussionPostLoads(state: DiscussionPostLoads, action: DiscussionPostLoadAction): DiscussionPostLoads {
  const current = state[action.id]
  if (action.kind === 'forget') {
    if (!current) return state
    const { [action.id]: _gone, ...rest } = state
    return rest
  }
  if (action.kind === 'start') return { ...state, [action.id]: { status: 'loading', attempt: action.attempt } }
  if (action.kind === 'received') {
    if (!current || current.status === 'loaded') return state
    return { ...state, [action.id]: { status: 'loaded', attempt: current.attempt } }
  }
  if (!current || current.attempt !== action.attempt || current.status !== 'loading') return state
  return { ...state, [action.id]: { status: action.loaded ? 'loaded' : 'failed', attempt: action.attempt } }
}

// What the transcript shows: posts once there are any, a readable failure when the read failed,
// and loading until then.
export function discussionPostsBody(posts: readonly DiscussionPost[] | undefined, load: DiscussionPostLoad | undefined): 'posts' | 'loading' | 'failed' {
  if (posts !== undefined) return 'posts'
  return load?.status === 'failed' ? 'failed' : 'loading'
}

export function receiveDiscussionPosts(discussionId: string, posts: readonly DiscussionPost[]): void {
  const known = useDiscussionPosts.getState()[discussionId]
  const load = useDiscussionPostLoads.getState()[discussionId]
  // A push for a chat nobody has opened is not its whole history; a read that failed or is still
  // loading has no entry to merge into yet, so its push must not be dropped.
  if (!known && !load) return
  useDiscussionPosts.setState((all) => ({ ...all, [discussionId]: mergePosts(all[discussionId] ?? [], posts) }))
  if (load && load.status !== 'loaded') {
    useDiscussionPostLoads.setState((state) => discussionPostLoads(state, { kind: 'received', id: discussionId }))
  }
}

// Newer revisions replace older ones by id; the list stays in sequence order.
export function mergePosts(known: readonly DiscussionPost[], incoming: readonly DiscussionPost[]): DiscussionPost[] {
  const byId = new Map(known.map((post) => [post.id, post]))
  for (const post of incoming) {
    const held = byId.get(post.id)
    if (!held || held.updatedAt <= post.updatedAt) byId.set(post.id, post)
  }
  return [...byId.values()].sort((a, b) => a.sequence - b.sequence)
}

export function forgetDiscussionPosts(discussionId: string): void {
  useDiscussionPosts.setState((all) => {
    const { [discussionId]: _gone, ...rest } = all
    return rest
  }, true)
  useDiscussionPostLoads.setState((state) => discussionPostLoads(state, { kind: 'forget', id: discussionId }), true)
}

let postLoadAttempt = 0

export async function loadDiscussionPosts(discussionId: string): Promise<void> {
  if (useDiscussionPostLoads.getState()[discussionId]?.status === 'loading') return
  const attempt = ++postLoadAttempt
  useDiscussionPostLoads.setState((state) => discussionPostLoads(state, { kind: 'start', id: discussionId, attempt }))
  const posts = await perform((rpc) => rpc.call('discussions.posts', { id: discussionId }))
  // An answer for a superseded read, or for a chat forgotten while asking, changes nothing.
  const current = useDiscussionPostLoads.getState()[discussionId]
  if (current?.attempt !== attempt) return
  if (!posts) {
    useDiscussionPostLoads.setState((state) => discussionPostLoads(state, { kind: 'settled', id: discussionId, attempt, loaded: false }))
    return
  }
  // What arrived while asking is newer than the answer, or the same.
  useDiscussionPosts.setState((all) => ({ ...all, [discussionId]: mergePosts(posts, all[discussionId] ?? []) }))
  useDiscussionPostLoads.setState((state) => discussionPostLoads(state, { kind: 'settled', id: discussionId, attempt, loaded: true }))
}

export function createDiscussion(fields: DiscussionCreate): Promise<Discussion | null> {
  return perform((rpc) => rpc.call('discussions.create', fields))
}

export function confirmDiscussionAccess(newMember = false): Promise<boolean> {
  return askConfirm({
    message: t(newMember ? 'DiscussionPermission.confirmNewMember' : 'DiscussionPermission.confirmFullAccess'),
    confirm: t('PermissionPicker.fullAccess'),
    danger: true,
    focusCancel: true
  })
}

export function setDiscussionPermission(id: string, permissionMode: DiscussionPermissionMode, confirmed = false): Promise<Discussion | null> {
  if (permissionMode === 'bypass' && !confirmed) return Promise.resolve(null)
  return perform((rpc) => rpc.call('discussions.setPermission', {
    id, permissionMode, ...(permissionMode === 'bypass' ? { allowBypass: true } : {})
  }))
}

export async function addDiscussionMember(id: string, member: DiscussionMemberFields): Promise<Discussion | null> {
  const { rpc, discussions } = useCore.getState()
  const bypass = discussions[id]?.permissionMode === 'bypass'
  if (bypass && !await confirmDiscussionAccess(true)) return null
  const latest = useCore.getState()
  if (latest.rpc !== rpc || (latest.discussions[id]?.permissionMode === 'bypass') !== bypass) return null
  return perform((rpc) => rpc.call('discussions.addMember', { id, member, ...(bypass ? { allowBypass: true } : {}) }))
}

export function removeDiscussionMember(id: string, memberId: string): Promise<Discussion | null> {
  return perform((rpc) => rpc.call('discussions.removeMember', { id, memberId }))
}

export function setDiscussionProjects(id: string, projectPaths: readonly string[]): Promise<Discussion | null> {
  return perform((rpc) => rpc.call('discussions.setProjects', { id, projectPaths: [...projectPaths] }))
}

export function postToDiscussion(id: string, text: string, mentions: readonly string[], attachments: { images?: string[]; files?: string[] } = {}): Promise<DiscussionPost | null> {
  return perform((rpc) => rpc.call('discussions.post', { id, text, mentions: [...mentions], ...attachments }))
}

export function newDiscussionTopic(id: string, text: string, attachments: { images?: string[]; files?: string[] } = {}): Promise<DiscussionPost | null> {
  return perform((rpc) => rpc.call('discussions.newTopic', { id, text, ...attachments }))
}

export function controlDiscussion(id: string, action: DiscussionAction): Promise<Discussion | null> {
  return perform((rpc) => rpc.call('discussions.control', { id, action }))
}

export function renameDiscussion(id: string, title: string): Promise<Discussion | null> {
  return perform((rpc) => rpc.call('discussions.rename', { id, title }))
}

export function setDiscussionPinned(id: string, pinned: boolean): Promise<Discussion | null> {
  return perform((rpc) => rpc.call('discussions.setPinned', { id, pinned }))
}

export function archiveDiscussion(id: string, archived: boolean): Promise<Discussion | null> {
  return perform((rpc) => rpc.call('discussions.setArchived', { id, archived }))
}

export async function deleteDiscussion(id: string): Promise<{ ok: true } | null> {
  const deleted = await perform((rpc) => rpc.call('discussions.delete', { id }))
  if (deleted) discussionDrafts.clear(discussionDraftKey(id))
  return deleted
}

export const DISCUSSION_STATE_LABEL: Record<DiscussionState, string> = localized(() => ({
  running: t('discussions.discussing'),
  pausing: t('discussions.pauseAfterThisRound'),
  paused: t('SquadWorkPanel.paused'),
  done: t('discussions.summarized')
}))

export const MEMBER_STATUS_LABEL: Record<DiscussionMemberStatus, string> = localized(() => ({
  idle: t('SquadWorkPanel.idle'),
  queued: t('SquadWorkPanel.queued'),
  working: t('discussions.speaking'),
  awaiting: t('ChatPlan.awaitingYourApproval')
}))

// Where the discussion stands, in a few words for its header and its row.
// Rounds count from the topic now discussed.
export function discussionProgress(discussion: Pick<Discussion, 'state' | 'step' | 'round' | 'lastRound' | 'topicStart'> & { format?: DiscussionFormat }): string {
  if (discussion.format === 'review') return reviewProgress(discussion)
  if (discussion.format === 'research') return researchProgress(discussion)
  if (discussion.state === 'done') return DISCUSSION_STATE_LABEL.done
  const { round, lastRound, topicStart } = discussion
  const where = discussion.step === 'summary' ? t('DiscussionView.summary') : round > topicStart ? t('discussions.round', { value1: round - topicStart, value2: Math.max(round, lastRound) - topicStart }) : t('SquadWorkPanel.preparing')
  return discussion.state === 'running' ? where : `${where} · ${DISCUSSION_STATE_LABEL[discussion.state]}`
}

// A review by the draft it is on and what is being done with it.
function reviewProgress(discussion: Pick<Discussion, 'state' | 'step' | 'round'>): string {
  if (discussion.state === 'done') return t('discussions.reviewDone')
  const { stage, version } = reviewRound(Math.max(discussion.round, 1))
  const where = discussion.step === 'summary' ? t('discussions.reviewFinishing') : stage === 'review' ? t('discussions.reviewReviewing', { version }) : stage === 'draft' ? t('discussions.reviewDrafting') : t('discussions.reviewRevising', { version })
  return discussion.state === 'running' ? where : `${where} · ${DISCUSSION_STATE_LABEL[discussion.state]}`
}

function researchProgress(discussion: Pick<Discussion, 'state' | 'step' | 'round'>): string {
  if (discussion.state === 'done') return t('discussions.researchDone')
  const stage = researchRound(Math.max(discussion.round, 1))
  const where = stage === 'split' ? t('discussions.researchSplitting') : stage === 'research' ? t('discussions.researchResearching') : t('discussions.researchReporting')
  return discussion.state === 'running' ? where : `${where} · ${DISCUSSION_STATE_LABEL[discussion.state]}`
}

// A member's name until the user gives it one: its agent, and the model where one is picked.
export function defaultMemberName(agent: AgentKind, model: string | null): string {
  if (!model) return agentLabel(agent)
  const name = discussionModelId(agent, model) ?? agentLabel(agent)
  return name.length <= 60 ? name : `${name.slice(0, 59).replace(/[\uD800-\uDBFF]$/, '')}…`
}

// Explicit names stay untouched, while generated labels remain distinct even for repeated models.
export function freeDiscussionName(base: string, taken: readonly string[]): string {
  const used = new Set(taken.map((name) => name.trim().toLowerCase()))
  if (!used.has(base.toLowerCase())) return base
  for (let n = 2; ; n++) {
    const suffix = ` ${n}`
    const next = base.slice(0, 60 - suffix.length).replace(/[\uD800-\uDBFF]$/, '') + suffix
    if (!used.has(next.toLowerCase())) return next
  }
}

export function discussionMemberNames(members: readonly { agent: AgentKind; model?: string; name: string | null }[]): string[] {
  const taken = members.flatMap((member) => member.name === null ? [] : [member.name.trim()])
  return members.map((member) => {
    if (member.name !== null) return member.name.trim()
    const name = freeDiscussionName(defaultMemberName(member.agent, member.model ?? null), taken)
    taken.push(name)
    return name
  })
}

// Names every member at once: each answers now, rather than all in the next round as an unnamed post does.
export const EVERYONE = '所有人'

const mentionBreak = (char: string | undefined) => char === undefined || /[\s，。！？；：、…“”‘’「」『』（）《》【】,!?;:()[\]{}"']/.test(char)

// A period can finish a sentence or continue a model name or domain.
function mentionEndsAt(text: string, end: number): boolean {
  return mentionBreak(text[end]) || (text[end] === '.' && mentionBreak(text[end + 1]))
}

// Route and highlight the same complete names. A member name can contain spaces or punctuation.
export function discussionMentionParts(text: string, names: readonly string[], picks: readonly DiscussionMentionPick[] = []): { text: string; name?: string }[] {
  const sorted = [EVERYONE, 'everyone', ...names].sort((a, b) => b.length - a.length)
  const parts: { text: string; name?: string }[] = []
  let cursor = 0
  for (let at = text.indexOf('@'); at !== -1; at = text.indexOf('@', at + 1)) {
    if (!mentionBreak(text[at - 1])) continue
    const start = at + 1
    // A selected @Ann stays Ann when the next word happens to complete a longer name.
    const pick = picks.find((entry) => entry.start === at && entry.end > start && entry.end <= text.length && mentionEndsAt(text, entry.end))
    const name = pick ? text.slice(start, pick.end) : sorted.find((candidate) => {
      const end = start + candidate.length
      const matches = candidate === 'everyone' ? text.slice(start, end).toLowerCase() === candidate : text.startsWith(candidate, start)
      return matches && mentionEndsAt(text, end)
    })
    if (!name) continue
    if (cursor < at) parts.push({ text: text.slice(cursor, at) })
    cursor = start + name.length
    parts.push({ text: text.slice(at, cursor), name: reservedMention(name) ? EVERYONE : name })
    at = cursor - 1
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor) })
  return parts
}

type Recipient = Pick<Discussion['members'][number], 'id' | 'name'>

export function reservedMention(name: string): boolean {
  return name === EVERYONE || name.toLowerCase() === 'everyone'
}

export function discussionRecipients(text: string, members: readonly Recipient[], picks: readonly DiscussionMentionPick[] = []): {
  ids: string[]
  ambiguous: { name: string; start: number; end: number } | null
} {
  const parts = discussionMentionParts(text, members.map((member) => member.name), picks)
  const names = new Set<string>()
  const chosen = new Set<string>()
  let all = false
  let offset = 0
  for (const part of parts) {
    const start = offset
    offset += part.text.length
    if (!part.name) continue
    const name = part.text.slice(1)
    const pick = picks.find((entry) => entry.start === start && entry.end === offset)
    if (!pick && part.name !== EVERYONE) { names.add(part.name); continue }
    const member = members.find((each) => each.name.toLowerCase() === name.toLowerCase())
    if (part.name === EVERYONE && (pick?.memberId === null || (!member && !pick))) all = true
    else if (member && pick?.memberId === member.id) chosen.add(member.id)
    // A stale personal pick must never silently turn into a broadcast after a member leaves.
    else return { ids: [], ambiguous: { name, start, end: offset } }
  }
  const ids = members.filter((member) => all || names.has(member.name) || chosen.has(member.id)).map((member) => member.id)
  return { ids, ambiguous: null }
}

export function mentionedMembers(text: string, members: readonly Recipient[]): string[] {
  return discussionRecipients(text, members).ids
}

// The @ being typed at the caret: where it starts and what follows it, while that is one word.
export function mentionQuery(text: string, caret: number): { start: number; query: string } | null {
  const before = text.slice(0, caret)
  const at = before.lastIndexOf('@')
  if (at < 0 || !mentionBreak(before[at - 1])) return null
  const query = before.slice(at + 1)
  return /\s/.test(query) ? null : { start: at, query }
}

// What the @ list offers for a query: everyone first, then the members whose names hold it.
export function mentionChoices<M extends Pick<Discussion['members'][number], 'name'>>(members: readonly M[], query: string): Array<M | typeof EVERYONE> {
  const needle = query.toLowerCase()
  const choices: Array<M | typeof EVERYONE> = (EVERYONE.includes(needle) || 'everyone'.includes(needle)) ? [EVERYONE] : []
  return [...choices, ...members.filter((member) => member.name.toLowerCase().includes(needle))]
}
