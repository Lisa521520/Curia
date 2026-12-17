import { type AgentKind, type Conversation, type ModelProvider, type Task } from '@antumi/protocol'
import { providerFor } from './model-provider-choice'

type TaskRoute = Pick<Task, 'agent' | 'conversationId' | 'launch'>
type ConversationRoute = Pick<Conversation, 'agent' | 'modelProvider'>

export type TaskProviderSelection = {
  providerId: string | null
  providerFixed: boolean
  routeReady: boolean
  onProvider: boolean
}

// Existing history keeps its route only while keeping its agent. A redo that names another
// agent has its own launch selection. An explicitly missing provider stays visible as unavailable.
export function taskLaunchProvider(task: TaskRoute, conversation: ConversationRoute | undefined, providers: readonly ModelProvider[], agent: AgentKind | null = task.agent, picked?: string | null): TaskProviderSelection {
  const routeReady = !task.conversationId || conversation !== undefined
  // DSH always runs on its own configuration: an old Curia provider left in a task's launch is ignored.
  if (agent === 'dsh') return { providerId: null, providerFixed: false, routeReady, onProvider: false }
  const providerFixed = Boolean(task.conversationId && (!conversation || conversation.agent === agent))
  const providerId = providerFixed ? (conversation ? conversation.modelProvider ?? null : task.launch.modelProvider ?? null)
    : (picked === undefined ? task.launch.modelProvider ?? null : picked)
  return { providerId, providerFixed, routeReady, onProvider: Boolean(providerFor(providers, providerId, agent)) }
}
