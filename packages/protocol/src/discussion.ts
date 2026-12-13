// Modified for Curia; see MODIFICATIONS.md.
import { z } from 'zod'
import { AgentKind } from './agent'
import { ModelProviderId } from './model-provider-id'
import { MAX_TASK_REPOS } from './task'
import { AttachmentId, MAX_CHAT_IMAGES } from './attachments'
import { ChatImage } from './chat'

// A group chat: several agents, each in a conversation of its own that the list does not show,
// discuss a topic in rounds. The first round they answer alone; in each after it every member reads
// what the others said since and answers it; then the chair sums up. They read and never change.

export const MIN_DISCUSSION_MEMBERS = 2
// The roster can grow freely; only actual member turns are limited concurrently.
export const MAX_DISCUSSION_CONCURRENCY = 5
export const MAX_DISCUSSION_ROUNDS = 5
export const DEFAULT_DISCUSSION_ROUNDS = 3
export const MAX_DISCUSSION_REQUIREMENTS = 10000
export const DEFAULT_DISCUSSION_REVISIONS = 2
export const MAX_DISCUSSION_FILES = 10

// Only explicit file selections and uploaded image IDs are accepted. The core resolves each one.
export const DiscussionAttachmentFields = z.object({
  images: z.array(AttachmentId).max(MAX_CHAT_IMAGES).optional(),
  files: z.array(z.string().min(1).max(32767)).max(MAX_DISCUSSION_FILES).optional()
})
export type DiscussionAttachmentFields = z.input<typeof DiscussionAttachmentFields>
export function hasDiscussionAttachments(fields: DiscussionAttachmentFields): boolean {
  return Boolean(fields.images?.length || fields.files?.length)
}
const storedAttachments = {
  images: z.array(ChatImage).max(MAX_CHAT_IMAGES).optional(),
  files: z.array(z.string()).max(MAX_DISCUSSION_FILES).optional()
}

// How a group chat goes. roundtable: every member answers each round, then the chair sums up.
// review: the chair is the author and writes a draft, the others review it each on their own, and
// the author revises until every reviewer passes it or the revisions run out; maxRounds counts
// revisions. research: the chair splits the topic among the others, each looks into its part on its
// own, and the chair writes the report. Older cores know only the round table (feature
// discussion-formats). A format a client does not know fails the discussion's parse, so that client
// leaves it out rather than misreading it.
export const DISCUSSION_FORMATS = ['roundtable', 'review', 'research'] as const
export const DiscussionFormat = z.enum(DISCUSSION_FORMATS)
export type DiscussionFormat = z.infer<typeof DiscussionFormat>

// A format that runs in steps of its own, rather than rounds every member answers.
export function stepwise(format: DiscussionFormat | undefined): boolean {
  return format !== undefined && format !== 'roundtable'
}

export const DEFAULT_DISCUSSION_REQUIREMENTS = [
  '- 观点要具体，给出理由；不确定的地方直接说不确定。',
  '- 每次发言尽量控制在 600 字以内，除非主题确实需要更多。'
].join('\n')

export const DiscussionMemberFields = z.object({
  agent: AgentKind,
  // Where this member's conversation runs; absent uses the agent's own account.
  modelProvider: ModelProviderId.optional(),
  model: z.string().trim().min(1).max(200).optional(),
  effort: z.string().trim().min(1).max(200).optional(),
  name: z.string().trim().min(1).max(60),
  // The stance or angle it is to take, in the user's words; empty for none.
  role: z.string().trim().max(2000).default('')
})
export type DiscussionMemberFields = z.input<typeof DiscussionMemberFields>

// queued: waiting for capacity; working: a turn is running; awaiting: waiting on the user.
// Adding 'queued' broke the wire (PROTOCOL_VERSION 21): clients of version 20 parse it as 'idle'.
export const DiscussionMemberStatus = z.enum(['idle', 'queued', 'working', 'awaiting'])
export type DiscussionMemberStatus = z.infer<typeof DiscussionMemberStatus>

