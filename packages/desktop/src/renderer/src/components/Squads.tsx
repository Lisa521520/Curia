// Modified for Curia; see MODIFICATIONS.md.
import { SupportActions } from './ContactAuthor'
import { t, tr } from '../i18n'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { agentSupportsReadOnly, forChannels, AgentKind, SquadFields, resolveLinkedSquadMember, squadReadOnlyIssues, type Squad, type SquadMember } from '@antumi/protocol'
import { perform, refreshEnvironment, selectSquad, setSettingsOpen, useCore, useSquadsSupported } from '../core-store'
import { useAgentChoices } from '../installed-agents'
import { discussionModelId } from '../discussion-model-identity'
import { providerFor } from '../model-provider-choice'
import { agentLabel, reasonText } from '../labels'
import { defaultAddedMember, defaultSquadMembers, nextSquadMemberName, resolveSquadMembers, resolveSquadRoster, saveSquad, squadProfileIssues, squadProfileIssueText, squadReadOnlyIssueText, squadRosterIssueText } from '../squads'
import { adoptSquadFields, clearSquadDraft, emptySquadEditFields, finishSquadSave, readSquadDraft, recordSquadDraft, sameSquadEditFields, squadDraftSync, squadEditFields, type SquadEditFields } from '../squad-drafts'
import { ArchiveIcon, CloseIcon, PencilIcon, PlusIcon, RevertIcon, SquadIcon } from './icons'
import { ModelBrandIcon } from './ModelBrandIcon'
import { TeamAvatarGlyph, TeamAvatar } from './AgentAvatar'
import { AgentAvatarPicker } from './AgentAvatarPicker'
import { automaticTeamAvatarPreview, isAvatarId } from '../agent-avatar-assignment'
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

// The squads live on a page of their own, opened from here; the sidebar keeps no list of them.
export function SquadsEntry() {
  const supported = useSquadsSupported()
  const profilesSupported = useCore((state) => state.rpc?.features.includes('agent-profiles') ?? false)
  const open = useCore((state) => state.section === 'squads' && !state.worktreesOpen)
  if (!supported && !profilesSupported) return null
  return (
    <>
      <button type="button" className="inbox-entry sidebar-squads" aria-current={open} aria-label={t(profilesSupported ? 'AgentProfiles.title' : 'ChatPlan.squad')} data-tooltip={t(profilesSupported ? 'AgentProfiles.title' : 'ChatPlan.squad')} data-tooltip-side="right" onClick={() => { selectSquad(null); if (profilesSupported) useCore.setState({ agentProfilesTab: 'profiles' }) }}>
        <SquadIcon />
        <span className="sidebar-navigation-label">{t(profilesSupported ? 'AgentProfiles.title' : 'ChatPlan.squad')}</span>
      </button>
      {profilesSupported && <SidebarPinnedAgents />}
    </>
  )
}

const leaderOf = (squad: Pick<Squad, 'members' | 'leaderId'>) => squad.members.find((member) => member.id === squad.leaderId) ?? null

// A new team starts only from agents the scan confirmed. defaultSquadMembers falls back to claude
// for the read-only lead and reviewer when none of the scanned agents can take one; keep those
// seats on a scanned agent instead, so the editor says why that agent cannot lead or review rather
// than writing an unconfirmed engine. Only the developer seat takes a scanned agent as development.
export function scannedSquadMembers(installed: readonly AgentKind[], providerFor: (agent: AgentKind) => string | null, labels: {
  leader: string; leaderRole: string; developer: string; developerRole: string; reviewer: string; reviewerRole: string
}, createId: () => string = () => crypto.randomUUID()): SquadMember[] {
  if (installed.length === 0) return []
  if (installed.some(agentSupportsReadOnly)) return defaultSquadMembers(installed, providerFor, labels, createId)
  const agent = installed[0]!
  const seat = (name: string, role: string, capability: 'readOnly' | 'develop'): SquadMember => ({ id: createId(), name, agent, modelProvider: providerFor(agent), model: null, effort: null, role, capability })
  return [seat(labels.leader, labels.leaderRole, 'readOnly'), seat(labels.developer, labels.developerRole, 'develop'), seat(labels.reviewer, labels.reviewerRole, 'develop')]
}

