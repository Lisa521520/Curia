import type { GitResult } from '@antumi/protocol'

// What follows a rejected push's update: only a clean update goes on to push again. Conflicts stop
// in the merge or rebase, and a stash that would not apply back leaves its conflict markers in the
// checkout, which a push must not run on top of.
export type PushRetryStep = 'push' | 'conflicts' | 'stop'

export function pushRetryStep(updated: GitResult): PushRetryStep {
  if (updated.state === 'conflicts') return 'conflicts'
  if (updated.stash === 'kept') return 'stop'
  return 'push'
}