export const DiscussionMember = DiscussionMemberFields.extend({
  id: z.string().uuid(),
  conversationId: z.string().uuid(),
  // Older cores omit it; they always run members on the agent's own account.
  modelProvider: ModelProviderId.nullable().optional(),
  model: z.string().nullable(),
  effort: z.string().nullable(),
  role: z.string(),
  status: DiscussionMemberStatus.catch('idle'),
  // Its place in the order members joined, never given again, so its letter (A, B…) stays when one
  // before it leaves. Older cores leave it out: the place in the list stands in.
  position: z.number().int().nonnegative().optional()
})
export type DiscussionMember = z.infer<typeof DiscussionMember>

// The letter a member goes by in the group: its face, and its code when the discussion is anonymous.
export function memberLetter(discussion: Pick<Discussion, 'members' | 'formerMembers'>, memberId: string): string | null {
  const index = discussion.members.findIndex((member) => member.id === memberId)
  const formerIndex = discussion.formerMembers.findIndex((each) => each.id === memberId)
  const member = discussion.members[index] ?? discussion.formerMembers[formerIndex]
  if (!member) return null
  let letter = ''
  const position = member.position ?? (index >= 0 ? index : discussion.members.length + formerIndex)
  for (let n = position + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    letter = String.fromCharCode(65 + ((n - 1) % 26)) + letter
  }
  return letter
}

// What a member sees in a prompt is also what the chair must use in a research assignment.
export function discussionSpeakerName(discussion: Pick<Discussion, 'members' | 'formerMembers' | 'anonymous'>, memberId: string): string {
  const member = discussion.members.find((each) => each.id === memberId) ?? discussion.formerMembers.find((each) => each.id === memberId)
  const letter = memberLetter(discussion, memberId)
  if (!member || !letter) return '已移除的成员'
  return discussion.anonymous ? `成员 ${letter}` : member.name
}

// running: turns are out, or the next step is about to go; pausing: the user paused, and the turns
// still out are let finish; paused: nothing out, more to come when resumed; done: summed up.
export const DiscussionState = z.enum(['running', 'pausing', 'paused', 'done'])
export type DiscussionState = z.infer<typeof DiscussionState>

export const Discussion = z.object({
  id: z.string().uuid(),
  title: z.string(),
  topic: z.string(),
  ...storedAttachments,
  format: DiscussionFormat.default('roundtable'),
  // Origin only. A parallel question remains a regular group for later topics.
  parallel: z.boolean().optional(),
  // Shared instructions for every turn; omitted by older cores, empty for no extra requirements.
  requirements: z.string().optional(),
  projectPaths: z.array(z.string()),
  // Original team selected for this discussion; absent on older cores.
  sourceSquadId: z.string().uuid().nullable().optional(),
  members: z.array(DiscussionMember),
  // Members taken out, for the names on what they said. Older cores leave it out.
  formerMembers: z.array(DiscussionMember).default([]),
  chairId: z.string().uuid(),
  maxRounds: z.number().int().min(1).max(MAX_DISCUSSION_ROUNDS),
  // Whether members see each other as 成员 A, B… rather than by name, model and agent.
  anonymous: z.boolean(),
  state: DiscussionState.catch('paused'),
  // What the turns last sent out were: a round of the discussion, or the summary.
  step: z.enum(['round', 'summary']).nullable(),
  // The round last sent out, 0 before the first; lastRound is the one the summary follows.
  round: z.number().int().nonnegative(),
  lastRound: z.number().int().nonnegative(),
  // The round before the one the topic now discussed opened: the user may move the group on to a new
  // one, whose rounds count from here. Older cores leave it out.
  topicStart: z.number().int().nonnegative().default(0),
  pinnedAt: z.number().nullable(),
  // When the user put it away: out of the list and read-only until taken out again. Older cores
  // leave it out.
  archivedAt: z.number().nullable().default(null),
  createdAt: z.number(),
  updatedAt: z.number()
})
export type Discussion = z.infer<typeof Discussion>

