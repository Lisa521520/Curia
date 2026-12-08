import { SupportActions } from './ContactAuthor'
import { t, tr } from '../i18n'
import { useEffect, useId, useState, type ReactNode } from 'react'
import { agentSupportsReadOnly, forChannels, AgentKind, SquadFields, resolveLinkedSquadMember, squadReadOnlyIssues, type Squad, type SquadMember } from '@antumi/protocol'
import { perform, selectSquad, useCore, useSquadsSupported } from '../core-store'
import { useInstalledAgents } from '../installed-agents'
import { discussionModelId } from '../discussion-model-identity'
import { providerFor } from '../model-provider-choice'
import { agentLabel, reasonText } from '../labels'
import { defaultAddedMember, defaultSquadMembers, nextSquadMemberName, resolveSquadMembers, resolveSquadRoster, saveSquad, squadProfileIssues, squadProfileIssueText, squadReadOnlyIssueText, squadRosterIssueText } from '../squads'
import { CloseIcon, PencilIcon, PlusIcon, SquadIcon } from './icons'
import { ModelBrandIcon } from './ModelBrandIcon'
import './squad-editor.css'
import { AgentsPageHeader } from './AgentsPageHeader'
import { usePreferences } from '../preferences'
import { ProviderPicker } from './ProviderPicker'
import { useProviderCatalog } from '../agent-models'
import { AgentModelPicker } from './AgentModelPicker'
import { DiscussionModels } from './DiscussionModels'
import { effortLabel } from './ChatOptionsBar'
import { ChatPicker } from './ChatPicker'
import { Segmented } from './SettingsControls'
import { SidebarPinnedAgents } from './SidebarPinnedAgents'

// The squads live on a page of their own, opened from here like the routines; the sidebar keeps
// no list of them.
export function SquadsEntry() {
  const supported = useSquadsSupported()
  const profilesSupported = useCore((state) => state.rpc?.features.includes('agent-profiles') ?? false)
  const open = useCore((state) => state.section === 'squads' && !state.routinesOpen && !state.overviewOpen && !state.worktreesOpen)
  if (!supported && !profilesSupported) return null
  return (
    <>
      <button type="button" className="inbox-entry sidebar-squads" aria-current={open} aria-label={t(profilesSupported ? 'AgentProfiles.title' : 'ChatPlan.squad')} title={t(profilesSupported ? 'AgentProfiles.title' : 'ChatPlan.squad')} onClick={() => { selectSquad(null); if (profilesSupported) useCore.setState({ agentProfilesTab: 'profiles' }) }}>
        <SquadIcon />
        <span className="sidebar-navigation-label">{t(profilesSupported ? 'AgentProfiles.title' : 'ChatPlan.squad')}</span>
      </button>
      {profilesSupported && <SidebarPinnedAgents />}
    </>
  )
}

const leaderOf = (squad: Pick<Squad, 'members' | 'leaderId'>) => squad.members.find((member) => member.id === squad.leaderId) ?? null

function capabilityText(member: SquadMember, leader: boolean): string {
  if (leader) return t(member.capability === 'develop' ? 'Squads.leaderDevelop' : 'Squads.leaderReadOnly')
  return member.capability === 'develop' ? t('Squads.developmentTesting') : t('Squads.readOnlyAnalysis')
}

// What a member runs on, in a line: the agent, its model (or the agent's default) and effort.
function engineText(member: SquadMember, model: string | null | undefined): string {
  return [agentLabel(member.agent), discussionModelId(member.agent, model) ?? t('ChatPicker.defaultModel'), member.effort ? effortLabel(member.effort) : null].filter(Boolean).join(' · ')
}

type Tab = 'active' | 'archived'