function capabilityText(member: SquadMember, leader: boolean): string {
  if (leader) return t(member.capability === 'develop' ? 'Squads.leaderDevelop' : 'Squads.leaderReadOnly')
  return member.capability === 'develop' ? t('Squads.developmentTesting') : t('Squads.readOnlyAnalysis')
}

// What a member runs on, in a line: the agent, its model (or the agent's default) and effort.
function engineText(member: SquadMember, model: string | null | undefined): string {
  return [agentLabel(member.agent), discussionModelId(member.agent, model) ?? t('ChatPicker.defaultModel'), member.effort && member.effort !== 'off' ? effortLabel(member.effort) : null].filter(Boolean).join(' · ')
}

type Tab = 'active' | 'archived'

function SquadList({ onOpen }: { onOpen: (id: string, editing: boolean) => void }) {
  const squads = useCore((state) => state.squads)
  const all = Object.values(squads).sort((a, b) => b.updatedAt - a.updatedAt)
  const archived = all.filter((squad) => squad.archivedAt !== null)
  const [tab, setTab] = useState<Tab>('active')
  const tabsId = useId()
  const shown = tab === 'archived' ? archived : all.filter((squad) => squad.archivedAt === null)
  return (
    <section className="squads-section" aria-label={t('Squads.developmentSquads')}>
      <div className="squads-tabs">
        <span id={tabsId} className="visually-hidden">{t('Common.show')}</span>
        <Segmented sliding labelId={tabsId} value={tab} options={[{ value: 'active', label: t('Squads.activeTab') }, { value: 'archived', label: t('ConversationList.archived') }]} onChange={setTab} />
      </div>
      {shown.length === 0
        ? <p className="worktrees-empty muted">{t(tab === 'archived' ? 'Squads.noArchivedSquads' : 'Squads.noActiveSquads')}</p>
        : <ul className="agent-management-list squad-management-list">{shown.map((squad) => <SquadRow key={squad.id} squad={squad} onOpen={onOpen} />)}</ul>}
    </section>
  )
}

