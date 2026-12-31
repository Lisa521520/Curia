// Modified for Curia; see MODIFICATIONS.md.
import { SlidingSegments } from './SlidingSegments'
import './conversation-workspace.css'
import './discussion-copy.css'
import { CredentialText } from './CredentialText'
import { credentialParts, maskedCredentialTitle } from '../credential-display'
import { atBottom, ChatScrollFollow, opensHistoryDisclosure, restoreAfterFind, scrollKeyIntent } from '../chat-scroll-follow'
import { ModelBrandIcon } from './ModelBrandIcon'
import { discussionModelId } from '../discussion-model-identity'
import { taskFromReply, taskFromSummary } from '../discussion-task-handoff'
import { discussionDraftKey, discussionDrafts, editDiscussionDraft, useDiscussionDraft, type DiscussionMentionPick } from '../discussion-drafts'
import { useShortcutHint } from '../keyboard-shortcuts'
import { localized, t, tr } from '../i18n'
import { useChatTypeface } from '../chat-typeface'
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { checkDiscussionAction, checkDiscussionMention, checkDiscussionPost, checkNewDiscussionTopic, checkRemoveDiscussionMember, currentTopic, memberLetter, researchRound, researchSteps, reviewRound, reviewSteps, stepwise, type ReviewStep, type ChatImage, type Discussion, type DiscussionAction, type DiscussionMember, type DiscussionPermissionMode, type DiscussionPost } from '@antumi/protocol'
import { openDiscussionDraftWith, openOverview, selectDiscussion, useCore, useDiscussionAttachmentsSupported, useDiscussionFormatsSupported, useDiscussionMembersSupported, useDiscussionTopicsSupported } from '../core-store'
import { archiveDiscussion, confirmDiscussionAccess, controlDiscussion, discussionMentionParts, discussionPostsBody, discussionRecipients, loadDiscussionPosts, newDiscussionTopic, removeDiscussionMember, MEMBER_STATUS_LABEL, postToDiscussion, renameDiscussion, setDiscussionPermission, useDiscussionPostLoads, useDiscussionPosts } from '../discussions'
import { agentLabel, messageTime, reasonText } from '../labels'
import { setPreference, usePreferences } from '../preferences'
import { ChatMarkdown } from './ChatMarkdown'
import { sendsMessage } from './ChatComposer'
import { ChatAddMenu } from './ChatImages'
import { DiscussionAttachmentStrip, discussionAttachmentPayload, useDiscussionAttachments } from './DiscussionAttachments'
import { DiscussionDot } from './DiscussionActions'
import { DiscussionPermissionPicker } from './DiscussionPermissionPicker'
import { DiscussionRequests, openMember } from './AgentRequests'
import { ArrowRightIcon, CloseIcon, InspectorIcon, MoreIcon, SendIcon, PlayIcon, StopIcon } from './icons'
import { InspectorMotionPane, useInspectorPresence } from './InspectorMotionPane'
import { useInspectorConversationListRoom } from './ConversationListToggle'
import { DEFAULT_SIDE_PANEL_RATIO } from './side-panel-size'
import { ContextMenu, MenuItem } from './ContextMenu'
import { Spinner } from './Spinner'
import { TitleEditor } from './TitleEditor'
import { useDiscussionMentionMenu } from './DiscussionMentions'
import { AddMemberButton } from './DiscussionMemberForm'
import { ArchivedBar } from './ArchivedBar'
import { CopyButton } from './CopyButton'
import { ChatFind, useChatFindState } from './ChatFind'
import { askConfirm } from '../confirm-dialog'
import { useFreshEntries } from '../chat-motion'
import './message-motion.css'

const ACTIONS: Array<{ action: DiscussionAction; label: string; hint: string }> = localized(() => ([
  { action: 'pause', label: t('DiscussionView.pause'), hint: t('DiscussionView.pauseAfterThisRoundFinishes') },
  { action: 'resume', label: t('DiscussionView.continue'), hint: t('DiscussionView.resumeTheDiscussionFromWhereItStopped') },
  { action: 'nextRound', label: t('DiscussionView.anotherRound'), hint: t('DiscussionView.reviewEachOtherSViewsAgainThenSummarize') },
  { action: 'conclude', label: t('DiscussionView.summarizeNow'), hint: t('DiscussionView.askTheChairToSummarizeAfterThisRound') },
  { action: 'stop', label: t('DiscussionView.stop'), hint: t('DiscussionView.interruptCurrentSpeakersAndPause') }
]))

// A review's own words for the same actions: one more revision, and the latest draft as final.
const REVIEW_ACTIONS: Partial<Record<DiscussionAction, { label: string; hint: string }>> = localized(() => ({
  nextRound: { label: t('DiscussionView.reviseAgain'), hint: t('DiscussionView.reviseAgainHint') },
  conclude: { label: t('DiscussionView.finishWithWhatIsThere'), hint: t('DiscussionView.finishWithWhatIsThereHint') }
}))

// Research's: the report now, with the findings in.
const RESEARCH_ACTIONS: Partial<Record<DiscussionAction, { label: string; hint: string }>> = localized(() => ({
  conclude: { label: t('DiscussionView.reportNow'), hint: t('DiscussionView.reportNowHint') }
}))

const RESEARCH_STAGE: Record<'split' | 'research' | 'report', string> = localized(() => ({
  split: t('DiscussionView.researchSplit'),
  research: t('DiscussionView.researchResearch'),
  report: t('DiscussionView.researchReport')
}))

const STAGE_LABEL: Record<'draft' | 'review' | 'revise' | 'final', (version: number) => string> = localized(() => ({
  draft: (version: number) => t('DiscussionView.stageDraft', { version }),
  review: (version: number) => t('DiscussionView.stageReview', { version }),
  revise: (version: number) => t('DiscussionView.stageRevise', { version }),
  final: (version: number) => t('DiscussionView.stageFinal', { version })
}))

// What the composer's next send is: more on the topic now discussed, or a new one.
const SEND_MODES = localized(() => ([
  { topic: false, label: t('DiscussionView.continueDiscussion'), hint: t('DiscussionView.addThoughtsOrQuestionsToTheCurrentTopic') },
  { topic: true, label: t('DiscussionView.newTopic'), hint: t('DiscussionView.startANewTopicWithIndependentAnswersDiscussion') }
] as const))