function SquadList() {
  const squads = useCore((state) => state.squads)
  const all = Object.values(squads).sort((a, b) => b.updatedAt - a.updatedAt)
  const archived = all.filter((squad) => squad.archivedAt !== null)
  const [tab, setTab] = useState<Tab>('active')
  const tabsId = useId()
  const shown = tab === 'archived' ? archived : all.filter((squad) => squad.archivedAt === null)
  return (
    <section className="squads-section" aria-label={t('Squads.developmentSquads')}>
      <div className="squads-tabs">
        <span id={tabsId} className="visually-hidden">{t('RoutinesSection.show')}</span>
        <Segmented labelId={tabsId} value={tab} options={[{ value: 'active', label: t('Squads.activeTab') }, { value: 'archived', label: t('ConversationList.archived') }]} onChange={setTab} />
      </div>
      {shown.length === 0
        ? <p className="worktrees-empty muted">{t(tab === 'archived' ? 'Squads.noArchivedSquads' : 'Squads.noActiveSquads')}</p>
        : <ul className="squad-cards">{shown.map((squad) => <SquadCard key={squad.id} squad={squad} />)}</ul>}
    </section>
  )
}

// A squad at a glance: its name, purpose and members.
function SquadCard({ squad }: { squad: Squad }) {
  const providers = useCore((state) => state.modelProviders)
  const profiles = useCore((state) => state.agentProfiles)
  const resolved = { ...squad, members: resolveSquadRoster(squad, profiles) }
  const leader = leaderOf(resolved)
  const members = leader ? [leader, ...resolved.members.filter((member) => member !== leader)] : resolved.members
  const unsupported = squadReadOnlyIssues(resolved).length > 0
  const profileIssue = squadProfileIssues(squad, profiles)[0]
  const rosterIssue = squadRosterIssueText(resolved)
  return (
    <li>
      <button type="button" className="squad-card" data-archived={squad.archivedAt !== null || undefined} onClick={() => selectSquad(squad.id)}>
        <span className="squad-card-top">
          <span className="squad-card-icon" aria-hidden="true"><SquadIcon /></span>
          <span className="squad-card-name">{squad.name}</span>
          {unsupported && <span className="squad-tag" data-kind="error">{t('Squads.readOnlyUnsupportedTag')}</span>}
          {(profileIssue || rosterIssue) && <span className="squad-tag" data-kind="error" title={profileIssue ? squadProfileIssueText(profileIssue) : rosterIssue ?? undefined}>{t('Squads.checkSquadConfiguration')}</span>}
        </span>
        {squad.description && <span className="squad-card-description">{squad.description}</span>}
        <span className="squad-card-members">
          {members.map((member) => {
            const model = member.model ?? providerFor(providers, member.modelProvider, member.agent)?.defaultModel
            return <span key={member.id} className="squad-card-member" data-lead={member === leader || undefined} title={`${member.name} · ${engineText(member, model)}`}>
              <ModelBrandIcon agent={member.agent} model={model} />{member.name}
            </span>
          })}
        </span>
      </button>
    </li>
  )
}

function MemberLine({ member, leader, readOnlyUnsupported }: { member: SquadMember; leader: boolean; readOnlyUnsupported: boolean }) {
  const providers = useCore((state) => state.modelProviders)
  const model = member.model ?? providerFor(providers, member.modelProvider, member.agent)?.defaultModel
  return (
    <li className="squad-member-line">
      <span className="squad-member-icon"><ModelBrandIcon agent={member.agent} model={model} /></span>
      <span className="squad-member-main">
        <span className="squad-member-title">
          <strong>{member.name}</strong>
          <span className="squad-tag" data-kind={leader ? 'leader' : member.capability}>{capabilityText(member, leader)}</span>
          {readOnlyUnsupported && <span className="squad-tag" data-kind="error">{t('Squads.readOnlyUnsupportedTag')}</span>}
          <span className="muted squad-member-engine">{engineText(member, model)}</span>
        </span>
        {member.role && <span className="squad-member-role">{member.role}</span>}
      </span>
    </li>
  )
}

