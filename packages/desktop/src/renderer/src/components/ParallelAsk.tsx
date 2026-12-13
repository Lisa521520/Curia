import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { agentDescriptor, DEFAULT_DISCUSSION_REQUIREMENTS, MAX_DISCUSSION_CONCURRENCY, MAX_DISCUSSION_REQUIREMENTS, MIN_DISCUSSION_MEMBERS, type AgentKind, type RpcConnection } from '@antumi/protocol'
import { askConfirm } from '../confirm-dialog'
import { selectDiscussion, useCore, useDiscussionModelProvidersSupported } from '../core-store'
import { useInstalledAgents } from '../installed-agents'
import { defaultAgent } from '../default-agent'
import { agentLabel } from '../labels'
import { useAgentCatalog } from '../agent-models'
import { providerFor } from '../model-provider-choice'
import { loadDiscussionPosts } from '../discussions'
import { checkRosterRoute, rosterFromSquad } from '../discussion-rosters'
import { changePlan, defaultRoute, historyPlans, makePlan, questionError, reusableRoutes, reviewQuestion, ROUTE_ISSUES, routeNames, submitQuestion, teamPlan, type Plan, type Route } from '../parallel-question'
import { closeActionDialog } from '../action-dialog'
import { t } from '../i18n'
import { ChatPicker } from './ChatPicker'
import { AgentModelPicker } from './AgentModelPicker'
import { ModelBrandIcon } from './ModelBrandIcon'
import { ProviderPicker } from './ProviderPicker'
import { SlidingSegments } from './SlidingSegments'
import { CloseIcon, PlusIcon, SendIcon } from './icons'
import './parallel-ask.css'

// No question, response or credentials are kept in the reusable route selection.
const previous = new WeakMap<RpcConnection, Plan>()

function Respondent({ route, name, installed, busy, removable, update, reload }: {
  route: Route; name: string; installed: readonly AgentKind[]; busy: boolean; removable: boolean
  update: (next: Route | null) => void
  reload: () => void
}) {
  const providers = useCore(s => s.modelProviders)
  const supported = useDiscussionModelProvidersSupported()
  const { agent, modelProvider, model, effort } = route
  const provider = providerFor(providers, modelProvider, agent)
  const catalog = useAgentCatalog(agent, installed.includes(agent) && (!modelProvider || !!provider), provider, modelProvider)
  const issue = checkRosterRoute(route, installed, providers, supported, catalog)
  const rpc = useCore(s => s.rpc)
  const retrying = useRef(false)
  const [refreshing, setRefreshing] = useState(false)
  const [refreshError, setRefreshError] = useState('')
  const retry = async () => {
    if (!rpc || busy || retrying.current) return
    retrying.current = true
    setRefreshing(true)
    setRefreshError('')
    try {
      // Failed probes are already evicted by core. Invalidate a successful
      // but stale native catalog only on explicit refresh.
      if (catalog && !modelProvider && rpc.features.includes('chat-catalog-refresh')) {
        const latest = await rpc.call('conversations.chatCatalog', { agent, refresh: true })
        if (!latest) throw new Error(t('Parallel.catalog'))
      }
      if (useCore.getState().rpc === rpc) reload()
    } catch (e) {
      if (useCore.getState().rpc === rpc) setRefreshError(questionError(e))
    } finally {
      retrying.current = false
      setRefreshing(false)
    }
  }
  const canChooseProvider = supported && agentDescriptor(agent).capabilities.modelProviders.length > 0
  const selection = { model, effort }
  return <li className="pa-person" aria-label={name}>
    <div className="pa-pickers">
      <ChatPicker size="field" placement="below" label={t('AgentProfiles.engine')} value={agent} placeholder={agentLabel(agent)} disabled={busy}
        options={installed.map(kind => ({ value: kind, label: agentLabel(kind), icon: <ModelBrandIcon agent={kind} model={kind === agent ? model : null} /> }))}
        onChange={value => {
          const next = installed.find(item => item === value)
          if (next) update({ ...defaultRoute(next), role: route.role })
        }} />
      {canChooseProvider ? <ProviderPicker agent={agent} value={modelProvider ?? null} placement="below" size="field"
        remember={false} manage={false} disabled={busy} onChange={id => update({ agent, modelProvider: id ?? undefined, role: route.role, name: null })} />
        : <span className="wb-note">{t('ProviderPicker.ownAccount', { value1: agentLabel(agent) })}</span>}
      <AgentModelPicker catalog={catalog} choice={selection} size="field" disabled={busy}
        onChange={next => update({ ...route, model: next.model, effort: next.effort, name: null })} />
      {removable && <button type="button" className="icon-button" aria-label={t('Parallel.remove', { name })} disabled={busy} onClick={() => update(null)}><CloseIcon /></button>}
    </div>
    {issue && issue !== 'catalog' && <div role="alert" className="wb-warning">{t(ROUTE_ISSUES[issue], { name })}</div>}
    {(catalog === null || issue === 'model' || issue === 'effort') && <div className="pa-repair wb-note">
      {catalog === null && <span>{t('Parallel.catalog')}</span>}
      <button type="button" className="link-button" disabled={busy || refreshing} onClick={() => void retry()}>
        {refreshing ? t('AgentModelPicker.loadingModels') : t('Parallel.reload')}
      </button>
      {refreshError && <span className="wb-warning" role="alert">{refreshError}</span>}
      {(model || effort) && <button type="button" className="link-button" disabled={busy}
        onClick={() => update({ ...route, model: undefined, effort: undefined, name: null })}>{t('Parallel.useDefault')}</button>}
    </div>}
    <details className="pa-role">
      <summary className="wb-note"><span>{name} · {route.role || t('Parallel.role')}</span></summary>
      <input className="modal-input" aria-label={t('Parallel.role')} disabled={busy} placeholder={t('Parallel.perspective')}
        maxLength={2000} value={route.role ?? ''} onChange={event => update({ ...route, role: event.target.value })} />
    </details>
  </li>
}