const KIND_LABEL: Partial<Record<DiscussionPost['kind'], string>> = localized(() => ({ opening: t('DiscussionView.independentAnswer'), rebuttal: t('DiscussionView.response'), reply: t('DiscussionView.answerToYou'), summary: t('DiscussionView.summary') }))


// What a summary sums up: the topic it closes, and in how many of that topic's rounds.
type Topic = { text: string; rounds: number }

const LEAVE_BLOCKER: Record<'too-few' | 'chair' | 'busy' | 'format', string> = localized(() => ({
  format: t('DiscussionView.aReviewKeepsItsMembers'),
  'too-few': t('DiscussionView.atLeast2MembersMustRemain'),
  chair: t('DiscussionView.theChairMustStayToWriteTheSummary'),
  busy: t('DiscussionView.theyAreStillSpeakingWaitUntilTheyFinish')
}))

// Takes a member out once the user agrees; what it said stays.
async function leave(discussion: Discussion, member: DiscussionMember): Promise<void> {
  if (await askConfirm({ message: t('DiscussionView.removeFromTheDiscussionTheirPostsWillBe', { value1: member.name }), confirm: t('ConfirmDialog.removeMember') })) await removeDiscussionMember(discussion.id, member.id)
}

function MemberChip({ member, chair, seat, onMention, leaveBlocker, onLeave }: {
  member: DiscussionMember
  chair: boolean
  // What a review calls it, author or reviewer, where the chair label would be.
  seat: string | null
  // Null where nothing can be said to it: the group is archived.
  onMention: (() => void) | null
  // Why it cannot leave now; leaving is offered only where the core takes it.
  leaveBlocker: string | null
  onLeave: (() => void) | null
}) {
  const status = MEMBER_STATUS_LABEL[member.status]
  const [menu, setMenu] = useState<HTMLButtonElement | null>(null)
  const closeMenu = useCallback(() => setMenu(null), [])
  const menuRect = menu?.getBoundingClientRect()
  return (
    <li className="discussion-member" data-status={member.status}>
      <button
        type="button"
        className="discussion-member-open"
        data-tooltip={t('DiscussionView.clickToViewToolCallsAndApprovalRequests', { value1: member.role ? t('DiscussionView.position', { value1: member.role }) : '' })}
        onClick={() => void openMember(member)}
      >
        <span className="discussion-member-mark"><ModelBrandIcon agent={member.agent} model={member.model} /></span>
        <span className="discussion-member-name">{member.name}</span>
        {(seat || chair || member.status !== 'idle') && <span className="discussion-member-meta">
          {seat ? <span className="discussion-member-chair" data-seat={chair ? 'lead' : undefined}>{seat}</span> : chair && <span className="discussion-member-chair">{t('DiscussionView.chair')}</span>}
          {member.status !== 'idle' && <span className="discussion-member-status">
            {member.status === 'working' && <Spinner />}
            {status}
          </span>}
        </span>}
      </button>
      {(onMention || onLeave) && (
        <button type="button" className="icon-button discussion-member-menu"
          aria-label={t('DiscussionView.memberActions', { name: member.name })}
          aria-haspopup="menu" aria-expanded={Boolean(menu)}
          data-tooltip={t('DiscussionView.memberActions', { name: member.name })}
          onClick={(event) => setMenu(menu ? null : event.currentTarget)}
        ><MoreIcon /></button>
      )}
      {menu && menuRect && (
        <ContextMenu at={{ x: menuRect.right, y: menuRect.bottom + 4 }} trigger={menu} align="end"
          label={t('DiscussionView.memberActions', { name: member.name })} onClose={closeMenu}>
          {onMention && <MenuItem label={t('DiscussionView.mentionMember')} icon={<span>@</span>} onSelect={() => { closeMenu(); onMention() }} />}
          {onLeave && <MenuItem label={t('DiscussionView.removeMemberShort')} icon={<CloseIcon />} danger disabled={leaveBlocker !== null}
            hint={leaveBlocker} onSelect={() => { closeMenu(); if (!leaveBlocker) onLeave() }} />}
        </ContextMenu>
      )}
    </li>
  )
}

// A member's face: its agent's mark, and its letter (A, B…) to tell two on the same agent apart.
function MemberFace({ member, letter }: { member: DiscussionMember | undefined; letter: string | null }) {
  return (
    <span className="discussion-face" aria-hidden="true">
      {member && <ModelBrandIcon agent={member.agent} model={member.model} />}
      {letter && <span className="discussion-face-letter">{letter}</span>}
    </span>
  )
}

// chair: what to call the chair here, author in a review; null for anyone else.
function PostHead({ post, member, chair, left, phaseCovered = false }: { post: DiscussionPost; member: DiscussionMember | undefined; chair: string | null; left: boolean; phaseCovered?: boolean }) {
  return (
    <div className="discussion-msg-head">
      <span className="discussion-msg-name">{member ? member.name : t('DiscussionView.removedMember')}</span>
      {left && <span className="discussion-tag">{t('DiscussionView.left')}</span>}
      {chair && <span className="discussion-tag" data-chair="">{chair}</span>}
      {post.kind === 'reply' ? <span className="discussion-tag">{KIND_LABEL.reply}</span>
        : phaseCovered ? null
        : post.stage === 'split' || post.stage === 'research' ? <span className="discussion-tag">{RESEARCH_STAGE[post.stage]}</span>
        : post.stage && post.stage !== 'final' ? <span className="discussion-tag">{STAGE_LABEL[post.stage](post.version ?? 1)}</span>
        : KIND_LABEL[post.kind] && post.kind !== 'summary' && <span className="discussion-tag">{KIND_LABEL[post.kind]}</span>}
      {member?.model && <span>{discussionModelId(member.agent, member.model)}</span>}
      <span className="discussion-msg-time">{messageTime(post.createdAt)}</span>
    </div>
  )
}

// The user's words with the members it names standing out, as a chat app marks an @.
function MentionedText({ text, names }: { text: string; names: readonly string[] }) {
  return <>{discussionMentionParts(text, names).map((part, index) => part.name ? <span key={index} className="discussion-at">{part.text}</span> : part.text)}</>
}

