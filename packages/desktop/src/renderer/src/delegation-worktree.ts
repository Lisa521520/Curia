// Modified for Curia; see MODIFICATIONS.md.
import { agentCallOpen, type AgentCall, type ModelProvider } from '@antumi/protocol'
import { effortLabel } from './components/ChatOptionsBar'
import { t } from './i18n'
import { agentLabel } from './labels'

import { dshRoute } from './model-provider-choice'

// Prefer a model reported by this runner, and keep the frozen selection for comparison. Never
// infer either from the instruction, role name, today's defaults, or the provider's display name.
export function callModelDetails(call: Pick<AgentCall, 'profile' | 'reportedModel' | 'teamMember'>, providers: readonly Pick<ModelProvider, 'id' | 'name'>[]) {
  const profile = call.profile
  const route = profile.agent === 'dsh' && profile.model ? dshRoute(profile.model) : null
  const id = profile.modelProvider ?? (route?.provider.startsWith('antumi-') ? route.provider.slice('antumi-'.length) : null)
  const provider = id ? providers.find((each) => each.id === id)?.name ?? id : route?.provider
  const runner = agentLabel(profile.agent)
  const selected = route?.model ?? profile.model
  const reported = call.reportedModel?.trim() || null
  const reportedRoute = profile.agent === 'dsh' && reported ? dshRoute(reported) : null
  const runningModel = reportedRoute?.model ?? reported
  const selectedTitle = t('AgentProfiles.selectedModel', { model: selected ?? t('AgentProfiles.modelNotSpecified') })
  const title = runningModel ? t('AgentProfiles.runningModel', { model: runningModel }) : selectedTitle
  const routeDiffers = !!reportedRoute && reportedRoute.provider !== (route?.provider ?? (id ? `antumi-${id}` : null))
  const reportedProviderId = reportedRoute?.provider.startsWith('antumi-') ? reportedRoute.provider.slice('antumi-'.length) : null
  const reportedProvider = reportedProviderId ? providers.find((each) => each.id === reportedProviderId)?.name ?? reportedProviderId : reportedRoute?.provider
  const detail = [
    runner,
    runningModel ? t('AgentProfiles.reportedByRunner') : null,
    runningModel && (runningModel !== selected || routeDiffers) ? selectedTitle : null,
    routeDiffers && reportedProvider ? t('AgentProfiles.runningProviderRoute', { provider: reportedProvider }) : null,
    provider ? t('AgentProfiles.selectedProvider', { provider }) : null,
    call.teamMember ? t('AgentProfiles.selectedRole', { name: `${call.teamMember.teamName}/${call.teamMember.memberName}` }) : profile.name !== runner ? t('AgentProfiles.selectedRole', { name: profile.name }) : null,
    profile.effort ? effortLabel(profile.effort) : null
  ].filter(Boolean).join(' · ')
  return { title, detail }
}

// How a worktree delegation's worktree stands, in a few words: where it is being laid out, what
// git read in it when the call ended, or that the user cleaned it away.
export function worktreeStatusText(call: AgentCall): { text: string; warn: boolean } | null {
  if (call.workspace !== 'worktree') return null
  const { worktree } = call
  if (!worktree) return { text: call.state === 'queued' || call.state === 'starting' ? t('AgentProfiles.worktreeLayingOut') : '', warn: false }
  if (worktree.removed) return { text: t('AgentProfiles.worktreeRemoved'), warn: false }
  if (worktree.stage === 'setup' && agentCallOpen(call)) return { text: t('AgentProfiles.worktreeSetup'), warn: false }
  const { outcome } = worktree
  if (!outcome) return { text: '', warn: false }
  if (outcome.commits === null && outcome.changes === null) return { text: t('AgentProfiles.worktreeUnread'), warn: true }
  const parts = [t('AgentProfiles.worktreeOutcome', { commits: outcome.commits ?? '?', changes: outcome.changes ?? '?' })]
  if (outcome.branch !== null && outcome.branch !== worktree.branch) parts.push(t('AgentProfiles.worktreeOnOtherBranch', { branch: outcome.branch }))
  return { text: parts.join(' · '), warn: Boolean(outcome.changes) || (outcome.branch !== null && outcome.branch !== worktree.branch) }
}