// opening: a member's first, independent answer; rebuttal: its answer in a later round; reply: to
// the user who named it; notice: Curia's own line, as when a member's turn failed.
export const DiscussionPostKind = z.enum(['opening', 'rebuttal', 'reply', 'summary', 'user', 'notice'])
export type DiscussionPostKind = z.infer<typeof DiscussionPostKind>

export const DiscussionPost = z.object({
  id: z.string().uuid(),
  discussionId: z.string().uuid(),
  sequence: z.number().int().positive(),
  round: z.number().int().nonnegative(),
  // The member who said it; null for the user and for notices.
  memberId: z.string().uuid().nullable(),
  kind: DiscussionPostKind.catch('notice'),
  text: z.string(),
  ...storedAttachments,
  // The members a user's post names, who alone answer it.
  mentions: z.array(z.string().uuid()),
  // A user's post that moves the group on to a new topic, discussed from its own first round.
  topic: z.boolean().default(false),
  // A member's post is pending while its turn runs, failed when the turn did not complete.
  state: z.enum(['pending', 'done', 'failed']).catch('done'),
  // In a review: what the post is (a draft, a review of one, a revision, the final draft), the
  // draft version it writes or reviews, and a review's or the final draft's verdict. In research:
  // the chair's split, a member's findings, and the report as final. Null elsewhere.
  stage: z.enum(['draft', 'review', 'revise', 'final', 'split', 'research']).nullable().catch(null).default(null),
  version: z.number().int().positive().nullable().catch(null).default(null),
  verdict: z.enum(['pass', 'change']).nullable().catch(null).default(null),
  // Why a member's post failed: a reason code, then, on the lines after it, what the agent said.
  error: z.string().nullable(),
  createdAt: z.number(),
  updatedAt: z.number()
})
export type DiscussionPost = z.infer<typeof DiscussionPost>

export const DiscussionCreate = z.object({
  title: z.string().trim().max(200).optional(),
  topic: z.string().trim().max(20000),
  ...DiscussionAttachmentFields.shape,
  requirements: z.string().trim().max(MAX_DISCUSSION_REQUIREMENTS).default(DEFAULT_DISCUSSION_REQUIREMENTS),
  projectPaths: z.array(z.string().trim().min(1)).max(MAX_TASK_REPOS),
  sourceSquadId: z.string().uuid().optional(),
  members: z.array(DiscussionMemberFields).min(MIN_DISCUSSION_MEMBERS),
  // Which of members sums up.
  chair: z.number().int().nonnegative(),
  maxRounds: z.number().int().min(1).max(MAX_DISCUSSION_ROUNDS).default(DEFAULT_DISCUSSION_ROUNDS),
  anonymous: z.boolean().default(false),
  format: DiscussionFormat.default('roundtable')
}).refine((fields) => fields.chair < fields.members.length, { message: 'the chair must be one of the members' })
  .refine((fields) => Boolean(fields.topic || hasDiscussionAttachments(fields)), { message: 'a topic or attachment is required' })
export type DiscussionCreate = z.input<typeof DiscussionCreate>

// A separate method lets older cores reject a one-round question rather than
// silently scheduling the regular automatic summary. No projects or attachments.
export const ParallelQuestion = z.object({
  id: z.string().uuid(),
  topic: z.string().trim().min(1).max(20000),
  members: z.array(DiscussionMemberFields).min(MIN_DISCUSSION_MEMBERS).max(MAX_DISCUSSION_CONCURRENCY),
  chair: z.number().int().nonnegative(),
  summarize: z.boolean(),
  requirements: z.string().trim().max(MAX_DISCUSSION_REQUIREMENTS).optional()
}).refine(({ members, chair }) => chair < members.length &&
  new Set(members.map(member => member.name.toLowerCase())).size === members.length)