function UserPost({ text, names = [], markdown = false, fresh, images, files }: { text: string; names?: readonly string[]; markdown?: boolean; fresh?: boolean; images?: readonly ChatImage[]; files?: readonly string[] }) {
  return (
    <div className="discussion-msg discussion-user-message" data-mine="" data-fresh={fresh || undefined}>
      <div className="discussion-msg-body">
        {/* Exactly the single-chat user surface: no separate pink bubble, tail or orange "我" face. */}
        <div className="chat-user"><DiscussionAttachmentStrip images={images} files={files} />{markdown && !credentialParts(text).some((part) => part.kind === 'credential') ? <ChatMarkdown text={text} /> : <CredentialText text={text} plain={(part) => <MentionedText text={part} names={names} />} />}</div>
        <PostActions text={text} />
      </div>
    </div>
  )
}

// A post that failed: the reason as the app words it, and what the agent said, where core kept it.
function FailedPost({ error }: { error: string | null }) {
  const [reason = '', ...said] = (error ?? '').split('\n')
  const detail = said.join('\n').trim()
  return (
    <div className="discussion-post-failed">
      <p>{tr('DiscussionView.couldNotPostThisTime', { value1: reasonText(reason, reason || t('DiscussionView.unknownReason')) })}</p>
      {detail && <p className="discussion-post-failed-detail">{detail}</p>}
    </div>
  )
}

function PendingPost({ member }: { member: DiscussionMember | undefined }) {
  if (member?.status === 'queued') {
    return <span className="discussion-typing" role="status">{MEMBER_STATUS_LABEL.queued}</span>
  }
  if (member?.status === 'awaiting') {
    return <span className="discussion-typing">{t('DiscussionView.awaitingBelow')}</span>
  }
  return <span className="discussion-typing" role="status">{tr('DiscussionView.thinking', { value1: <i />, value2: <i />, value3: <i /> })}</span>
}

// Turns one reply into a task. The handoff drops a second press for the same reply, so the button
// only reflects this press until the request answers.
function CreateTaskFromReply({ discussion, member, question, reply }: { discussion: Discussion; member: DiscussionMember | undefined; question: DiscussionPost | undefined; reply: DiscussionPost }) {
  const [creating, setCreating] = useState(false)
  // State lags a render behind; the ref stops a double press from clearing the in-flight state early.
  const submitting = useRef(false)
  const create = async () => {
    if (submitting.current) return
    submitting.current = true
    setCreating(true)
    try {
      await taskFromReply(discussion, member, question, reply)
    } finally {
      submitting.current = false
      setCreating(false)
    }
  }
  return (
    <button type="button" className="link-button" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
      disabled={creating} aria-busy={creating || undefined}
      onClick={() => void create()} aria-label={t('DiscussionView.createTaskFromAnswerHint')} title={t('DiscussionView.createTaskFromAnswerHint')}>
      {creating && <Spinner />}
      {t('DiscussionView.createTaskFromAnswer')}
    </button>
  )
}

// One post, as a chat app lays a group out: a member's on the left, its face beside a bubble under
// its name; the user's on the right; Curia's own notes in the middle; the summary as a card.
function Post({ post, discussion, topic, question, fresh, phaseCovered = false }: { post: DiscussionPost; discussion: Discussion; topic: Topic; question?: DiscussionPost; fresh?: boolean; phaseCovered?: boolean }) {
  if (post.kind === 'notice') return <p className="discussion-system" data-fresh={fresh || undefined}>{post.text}</p>
  if (post.kind === 'user') {
    return <UserPost text={post.text} names={discussion.members.map((member) => member.name)} fresh={fresh} images={post.images} files={post.files} />
  }
  // A member that has left still answers for what it said, under its name and letter.
  const current = discussion.members.find((each) => each.id === post.memberId)
  const member = current ?? discussion.formerMembers.find((each) => each.id === post.memberId)
  const summary = post.kind === 'summary' && post.state === 'done'
  if (summary && post.stage === 'final' && discussion.format === 'review') return <FinalDraft post={post} discussion={discussion} member={member} topic={topic} fresh={fresh} />
  return (
    <article className="discussion-msg" data-kind={post.kind} data-state={post.state} data-fresh={fresh || undefined}>
      <MemberFace member={member} letter={post.memberId ? memberLetter(discussion, post.memberId) : null} />
      <div className="discussion-msg-body">
        <PostHead post={post} member={member} chair={member !== undefined && member.id === discussion.chairId ? (discussion.format === 'review' ? t('DiscussionView.author') : t('DiscussionView.chair')) : null} left={member !== undefined && current === undefined} phaseCovered={phaseCovered} />
        {summary ? (
          <div className="discussion-bubble discussion-summary">
            <div className="discussion-summary-head">{discussion.format === 'research' ? t('DiscussionView.researchReportTitle') : t('DiscussionView.discussionSummary')}</div>
            <div className="discussion-summary-body"><ChatMarkdown text={post.text} /></div>
            <div className="discussion-summary-foot">
              {discussion.format === 'research' && <button type="button" className="link-button" onClick={() => openDiscussionDraftWith(discussion, t('DiscussionView.discussThisReportTopic', { text: post.text }), 'roundtable')} aria-label={t('DiscussionView.discussThisReportHint')} title={t('DiscussionView.discussThisReportHint')}>{t('DiscussionView.discussThisReport')}</button>}
              <span className="discussion-summary-actions">
                <DraftFromThis discussion={discussion} text={post.text} />
                <button type="button" className="link-button" onClick={() => void taskFromSummary(discussion, topic.text, post)} aria-label={t('DiscussionView.createTaskFromConclusionsHint')} title={t('DiscussionView.createTaskFromConclusionsHint')}>{t('DiscussionView.createTaskFromConclusions')}</button>
              </span>
            </div>
          </div>
        ) : (
          <div className="discussion-bubble" data-failed={post.state === 'failed' || undefined}>
            {post.state === 'pending' ? <PendingPost member={member} /> : (
              <>
                {post.text && <ChatMarkdown text={post.text} />}
                {post.state === 'failed' && <FailedPost error={post.error} />}
                {post.stage === 'review' && post.verdict && <ReviewVerdict verdict={post.verdict} />}
              </>
            )}
            {post.kind === 'reply' && post.state === 'done' && post.text.trim() && (
              <div className="discussion-reply-foot">
                <CreateTaskFromReply discussion={discussion} member={member} question={question} reply={post} />
              </div>
            )}
          </div>
        )}
        {post.state !== 'pending' && <PostActions text={post.text} />}
      </div>
    </article>
  )
}