function OverviewActions({ squad, onEdit }: { squad: Squad; onEdit: () => void }) {
  const [busy, setBusy] = useState(false)
  const archived = squad.archivedAt !== null
  const archive = async () => {
    setBusy(true)
    const changed = await perform((rpc) => rpc.call('squads.archive', { id: squad.id, archived: !archived }))
    if (changed) useCore.setState((state) => ({ squads: { ...state.squads, [changed.id]: changed } }))
    setBusy(false)
  }
  return (
    <div className="squad-header-actions">
      {archived && <span className="squad-tag">{t('ConversationList.archived')}</span>}
      <button type="button" className="button ghost" disabled={busy} onClick={() => void archive()}>{archived ? t('Squads.restoreSquad') : t('Squads.archiveSquad')}</button>
      {!archived && <button type="button" className="button" onClick={onEdit}>{tr('Squads.edit', { value1: <PencilIcon /> })}</button>}
    </div>
  )
}

function SquadOverview({ squad }: { squad: Squad }) {
  const profiles = useCore((state) => state.agentProfiles)
  const resolved = { ...squad, members: resolveSquadRoster(squad, profiles) }
  const leader = leaderOf(resolved)
  const members = leader ? [leader, ...resolved.members.filter((member) => member !== leader)] : resolved.members
  const issues = squadReadOnlyIssues(resolved)
  const readOnlyIssue = issues[0]
  const profileIssue = squadProfileIssues(squad, profiles)[0]
  const rosterIssue = squadRosterIssueText(resolved)
  return (
    <div className="squad-page-body">
      {(profileIssue || rosterIssue) && <p className="modal-error" role="alert">{profileIssue ? squadProfileIssueText(profileIssue) : rosterIssue}</p>}
      {readOnlyIssue && <p className="modal-error" role="alert">{squadReadOnlyIssueText(readOnlyIssue)}</p>}
      <section className="squad-block" aria-label={t('Squads.teamMembers')}>
        <h3>{t('Squads.teamMembers')}</h3>
        <ul className="squad-member-lines">{members.map((member) => <MemberLine key={member.id} member={member} leader={member.id === squad.leaderId} readOnlyUnsupported={issues.some((issue) => issue.memberId === member.id)} />)}</ul>
      </section>
      {squad.instructions && <section className="squad-block" aria-label={t('Squads.instructionsForTheLeader')}>
        <h3>{t('Squads.instructionsForTheLeader')}</h3>
        <p className="squad-instructions">{squad.instructions}</p>
      </section>}
    </div>
  )
}

// All editors align under one header. A narrow layout reveals each input's own label.
function MemberHeaders({ providersSupported }: { providersSupported: boolean }) {
  return <li className="squad-member-head" aria-hidden="true">
    <span>{t('Squads.memberSource')}</span>
    <span>{t('AgentProfiles.name')}</span>
    <span>{t('Squads.memberEngine')}</span>
    {providersSupported && <span>{t('ProviderPicker.provider')}</span>}
    <span>{t('AgentModelPicker.model')}</span>
    <span>{t('Squads.capability_1905')}</span>
    <span>{t('SquadWorkPanel.leader')}</span>
  </li>
}

