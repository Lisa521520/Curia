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

// How a rejected push is taken in: asking closes the Push dialog and opens the prompt, while a
// remembered choice closes it and updates at once. The dialog never waits behind either modal.
export type PushRejectionPlan =
  | { action: 'ask'; dialog: null }
  | { action: 'update'; method: 'merge' | 'rebase'; dialog: null }

export function pushRejectionPlan(method: 'ask' | 'merge' | 'rebase'): PushRejectionPlan {
  return method === 'ask' ? { action: 'ask', dialog: null } : { action: 'update', method, dialog: null }
}

// What a remembered update leaves behind. Every outcome closes the Push dialog so a stopped update's
// persistent warning is not covered; only a clean update goes on to push. 'keep' leaves execute's
// stash-kept warning, and 'stopped' explains why nothing was pushed when the update hit conflicts.
export type PushRetryOutcome = {
  step: PushRetryStep
  dialog: null
  warning: 'none' | 'keep' | 'stopped'
}

export function pushRetryOutcome(updated: GitResult): PushRetryOutcome {
  const step = pushRetryStep(updated)
  return {
    step,
    dialog: null,
    warning: step === 'conflicts' ? 'stopped' : step === 'stop' ? 'keep' : 'none'
  }
}
