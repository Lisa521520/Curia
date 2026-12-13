import { credentialParts, DiscussionMemberFields, MAX_DISCUSSION_CONCURRENCY, MIN_DISCUSSION_MEMBERS, ParallelQuestion, RpcError, type AgentKind, type ChatCatalog, type Discussion, type ModelProvider, type RpcConnection } from '@antumi/protocol'
import { currentInstalledAgents } from './installed-agents'
import { usePreferences } from './preferences'
import { useCore } from './core-store'
import { failureDetail } from './call-failure'
import { catalogKey, providerFor } from './model-provider-choice'
import { checkRosterRoute, rosterFromDiscussion, type RosterMembers } from './discussion-rosters'
import { discussionMemberNames, freeDiscussionName, reservedMention } from './discussions'
import { humanizeRpcError, reasonText } from './labels'
import { t } from './i18n'

export type Route = Omit<DiscussionMemberFields, 'name'> & { name: string | null }
type HistorySource = { id: string; roster: string }
export type Plan = { routes: Route[]; chair: number; preset: string; source?: HistorySource }

const sensitive = (s?: string | null) => !!s && credentialParts(s).some(part => part.kind === 'credential')

export function reusableRoutes(routes: readonly Route[]) {
  return routes.every(r => !sensitive(r.role) && !sensitive(r.name) && !sensitive(r.model) && !sensitive(r.effort))
}

// Ignore the title, transcript, requirements, permissions and workspace of the source.
function historyRoster(group: Discussion | undefined) {
  if (!group || group.archivedAt !== null || group.anonymous || group.members.length < MIN_DISCUSSION_MEMBERS ||
      group.members.length > MAX_DISCUSSION_CONCURRENCY) return null
  const roster = rosterFromDiscussion(group)
  if (roster.chair < 0 || new Set(group.members.map(m => m.id)).size !== group.members.length ||
      !roster.members.every(member => DiscussionMemberFields.safeParse(member).success) || !reusableRoutes(roster.members)) return null
  return roster
}

export function historyPlans(groups: Record<string, Discussion>) {
  const options: Plan[] = []
  const seen = new Set<string>()
  for (const group of Object.values(groups).sort((a, b) => b.updatedAt - a.updatedAt)) {
    const roster = historyRoster(group)
    if (!roster) continue
    const key = JSON.stringify(roster)
    if (seen.has(key)) continue
    seen.add(key)
    options.push({ ...teamPlan(roster, 'history:' + group.id), source: { id: group.id, roster: key } })
    if (options.length === 8) break
  }
  return options
}

// Replacing a match removes its entire original span, including URL credentials.
// It edits only an unsent draft. These patterns do not detect arbitrary secrets.
export function reviewQuestion(topic: string, requirements: string, plan: Plan) {
  let count = 0
  const replace = (text: string) => credentialParts(text).map(part => {
    if (part.kind === 'text') return part.text
    count++
    return t('Parallel.removed')
  }).join('')
  const routes = plan.routes.map(route => ({
    ...route, name: route.name && replace(route.name), role: route.role && replace(route.role)
  }))
  const changedRoles = count > 0
  const cleanedTopic = replace(topic)
  const cleanedRequirements = replace(requirements)
  return {
    count, topic: cleanedTopic, requirements: cleanedRequirements,
    invalidRoute: routes.some(r => sensitive(r.model) || sensitive(r.effort)),
    plan: changedRoles ? { ...plan, routes, preset: 'custom' } : plan
  }
}

export function defaultRoute(agent: AgentKind): Route {
  return { agent, name: null, modelProvider: usePreferences.getState().defaultProviders[agent] ?? undefined }
}

export function makePlan(preset: string, installed: readonly AgentKind[], previous: readonly Route[] = []): Plan {
  const roles = preset === 'challenge' ? [t('Parallel.propose'), t('Parallel.critic')]
    : preset === 'decision' ? [t('Parallel.propose'), t('Parallel.critic'), t('Parallel.assess')] : ['', '']
  return {
    preset, chair: 0,
    routes: roles.map((role, index) => ({
      ...(previous[index] ?? defaultRoute(installed[index % installed.length]!)), name: null, role
    }))
  }
}

