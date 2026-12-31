import { MAX_DETAILS_LENGTH, SquadFields, squadReadOnlyIssues, type Discussion, type DiscussionMember, type DiscussionPost } from '@antumi/protocol'
import { perform, selectTask, useCore } from './core-store'
import { discussionSquad } from './discussion-rosters'
import { resolveSquadRoster } from './squads'
import { useDiscussionPosts } from './discussions'
import { t } from './i18n'

const creatingFromSummary = new Set<string>()

// A member's answer to the user as a task's details: what was asked, and what it answered. Named
// after the question, as the task is what it asked for.
const creatingFromReply = new Set<string>()
// Core hands back the task it already made for a creation id. One handoff keeps its id for retries
// and repeated presses; another source or a changed request gets an id of its own.
const creations = new Map<string, string>()
function creationIdFor(kind: 'reply' | 'summary', discussion: Discussion, post: DiscussionPost, fields: object): string {
  const key = JSON.stringify([kind, discussion.id, post.id, fields])
  let creationId = creations.get(key)
  if (!creationId) {
    creationId = crypto.randomUUID()
    creations.set(key, creationId)
  }
  return creationId
}
export async function taskFromReply(discussion: Discussion, member: DiscussionMember | undefined, question: DiscussionPost | undefined, reply: DiscussionPost): Promise<void> {
  if (creatingFromReply.has(reply.id)) return
  creatingFromReply.add(reply.id)
  try {
    const asked = question?.text.replace(/@\S+/g, '').trim() ?? ''
    const name = member?.name ?? t('DiscussionDraft.members')
    const title = (asked.split('\n').find((line) => line.trim()) ?? discussion.title).trim().slice(0, 80) || discussion.title
    const details = [t('DiscussionView.sAnswerToYouInGroupChat', { value1: discussion.title, name: name }), ...(asked ? ['', t('DiscussionView.yourQuestion'), asked] : []), '', t('DiscussionView.sAnswer', { name: name }), reply.text]
      .join('\n').slice(0, MAX_DETAILS_LENGTH)
    const fields = { title, details, repos: discussion.projectPaths }
    // The id survives a failed or unanswered request, so pressing again finds the task core may
    // already have made instead of adding a second one.
    const task = await perform((rpc) => rpc.call('tasks.create', { ...fields, creationId: creationIdFor('reply', discussion, reply, fields) }))
    if (!task) return
    // The task event can arrive after the RPC response.
    useCore.setState((state) => state.tasks[task.id] ? {} : { tasks: { ...state.tasks, [task.id]: task } })
    selectTask(task.id)
  } finally {
    creatingFromReply.delete(reply.id)
  }
}

export async function taskFromSummary(discussion: Discussion, topic: string, summary: DiscussionPost): Promise<void> {
  if (creatingFromSummary.has(summary.id)) return
  creatingFromSummary.add(summary.id)
  try {
    const details = [t('DiscussionView.conclusionsFromGroupChat', { value1: discussion.title }), '', t('DiscussionView.discussionTopic'), topic, '', summary.text].join('\n')
    const state = useCore.getState()
    const current = state.discussions[discussion.id] ?? discussion
    const candidate = current.state === 'done' && summary.state === 'done' && state.rpc?.features.includes('squads')
      ? discussionSquad(current, state.squads, state.agentProfiles) : null
    // A team can remain a valid read-only discussion roster after a linked profile is
    // downgraded, but task creation requires a team eligible for development. Keep the
    // conclusion usable as an unassigned task when the effective roster cannot execute.
    const effective = candidate ? { ...candidate, members: resolveSquadRoster(candidate, state.agentProfiles) } : null
    const squad = effective && SquadFields.safeParse(effective).success && !squadReadOnlyIssues(effective).length ? candidate : null
    const fields = {
      title: discussion.title, details: details.slice(0, MAX_DETAILS_LENGTH), repos: current.projectPaths,
      ...(squad ? { squadId: squad.id } : {})
    }
    const task = await perform((rpc) => rpc.call('tasks.create', { ...fields, creationId: creationIdFor('summary', discussion, summary, fields) }))
    if (!task) return
    // The task event can arrive after the RPC response.
    useCore.setState((state) => state.tasks[task.id] ? {} : { tasks: { ...state.tasks, [task.id]: task } })
    selectTask(task.id)
    const latest = useDiscussionPosts.getState()[current.id]?.findLast((post) => post.kind === 'summary' && post.state === 'done')
    const settled = summary.kind === 'summary' && summary.round === current.round && (!latest || latest.id === summary.id)
      && (current.format !== 'review' || summary.verdict === 'pass')
    if (squad && task.status === 'pending' && task.squadId === squad.id && task.repos.length && details.length <= MAX_DETAILS_LENGTH && settled) {
      // Only the latest settled conclusion is ready for direct execution confirmation.
      useCore.setState({ taskLaunchId: task.id, taskLaunchDirect: true, squadLaunch: false, squadPlan: null })
    }
  } finally {
    creatingFromSummary.delete(summary.id)
  }
}