export type ParallelQuestion = z.input<typeof ParallelQuestion>

// Each opening batch writes one post per respondent in a single transaction.
// The posts retain the original roster even after someone joins or leaves.
export function parallelOpenings(discussion: Discussion, posts: readonly DiscussionPost[]) {
  if (!discussion.parallel || discussion.topicStart || discussion.round !== 1 || discussion.step !== 'round') return null
  const latest = new Map<string, DiscussionPost>()
  for (const post of posts) {
    if (post.discussionId !== discussion.id) continue
    if (post.kind === 'user' || post.kind === 'summary') return null
    if (post.kind === 'opening' && post.round === 1 && post.memberId) {
      const previous = latest.get(post.memberId)
      if (!previous || previous.sequence < post.sequence) latest.set(post.memberId, post)
    }
  }
  const attempts = [...latest.values()]
  const answered = attempts.filter(post => post.state === 'done' && post.text.trim())
  return { attempts, answered, pending: attempts.some(post => post.state === 'pending') }
}

// Only the latest failed attempt is actionable. A later user message, topic
// change or summary would make repeating the original question ambiguous.
export function canRetryOpening(discussion: Discussion, posts: readonly DiscussionPost[], post: DiscussionPost): boolean {
  return discussion.parallel === true && discussion.archivedAt === null && discussion.format === 'roundtable' && discussion.state === 'paused'
    && !discussion.projectPaths.length && !discussion.files?.length && !discussion.images?.length
    && discussion.round === 1 && discussion.topicStart === 0 && discussion.step === 'round'
    && post.discussionId === discussion.id && post.round === 1 && post.kind === 'opening' && post.state === 'failed'
    && discussion.members.some(member => member.id === post.memberId && member.status === 'idle')
    && !posts.some(item => item.state === 'pending' || item.kind === 'user' || item.kind === 'summary')
    && posts.findLast(item => item.memberId === post.memberId)?.id === post.id
}

// pause: no new round after the turns out now; resume: go on from where it paused; nextRound: one
// more round, then the summary again; conclude: the summary once the turns out now are in; stop:
// interrupt the turns out now, and pause.
export const DiscussionAction = z.enum(['pause', 'resume', 'nextRound', 'conclude', 'stop'])
export type DiscussionAction = z.infer<typeof DiscussionAction>

export type DiscussionActionBlocker = 'not-running' | 'not-paused' | 'summing-up' | 'done' | 'format' | 'busy'

// Manual named replies can remain active even when the main discussion has paused or finished.
// Legacy callers without the member projection keep the original state-only checks.
type DiscussionMemberActivity = { members?: readonly Pick<DiscussionMember, 'status'>[] }
function namedRepliesActive(discussion: Pick<Discussion, 'state'> & DiscussionMemberActivity): boolean {
  return (discussion.state === 'paused' || discussion.state === 'done')
    && Boolean(discussion.members?.some((member) => member.status !== 'idle'))
}

// A review's nextRound is one more revision, and conclude takes the latest draft as it stands.
// Research has no round to add: its conclude asks for the report with the findings in.
export function checkDiscussionAction(discussion: Pick<Discussion, 'state' | 'step'> & Partial<Pick<Discussion, 'format' | 'parallel' | 'round' | 'topicStart'>> & DiscussionMemberActivity, action: DiscussionAction): DiscussionActionBlocker | null {
  if (discussion.format === 'research' && action === 'nextRound') return 'format'
  const { state, step } = discussion
  if (discussion.parallel && !discussion.topicStart) {
    // Resume would otherwise re-run every failed answer or silently request a summary.
    if (step === 'round' && discussion.round === 1 && action === 'resume') return 'format'
    if (!step && action !== 'stop' && !(state === 'paused' && action === 'resume')) return 'busy'
  }
  const summing = step === 'summary' && (state === 'running' || state === 'pausing')
  const replies = namedRepliesActive(discussion)
  if (replies && (action === 'resume' || action === 'nextRound' || action === 'conclude')) return 'busy'
  switch (action) {
    case 'pause':
      if (summing) return 'summing-up'
      return state === 'running' ? null : 'not-running'
    case 'resume':
      return state === 'paused' || state === 'pausing' ? null : 'not-paused'
    case 'nextRound':
      return state === 'paused' || state === 'done' ? null : 'not-paused'
    case 'conclude':
      if (state === 'done') return 'done'
      return summing ? 'summing-up' : null
    case 'stop':
      return state === 'running' || state === 'pausing' || replies ? null : 'not-running'
  }
}