// From a conclusion or a report to a document: the same members draft it in a review, where core
// runs one.
function DraftFromThis({ discussion, text }: { discussion: Discussion; text: string }) {
  if (!useDiscussionFormatsSupported()) return null
  return <button type="button" className="link-button" onClick={() => openDiscussionDraftWith(discussion, t('DiscussionView.draftFromThisTopic', { text }), 'review')} aria-label={t('DiscussionView.draftFromThisHint')} title={t('DiscussionView.draftFromThisHint')}>{t('DiscussionView.draftFromThis')}</button>
}

function ReviewVerdict({ verdict, label }: { verdict: 'pass' | 'change'; label?: string }) {
  return <span className="discussion-verdict" data-verdict={verdict}>{label ?? (verdict === 'pass' ? t('DiscussionView.verdictPass') : t('DiscussionView.verdictChange'))}</span>
}

// A review's end: the author's latest draft, whether every reviewer passed it, and what to do with it.
function FinalDraft({ post, discussion, member, topic, fresh }: { post: DiscussionPost; discussion: Discussion; member: DiscussionMember | undefined; topic: Topic; fresh?: boolean }) {
  const version = post.version ?? 1
  const reviewers = discussion.members.filter((each) => each.id !== discussion.chairId).length
  return (
    <article className="discussion-msg" data-kind="summary" data-state={post.state} data-fresh={fresh || undefined}>
      <MemberFace member={member} letter={post.memberId ? memberLetter(discussion, post.memberId) : null} />
      <div className="discussion-msg-body">
        <PostHead post={post} member={member} chair={t('DiscussionView.author')} left={false} />
        <div className="discussion-bubble discussion-summary">
          <div className="discussion-summary-head">{STAGE_LABEL.final(version)}</div>
          <div className="discussion-final-status">
            <ReviewVerdict verdict={post.verdict ?? 'change'} label={post.verdict === 'pass' ? t('DiscussionView.allReviewersPassed', { count: reviewers }) : t('DiscussionView.notPassed')} />
            <details className="discussion-final-details">
              <summary>{t('AgentProfiles.details')}</summary>
              <span>{t('DiscussionView.revisedTimes', { count: version - 1 })}</span>
            </details>
          </div>
          <div className="discussion-summary-body"><ChatMarkdown text={post.text} /></div>
          <div className="discussion-summary-foot">
            <button type="button" className="link-button" onClick={() => openDiscussionDraftWith(discussion, t('DiscussionView.discussThisDraftTopic', { text: post.text }), 'roundtable')} aria-label={t('DiscussionView.discussThisDraftHint')} title={t('DiscussionView.discussThisDraftHint')}>{t('DiscussionView.discussThisDraft')}</button>
            <button type="button" className="link-button" onClick={() => void taskFromSummary(discussion, topic.text, post)} aria-label={t('DiscussionView.createTaskFromDraftHint')} title={t('DiscussionView.createTaskFromDraftHint')}>{t('DiscussionView.createTaskFromDraft')}</button>
          </div>
        </div>
        <PostActions text={post.text} />
      </div>
    </article>
  )
}

// A connector belongs to the list item, outside its status pill. The pair wraps as one.
function ProgressStep({ state, first, children }: { state: ReviewStep['state']; first: boolean; children: ReactNode }) {
  return <li className="discussion-step-item" aria-current={state === 'current' ? 'step' : undefined}>
    {!first && <span className="discussion-step-arrow" aria-hidden="true"><ArrowRightIcon /></span>}
    <span className="discussion-step" data-state={state}>
      {state === 'current' && <Spinner />}
      {children}
    </span>
  </li>
}

// A review's steps, from the first draft to the final one, with where it stands now.
function ReviewProgress({ discussion, posts }: { discussion: Discussion; posts: readonly DiscussionPost[] }) {
  const steps = reviewSteps(discussion, posts)
  const label = (step: ReviewStep) => step.stage === 'final' ? (step.version > 0 ? STAGE_LABEL.final(step.version) : t('DiscussionView.stageFinalTodo')) : STAGE_LABEL[step.stage](step.version)
  return (
    <ol className="discussion-steps" aria-label={t('DiscussionView.reviewProgress')}>
      {steps.map((step, index) => (
        <ProgressStep key={`${step.stage}:${step.version}:${index}`} state={step.state} first={index === 0}>
          {label(step)}
          {step.stage === 'review' && step.state !== 'todo' && <span className="discussion-step-note">{step.state === 'done' ? (step.verdict === 'pass' ? t('DiscussionView.passedCount', { passed: step.passed, total: step.total }) : t('DiscussionView.changeCount', { count: step.total - step.passed, total: step.total })) : t('DiscussionView.passedSoFar', { passed: step.passed, total: step.total })}</span>}
          {step.stage === 'final' && step.verdict === 'change' && <span className="discussion-step-note">{t('DiscussionView.notPassed')}</span>}
        </ProgressStep>
      ))}
    </ol>
  )
}

// Research's three steps with how far each got.
function ResearchProgress({ discussion, posts }: { discussion: Discussion; posts: readonly DiscussionPost[] }) {
  return (
    <ol className="discussion-steps" aria-label={t('DiscussionView.researchProgress')}>
      {researchSteps(discussion, posts).map((step, index) => (
        <ProgressStep key={step.stage} state={step.state} first={index === 0}>
          {RESEARCH_STAGE[step.stage]}
          {step.stage === 'research' && step.state !== 'todo' && <span className="discussion-step-note">{step.done}/{step.total}</span>}
        </ProgressStep>
      ))}
    </ol>
  )
}

// Research's posts by step: the split, the findings side by side as they were written each on
// their own, then the report.
function ResearchRounds({ discussion, posts, fresh }: { discussion: Discussion; posts: readonly DiscussionPost[]; fresh: ReadonlySet<string> }) {
  const sideBySide = usePreferences((p) => p.discussionSideBySide)
  const rounds = new Map<number, DiscussionPost[]>()
  for (const post of posts) rounds.set(post.round, [...(rounds.get(post.round) ?? []), post])
  const topic = { text: discussion.topic, rounds: 0 }
  return (
    <>
      {[...rounds].map(([round, list]) => {
        const stage = researchRound(Math.max(round, 1))
        const findings = stage === 'research' ? list.filter((post) => post.stage === 'research') : []
        const rest = list.filter((post) => !findings.includes(post))
        return (
          <section key={round} className="discussion-round" aria-label={RESEARCH_STAGE[stage]}>
            <div className="discussion-system">{RESEARCH_STAGE[stage]}{findings.length > 1 && (
              <button type="button" className="link-button" aria-pressed={sideBySide} onClick={() => setPreference('discussionSideBySide', !sideBySide)}>
                {sideBySide ? t('DiscussionView.viewSequentially') : t('DiscussionView.compareSideBySide')}
              </button>
            )}</div>
            {findings.length > 0 && (
              <div className="discussion-openings" data-side-by-side={(sideBySide && findings.length > 1) || undefined}>
                {findings.map((post) => <Post key={post.id} post={post} discussion={discussion} topic={topic} fresh={fresh.has(post.id)} phaseCovered />)}
              </div>
            )}
            {rest.map((post) => <Post key={post.id} post={post} discussion={discussion} topic={topic} fresh={fresh.has(post.id)} phaseCovered={post.stage === stage} question={post.kind === 'reply' ? askedOf(posts, post) : undefined} />)}
          </section>
        )
      })}
    </>
  )
}

