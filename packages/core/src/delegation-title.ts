import type { AgentCall } from '@antumi/protocol'
import { cleanConversationTitle } from './conversation-titles'

// Name the child by who does the actual assignment, not by the identical system preamble sent to
// every delegate. Locking this at creation also keeps automatic titling from replacing it with the
// same boilerplate again.
export function delegationTaskLabel(instruction: string): string {
  // Parent agents often prepend background. Prefer the user's own latest/original words, then the
  // explicit goal, before falling back to the first meaningful instruction text.
  const latest = /用户最新[^\n]*消息[：:]([^\n]+)/.exec(instruction)?.[1]
  const quoted = latest ? [...latest.matchAll(/「([^」]+)」/g)].at(-1)?.[1] : /原话[：:]\s*「([^」]+)」/.exec(instruction)?.[1]
  const goal = /^目标[：:]\s*(.+)$/m.exec(instruction)?.[1]
  const task = quoted?.trim() || goal?.trim() || instruction.replace(/\s+/g, ' ').trim()
  return task.replace(/\s+/g, ' ').replace(/([，。；：、]) /g, '$1').trim()
}

export function delegationConversationTitle(call: Pick<AgentCall, 'instruction' | 'profile' | 'teamMember'>): string {
  // The conversation already shows the member/model identity. Keep the sidebar title to the task.
  const instruction = delegationTaskLabel(call.instruction)
  return cleanConversationTitle(instruction || '委派任务') ?? '委派任务'
}