export type DiscussionMemberBlocker = 'too-few' | 'chair' | 'busy' | 'format'

// A member joins and takes part from the next round. A review or research keeps
// the members it began with: each draft is reviewed by the same people, each part has its own.
export function checkAddDiscussionMember(discussion: Pick<Discussion, 'members'> & { format?: DiscussionFormat }): DiscussionMemberBlocker | null {
  if (stepwise(discussion.format)) return 'format'
  return null
}

// The chair stays, as it is to sum up; a member answering is let finish first.
export function checkRemoveDiscussionMember(discussion: Pick<Discussion, 'members' | 'chairId'> & { format?: DiscussionFormat }, memberId: string): DiscussionMemberBlocker | null {
  if (stepwise(discussion.format)) return 'format'
  if (discussion.members.length <= MIN_DISCUSSION_MEMBERS) return 'too-few'
  if (memberId === discussion.chairId) return 'chair'
  return discussion.members.find((member) => member.id === memberId)?.status === 'idle' ? null : 'busy'
}

function busy(discussion: Pick<Discussion, 'state' | 'members'>): boolean {
  return discussion.state === 'running' || discussion.state === 'pausing' || discussion.members.some((member) => member.status !== 'idle')
}

// A new topic waits for the turns out now: the user pauses first, or lets the summary come. A review
// or research stays on what it began with; another topic is another group chat.
export function checkNewDiscussionTopic(discussion: Pick<Discussion, 'state' | 'members'> & { format?: DiscussionFormat }): 'busy' | 'format' | null {
  if (stepwise(discussion.format)) return 'format'
  return busy(discussion) ? 'busy' : null
}

// A group chat is put away only once nothing is out, its members' agents then let go.
export function checkArchiveDiscussion(discussion: Pick<Discussion, 'state' | 'members'>): 'busy' | null {
  return busy(discussion) ? 'busy' : null
}

// What a new group chat's format is asked from: what was written, and the members' agents in order,
// each with the model the user picked for its small jobs; the first that takes quick requests answers.
export const DiscussionFormatAsk = z.object({
  topic: z.string().trim().min(1).max(20000),
  agents: z.array(z.object({ agent: AgentKind, model: z.string().trim().min(1).max(200).optional() })).min(1)
})
export type DiscussionFormatAsk = z.input<typeof DiscussionFormatAsk>

// Whether the user may name members to answer now. A reviewer or researcher answering midway would
// see what the others wrote on their own, so names wait until nothing is out.
export function checkDiscussionMention(discussion: Pick<Discussion, 'state' | 'members' | 'parallel'> & Partial<Pick<Discussion, 'format' | 'step' | 'round'>>): 'busy' | null {
  if (discussion.parallel && (!discussion.step || (discussion.round === 1 && busy(discussion)))) return 'busy'
  return stepwise(discussion.format) && busy(discussion) ? 'busy' : null
}