// A review's posts by round, each opened by what the round is; reviews of one draft side by side,
// as they were written each on their own.
function ReviewRounds({ discussion, posts, fresh }: { discussion: Discussion; posts: readonly DiscussionPost[]; fresh: ReadonlySet<string> }) {
  const sideBySide = usePreferences((p) => p.discussionSideBySide)
  const rounds = new Map<number, DiscussionPost[]>()
  for (const post of posts) rounds.set(post.round, [...(rounds.get(post.round) ?? []), post])
  const topic = { text: discussion.topic, rounds: 0 }
  return (
    <>
      {[...rounds].map(([round, list]) => {
        const { stage, version } = reviewRound(Math.max(round, 1))
        const reviews = stage === 'review' ? list.filter((post) => post.stage === 'review') : []
        const rest = list.filter((post) => !reviews.includes(post))
        return (
          <section key={round} className="discussion-round" aria-label={STAGE_LABEL[stage](version)}>
            {round > 0 && (
              <div className="discussion-system">{STAGE_LABEL[stage](version)}{reviews.length > 1 && (
                <button type="button" className="link-button" aria-pressed={sideBySide} onClick={() => setPreference('discussionSideBySide', !sideBySide)}>
                  {sideBySide ? t('DiscussionView.viewSequentially') : t('DiscussionView.compareSideBySide')}
                </button>
              )}</div>
            )}
            {reviews.length > 0 && (
              <div className="discussion-openings" data-side-by-side={(sideBySide && reviews.length > 1) || undefined}>
                {reviews.map((post) => <Post key={post.id} post={post} discussion={discussion} topic={topic} fresh={fresh.has(post.id)} phaseCovered={(post.version ?? 1) === version} />)}
              </div>
            )}
            {rest.map((post) => (
              <Fragment key={post.id}>
                {post.stage === 'final' && (post.state !== 'done' || post.kind !== 'summary') && <p className="discussion-system">{STAGE_LABEL.final(post.version ?? 1)}</p>}
                <Post post={post} discussion={discussion} topic={topic} fresh={fresh.has(post.id)} phaseCovered={round > 0 && post.stage === stage && (post.version ?? 1) === version} question={post.kind === 'reply' ? askedOf(posts, post) : undefined} />
              </Fragment>
            ))}
          </section>
        )
      })}
    </>
  )
}

// Under a post, on hover as under a chat reply: copying what was said, as Markdown for a member's.
function PostActions({ text }: { text: string }) {
  if (!text.trim()) return null
  return <div className="discussion-msg-actions"><CopyButton text={text} label={t('DiscussionView.copyPost')} /></div>
}

// What a member's reply answers: the user's latest post before it that named the member.
function askedOf(posts: readonly DiscussionPost[], reply: DiscussionPost): DiscussionPost | undefined {
  return posts.findLast((post) => post.kind === 'user' && post.sequence < reply.sequence && reply.memberId !== null && post.mentions.includes(reply.memberId))
}

// Posts by round, each opened by a note in the middle. The first round's independent answers go one
// after another, or side by side to compare them. A new
// topic the user moved the group on to opens its first round, and its rounds count from there.
function Rounds({ discussion, posts, fresh }: { discussion: Discussion; posts: readonly DiscussionPost[]; fresh: ReadonlySet<string> }) {
  const sideBySide = usePreferences((p) => p.discussionSideBySide)
  const rounds = new Map<number, DiscussionPost[]>()
  for (const post of posts) rounds.set(post.round, [...(rounds.get(post.round) ?? []), post])
  const moves = posts.filter((post) => post.topic)
  return (
    <>
      {[...rounds].map(([round, list]) => {
        const moved = list.find((post) => post.topic)
        const since = moves.findLast((post) => post.round <= round)
        const shown = round - (since ? since.round - 1 : 0)
        const topic = { text: currentTopic(discussion, since ? [since] : []), rounds: shown }
        const openings = list.filter((post) => post.kind === 'opening')
        const rest = list.filter((post) => post.kind !== 'opening' && !post.topic)
        const what = openings.length > 0 ? t('DiscussionView.independentAnswersHiddenFromEachOther') : list.some((post) => post.kind === 'rebuttal') ? t('DiscussionView.mutualResponses') : null
        return (
          <section key={round} className="discussion-round" aria-label={round === 0 ? t('DiscussionView.opening') : t('DiscussionView.round', { shown: shown })}>
            {moved && <>
              <p className="discussion-system">{t('DiscussionView.newTopic')}</p>
              <UserPost text={moved.text} markdown fresh={fresh.has(moved.id)} images={moved.images} files={moved.files} />
            </>}
            {round > 0 && (
              <div className="discussion-system">{tr('DiscussionView.round_897', { shown: shown, value2: what && ` · ${what}`, value3: openings.length > 1 && (
                  <button type="button" className="link-button" aria-pressed={sideBySide} onClick={() => setPreference('discussionSideBySide', !sideBySide)}>
                    {sideBySide ? t('DiscussionView.viewSequentially') : t('DiscussionView.compareSideBySide')}
                  </button>
                ) })}</div>
            )}
            {openings.length > 0 && (
              <div className="discussion-openings" data-side-by-side={(sideBySide && openings.length > 1) || undefined}>
                {openings.map((post) => <Post key={post.id} post={post} discussion={discussion} topic={topic} fresh={fresh.has(post.id)} phaseCovered={round > 0} />)}
              </div>
            )}
            {rest.map((post) => (
              <Fragment key={post.id}>
                <Post post={post} discussion={discussion} topic={topic} fresh={fresh.has(post.id)} phaseCovered={round > 0 && !openings.length && post.kind === 'rebuttal'} question={post.kind === 'reply' ? askedOf(posts, post) : undefined} />
              </Fragment>
            ))}
          </section>
        )
      })}
    </>
  )
}