// A squad at a glance: its name, purpose and members.
function SquadRow({ squad, onOpen }: { squad: Squad; onOpen: (id: string, editing: boolean) => void }) {
  const providers = useCore((state) => state.modelProviders)
  const profiles = useCore((state) => state.agentProfiles)
  const resolved = { ...squad, members: resolveSquadRoster(squad, profiles) }
  const leader = leaderOf(resolved)
  const members = leader ? [leader, ...resolved.members.filter((member) => member !== leader)] : resolved.members
  const unsupported = squadReadOnlyIssues(resolved).length > 0
  const profileIssue = squadProfileIssues(squad, profiles)[0]
  const rosterIssue = squadRosterIssueText(resolved)
  const { busy, archive } = useSquadArchive(squad)
  const archived = squad.archivedAt !== null
  return (
    <li>
      <article className="agent-management-row squad-management-row" data-archived={archived || undefined}>
        <button type="button" className="agent-management-identity" onClick={() => onOpen(squad.id, false)} title={t('AgentProfiles.details')}>
          <span className="agent-management-avatar squad-management-avatar" aria-hidden="true"><TeamAvatar id={squad.id} /></span>
          <span className="agent-management-main">
            <strong className="agent-management-name">{squad.name}</strong>
            {squad.description && <span className="agent-management-description" title={squad.description}>{squad.description}</span>}
          </span>
        </button>
        <div className="agent-management-meta squad-management-meta">
          <div className="squad-management-members">
            {members.map((member) => {
              const model = member.model ?? providerFor(providers, member.modelProvider, member.agent)?.defaultModel
              return <span key={member.id} className="squad-management-member" data-lead={member === leader || undefined} title={`${member.name} · ${engineText(member, model)}`}>
                <ModelBrandIcon agent={member.agent} model={model} />{member.name}
              </span>
            })}
          </div>
          {(unsupported || profileIssue || rosterIssue) && <div className="squad-management-issues">
            {unsupported && <span className="squad-tag" data-kind="error">{t('Squads.readOnlyUnsupportedTag')}</span>}
            {(profileIssue || rosterIssue) && <span className="squad-tag" data-kind="error" title={profileIssue ? squadProfileIssueText(profileIssue) : rosterIssue ?? undefined}>{t('Squads.checkSquadConfiguration')}</span>}
          </div>}
        </div>
        <div className="agent-management-actions">
          <button type="button" className="button" onClick={() => onOpen(squad.id, false)}>{t('AgentProfiles.details')}</button>
          {!archived && <button type="button" className="tool-button" aria-label={t('Squads.edit', { value1: '' })} data-tooltip={t('Squads.edit', { value1: '' })} onClick={() => onOpen(squad.id, true)}><PencilIcon /></button>}
          <button type="button" className="tool-button" aria-label={t(archived ? 'Squads.restoreSquad' : 'Squads.archiveSquad')} data-tooltip={t(archived ? 'Squads.restoreSquad' : 'Squads.archiveSquad')} disabled={busy} onClick={() => void archive()}>{archived ? <RevertIcon /> : <ArchiveIcon />}</button>
        </div>
      </article>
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

function useSquadArchive(squad: Squad) {
  const [busy, setBusy] = useState(false)
  const archived = squad.archivedAt !== null
  const archive = async () => {
    setBusy(true)
    const changed = await perform((rpc) => rpc.call('squads.archive', { id: squad.id, archived: !archived }))
    if (changed) useCore.setState((state) => ({ squads: { ...state.squads, [changed.id]: changed } }))
    setBusy(false)
  }
  return { busy, archive }
}

function OverviewActions({ squad, onEdit }: { squad: Squad; onEdit: () => void }) {
  const { busy, archive } = useSquadArchive(squad)
  const archived = squad.archivedAt !== null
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
function MemberHeaders({ showProvider }: { showProvider: boolean }) {
  return <li className="squad-member-head" aria-hidden="true">
    <span>{t('Squads.memberSource')}</span>
    <span>{t('AgentProfiles.name')}</span>
    <span>{t('Squads.memberEngine')}</span>
    {showProvider && <span>{t('ProviderPicker.provider')}</span>}
    <span>{t('AgentModelPicker.model')}</span>
    <span>{t('Squads.capability_1905')}</span>
    <span>{t('SquadWorkPanel.leader')}</span>
  </li>
}

function MemberEditor({ member, leader, agents, agentsConfirmed, providersSupported, showProvider, disabled, onChange, onLead, onRemove }: {
  member: SquadMember; leader: boolean; agents: readonly AgentKind[]; agentsConfirmed: boolean; providersSupported: boolean; showProvider: boolean; disabled: boolean
  onChange(member: SquadMember): void; onLead(): void; onRemove(): void
}) {
  const profiles = useCore((state) => state.agentProfiles)
  const linked = Boolean(member.profileId)
  const profile = member.profileId ? profiles[member.profileId] : null
  const bindingIssue = squadProfileIssues({ members: [member] }, profiles)[0]
  const effectiveAgent = member.agent
  const effectiveModel = member.model
  const effectiveEffort = member.effort
  // DSH runs on its own configuration: ignore a Curia provider left on an old squad member.
  const modelProvider = effectiveAgent === 'dsh' ? null : member.modelProvider ?? null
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
        <header className="squad-member-editor-heading">
          <div className="squad-member-editor-identity">
            <span className="squad-member-icon"><ModelBrandIcon agent={effectiveAgent} model={effectiveModel} /></span>
            <strong>{member.name.trim() || t('AgentProfiles.name')}</strong>
          </div>
          <div className="squad-member-editor-actions">
          <label className="squad-field squad-host-choice"><span className="squad-column-label">{t('SquadWorkPanel.leader')}</span>
            <input type="radio" name="squad-host" aria-label={t('Squads.hostChoice', { name: member.name })} checked={leader}
              disabled={disabled || (!leader && !supportsReadOnly)} onChange={onLead}
              title={!supportsReadOnly ? t('Squads.cannotLeadReadOnlyUnsupported', { agent: agentLabel(effectiveAgent) }) : t('Squads.makeLeader')} />
          </label>
          {!leader && <span className="squad-member-actions">
            <button type="button" className="tool-button squad-remove-member" disabled={disabled} aria-label={t('ChatQuoteCards.remove')} data-tooltip={t('ChatQuoteCards.remove')} onClick={onRemove}><CloseIcon /></button>
          </span>}
          </div>
        </header>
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
                  description: unavailable ? t('Squads.leaderReadOnlyUnsupportedOption') : !agentsConfirmed || agents.includes(agent) ? null : t('AgentPicker.notInstalled') }
              })}
              onChange={(value) => {
                const parsed = AgentKind.safeParse(value)
                if (parsed.success && parsed.data !== member.agent) onChange({ ...member, agent: parsed.data, model: null, effort: null, modelProvider: null })
              }} />
          </div>
          {showProvider && (effectiveAgent === 'dsh' ? <div className="squad-field" aria-hidden="true" /> : <div className="squad-field"><span className="squad-column-label">{t('ProviderPicker.provider')}</span><ProviderPicker agent={effectiveAgent} value={modelProvider} disabled={linked} size="field" placement="below" onChange={(value) => onChange({ ...member, modelProvider: value, model: null, effort: null })} /></div>)}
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

        </div>
        {bindingIssue && <p className="modal-error" role="alert">{squadProfileIssueText(bindingIssue)}</p>}
        {readOnlyUnsupported && <p className="modal-error" role="alert">{t(leader ? 'Squads.leaderReadOnlyUnsupportedHint' : 'Squads.capabilityReadOnlyUnsupported', { agent: agentLabel(effectiveAgent) })}</p>}
        <div className="squad-member-role-row">
          <label className="squad-field">{tr('Squads.roleDescription', { value1: <textarea className="input" value={member.role} disabled={linked} maxLength={2000} rows={1} placeholder={t('Squads.responsibilitiesExpertiseAndDeliveryRequirements')} onChange={(event) => onChange({ ...member, role: event.target.value })} /> })}</label>

        </div>
      </fieldset>
    </li>
  )
}