// Ordinary follow-ups must have another step that can deliver them. Named replies and new
// topics have their own checks and don't take this path.
export function checkDiscussionPost(discussion: Pick<Discussion, 'state' | 'step' | 'round' | 'lastRound' | 'format' | 'parallel'> & DiscussionMemberActivity): 'discussion-done' | 'discussion-summing-up' | 'discussion-busy' | null {
  if (namedRepliesActive(discussion)) return 'discussion-busy'
  if (discussion.parallel && (!discussion.step || (discussion.round === 1 && (discussion.state === 'running' || discussion.state === 'pausing')))) return 'discussion-busy'
  if (!stepwise(discussion.format)) return null
  if (discussion.format === 'research' && discussion.state === 'done') return 'discussion-done'
  const active = discussion.state === 'running' || discussion.state === 'pausing'
  const finishing = discussion.format === 'research' ? researchRound(discussion.round) === 'report'
    : discussion.step === 'summary' || discussion.round >= discussion.lastRound
  return active && finishing ? 'discussion-summing-up' : null
}

// Research's rounds: the chair splits the topic in the first, the others look into their parts in
// the second, and the chair reports in the third.
export function researchRound(round: number): 'split' | 'research' | 'report' {
  return round <= 1 ? 'split' : round === 2 ? 'research' : 'report'
}

export type ResearchStep = { stage: 'split' | 'research' | 'report'; state: 'done' | 'current' | 'failed' | 'todo'; done: number; total: number }

