import type { GitStatus } from '@antumi/protocol'

// What the pull request panel offers to push for the branch its pull request points at: commits the
// branch has past its upstream, or a branch whose remote branch was deleted and which a push
// recreates. A missing upstreamGone is an older core, where only commits ahead count.
export type PullRequestPush =
  | { kind: 'ahead'; branch: string; count: number }
  | { kind: 'gone'; branch: string; name: string }

export function pullRequestPush(status: Pick<GitStatus, 'branch' | 'upstream' | 'ahead' | 'upstreamGone'>, headBranch: string): PullRequestPush | null {
  const branch = status.branch
  if (!branch || branch !== headBranch) return null
  if (status.upstreamGone) return { kind: 'gone', branch, name: (status.upstream ?? '').replace(/^refs\/remotes\//, '') || headBranch }
  return status.upstream && status.ahead > 0 ? { kind: 'ahead', branch, count: status.ahead } : null
}