function MemberEditor({ member, leader, agents, providersSupported, disabled, onChange, onLead, onRemove }: {
  member: SquadMember; leader: boolean; agents: readonly AgentKind[]; providersSupported: boolean; disabled: boolean
  onChange(member: SquadMember): void; onLead(): void; onRemove(): void
}) {
  const profiles = useCore((state) => state.agentProfiles)
  const linked = Boolean(member.profileId)
  const profile = member.profileId ? profiles[member.profileId] : null
  const bindingIssue = squadProfileIssues({ members: [member] }, profiles)[0]
  const effectiveAgent = member.agent
  const effectiveModel = member.model
  const effectiveEffort = member.effort
  const modelProvider = member.modelProvider ?? null
  const catalog = useProviderCatalog(effectiveAgent, modelProvider, true)
  const supportsReadOnly = agentSupportsReadOnly(effectiveAgent)
  const readOnlyUnsupported = (leader || member.capability === 'readOnly') && !supportsReadOnly
  const offered = agents.includes(effectiveAgent) ? agents : [...agents, effectiveAgent]
  const profileOptions = Object.values(profiles).filter((item) => item.archivedAt === null && !forChannels(item)
    && (item.id === member.profileId || (leader || item.capability === 'readOnly' ? agentSupportsReadOnly(item.agent) : true)))
  const unavailableOption = member.profileId && !profileOptions.some((item) => item.id === member.profileId)
    ? [{ value: member.profileId, label: profile?.name ?? member.profile?.name ?? member.name, disabled: true, description: bindingIssue ? squadProfileIssueText(bindingIssue) : undefined }]
    : []
  return (
    <li className="squad-member-edit">
      <fieldset className="squad-member-fields" disabled={disabled}>
        <div className="squad-member-options">
          <div className="squad-field"><span className="squad-column-label">{t('Squads.memberSource')}</span>
            <ChatPicker label={t('Squads.memberSource')} value={member.profileId ?? ''} placeholder={t('Squads.independentMember')} size="field" placement="below"
              tone={bindingIssue ? 'warning' : undefined}
              title={bindingIssue ? squadProfileIssueText(bindingIssue) : undefined} options={[{ value: '', label: t('Squads.independentMember') }, ...unavailableOption, ...profileOptions.map((item) => ({ value: item.id, label: item.name, description: item.description }))]}
              onChange={(id) => {
                const picked = profiles[id]
                onChange(picked ? resolveLinkedSquadMember({ ...member, profileId: id }, picked) : { ...member, profileId: null, profile: undefined, agent: effectiveAgent, model: effectiveModel, effort: effectiveEffort, modelProvider })
              }} />
          </div>
          <label className="squad-field"><span className="squad-column-label">{t('AgentProfiles.name')}</span><input className="input" value={member.name} disabled={linked} maxLength={60} required onChange={(event) => onChange({ ...member, name: event.target.value })} /></label>
          <div className="squad-field"><span className="squad-column-label">{t('Squads.memberEngine')}</span>
            <ChatPicker label={t('Squads.memberEngine')} disabled={linked} value={effectiveAgent} placeholder={agentLabel(effectiveAgent)} size="field" placement="below"
              options={offered.map((agent) => {
                const unavailable = leader && !agentSupportsReadOnly(agent)
                return { value: agent, label: agentLabel(agent), icon: <ModelBrandIcon agent={agent} model={agent === effectiveAgent ? effectiveModel ?? catalog?.models.find((model) => model.isDefault)?.id : null} />, disabled: unavailable,
                  description: unavailable ? t('Squads.leaderReadOnlyUnsupportedOption') : agents.includes(agent) ? null : t('AgentPicker.notInstalled') }
              })}
              onChange={(value) => {
                const parsed = AgentKind.safeParse(value)
                if (parsed.success && parsed.data !== member.agent) onChange({ ...member, agent: parsed.data, model: null, effort: null, modelProvider: null })
              }} />
          </div>
          {providersSupported && <div className="squad-field"><span className="squad-column-label">{t('ProviderPicker.provider')}</span><ProviderPicker agent={effectiveAgent} value={modelProvider} disabled={linked} size="field" placement="below" onChange={(value) => onChange({ ...member, modelProvider: value, model: null, effort: null })} /></div>}
          <div className="squad-field"><span className="squad-column-label">{t('AgentModelPicker.model')}</span>{effectiveAgent === 'dsh' && providersSupported && !linked
            ? <DiscussionModels agent={effectiveAgent} selection={{ modelProvider: modelProvider ?? undefined, model: effectiveModel ?? undefined, effort: effectiveEffort ?? undefined }} catalog={catalog} providersSupported busy={disabled} size="field" placement="below"
                onChange={(next) => onChange({ ...member, modelProvider: next.modelProvider ?? null, model: next.model ?? null, effort: next.effort ?? null })} />
            : <AgentModelPicker catalog={catalog} choice={{ model: effectiveModel ?? undefined, effort: effectiveEffort ?? undefined }} size="field" disabled={linked}
                onChange={(next) => onChange({ ...member, model: next.model ?? null, effort: next.effort ?? null })} />}</div>
          <div className="squad-field"><span className="squad-column-label">{t('Squads.capability_1905')}</span><ChatPicker label={t('Squads.capability_1905')} disabled={linked} value={member.capability} placeholder={t('Squads.readOnlyAnalysisReview')} size="field" placement="below"
              options={[
                { value: 'readOnly', label: t('Squads.readOnlyAnalysisReview'), disabled: !supportsReadOnly && member.capability === 'develop',
                  description: supportsReadOnly ? t('Squads.readAnalyzeAndReviewCodeWithoutEditingMultiple') : t('Squads.capabilityReadOnlyUnsupported', { agent: agentLabel(effectiveAgent) }) },
                { value: 'develop', label: t('Squads.developmentTesting'), description: t('Squads.editCodeAndRunTestsSequentiallyWithOther') }
              ]}
              onChange={(value) => onChange({ ...member, capability: value === 'develop' ? 'develop' : 'readOnly' })} /></div>
          <label className="squad-field squad-host-choice"><span className="squad-column-label">{t('SquadWorkPanel.leader')}</span>
            <input type="radio" name="squad-host" aria-label={t('Squads.hostChoice', { name: member.name })} checked={leader}
              disabled={disabled || (!leader && !supportsReadOnly)} onChange={onLead}
              title={!supportsReadOnly ? t('Squads.cannotLeadReadOnlyUnsupported', { agent: agentLabel(effectiveAgent) }) : t('Squads.makeLeader')} />
          </label>
        </div>
        {bindingIssue && <p className="modal-error" role="alert">{squadProfileIssueText(bindingIssue)}</p>}
        {readOnlyUnsupported && <p className="modal-error" role="alert">{t(leader ? 'Squads.leaderReadOnlyUnsupportedHint' : 'Squads.capabilityReadOnlyUnsupported', { agent: agentLabel(effectiveAgent) })}</p>}
        <div className="squad-member-role-row">
          <label className="squad-field">{tr('Squads.roleDescription', { value1: <textarea className="input" value={member.role} disabled={linked} maxLength={2000} rows={1} placeholder={t('Squads.responsibilitiesExpertiseAndDeliveryRequirements')} onChange={(event) => onChange({ ...member, role: event.target.value })} /> })}</label>
          {!leader && <span className="squad-member-actions">
            <button type="button" className="tool-button squad-remove-member" disabled={disabled} aria-label={t('ChatQuoteCards.remove')} data-tooltip={t('ChatQuoteCards.remove')} onClick={onRemove}><CloseIcon /></button>
          </span>}
        </div>
      </fieldset>
    </li>
  )
}

