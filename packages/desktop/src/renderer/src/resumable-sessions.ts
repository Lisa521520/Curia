// Modified for Curia; see MODIFICATIONS.md.
import { agentReadiness, type AgentKind, type Environment, type ExternalSession, type ModelProvider, type ProviderReadiness } from '@antumi/protocol'

export const RESUMABLE_SHOWN = 3

// DSH also stores the helper sessions Curia starts (delegates, agent profiles, round tables).
// Their "title" is the instruction prompt, not one of the user's chats; keep them out of history.
const INTERNAL_HISTORY_PREFIXES = [
  '用户用 @ 点名智能体时',
  '此会话还包含以下项目',
  '你是用户配置的智能体「',
  '你正在参加',
  '回复里列出要用户之后去做的事时'
]

export function isInternalHistorySession(session: Pick<ExternalSession, 'title' | 'firstPrompt'>): boolean {
  const text = (session.title || session.firstPrompt || '').trim()
  return INTERNAL_HISTORY_PREFIXES.some((prefix) => text.startsWith(prefix))
}

// An agent that can take a session up again: installed, on, and not known to be signed out.
export function canResume(agent: AgentKind, environment: Environment | null, disabled: readonly AgentKind[], providers: readonly ModelProvider[], probes?: ProviderReadiness): boolean {
  const { state } = agentReadiness(agent, environment, disabled, providers, probes)
  return state === 'ready' || state === 'unknown-auth' || state === 'authorize-on-use'
}

// All the sessions there are to go on with, and the newest few to offer, one per folder: a dozen
// sessions in one project must not crowd out the others.
export function resumableSessions(sessions: readonly ExternalSession[], usable: (agent: AgentKind) => boolean): { count: number; agents: AgentKind[]; shown: ExternalSession[]; all: ExternalSession[] } {
  const candidates = sessions.filter((session) => session.status === 'new' && session.problem === null && !isInternalHistorySession(session) && usable(session.agent))
  const all = [...candidates].sort((a, b) => b.updatedAt - a.updatedAt)
  const folders = new Set<string>()
  const shown = all.filter((session) => {
    if (folders.has(session.cwd)) return false
    folders.add(session.cwd)
    return true
  })
  return { count: candidates.length, agents: [...new Set(candidates.map((session) => session.agent))], shown: shown.slice(0, RESUMABLE_SHOWN), all }
}