export function DiscussionView({ id }: { id: string }) {
  const sendLabel = useShortcutHint('send-message', t('ChatComposer.send'))
  const discussion = useCore((s) => s.discussions[id])
  const permissionSupported = useCore((s) => s.rpc?.features.includes('discussion-permission') ?? false)
  const [switchingPermission, setSwitchingPermission] = useState(false)
  const switching = useRef(false)
  const posts = useDiscussionPosts((all) => all[id])
  const postLoad = useDiscussionPostLoads((all) => all[id])
  // The pending post is just a typing indicator; only the answer itself is new content.
  const fresh = useFreshEntries(id, (posts ?? []).filter((post) => post.state !== 'pending').map((post) => post.id), posts !== undefined)
  const width = usePreferences((s) => s.chatWidth)
  const typeface = useChatTypeface()
  const [renaming, setRenaming] = useState(false)
  // Finishing the header title editor removes the focused input; put focus back on the title
  // button that replaces it instead of letting it fall to the page body.
  const finishRename = () => {
    setRenaming(false)
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (window.document.activeElement !== window.document.body) return
      window.document.querySelector<HTMLElement>(`.conversation-header [data-discussion-id="${CSS.escape(id)}"]`)?.focus()
    }))
  }
  const draftKey = discussionDraftKey(id)
  const { data: { text, asTopic, mentionPicks }, busy } = useDiscussionDraft(draftKey)
  const setText = (next: string, caret: number, pick?: DiscussionMentionPick) => discussionDrafts.update(draftKey, (data) => editDiscussionDraft(data, next, caret, pick))
  const setBusy = (value: boolean) => discussionDrafts.runtime(draftKey, () => ({ busy: value }))
  // The next send moves the group on to a new topic rather than adding to this one.
  const setAsTopic = (value: boolean) => discussionDrafts.update(draftKey, (data) => ({ ...data, asTopic: value }))
  const input = useRef<HTMLTextAreaElement>(null)
  const mentionMenu = useDiscussionMentionMenu({ text, setText, members: asTopic ? [] : discussion?.members ?? [], input })
  const topicsSupported = useDiscussionTopicsSupported()
  // An archived group is read-only until it is taken out again.
  const archived = (discussion?.archivedAt ?? null) !== null
  const attachmentsSupported = useDiscussionAttachmentsSupported()
  const attachments = useDiscussionAttachments({ draftKey, enabled: attachmentsSupported, locked: busy || archived })
  const hasAttachments = attachments.images.length > 0 || attachments.files.length > 0
  const uploading = attachments.uploading + attachments.putting
  // Archived before it loaded is not archived just now.
  const membersEditable = useDiscussionMembersSupported() && !archived && !stepwise(discussion?.format)
  const [membersOpen, setMembersOpen] = useState(true)
  const membersPresent = useInspectorPresence(membersOpen)
  const [membersRatio, setMembersRatio] = useState(DEFAULT_SIDE_PANEL_RATIO)
  const split = useRef<HTMLDivElement>(null)
  useInspectorConversationListRoom(membersOpen, split)
  const list = useRef<HTMLDivElement>(null)
  const view = useRef<HTMLDivElement>(null)
  const follow = useRef(new ChatScrollFollow())
  const find = useChatFindState(id)
  // Whether the list was following before find opened, kept until find closes. find pauses the
  // list while it is open; only the state from before the first open decides how to come back.
  const findBefore = useRef<boolean | null>(null)
  const findOpened = useCallback(() => {
    if (findBefore.current !== null) return
    findBefore.current = follow.current.following
    follow.current.pause()
  }, [])
  const findClosed = useCallback(() => {
    const wasFollowing = findBefore.current
    findBefore.current = null
    if (wasFollowing === null) return
    const restore = restoreAfterFind(wasFollowing, list.current !== null && atBottom(list.current))
    // A reader who searched their way to an older post keeps their place instead of being pulled
    // to the end. Releasing the hold without following lets a later scroll to the end resume.
    if (restore === 'resume') follow.current.resume()
    else if (restore === 'release') follow.current.scrollIntent()
  }, [])

  // A failed read waits for the retry button or a push instead of asking again on every render.
  useEffect(() => { if (posts === undefined && postLoad === undefined) void loadDiscussionPosts(id) }, [id, posts, postLoad])
  // Follows new posts while the user is at the bottom; leaves them be once they scroll up.
  useLayoutEffect(() => {
    const element = list.current
    if (!element) return
    if (!find.open && follow.current.following) element.scrollTop = element.scrollHeight
    follow.current.rememberLayout(element)
  }, [posts, find.open])

  if (!discussion) return null
  const postsBody = discussionPostsBody(posts, postLoad)
  const { ids: mentions, ambiguous } = discussionRecipients(asTopic ? '' : text, discussion.members, mentionPicks)
  const busyNamed = discussion.members.filter((member) => mentions.includes(member.id) && member.status !== 'idle')
  const topicBlocked = checkNewDiscussionTopic(discussion) !== null
  const review = discussion.format === 'review'
  const research = discussion.format === 'research'
  const steps = stepwise(discussion.format)
  // In a review names wait until nothing is out, so no reviewer sees another's review.
  const mentionBlocked = mentions.length > 0 && checkDiscussionMention(discussion) !== null
  const postBlocker = asTopic || mentions.length ? null : checkDiscussionPost(discussion)
  const canSend = !switchingPermission && !busy && !uploading && !attachments.invalid && !archived && (text.trim() !== '' || (attachmentsSupported && hasAttachments)) && (attachmentsSupported || !hasAttachments) && busyNamed.length === 0 && !ambiguous && !mentionBlocked && !postBlocker && !(asTopic && topicBlocked)
  const chairId = discussion.chairId
  const canChangePermission = (group: Discussion) => group.archivedAt == null && (group.state === 'done' || group.state === 'paused')
    && group.members.every((member) => member.status === 'idle') && group.formerMembers.every((member) => member.status === 'idle')
    && !useDiscussionPosts.getState()[group.id]?.some((post) => post.state === 'pending')
  const changePermission = async (mode: DiscussionPermissionMode) => {
    if (!canChangePermission(discussion) || busy || switching.current) return
    switching.current = true
    setSwitchingPermission(true)
    try {
      const rpc = useCore.getState().rpc
      if (mode === 'bypass' && !await confirmDiscussionAccess()) return
      const current = useCore.getState().discussions[id]
      if (current && rpc === useCore.getState().rpc && rpc?.features.includes('discussion-permission') && canChangePermission(current) && !discussionDrafts.get(draftKey).busy) {
        await setDiscussionPermission(id, mode, mode === 'bypass')
      }
    } finally {
      switching.current = false
      setSwitchingPermission(false)
    }
  }

  const act = async (action: DiscussionAction) => {
    setBusy(true)
    await controlDiscussion(id, action)
    setBusy(false)
  }
  // Pending sends and uploads belong to this discussion even if another page is opened.
  const send = async () => {
    if (!canSend || discussionDrafts.get(draftKey).busy) return
    const said = text.trim()
    const epoch = discussionDrafts.epoch(draftKey)
    setBusy(true)
    follow.current.resume()
    try {
      const payload = discussionAttachmentPayload(attachments.images, attachments.files, attachmentsSupported)
      const sent = asTopic ? await newDiscussionTopic(id, said, payload) : await postToDiscussion(id, said, mentions, payload)
      if (sent && discussionDrafts.epoch(draftKey) === epoch) discussionDrafts.update(draftKey, (current) => ({
        ...current, ...(current.text === text && current.mentionPicks === mentionPicks ? { text: '', mentionPicks: undefined } : {}), asTopic: false, images: [], files: []
      }))
    } finally { if (discussionDrafts.epoch(draftKey) === epoch) setBusy(false) }
  }
  const mention = (member: DiscussionMember) => {
    const tag = `@${member.name} `
    discussionDrafts.update(draftKey, (data) => {
      const draft = { ...data, asTopic: false }
      const { ids, ambiguous } = discussionRecipients(data.text, discussion.members, data.mentionPicks)
      if (ids.includes(member.id)) return draft
      if (ambiguous && ambiguous.name.toLowerCase() === member.name.toLowerCase()) {
        return editDiscussionDraft(draft, data.text, ambiguous.end, { start: ambiguous.start, end: ambiguous.end, memberId: member.id })
      }
      return editDiscussionDraft(draft, tag + data.text, tag.length, { start: 0, end: tag.length - 1, memberId: member.id })
    })
    input.current?.focus()
  }

  const transcript = (
    <section className="detail terminal-view discussion-view" aria-label={t('DiscussionView.groupChat', { value1: maskedCredentialTitle(discussion.title) })}>
      <header className="detail-header conversation-header">
        <div className="header-meta">
          <div className="conversation-heading">
            <span className="chat-header-status"><DiscussionDot discussion={discussion} /></span>
            {renaming
              ? <TitleEditor title={discussion.title} label={t('DiscussionView.groupChatTitle')} onSave={(title) => void renameDiscussion(id, title)} onDone={finishRename} />
              : <button type="button" className="terminal-view-title conversation-title" data-discussion-id={id} title={t('ConversationView.clickToRename', { value1: maskedCredentialTitle(discussion.title) })} onClick={() => setRenaming(true)}>{maskedCredentialTitle(discussion.title)}</button>}
          </div>
        </div>
        <div className="toolbar">
          {ACTIONS.filter(({ action }) => !archived && !(action === 'nextRound' && discussion.state === 'done') && checkDiscussionAction(discussion, action) === null).map((each) => ({ ...each, ...(review ? REVIEW_ACTIONS[each.action] : research ? RESEARCH_ACTIONS[each.action] : {}) })).map(({ action, label, hint }) => (
            <button key={action} type="button" className="button discussion-action" data-tooltip={hint} disabled={busy} onClick={() => void act(action)}>
              {action === 'resume' && <PlayIcon />}
              {action === 'stop' && <StopIcon />}
              {label}
            </button>
          ))}
          <button type="button" className="tool-button" aria-label={t('DiscussionDraft.members')} aria-pressed={membersOpen}
            data-tooltip={t('DiscussionDraft.members')} onClick={() => setMembersOpen((open) => !open)}><InspectorIcon /></button>
          <span className="toolbar-separator" aria-hidden="true" />
          <button type="button" className="tool-button" aria-label={t('Common.close')} data-tooltip={t('Common.close')} onClick={openOverview}><CloseIcon /></button>
        </div>
      </header>
      <div className="terminal-body">
        <div ref={view} className="chat-view discussion-body" data-width={width} {...typeface}>
          <ChatFind key={id} state={find} scope={view} container={list} onOpen={findOpened} onClose={findClosed} />
          {review && posts && <ReviewProgress discussion={discussion} posts={posts} />}
          {research && posts && <ResearchProgress discussion={discussion} posts={posts} />}
          <div
            ref={list}
            className="chat-list discussion-list"
            onKeyDownCapture={(event) => {
              const intent = scrollKeyIntent(event.key)
              if (intent && !(event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]'))) follow.current.scrollIntent(intent === 'up')
            }}
            onPointerDownCapture={(event) => { if (event.target === event.currentTarget) follow.current.scrollIntent() }}
            onTouchStartCapture={() => follow.current.scrollIntent()}
            onWheelCapture={(event) => follow.current.scrollIntent(event.deltaY < 0)}
            onClickCapture={(event) => { if (opensHistoryDisclosure(event.target)) follow.current.pause() }}
            onScroll={(event) => follow.current.observe(event.currentTarget, find.open)}
          >
            <UserPost text={discussion.topic} markdown images={discussion.images} files={discussion.files} />
            {postsBody === 'posts' && posts ? (
              review ? <ReviewRounds discussion={discussion} posts={posts} fresh={fresh} /> : research ? <ResearchRounds discussion={discussion} posts={posts} fresh={fresh} /> : <Rounds discussion={discussion} posts={posts} fresh={fresh} />
            ) : postsBody === 'failed' ? (
              <div className="chat-notice chat-initial-error" data-level="error" role="alert">
                <span>{t('ConversationChat.chatHistoryLoadFailed')}</span>
                <button type="button" className="button ghost" onClick={() => void loadDiscussionPosts(id)}>{t('Common.retry')}</button>
              </div>
            ) : (
              <p className="muted">{tr('DiscussionView.loadingPosts', { value1: <Spinner /> })}</p>
            )}
          </div>
          <div className="chat-dock">
            {!archived && <DiscussionRequests discussion={discussion} />}
            {archived && <ArchivedBar what={t('DiscussionView.groupChat_910')} onRestore={() => archiveDiscussion(id, false)} />}
            <div className="chat-input-card" data-working={busy || undefined} hidden={archived} onDragOver={attachments.onDragOver} onDropCapture={attachments.onDropCapture} onPasteCapture={attachments.onPasteCapture}>
              <DiscussionAttachmentStrip images={attachments.images} files={attachments.files} uploading={attachments.uploading} putting={attachments.putting}
                removeImage={busy ? undefined : attachments.removeImage} removeFile={busy ? undefined : attachments.removeFile} />
              {mentionMenu.menu}
              <textarea
                ref={input}
                className="chat-input"
                rows={2}
                value={text}
                aria-label={t('DiscussionView.posts')}
                placeholder={postBlocker === 'discussion-summing-up' ? reasonText(postBlocker, sendLabel) : review
                  ? discussion.state === 'done' || discussion.state === 'paused' ? t('DiscussionView.reviewComposerStopped') : t('DiscussionView.reviewComposerRunning')
                  : research
                  ? discussion.state === 'done' || discussion.state === 'paused' ? t('DiscussionView.researchComposerStopped') : t('DiscussionView.researchComposerRunning')
                  : asTopic
                  ? t('DiscussionView.writeANewTopicIndependentAnswersUpTo', { value1: discussion.maxRounds })
                  : discussion.state === 'done' || discussion.state === 'paused'
                  ? t('DiscussionView.addThoughtsOrQuestionsForAnotherRoundMember')
                  : t('DiscussionView.addANoteForEveryoneToSeeNext')}
                {...mentionMenu.inputProps}
                onChange={(event) => {
                  setText(event.target.value, event.target.selectionStart)
                  mentionMenu.track(event.target)
                }}
                onKeyDown={(event) => {
                  if (mentionMenu.onKeyDown(event)) return
                  if (!sendsMessage(event)) return
                  event.preventDefault()
                  void send()
                }}
              />
              <div className="chat-options">
                {attachmentsSupported && <ChatAddMenu disabled={busy} onAdd={attachments.add} onFiles={attachments.fileSupport ? attachments.add : undefined} />}
                {permissionSupported && <DiscussionPermissionPicker agents={discussion.members.map((member) => member.agent)}
                  value={discussion.permissionMode ?? 'ask'} disabled={busy || switchingPermission || !canChangePermission(discussion)}
                  onChange={(mode) => void changePermission(mode)} />}
                {topicsSupported && !steps && (
                  <SlidingSegments className="segmented discussion-send-mode" selection={asTopic} role="radiogroup" aria-label={t('DiscussionView.sentMessages')}>
                    {SEND_MODES.map(({ topic, label, hint }) => {
                      const blocked = topic && topicBlocked && !asTopic
                      return (
                        <button
                          key={label}
                          type="button"
                          role="radio"
                          aria-checked={asTopic === topic}
                          aria-disabled={blocked || undefined}
                          disabled={busy}
                          data-tooltip={blocked ? t('DiscussionView.membersAreStillSpeakingPauseOrWaitUntil') : hint}
                          onClick={() => {
                            if (blocked) return
                            setAsTopic(topic)
                            input.current?.focus()
                          }}
                        >
                          {label}
                        </button>
                      )
                    })}
                  </SlidingSegments>
                )}
                {asTopic && topicBlocked && <span className="chat-options-note muted">{t('DiscussionView.membersAreStillSpeakingPauseOrWaitUntil_917')}</span>}
                {ambiguous && <button type="button" className="link-button" onClick={() => mentionMenu.chooseAt(ambiguous.end)}>{t('DiscussionView.ambiguousMention', { name: ambiguous.name })}</button>}
                {mentionBlocked && <span className="chat-options-note muted">{t(research ? 'DiscussionView.namesWaitForResearch' : 'DiscussionView.namesWaitForTheReview')}</span>}
                {busyNamed.length > 0 && <span className="chat-options-note muted">{tr('DiscussionView.isStillSpeakingWaitBeforeAskingAgain', { value1: busyNamed.map((member) => member.name).join('、') })}</span>}
                <span className="chat-dock-spacer" />
                <button type="button" className="chat-input-button" aria-label={sendLabel} data-tooltip={postBlocker ? reasonText(postBlocker, sendLabel) : sendLabel} data-tooltip-side="top-end" disabled={!canSend} onClick={() => void send()}>
                  <SendIcon />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
  return (
    <div className="conversation-split" ref={split}>
      <div className="inspector-motion-primary">{transcript}</div>
      {membersPresent && <InspectorMotionPane shown={membersOpen} ratio={membersRatio} onRatioChange={setMembersRatio} onReset={() => setMembersRatio(DEFAULT_SIDE_PANEL_RATIO)} label={t('DiscussionDraft.members')}>
        <aside className="side-panel inspector-panel discussion-roster-panel" aria-label={t('DiscussionDraft.members')}>
          <header className="inspector-header">
            <span className="discussion-roster-title">{t('DiscussionDraft.members')}</span>
            {membersEditable && <AddMemberButton discussion={discussion} />}
            <button type="button" className="tool-button" aria-label={t('ConversationView.collapseInspector')}
              data-tooltip={t('ChatPlan.collapse')} onClick={() => setMembersOpen(false)}><CloseIcon /></button>
          </header>
          <ul className="inspector-body discussion-members" aria-label={t('DiscussionDraft.members')}>
            {discussion.members.map((member) => {
              const blocked = checkRemoveDiscussionMember(discussion, member.id)
              return (
                <MemberChip
                  key={member.id}
                  member={member}
                  chair={member.id === chairId}
                  seat={review ? (member.id === chairId ? t('DiscussionView.author') : t('DiscussionView.reviewer')) : research ? (member.id === chairId ? t('DiscussionView.chair') : t('DiscussionView.researcher')) : null}
                  onMention={archived ? null : () => mention(member)}
                  leaveBlocker={blocked === null ? null : LEAVE_BLOCKER[blocked]}
                  onLeave={membersEditable ? () => void leave(discussion, member) : null}
                />
              )
            })}
          </ul>
        </aside>
      </InspectorMotionPane>}
    </div>
  )
}