// Keep an unfinished edit when switching workspace pages. Save and Cancel clear it.
type SquadEditDraft = Pick<Squad, 'name' | 'description' | 'instructions' | 'members' | 'leaderId'>
const squadDrafts = new Map<string, SquadEditDraft>()

function SquadEditor({ squad, onDone }: { squad: Squad | null; onDone: (saved: boolean) => void }) {
  const installed = useInstalledAgents()
  const providersSupported = useCore((state) => state.rpc?.features.includes('provider-selection-v2') ?? false)
  const defaultProvider = (agent: AgentKind) => usePreferences.getState().defaultProviders[agent] ?? null
  const profiles = useCore((state) => state.agentProfiles)
  const key = squad?.id ?? 'new'
  const running = useCore((state) => Boolean(squad && Object.values(state.tasks).some((task) => task.squadId === squad.id && task.status === 'running')))
  const [restored] = useState(() => squadDrafts.get(key))
  const [name, setName] = useState(restored?.name ?? squad?.name ?? '')
  const [description, setDescription] = useState(restored?.description ?? squad?.description ?? '')
  const [instructions, setInstructions] = useState(restored?.instructions ?? squad?.instructions ?? '')
  const [members, setMembers] = useState<SquadMember[]>(() => restored?.members ?? squad?.members ?? defaultSquadMembers(installed, defaultProvider, {
    leader: t('SquadWorkPanel.leader'), leaderRole: t('Squads.breakDownWorkCoordinateDevelopmentAndReviewSummarize'),
    developer: t('Squads.development'), developerRole: t('Squads.implementFeaturesAndRunRelevantChecksAndTests'),
    reviewer: t('ConversationChat.review'), reviewerRole: t('Squads.reviewCorrectnessEdgeCasesAndCodeQualityReport')
  }))
  const [leaderId, setLeaderId] = useState(restored?.leaderId ?? squad?.leaderId ?? members[0]!.id)
  useEffect(() => {
    squadDrafts.set(key, { name, description, instructions, members, leaderId })
  }, [key, name, description, instructions, members, leaderId])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const effectiveMembers = resolveSquadMembers(members, profiles)
  const resolved = { members: effectiveMembers, leaderId }
  const readOnlyIssue = squadReadOnlyIssues(resolved)[0] ?? null
  const profileIssue = squadProfileIssues({ members }, profiles)[0] ?? null
  const rosterIssue = squadRosterIssueText(resolved)
  const saveError = error ?? (profileIssue || readOnlyIssue ? t('Squads.checkSquadConfiguration') : rosterIssue)
  const change = (next: SquadMember) => {
    setMembers(members.map((each) => each.id === next.id ? next : each))
    setError(null)
  }
  const editor = (member: SquadMember) => (
    <MemberEditor key={member.id} member={member} leader={member.id === leaderId} agents={installed} providersSupported={providersSupported} disabled={busy}
      onChange={change}
      // Changing the host never changes either member's capability.
      onLead={() => { setLeaderId(member.id); setError(null) }}
      onRemove={() => { setError(null); setMembers(members.filter((each) => each.id !== member.id)) }} />
  )
  const add = () => {
    const member = defaultAddedMember(installed, defaultProvider, nextSquadMemberName(effectiveMembers))
    setMembers([...members, member])
  }
  const save = async () => {
    if (profileIssue || readOnlyIssue || rosterIssue) return
    const parsed = SquadFields.safeParse({ name, description, instructions, members: effectiveMembers, leaderId })
    if (!parsed.success) {
      const issue = parsed.error.issues[0]
      const reason: unknown = issue?.code === 'custom' ? issue.params?.reason : undefined
      setError(typeof reason === 'string' ? reasonText(reason, issue?.message ?? '') : issue?.message ?? t('Squads.checkSquadConfiguration'))
      return
    }
    setBusy(true); setError(null)
    const saved = await saveSquad(parsed.data, squad?.id)
    setBusy(false)
    if (saved) { squadDrafts.delete(key); onDone(true) }
    else setError(useCore.getState().error)
  }
  return (
    <form className="squad-page-body squad-editor-form" onSubmit={(event) => { event.preventDefault(); void save() }}>
      <fieldset className="squad-fields" disabled={busy}>
        <label className="squad-field">{tr('Squads.squadName', { value1: <input className="input" autoFocus={!squad} value={name} maxLength={200} required placeholder={t('Squads.forExampleWebsiteTeam')} onChange={(event) => setName(event.target.value)} /> })}</label>
        <label className="squad-field">{tr('Squads.shortDescription', { value1: <input className="input" value={description} maxLength={2000} placeholder={t('Squads.whatThisSquadDoesShownInTheSquad')} onChange={(event) => setDescription(event.target.value)} /> })}</label>
      </fieldset>
      <section className="squad-block" aria-label={t('Squads.teamMembers')}>
        <h3>{t('Squads.teamMembers')}</h3>
        <p className="muted squad-block-hint">{t('Squads.memberRulesShort')}</p>
        <div className="squad-member-table">
          <ul className="squad-member-lines squad-editor-members" data-provider={providersSupported || undefined}><MemberHeaders providersSupported={providersSupported} />{effectiveMembers.map(editor)}</ul>
        </div>
        <button type="button" className="link-button squad-add" disabled={busy} onClick={add}>{t('Squads.addMember')}</button>
      </section>
      <section className="squad-block" aria-label={t('Squads.instructionsForTheLeader')}>
        <label className="squad-field"><span><b>{t('Squads.instructionsForTheLeader')}</b> <span className="muted">{t('Squads.optional')}</span></span>
          <textarea className="input" value={instructions} maxLength={10000} rows={2} disabled={busy} placeholder={t('Squads.assignmentRulesCollaborationAndAcceptanceCriteriaReadBy')} onChange={(event) => setInstructions(event.target.value)} />
        </label>
      </section>
      {saveError && <p className="modal-error" role="alert">{saveError}{error && <SupportActions error={error} />}</p>}
      {running && <p className="muted squad-footnote">{t('Squads.runningTasksKeepTheirStartupConfigurationChangesHere')}</p>}
      <footer className="squad-editor-footer">
        <button type="button" className="button ghost" disabled={busy} onClick={() => { squadDrafts.delete(key); onDone(false) }}>{t('ChatCommandSettings.cancel')}</button>
        <button className="button primary" type="submit" data-tooltip={squad ? t('Squads.runningTasksKeepTheirStartupConfigurationChangesHere') : undefined} disabled={busy || Boolean(readOnlyIssue || profileIssue || rosterIssue)}>{busy ? t('SourceSettingsSection.saving') : squad ? t('FileEditor.save') : t('Squads.createSquad')}</button>
      </footer>
    </form>
  )
}