export function ParallelAsk({ initialPrompt = '', onGuardChange }: {
  initialPrompt?: string; onGuardChange: (guard: (() => Promise<boolean>) | null) => void
}) {
  const installed = useInstalledAgents()
  const rpc = useCore(s => s.rpc)
  const connected = useCore(s => s.connection === 'connected')
  const providers = useCore(s => s.modelProviders)
  const squads = useCore(s => s.squads)
  const profiles = useCore(s => s.agentProfiles)
  const discussions = useCore(s => s.discussions)
  const [owner] = useState(rpc)
  const [topic, setTopic] = useState(initialPrompt)
  const [plan, setPlan] = useState(() => {
    const { tasks, conversations } = useCore.getState()
    const primary = defaultAgent(tasks, conversations)
    return makePlan(installed.length > 1 ? 'independent' : 'challenge',
      primary ? [primary, ...installed.filter(agent => agent !== primary)] : installed)
  })
  const [summarize, setSummarize] = useState(false)
  const [requirements, setRequirements] = useState(DEFAULT_DISCUSSION_REQUIREMENTS)
  const [busy, setBusy] = useState(false)
  const [revisions, setRevisions] = useState<Record<number, number>>({})
  const [error, setError] = useState('')
  const locked = useRef(false)
  const submission = useRef<{ id: string; signature: string } | null>(null)
  const changed = !connected || !owner || owner !== rpc || !owner.features.includes('discussion-parallel')
  const history = useMemo(() => changed ? [] : historyPlans(discussions), [changed, discussions])
  const review = useMemo(() => reviewQuestion(topic, requirements, plan), [topic, requirements, plan])
  const presets = [
    { value: 'independent', label: t('Parallel.independent') },
    { value: 'challenge', label: t('Parallel.challenge') },
    { value: 'decision', label: t('Parallel.decision') }
  ]
  const cached = owner && previous.get(owner)
  const recent = cached?.source && !history.some(item => item.source?.roster === cached.source?.roster && item.source?.id === cached.source?.id) ? null : cached
  if (recent) presets.push({ value: 'recent', label: t('Parallel.recent') })
  const teams = Object.values(squads).flatMap(team => {
    if (team.archivedAt !== null || team.members.length > MAX_DISCUSSION_CONCURRENCY) return []
    const roster = rosterFromSquad(team, profiles)
    return roster && reusableRoutes(roster.members) ? [{ value: team.id, label: team.name, description: t('Parallel.useTeam'), roster }] : []
  })
  const past = history.map(item => ({
    value: item.preset, label: t('Parallel.history', { names: routeNames(item.routes).join(' · ') }),
    description: item.routes.map(r => r.model || agentLabel(r.agent)).join(' / ')
  }))
  const { routes, chair, preset } = plan
  const names = routeNames(routes)
  const count = routes.length
  const duplicate = new Set(routes.map(r => JSON.stringify([r.agent, r.modelProvider, r.model, r.effort, r.role?.trim()]))).size < count
  const overLimit = topic.trim().length > 20000
  const dirty = Boolean(topic.trim()) || requirements !== DEFAULT_DISCUSSION_REQUIREMENTS || preset === 'custom'
  useLayoutEffect(() => {
    onGuardChange(async () => !locked.current && (!dirty || await askConfirm({
      message: t('Parallel.discard'), confirm: t('Parallel.leave'), danger: true
    })))
    return () => onGuardChange(null)
  }, [onGuardChange, dirty])

  const choose = (value: string) => {
    const team = teams.find(item => item.value === value)
    const prior = history.find(item => item.preset === value)
    if (value.startsWith('history:') && !prior) return setError(t('Parallel.groupChanged'))
    if (prior) setPlan(prior)
    else if (value === 'recent' && recent) setPlan({ ...recent, preset: 'recent' })
    else if (team) setPlan(teamPlan(team.roster, team.value))
    else if (['independent', 'challenge', 'decision'].includes(value)) setPlan(makePlan(value, installed, routes))
    else return setError(t('Parallel.groupChanged'))
    setError('')
  }

  const removeMatches = () => {
    setTopic(review.topic)
    setRequirements(review.requirements)
    setPlan(review.plan)
    submission.current = null
    setError('')
  }

  const submit = async () => {
    if (changed || locked.current || !topic.trim() || overLimit || !owner || review.invalidRoute) return
    locked.current = true
    setBusy(true)
    setError('')
    try {
      const fields = { topic: topic.trim(), members: routes.map((route, i) => ({ ...route, name: names[i]! })), chair, summarize, requirements }
      if (review.count && !await askConfirm({
        message: t('Parallel.keepWarning', { count }), confirm: t('Parallel.keep'), danger: true
      })) return
      const signature = JSON.stringify(fields)
      if (submission.current?.signature !== signature) submission.current = { signature, id: crypto.randomUUID() }
      const created = await submitQuestion(owner, { id: submission.current.id, ...fields }, providers, plan.source)
      if (reusableRoutes(routes)) previous.set(owner, plan)
      closeActionDialog()
      selectDiscussion(created.id)
      void loadDiscussionPosts(created.id)
    } catch (cause) {
      setError(questionError(cause))
    } finally {
      locked.current = false
      setBusy(false)
    }
  }

  return <section className="pa" aria-label={t('Parallel.title')}>
    <textarea aria-label={t('Parallel.question')} className="modal-input pa-topic" rows={4} value={topic}
      placeholder={t('Parallel.placeholder')} disabled={busy} onChange={event => { setTopic(event.target.value); setError('') }} />
    {overLimit && <p role="alert" className="wb-warning">{t('Parallel.overLimit')}</p>}
    {review.count > 0 && <div className="pa-repair wb-warning" role="status">
      <span>{t('Parallel.found', { count: review.count })}</span>
      <button type="button" className="link-button" disabled={busy} onClick={removeMatches}>{t('Parallel.clean')}</button>
    </div>}
    {review.invalidRoute && <p className="wb-warning" role="alert">{t('Parallel.badRoute')}</p>}
    {changed ? <p role="alert" className="wb-warning">{t('Parallel.connection')}</p> : <>
      <div className="wb-tools pa-heading">
        <h3>{t('Parallel.routes')}</h3>
        <ChatPicker size="large" label={t('Parallel.setup')} placeholder={t('Parallel.custom')} value={preset} disabled={busy} placement="below"
          options={[...presets, ...teams, ...past]} onChange={choose} allowReselect
          search={teams.length + past.length > 4 ? { label: t('Parallel.find'), empty: t('Parallel.noMatch') } : undefined} />
        {count < MAX_DISCUSSION_CONCURRENCY && <button className="tool-button" aria-label={t('Parallel.add')} title={t('Parallel.add')} disabled={busy}
          onClick={() => setPlan(changePlan(plan, count, defaultRoute(installed.find(agent => !routes.some(route => route.agent === agent)) ?? installed[0]!)))}>
          <PlusIcon />
        </button>}
      </div>
      <ol className="pa-routes">
        {routes.map((route, index) => <Respondent key={index + '-' + (revisions[index] ?? 0)} route={route} name={names[index]!} installed={installed}
          reload={() => { setError(''); setRevisions(state => ({ ...state, [index]: (state[index] ?? 0) + 1 })) }}
          busy={busy} removable={count > MIN_DISCUSSION_MEMBERS} update={next => {
            setPlan(changePlan(plan, index, next))
            setError('')
          }} />)}
      </ol>
      {duplicate && <p className="wb-warning" role="status">{t('Parallel.same')}</p>}
      <div className="wb-tools pa-mode">
        <SlidingSegments selection={summarize} className="task-workspace-view-switch" role="group" aria-label={t('Parallel.mode')}>
          <button type="button" aria-pressed={!summarize} disabled={busy} onClick={() => setSummarize(false)}>{t('Parallel.only')}</button>
          <button type="button" aria-pressed={summarize} disabled={busy} onClick={() => setSummarize(true)}>{t('Parallel.summary')}</button>
        </SlidingSegments>
        {summarize && <ChatPicker size="large" label={t('Parallel.chair')} placeholder={t('Parallel.chair')} value={String(chair)}
          options={names.map((name, index) => ({ value: String(index), label: name }))} disabled={busy}
          onChange={value => setPlan({ ...plan, chair: Number(value) })} />}
        <details className="pa-requirements">
          <summary className="wb-note">{t('Parallel.instructions')}</summary>
          <textarea className="modal-input" rows={3} value={requirements} disabled={busy} maxLength={MAX_DISCUSSION_REQUIREMENTS}
            aria-label={t('Parallel.instructions')} onChange={event => setRequirements(event.target.value)} />
        </details>
      </div>
      <div className="pa-submit">
        <div className="wb-note">
          <div>{summarize ? t('Parallel.auto', { name: names[chair] ?? '' }) : t('Parallel.manual')}</div>
          <div>{t('Parallel.scope')}</div>
        </div>
        <button type="button" className="button primary" disabled={busy || !topic.trim() || overLimit || review.invalidRoute} onClick={() => void submit()}>
          <SendIcon />{busy ? t('Parallel.starting') : t('Parallel.send', { count })}
        </button>
      </div>
      {error && <p className="wb-warning" role="alert">{error}</p>}
    </>}
  </section>
}