export function teamPlan(roster: RosterMembers, id: string): Plan {
  return { preset: id, routes: roster.members.map(member => ({ ...member })), chair: roster.chair }
}

export function changePlan(plan: Plan, index: number, route: Route | null): Plan {
  const routes = [...plan.routes]
  let chair = plan.chair
  if (route) {
    if (index < 0 || index > routes.length || index >= MAX_DISCUSSION_CONCURRENCY) return plan
    routes[index] = route
  } else {
    if (index < 0 || index >= routes.length || routes.length <= 2) return plan
    routes.splice(index, 1)
    if (index < chair) chair--
    else if (index === chair) chair = 0
  }
  return { ...plan, routes, chair, preset: 'custom' }
}

export function routeNames(routes: readonly Route[]): string[] {
  const names = discussionMemberNames(routes)
  const used: string[] = []
  return names.map(name => {
    const next = freeDiscussionName(name, [...used, ...(reservedMention(name) ? names : [])])
    used.push(next)
    return next
  })
}

export function questionError(error: unknown) {
  const safe = error instanceof Error ? failureDetail(error.message) : ''
  return error instanceof RpcError && error.reason ? reasonText(error.reason, safe)
    : safe ? humanizeRpcError(safe) : t('Parallel.invalid')
}

export const ROUTE_ISSUES = {
  agent: 'DiscussionRosters.invalidAgent', provider: 'DiscussionRosters.invalidProvider',
  model: 'DiscussionRosters.invalidModel', effort: 'DiscussionRosters.invalidEffort', catalog: 'DiscussionRosters.catalogUnavailable'
} as const

export function selectedCatalogKey(route: Route, providers: readonly ModelProvider[]) {
  return catalogKey(route.agent, providerFor(providers, route.modelProvider, route.agent))
}

// A picker may still be open while the backend reconnects or a provider is edited.
// Reject a stale selection instead of falling back to the new backend or another model.
export async function submitQuestion(owner: RpcConnection, question: ParallelQuestion, providers: readonly ModelProvider[], source?: HistorySource) {
  const assertLive = () => {
    const state = useCore.getState()
    if (state.rpc !== owner || state.connection !== 'connected' || !owner.features.includes('discussion-parallel')) {
      throw new Error(t('Parallel.connection'))
    }
    if (source && JSON.stringify(historyRoster(state.discussions[source.id])) !== source.roster) {
      throw new Error(t('Parallel.groupChanged'))
    }
    for (const route of question.members) {
      if (sensitive(route.model) || sensitive(route.effort)) throw new Error(t('Parallel.badRoute'))
      if (selectedCatalogKey(route, providers) !== selectedCatalogKey(route, state.modelProviders)) {
        throw new Error(t('Parallel.providerChanged'))
      }
    }
  }
  assertLive()
  const parsed = ParallelQuestion.safeParse(question)
  if (!parsed.success) throw new Error(t('Parallel.invalid'))
  const catalogs = new Map<string, Promise<ChatCatalog | null>>()
  const supported = owner.features.includes('discussion-model-providers')
  await Promise.all(parsed.data.members.map(async member => {
    const key = selectedCatalogKey(member, providers)
    const installed = currentInstalledAgents()
    const issue = checkRosterRoute(member, installed, providers, supported, undefined)
    if (issue && issue !== 'catalog') throw new Error(t(ROUTE_ISSUES[issue], { name: member.name }))
    if (!member.model && !member.effort) return
    if (!catalogs.has(key)) catalogs.set(key, owner.call('conversations.chatCatalog', {
      agent: member.agent, ...(member.modelProvider ? { modelProvider: member.modelProvider } : {})
    }).catch(() => null))
    const catalog = await catalogs.get(key)
    const invalid = checkRosterRoute(member, installed, providers, supported, catalog)
    if (invalid) throw new Error(t(ROUTE_ISSUES[invalid], { name: member.name }))
  }))
  assertLive()
  if (parsed.data.members.some(member => !currentInstalledAgents().includes(member.agent))) throw new Error(t('Parallel.invalid'))
  const group = await owner.call('discussions.parallel', parsed.data)
  if (owner !== useCore.getState().rpc || group.id !== parsed.data.id) throw new Error(t('Parallel.connection'))
  return group
}