function SquadPage({ squad }: { squad: Squad }) {
  const [editing, setEditing] = useState(() => squadDrafts.has(squad.id))
  return (
    <>
      <PageHeader title={editing ? t('Squads.edit_1926', { value1: squad.name }) : squad.name} description={editing ? null : squad.description || null} back
        actions={editing ? null : <OverviewActions squad={squad} onEdit={() => setEditing(true)} />} />
      {editing ? <SquadEditor squad={squad} onDone={() => setEditing(false)} /> : <SquadOverview squad={squad} />}
    </>
  )
}

function PageHeader({ title, description, back, actions = null }: { title: string; description: string | null; back: boolean; actions?: ReactNode }) {
  return <AgentsPageHeader title={title} description={description} back={back ? { label: t('Squads.backToSquadList'), onClick: () => selectSquad(null) } : undefined} actions={actions} />
}

export function SquadsView() {
  const selected = useCore((state) => state.selectedSquadId)
  const draft = useCore((state) => state.squadDraft)
  const squad = useCore((state) => (selected ? state.squads[selected] ?? null : null))
  return (
    <section className="worktrees-page agents-page squads-page" aria-label={t('Squads.developmentSquads')}>
      {draft ? (
        <>
          <PageHeader title={t('Squads.newDevelopmentSquad')} description={null} back />
          <SquadEditor key="new" squad={null} onDone={(saved) => { if (!saved) selectSquad(null) }} />
        </>
      ) : squad ? (
        <SquadPage key={squad.id} squad={squad} />
      ) : (
        <>
          <PageHeader title={t('Squads.developmentSquads')} description={null} back={false}
            actions={<button type="button" className="button primary" onClick={() => selectSquad(null, true)}>{tr('Squads.newSquad_1931', { value1: <PlusIcon /> })}</button>} />
          <SquadList />
        </>
      )}
    </section>
  )
}