export function SquadEditor({ squad, onDone }: { squad: Squad | null; onDone: (saved: boolean) => void }) {
  const { agents: installed, scanning, failed, scansAgents } = useAgentChoices()
  const providersSupported = useCore((state) => state.rpc?.features.includes('provider-selection-v2') ?? false)
  const defaultProvider = (agent: AgentKind) => agent === 'dsh' ? null : usePreferences.getState().defaultProviders[agent] ?? null
  const profiles = useCore((state) => state.agentProfiles)
  const squads = useCore((state) => state.squads)
  const key = squad?.id ?? 'new'
  const running = useCore((state) => Boolean(squad && Object.values(state.tasks).some((task) => task.squadId === squad.id && task.status === 'running')))
  const [initial] = useState(() => {
    // A new team's draft lives under 'new' while this editor is unmounted by the roles tab.
    const draft = readSquadDraft(key, squad?.updatedAt ?? 0)
    if (draft) return { fields: draft, base: draft.base, baseUpdatedAt: draft.baseUpdatedAt }
    const fields = squad ? squadEditFields(squad) : emptySquadEditFields()
    return { fields, base: fields, baseUpdatedAt: squad?.updatedAt ?? 0 }
  })
  const [baseUpdatedAt, setBaseUpdatedAt] = useState(initial.baseUpdatedAt)
  const [baseFields, setBaseFields] = useState<SquadEditFields>(initial.base)
  const [name, setName] = useState(initial.fields.name)
  const [avatarId, setAvatarId] = useState(initial.fields.avatarId)
  const automaticAvatar = automaticTeamAvatarPreview(squads, squad?.id ?? 'draft:team')
  const avatarPreview = isAvatarId(avatarId) ? avatarId : automaticAvatar
  const [description, setDescription] = useState(initial.fields.description)
  const [instructions, setInstructions] = useState(initial.fields.instructions)
  const memberLabels = {
    leader: t('SquadWorkPanel.leader'), leaderRole: t('Squads.breakDownWorkCoordinateDevelopmentAndReviewSummarize'),
    developer: t('Squads.development'), developerRole: t('Squads.implementFeaturesAndRunRelevantChecksAndTests'),
    reviewer: t('ConversationChat.review'), reviewerRole: t('Squads.reviewCorrectnessEdgeCasesAndCodeQualityReport')
  }
  // A new team starts from the scan's agents; while the scan is unsettled no unconfirmed agent is
  // written, and an existing team keeps its own members. A core that cannot scan keeps the old list.
  const scanBlocksNewAgents = scansAgents && (scanning || failed || installed.length === 0)
  const membersReady = !scansAgents || (!scanning && !failed && installed.length > 0)
  const newTeamMembers = () => scansAgents ? scannedSquadMembers(installed, defaultProvider, memberLabels) : defaultSquadMembers(installed, defaultProvider, memberLabels)
  const [members, setMembers] = useState<SquadMember[]>(() => {
    if (squad) return initial.fields.members
    if (initial.fields.members.length) return initial.fields.members
    return membersReady ? newTeamMembers() : []
  })
  const [leaderId, setLeaderId] = useState(initial.fields.leaderId || members[0]?.id || '')
  const [seededMembers, setSeededMembers] = useState(() => Boolean(squad) || Boolean(initial.fields.members.length) || membersReady)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // A save core refused because a newer revision exists; the draft stays at its old base until reload.
  const [staleSave, setStaleSave] = useState(false)
  const [serverCopy, setServerCopy] = useState<Squad | null>(null)
  const localFields: SquadEditFields = { name, description, instructions, members, leaderId, avatarId }
  const dirty = !sameSquadEditFields(localFields, baseFields)
  const finished = useRef(false)
  // An external edit bumps updatedAt: clean local values adopt the server copy, while unsaved
  // local values stay at their original base and block saving until explicitly reloaded.
  const sync = squadDraftSync(squad, baseUpdatedAt, dirty)
  const conflicted = (sync === 'conflict' || staleSave) && !finished.current
  const applyServer = (next: Squad) => {
    const server = adoptSquadFields(key, next)
    setBaseUpdatedAt(next.updatedAt)
    setBaseFields(server)
    setName(server.name)
    setDescription(server.description)
    setInstructions(server.instructions)
    setMembers(server.members)
    setLeaderId(server.leaderId)
    setAvatarId(server.avatarId)
    setError(null)
    setStaleSave(false)
    setServerCopy(null)
  }
  // A new team opened while the scan was running gets its defaults once the scan confirms agents;
  // once seeded, removing every member stays the user's own doing rather than refilling the seats.
  useEffect(() => {
    if (seededMembers || !membersReady) return
    const defaults = newTeamMembers()
    if (defaults.length === 0) return
    setSeededMembers(true)
    setMembers(defaults)
    setLeaderId(defaults[0]!.id)
  }, [seededMembers, membersReady, installed])
  // Adopt a newer server revision only when there are no local edits to lose.
  useEffect(() => {
    if (sync === 'adopt-server' && squad) applyServer(squad)
  }, [sync, squad, key])
  // The autosave path keeps the base captured when the editor opened and never promotes the
  // draft to a newer revision; a conflict leaves the stale draft at that old base.
  useEffect(() => {
    if (finished.current || sync !== 'current') return
    recordSquadDraft(key, { ...localFields, base: baseFields, baseUpdatedAt }, squad?.updatedAt ?? 0)
  }, [key, sync, name, description, instructions, members, leaderId, avatarId, baseFields, baseUpdatedAt, squad?.updatedAt])
  const effectiveMembers = resolveSquadMembers(members, profiles)
  // DSH runs on its own configuration; the column exists only when some member can pick a Curia provider.
  const showProviderColumn = providersSupported && effectiveMembers.some((member) => member.agent !== 'dsh')
  const resolved = { members: effectiveMembers, leaderId }
  const readOnlyIssue = squadReadOnlyIssues(resolved)[0] ?? null
  const profileIssue = squadProfileIssues({ members }, profiles)[0] ?? null
  const rosterIssue = squadRosterIssueText(resolved)
  // An empty new team while the scan is unsettled is not a roster error: its defaults are on the way.
  const scanBlocksRoster = members.length === 0 && scanBlocksNewAgents
  const saveError = error ?? (scanBlocksRoster ? null : profileIssue || readOnlyIssue ? t('Squads.checkSquadConfiguration') : rosterIssue)
  const agentsConfirmed = !scansAgents || (!scanning && !failed)
  const change = (next: SquadMember) => {
    setMembers(members.map((each) => each.id === next.id ? next : each))
    setError(null)
  }
  const editor = (member: SquadMember) => (
    <MemberEditor key={member.id} member={member} leader={member.id === leaderId} agents={installed} agentsConfirmed={agentsConfirmed} providersSupported={providersSupported} showProvider={showProviderColumn} disabled={busy}
      onChange={change}
      // Changing the host never changes either member's capability.
      onLead={() => { setLeaderId(member.id); setError(null) }}
      onRemove={() => { setError(null); setMembers(members.filter((each) => each.id !== member.id)) }} />
  )
  const add = () => {
    if (scanBlocksNewAgents || busy) return
    const member = defaultAddedMember(installed, defaultProvider, nextSquadMemberName(effectiveMembers))
    setMembers([...members, member])
  }
  const reloadLatest = () => {
    if (!squad || busy) return
    applyServer(serverCopy ?? squad)
  }
  const save = async () => {
    if (busy || sync !== 'current' || staleSave) return
    if (scanBlocksRoster || profileIssue || readOnlyIssue || rosterIssue) return
    const parsed = SquadFields.safeParse({ name, description, instructions, members: effectiveMembers, leaderId, ...(avatarId !== undefined ? { avatarId } : {}) })
    if (!parsed.success) {
      const issue = parsed.error.issues[0]
      const reason: unknown = issue?.code === 'custom' ? issue.params?.reason : undefined
      setError(typeof reason === 'string' ? reasonText(reason, issue?.message ?? '') : issue?.message ?? t('Squads.checkSquadConfiguration'))
      return
    }
    setBusy(true); setError(null)
    const outcome = await saveSquad(parsed.data, squad?.id, baseUpdatedAt)
    setBusy(false)
    if (outcome.status === 'saved') {
      const saved = outcome.squad
      finished.current = true
      finishSquadSave(key, true)
      setBaseUpdatedAt(saved.updatedAt)
      setBaseFields(squadEditFields(saved))
      if (isAvatarId(avatarId) && saved.avatarId !== avatarId) useCore.setState({ error: t('AgentAvatar.unsupported') })
      onDone(true)
    }
    else if (outcome.status === 'conflict') {
      finishSquadSave(key, false)
      setError(null)
      // With no local edits there is nothing to lose: adopt the fetched revision at once. Otherwise
      // keep the draft at its old base and hold saving until the user reloads.
      if (!dirty && outcome.latest) applyServer(outcome.latest)
      else { setStaleSave(true); setServerCopy(outcome.latest) }
    }
    else {
      finishSquadSave(key, false)
      setError(useCore.getState().error)
    }
  }
  return (
    <form className="squad-page-body squad-editor-form" onSubmit={(event) => { event.preventDefault(); void save() }}>
      <header className="squad-avatar-summary">
        <span className="squad-identity-avatar"><TeamAvatarGlyph index={avatarPreview} /></span>
        <strong>{name.trim() || t('Squads.newDevelopmentSquad')}</strong>
        <AgentAvatarPicker kind="team" teamId={squad?.id} selection={avatarId} preview={automaticAvatar} disabled={busy} onChange={setAvatarId} />
      </header>
      <fieldset className="squad-fields" disabled={busy}>
        <label className="squad-field">{tr('Squads.squadName', { value1: <input className="input" autoFocus={!squad} value={name} maxLength={200} required placeholder={t('Squads.forExampleWebsiteTeam')} onChange={(event) => setName(event.target.value)} /> })}</label>
        <label className="squad-field">{tr('Squads.shortDescription', { value1: <input className="input" value={description} maxLength={2000} placeholder={t('Squads.whatThisSquadDoesShownInTheSquad')} onChange={(event) => setDescription(event.target.value)} /> })}</label>
      </fieldset>
      <section className="squad-block" aria-label={t('Squads.teamMembers')}>
        <h3>{t('Squads.teamMembers')}</h3>
        <p className="muted squad-block-hint">{t('Squads.memberRulesShort')}</p>
        {scanning && <p className="muted squad-block-hint" role="status">{t('ConversationDraft.scanningAgents')}</p>}
        {failed && <p className="muted squad-block-hint" role="alert">{t('ConversationDraft.agentsScanFailed')}<button type="button" className="link-button" onClick={() => void refreshEnvironment()}>{t('Common.retry')}</button></p>}
        {!scanning && !failed && scansAgents && installed.length === 0 && <p className="muted squad-block-hint" role="status">{t('ConversationDraft.noAgentsFound')}<button type="button" className="link-button" onClick={() => setSettingsOpen(true, 'agents')}>{t('ConversationDraft.checkAgentsInSettings')}</button></p>}
        <div className="squad-member-table">
          <ul className="squad-member-lines squad-editor-members" data-provider={showProviderColumn || undefined}><MemberHeaders showProvider={showProviderColumn} />{effectiveMembers.map(editor)}</ul>
        </div>
        <button type="button" className="link-button squad-add" disabled={busy || scanBlocksNewAgents} onClick={add}>{t('Squads.addMember')}</button>
      </section>
      <section className="squad-block" aria-label={t('Squads.instructionsForTheLeader')}>
        <label className="squad-field"><span><b>{t('Squads.instructionsForTheLeader')}</b> <span className="muted">{t('Squads.optional')}</span></span>
          <textarea className="input" value={instructions} maxLength={10000} rows={2} disabled={busy} placeholder={t('Squads.assignmentRulesCollaborationAndAcceptanceCriteriaReadBy')} onChange={(event) => setInstructions(event.target.value)} />
        </label>
      </section>
      {conflicted && <p className="modal-error" role="alert">
        {t('Squads.draftConflict')}{' '}
        <button type="button" className="link-button" disabled={busy} onClick={reloadLatest}>{t('ConfirmDialog.discardAndReload')}</button>
      </p>}
      {saveError && <p className="modal-error" role="alert">{saveError}{error && <SupportActions error={error} />}</p>}
      {running && <p className="muted squad-footnote">{t('Squads.runningTasksKeepTheirStartupConfigurationChangesHere')}</p>}
      <footer className="squad-editor-footer">
        <button type="button" className="button ghost" disabled={busy} onClick={() => { finished.current = true; clearSquadDraft(key); onDone(false) }}>{t('Common.cancel')}</button>
        <button className="button primary" type="submit" data-tooltip={squad ? t('Squads.runningTasksKeepTheirStartupConfigurationChangesHere') : undefined} disabled={busy || sync !== 'current' || staleSave || Boolean(readOnlyIssue || profileIssue || rosterIssue || scanBlocksRoster)}>{busy ? t('Common.saving') : squad ? t('FileEditor.save') : t('Squads.createSquad')}</button>
      </footer>
    </form>
  )
}