// Match the whole name before its separator. A longer name can itself contain a colon.
export function researchAssignments(text: string, members: readonly Pick<DiscussionMember, 'id' | 'name'>[], chairId: string): Map<string, string> {
  const lines = text.split(/\r?\n/)
  const start = lines.findIndex((line) => /^\s*#*\s*\**\s*分工\s*[:：]?\s*\**\s*$/.test(line))
  const found = new Map<string, string>()
  const candidates = members.filter((member) => member.id !== chairId).sort((a, b) => b.name.length - a.name.length)
  for (const line of start < 0 ? [] : lines.slice(start + 1)) {
    if (/^\s*#/.test(line) && found.size > 0) break
    const entry = line.trimStart().replace(/^(?:-|\*(?!\*))\s*/, '').replace(/^\*\*/, '')
    for (const { id, name } of candidates) {
      if (entry.slice(0, name.length).toLowerCase() !== name.toLowerCase()) continue
      const match = /^(?:\*\*)?\s*[:：](.*)$/.exec(entry.slice(name.length))
      if (!match) continue
      const part = match[1]!.trim()
      if (part && !found.has(id)) found.set(id, part)
      break
    }
  }
  return found
}

type ResearchRoster = Pick<Discussion, 'members' | 'chairId'> & Partial<Pick<Discussion, 'formerMembers' | 'anonymous'>>

export function researchParts(discussion: ResearchRoster, text: string): Map<string, string> {
  const roster = { members: discussion.members, formerMembers: discussion.formerMembers ?? [], anonymous: discussion.anonymous ?? false }
  const members = roster.anonymous
    ? roster.members.map(({ id }) => ({ id, name: discussionSpeakerName(roster, id) }))
    : roster.members
  return researchAssignments(text, members, discussion.chairId)
}

// Research's three steps and how far each got, for the page's progress line.
export function researchSteps(discussion: ResearchRoster, posts: readonly (Pick<DiscussionPost, 'round' | 'memberId' | 'stage' | 'state'> & { text?: string })[]): ResearchStep[] {
  const researchers = discussion.members.filter((member) => member.id !== discussion.chairId).length
  return (['split', 'research', 'report'] as const).map((stage) => {
    const latest = new Map<string, (typeof posts)[number]>()
    const own = stage === 'report' ? 'final' : stage
    for (const post of posts) if (post.stage === own && post.memberId) latest.set(post.memberId, post)
    const answers = [...latest.values()]
    const total = stage === 'research' ? researchers : 1
    const done = answers.filter((post) => post.state === 'done' &&
      (stage !== 'split' || post.text === undefined || researchParts(discussion, post.text).size === researchers)).length
    const state = answers.length === 0 ? 'todo' : answers.some((post) => post.state === 'pending') ? 'current' : done < total ? 'failed' : 'done'
    return { stage, state, done, total }
  })
}

// A review's rounds: the author writes in the odd ones (the first draft, then each revision), the
// reviewers in the even ones; round r works on version ceil(r / 2).
export function reviewRound(round: number): { stage: 'draft' | 'review' | 'revise'; version: number } {
  const version = Math.ceil(round / 2)
  return { stage: round % 2 === 0 ? 'review' : round === 1 ? 'draft' : 'revise', version }
}

export type ReviewStep = { stage: 'draft' | 'review' | 'revise' | 'final'; version: number; state: 'done' | 'current' | 'failed' | 'todo'; passed: number; total: number; verdict: 'pass' | 'change' | null }

// The steps a review has taken and the one it is on, for the page's progress line: each draft and
// review by version, with how many reviewers passed it, then the final draft.
export function reviewSteps(discussion: Pick<Discussion, 'members' | 'chairId' | 'state'>, posts: readonly Pick<DiscussionPost, 'round' | 'memberId' | 'stage' | 'state' | 'verdict' | 'version'>[]): ReviewStep[] {
  const reviewers = discussion.members.filter((member) => member.id !== discussion.chairId).length
  const rounds = [...new Set(posts.filter((post) => post.stage === 'draft' || post.stage === 'review' || post.stage === 'revise').map((post) => post.round))].sort((a, b) => a - b)
  const steps: ReviewStep[] = rounds.map((round) => {
    const { stage, version } = reviewRound(round)
    // A member asked again in the same round counts by its latest post.
    const latest = new Map<string, (typeof posts)[number]>()
    for (const post of posts) if (post.round === round && post.stage === stage && post.memberId) latest.set(post.memberId, post)
    const answers = [...latest.values()]
    const pending = answers.some((post) => post.state === 'pending')
    const failed = answers.some((post) => post.state === 'failed')
    const done = answers.filter((post) => post.state === 'done')
    const total = stage === 'review' ? reviewers : 1
    const state = pending ? 'current' : failed || done.length < total ? 'failed' : 'done'
    const verdict = stage === 'review' && state === 'done' ? (done.every((post) => post.verdict === 'pass') ? 'pass' : 'change') : null
    return { stage, version, state, passed: done.filter((post) => post.verdict === 'pass').length, total, verdict }
  })
  const final = discussion.state === 'done' && posts.findLast((post) => post.stage === 'final')
  if (final) return [...steps, { stage: 'final', version: final.version ?? 1, state: 'done', passed: 0, total: 0, verdict: final.verdict }]
  return discussion.state === 'done' ? steps : [...steps, { stage: 'final', version: 0, state: 'todo', passed: 0, total: 0, verdict: null }]
}

// The topic now discussed: the last the user moved the group on to, else the one it began with.
export function currentTopic(discussion: Pick<Discussion, 'topic'>, posts: readonly Pick<DiscussionPost, 'topic' | 'text'>[]): string {
  return posts.findLast((post) => post.topic)?.text ?? discussion.topic
}

export type DiscussionProjectsBlocker = 'no-projects' | 'busy'

// Each member's agent works in the first project and is given the others as it starts, so only those
// others change, and only while every member is idle. One begun without projects works in a folder of
// Curia's own, and stays there.
export function checkEditDiscussionProjects(discussion: Pick<Discussion, 'projectPaths' | 'members'>): DiscussionProjectsBlocker | null {
  if (discussion.projectPaths.length === 0) return 'no-projects'
  return discussion.members.every((member) => member.status === 'idle') ? null : 'busy'
}

// Parsed one by one, so a discussion a newer core describes differently drops alone.
export const DiscussionList = z.array(z.unknown()).transform((discussions) =>
  discussions.flatMap((discussion) => {
    const parsed = Discussion.safeParse(discussion)
    return parsed.success ? [parsed.data] : []
  })
)
