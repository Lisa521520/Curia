import { MAX_DETAILS_LENGTH, SquadFields, squadReadOnlyIssues, type Discussion, type DiscussionPost } from '@antumi/protocol'
import { perform, selectTask, useCore } from './core-store'
import { discussionSquad } from './discussion-rosters'
import { resolveSquadRoster } from './squads'
import { useDiscussionPosts } from './discussions'
import { t } from './i18n'

const creatingFromSummary = new Set<string>()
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
    const task = await perform((rpc) => rpc.call('tasks.create', {
      title: discussion.title, details: details.slice(0, MAX_DETAILS_LENGTH), repos: current.projectPaths,
      ...(squad ? { squadId: squad.id } : {})
    }))
    if (!task) return
    // The task event can arrive after the RPC response.
    useCore.setState((state) => state.tasks[task.id] ? {} : { tasks: { ...state.tasks, [task.id]: task } })
    selectTask(task.id)
    const latest = useDiscussionPosts.getState()[current.id]?.findLast((post) => post.kind === 'summary' && post.state === 'done')
    const settled = summary.kind === 'summary' && summary.round === current.round && (!latest || latest.id === summary.id)
      && (current.format !== 'review' || summary.verdict === 'pass')
    if (squad && task.squadId === squad.id && task.repos.length && details.length <= MAX_DETAILS_LENGTH && settled) {
      // Only the latest settled conclusion is ready for direct execution confirmation.
      useCore.setState({ taskLaunchId: task.id, taskLaunchDirect: true, squadLaunch: false, squadPlan: null })
    }
  } finally {
    creatingFromSummary.delete(summary.id)
  }
}