function SquadPage({ squad, initialEditing = false }: { squad: Squad; initialEditing?: boolean }) {
  const [editing, setEditing] = useState(() => initialEditing || readSquadDraft(squad.id, squad.updatedAt) !== undefined)
  return (
    <>
      <PageHeader title={editing ? t('Squads.edit_1926', { value1: squad.name }) : squad.name} description={editing ? null : squad.description || null} back identity={editing ? undefined : <span className="squad-identity-avatar"><TeamAvatar id={squad.id} /></span>}
        actions={editing ? null : <OverviewActions squad={squad} onEdit={() => setEditing(true)} />} />
      {editing ? <SquadEditor squad={squad} onDone={() => setEditing(false)} /> : <SquadOverview squad={squad} />}
    </>
  )
}

function PageHeader({ title, description, back, actions = null, identity }: { title: string; description: string | null; back: boolean; actions?: ReactNode; identity?: ReactNode }) {
  return <AgentsPageHeader title={title} description={description} identity={identity} back={back ? { label: t('Squads.backToSquadList'), onClick: () => selectSquad(null) } : undefined} actions={actions} />
}

export function SquadsView() {
  const selected = useCore((state) => state.selectedSquadId)
  const draft = useCore((state) => state.squadDraft)
  const squad = useCore((state) => (selected ? state.squads[selected] ?? null : null))
  const [editOnOpen, setEditOnOpen] = useState<string | null>(null)
  useEffect(() => { if (!selected) setEditOnOpen(null) }, [selected])
  const open = (id: string, editing: boolean) => {
    setEditOnOpen(editing ? id : null)
    selectSquad(id)
  }
  return (
    <section className="management-inner agents-page squads-page" aria-label={t('Squads.developmentSquads')}>
      {draft ? (
        <>
          <PageHeader title={t('Squads.newDevelopmentSquad')} description={null} back />
          <SquadEditor key="new" squad={null} onDone={(saved) => { if (!saved) selectSquad(null) }} />
        </>
      ) : squad ? (
        <SquadPage key={squad.id} squad={squad} initialEditing={editOnOpen === squad.id} />
      ) : (
        <>
          <PageHeader title={t('Squads.developmentSquads')} description={null} back={false}
            actions={<button type="button" className="button primary" onClick={() => selectSquad(null, true)}>{tr('Squads.newSquad_1931', { value1: <PlusIcon /> })}</button>} />
          <SquadList onOpen={open} />
        </>
      )}
    </section>
  )
}
