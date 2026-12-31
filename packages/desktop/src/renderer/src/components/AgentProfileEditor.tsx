// Modified for Curia; see MODIFICATIONS.md.
import { SupportActions } from './ContactAuthor'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { agentDescriptor, agentSupportsReadOnly, AgentProfileFields, DELEGATION_MODES, forChannels, startModes, type AgentKind, type AgentProfile, type ChatModel, type DelegationMode, type SkillRef, type SkillRepo } from '@antumi/protocol'
import { useAgentCatalog } from '../agent-models'
import { agentProfileTemplateModel, agentProfileTemplateSeed, type AgentProfileTemplate } from '../agent-profile-templates'
import { perform, refreshEnvironment, setSettingsOpen, useAgentMemorySupported, useCore, useProfileDelegationModeSupported } from '../core-store'
import { useAgentChoices } from '../installed-agents'
import { discussionModelId } from '../discussion-model-identity'
import { agentLabel } from '../labels'
import { t } from '../i18n'
import { usePreferences } from '../preferences'
import { useAgentProfileDraft } from '../agent-profile-drafts'
import { askConfirm } from '../confirm-dialog'
import { AvatarGlyph } from './AgentAvatar'
import { AgentAvatarPicker } from './AgentAvatarPicker'
import { automaticAvatarPreview, isAvatarId } from '../agent-avatar-assignment'
import { BookmarkIcon, ChevronDownIcon, PersonIcon, PlugIcon, SlidersIcon } from './icons'
import { ModelBrandIcon } from './ModelBrandIcon'
import { AgentModelPicker } from './AgentModelPicker'
import { DiscussionModels } from './DiscussionModels'
import { ChatPicker } from './ChatPicker'
import { permissionOptions, modeTone } from './ChatOptionsBar'
import { ProviderPicker } from './ProviderPicker'
import { GroupedChecklist } from './GroupedChecklist'
import type { ChecklistGroup } from '../grouped-checklist'
import { AgentMemories } from './AgentMemories'
import { useAgentMemories } from '../agent-memories'
import './agent-profile-editor.css'

// A skill as the checklist names it, and the skills of each repository as its groups.
const skillId = (ref: SkillRef) => `${ref.repo}/${ref.skill}`
function skillGroups(repos: readonly SkillRepo[]): ChecklistGroup[] {
  return repos.flatMap((repo) => {
    const items = repo.skills.filter((skill) => skill.problem === null).map((skill) => ({ id: skillId({ repo: repo.id, skill: skill.name }), label: skill.name, detail: skill.description }))
    return items.length > 0 ? [{ id: repo.id, label: repo.plugin?.name ?? repo.id, items }] : []
  })
}

// The skills picked, back from the checklist's names: one no longer installed keeps its reference.
function skillRefs(ids: readonly string[], repos: readonly SkillRepo[], current: readonly SkillRef[]): SkillRef[] {
  const known = new Map([...current, ...repos.flatMap((repo) => repo.skills.map((skill) => ({ repo: repo.id, skill: skill.name })))].map((ref) => [skillId(ref), ref]))
  return ids.flatMap((id) => known.get(id) ?? [])
}

// The modes a developing profile can be delegated in: those of its agent's that Curia may pick for
// it, with auto only where the model it would run on takes it (Claude's auto is the model's).
export const delegationModes = (agent: AgentKind, model?: ChatModel | null): DelegationMode[] =>
  DELEGATION_MODES.filter((mode) => mode in agentDescriptor(agent).modes && (mode !== 'auto' || startModes(agent, model ?? undefined).includes('auto')))
const CALLER_MODE = 'caller'
// Where a mode the agent or its model does not offer falls: from it down the order core's
// delegatedMode() falls in, most to least left to the agent.
const DELEGATION_FALLBACK = [...DELEGATION_MODES].reverse()

// The mode the editor shows and saves for a profile: one the agent or the model it would run on
// does not offer falls to the next mode down, as dispatch falls. Until the catalog answers, or for
// a model or mode it does not know, keep the saved mode rather than clear a valid auto.
export function normalizeDelegationMode(mode: DelegationMode | null | undefined, agent: AgentKind, model: ChatModel | null | undefined, modelsReady: boolean): DelegationMode | null | undefined {
  if (mode == null || !modelsReady || !model) return mode
  const allowed = delegationModes(agent, model)
  if (allowed.includes(mode)) return mode
  const from = DELEGATION_FALLBACK.indexOf(mode)
  if (from < 0) return mode
  return DELEGATION_FALLBACK.slice(from).find((each) => allowed.includes(each)) ?? null
}

// What the editor sends for a profile: the mode it shows, so an old auto the chosen model lacks is
// not saved back.
export function profileSaveFields(fields: AgentProfileFields, model: ChatModel | null | undefined, modelsReady: boolean): AgentProfileFields {
  return { ...fields, delegationMode: normalizeDelegationMode(fields.delegationMode, fields.agent, model, modelsReady) }
}

export type ProfileEditorSection = 'basics' | 'tools' | 'memory'

// initialSection: the one to open on, for whatever leads here about one of them.
export function AgentProfileEditor({ profile, seed, template, initialSection = 'basics', onSaved }: { profile: AgentProfile | null; seed: AgentProfileFields | null; template: AgentProfileTemplate | null; initialSection?: ProfileEditorSection; onSaved: (profile: AgentProfile) => void }) {
  const formId = useId()
  const { agents: installed, scanning, failed, scansAgents } = useAgentChoices()
  // A saved profile or a conversation's own agent is kept as it is; a new profile's default and a
  // template's pick only count once the scan has confirmed them.
  const ownAgent = profile !== null || (seed !== null && template === null)
  const draft = useAgentProfileDraft(profile, seed, template?.id, installed[0] ?? 'claude')
  const { fields, setFields: applyFields } = draft
  const scanBlocked = scansAgents && !ownAgent && !installed.includes(fields.agent)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Editing a field makes an earlier validation or save error stale.
  const setFields: typeof applyFields = useCallback((next: Parameters<typeof applyFields>[0]) => {
    setError(null)
    applyFields(next)
  }, [applyFields])
  const [picked, setSection] = useState<ProfileEditorSection>(initialSection)
  const [saved, setSaved] = useState(false)
  const profiles = useCore((state) => state.agentProfiles)
  const squads = useCore((state) => state.squads)
  const automaticAvatar = automaticAvatarPreview(profiles, profile?.id ?? `draft:${template?.id ?? seed?.name ?? 'blank'}`)
  const avatarPreview = isAvatarId(fields.avatarId) ? fields.avatarId : automaticAvatar
  const repos = useCore((state) => state.skillRepos)
  const servers = useCore((state) => state.mcpServers)
  const rawProvider = useCore((state) => state.modelProviders.find((item) => item.id === fields.modelProvider) ?? null)
  // DSH runs on its own configuration: ignore a legacy Curia provider recorded on an old DSH profile.
  const provider = fields.agent === 'dsh' ? null : rawProvider
  const hasProviders = fields.agent !== 'dsh' && agentDescriptor(fields.agent).capabilities.modelProviders.length > 0
  const providersSupported = useCore((state) => state.rpc?.features.includes('provider-selection-v2') ?? false)
  const modeSupported = useProfileDelegationModeSupported()
  const readOnlyUnsupported = fields.capability !== 'develop' && !agentSupportsReadOnly(fields.agent)
  const catalog = useAgentCatalog(readOnlyUnsupported || scanBlocked ? null : fields.agent, true, provider, fields.agent === 'dsh' ? null : fields.modelProvider)
  const effectiveModel = fields.model ?? catalog?.models.find((model) => model.isDefault)?.id
  const effectiveChatModel = catalog?.models.find((model) => model.id === effectiveModel)
  const modelModesReady = catalog != null
  const allowedDelegationModes = delegationModes(fields.agent, effectiveChatModel)
  // A saved auto the chosen model no longer takes reads (and saves) as the mode dispatch falls to.
  const delegationMode = normalizeDelegationMode(fields.delegationMode, fields.agent, effectiveChatModel, modelModesReady)
  // A mode kept because the catalog or model is not known yet still shows instead of a blank
  // control, but cannot be newly picked until a known model allows it.
  const shownDelegationModes = delegationMode && !allowedDelegationModes.includes(delegationMode) ? [...allowedDelegationModes, delegationMode] : allowedDelegationModes
  const quickPreference = usePreferences((state) => state.quickModels[fields.agent])
  const [modelPending, setModelPending] = useState(Boolean(template))
  // Once the scan answers, a new profile or template seed it did not confirm takes an agent it did.
  useEffect(() => {
    if (scanning || failed || !scansAgents || ownAgent || installed.includes(fields.agent) || installed.length === 0) return
    const next = template ? agentProfileTemplateSeed(template, installed).agent : installed[0]!
    setFields((current) => ({ ...current, agent: next, model: null, effort: null, modelProvider: null, delegationMode: current.delegationMode && delegationModes(next).includes(current.delegationMode) ? current.delegationMode : null }))
    if (template) setModelPending(true)
  }, [scanning, failed, scansAgents, ownAgent, installed, fields.agent, template, setFields])
  useEffect(() => {
    // A blocked agent's null catalog is not an answer: wait until the scan confirms which agent runs.
    if (!template || !modelPending || scanBlocked || catalog === undefined) return
    setFields((current) => ({ ...current, ...agentProfileTemplateModel(template, current.agent, catalog, provider?.smallModel ?? quickPreference, Boolean(provider)) }))
    setModelPending(false)
  }, [template, modelPending, scanBlocked, catalog, provider, quickPreference])
  const save = async () => {
    if (modelPending || readOnlyUnsupported || scanBlocked || busy) return
    if (!fields.name.trim()) { setError(t('ProfileEditor.nameRequired')); setSection('basics'); requestAnimationFrame(() => document.getElementById(`${formId}-name`)?.focus()); return }
    const cleaned = fields.agent === 'dsh' && fields.modelProvider
      ? { ...fields, modelProvider: null, ...(fields.model?.startsWith('["antumi-') ? { model: null, effort: null } : {}) }
      : fields
    const parsed = AgentProfileFields.safeParse({ ...profileSaveFields(cleaned, effectiveChatModel, modelModesReady), audience: profile?.audience ?? 'user' })
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? ''); return }
    setBusy(true); setError(null)
    const saved = await perform((rpc) => rpc.call('agentProfiles.save', { ...parsed.data, ...(profile ? { id: profile.id } : {}) }))
    setBusy(false)
    if (!saved) { setError(useCore.getState().error); return }
    useCore.setState((state) => ({ agentProfiles: { ...state.agentProfiles, [saved.id]: saved } }))
    const unsupportedAvatar = isAvatarId(fields.avatarId) && saved.avatarId !== fields.avatarId
    draft.commit(saved, saved.id)
    setSaved(true)
    if (unsupportedAvatar) setError(t('AgentAvatar.unsupported'))
    onSaved(saved)
  }
  // A saved profile's own agent stays offered even when the scan did not find it; an unconfirmed
  // default is not listed as a choice.
  const agents = installed.includes(fields.agent) ? installed : ownAgent ? [fields.agent, ...installed] : installed
  // A saved agent can still be edited while the scan answers; the status still says what the rest
  // of the choices are waiting on.
  const scanNotice = !scansAgents ? null
    : scanning ? t('ConversationDraft.scanningAgents')
    : failed ? t('ConversationDraft.agentsScanFailed')
    : installed.length === 0 ? t('ConversationDraft.noAgentsFound')
    : scanBlocked ? t('AgentPicker.chooseAgent')
    : null
  const engineLocked = scanBlocked && installed.length === 0
  const problem = error ?? (readOnlyUnsupported ? t('AgentTemplates.readOnlyUnsupported') : null)
  const remembering = useAgentMemorySupported() && profile !== null ? profile : null
  const memory = useAgentMemories(remembering?.id ?? null)
  const waiting = memory?.memories.filter((each) => each.status === 'pending').length ?? 0
  const memorySummary = !memory ? t('ProfileEditor.memoryHint') : !memory.enabled ? t('ProfileEditor.memoryOff')
    : waiting > 0 ? t('ProfileEditor.memoryCountWaiting', { count: memory.memories.length - waiting, waiting }) : t('ProfileEditor.memoryCount', { count: memory.memories.length })
  const sections = [
    { id: 'basics', title: t('ProfileEditor.basics'), detail: t('ProfileEditor.basicsHint'), icon: PersonIcon } as const,
    { id: 'tools', title: t('ProfileEditor.tools'), detail: t('ProfileEditor.toolsHint'), icon: PlugIcon } as const,
    ...(remembering ? [{ id: 'memory', title: t('ProfileEditor.memory'), detail: memorySummary, icon: BookmarkIcon } as const] : [])
  ]
  // A section this agent does not have, or no longer has, shows the first.
  const section = sections.some((item) => item.id === picked) ? picked : 'basics'
  const content = useRef<HTMLDivElement>(null)
  const nameInput = useRef<HTMLInputElement>(null)
  const nav = useRef<HTMLElement>(null)
  const initialOpenSection = useRef(section).current
  useEffect(() => { content.current?.scrollTo({ top: 0 }) }, [section])
  // Editing an existing profile starts from a list row that unmounts; put focus in the editor rather
  // than letting it fall back to the page. New profiles already get the name field's autoFocus.
  useEffect(() => {
    if (!profile) return
    const frame = requestAnimationFrame(() => {
      if (initialOpenSection === 'basics') nameInput.current?.focus()
      else nav.current?.querySelector<HTMLElement>('button[aria-current="page"]')?.focus()
    })
    return () => cancelAnimationFrame(frame)
  }, [])
  const discard = async () => {
    if (!draft.dirty || !await askConfirm({ message: t('ProfileEditor.discardQuestion'), confirm: t('ProfileEditor.discard'), danger: true })) return
    draft.reset()
    setError(null)
    setSaved(false)
  }
  return <div className="squad-page-body profile-editor" onKeyDown={(event) => { if (event.target instanceof HTMLElement && event.target.closest('dialog')) return; if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') { event.preventDefault(); if (!busy && (draft.dirty || !profile)) event.currentTarget.querySelector('form')?.requestSubmit() } }}>
    <header className="profile-editor-summary">
      <span className="profile-editor-avatar"><AvatarGlyph index={avatarPreview} /></span>
      <div><h3>{fields.name.trim() || t('AgentProfiles.create')}</h3><p>{scanBlocked ? null : [agentLabel(fields.agent), discussionModelId(fields.agent, fields.model)].filter(Boolean).join(' · ')}</p></div>
      <AgentAvatarPicker profileId={profile?.id} selection={fields.avatarId} preview={automaticAvatar} disabled={busy}
        onChange={(avatarId) => setFields((current) => ({ ...current, avatarId }))} />
    </header>
    <div className="profile-editor-layout">
      <nav ref={nav} className="profile-editor-nav" aria-label={t('ProfileEditor.navigation')}>
        {sections.map(({ id, title, detail, icon: Icon }) => <button key={id} type="button" aria-current={section === id ? 'page' : undefined} onClick={() => setSection(id)} title={detail}><Icon /><span><strong>{title}</strong>{id === 'memory' && (waiting > 0 || memory?.enabled === false) && <small>{detail}</small>}</span></button>)}
      </nav>
      <div className="profile-editor-content" ref={content}>

  <form id={formId} className="profile-editor-fields" onInvalidCapture={(event) => { event.preventDefault(); setSection('basics'); setError(t('ProfileEditor.nameRequired')); const field = event.target; if (field instanceof HTMLElement) requestAnimationFrame(() => field.focus()) }} onSubmit={(event) => { event.preventDefault(); void save() }}>
    <fieldset className="squad-fields" disabled={busy}>
    <div hidden={section !== 'basics'} className="profile-editor-basics">
      {template && <p className="agent-template-origin">{t('AgentTemplates.fromTemplate', { name: template.name })}</p>}
      <section className="profile-editor-section"><header className="agent-card-head"><span className="agent-card-icon"><PersonIcon /></span><div><h3>{t('AgentProfiles.sectionIdentity')}</h3></div></header>
      <div className="squad-field"><label htmlFor={`${formId}-name`}>{t('AgentProfiles.name')}</label><input ref={nameInput} id={`${formId}-name`} className="input" required autoFocus={!profile} maxLength={60} value={fields.name} onChange={(event) => setFields({ ...fields, name: event.target.value })} /></div>
      <div className="squad-field"><label htmlFor={`${formId}-description`}>{t('AgentProfiles.expertise')}</label><textarea id={`${formId}-description`} className="input" rows={2} maxLength={2000} value={fields.description ?? ''} onChange={(event) => setFields({ ...fields, description: event.target.value })} /></div>
      <div className="squad-field"><label htmlFor={`${formId}-instructions`}>{t('AgentProfiles.instructions')}</label><textarea id={`${formId}-instructions`} className="input" rows={6} maxLength={20000} value={fields.instructions ?? ''} onChange={(event) => setFields({ ...fields, instructions: event.target.value })} /></div>
      </section>
      <section className="profile-editor-section"><header className="agent-card-head"><span className="agent-card-icon"><SlidersIcon /></span><div><h3>{t('AgentProfiles.sectionRuntime')}</h3></div></header>
      <div className="agent-profile-options"><div className="squad-field">{t('AgentProfiles.engine')}<ChatPicker label={t('AgentProfiles.engine')} value={fields.agent} placeholder={scanBlocked ? scanNotice ?? '' : ''} disabled={engineLocked} size="field" placement="below" options={agents.map((agent) => ({ value: agent, label: agentLabel(agent), icon: <ModelBrandIcon agent={agent} model={agent === fields.agent ? effectiveModel : null} /> }))} onChange={(value) => { const agent = agents.find((item) => item === value); if (agent) { setFields({ ...fields, agent, model: null, effort: null, modelProvider: null, delegationMode: fields.delegationMode && delegationModes(agent).includes(fields.delegationMode) ? fields.delegationMode : null }); setModelPending(Boolean(template)) } }} /></div>
        {hasProviders && !scanBlocked && <div className="squad-field">{t('ProviderPicker.provider')}<ProviderPicker agent={fields.agent} value={fields.modelProvider ?? null} size="field" placement="below" onChange={(modelProvider) => { setFields({ ...fields, modelProvider, model: null, effort: null, ...(modelProvider && fields.delegationMode === 'auto' ? { delegationMode: null } : {}) }); setModelPending(Boolean(template)) }} /></div>}
        {!scanBlocked && <div className="squad-field">{t('AgentModelPicker.model')}{fields.agent === 'dsh' && providersSupported
          ? <DiscussionModels agent={fields.agent} selection={{ modelProvider: fields.modelProvider ?? undefined, model: fields.model ?? undefined, effort: fields.effort ?? undefined }} catalog={catalog} providersSupported busy={busy} placement="below" size="field"
            onChange={(next) => { setModelPending(false); setFields({ ...fields, modelProvider: next.modelProvider ?? null, model: next.model ?? null, effort: next.effort ?? null }) }} />
          : <AgentModelPicker catalog={catalog} choice={{ model: fields.model ?? undefined, effort: fields.effort ?? undefined }} size="field" onChange={(choice) => { setModelPending(false); const picked = choice.model == null ? catalog?.models.find((model) => model.isDefault) : catalog?.models.find((model) => model.id === choice.model); setFields({ ...fields, model: choice.model ?? null, effort: choice.effort ?? null, delegationMode: fields.delegationMode && delegationModes(fields.agent, picked).includes(fields.delegationMode) ? fields.delegationMode : null }) }} />}</div>}
        <div className="squad-field">{t('Squads.capability_1905')}<ChatPicker label={t('Squads.capability_1905')} value={fields.capability ?? 'readOnly'} placeholder="" size="field" placement="below" options={[{ value: 'readOnly', label: t('Squads.readOnlyAnalysis') }, { value: 'develop', label: t('Squads.developmentTesting') }]} onChange={(value) => setFields({ ...fields, ...(value === 'develop' ? { capability: 'develop' } : { capability: 'readOnly', delegationMode: null }) })} /></div>
        {!scanBlocked && modeSupported && fields.capability === 'develop' && <div className="squad-field">{t('AgentProfiles.delegationMode')}<ChatPicker label={t('AgentProfiles.delegationMode')} hideHeading tone={modeTone(delegationMode ?? null)} value={delegationMode ?? CALLER_MODE} placeholder="" size="field" placement="below"
          options={[{ value: CALLER_MODE, label: t('AgentProfiles.delegationModeCaller') }, ...permissionOptions(fields.agent, shownDelegationModes, allowedDelegationModes)]}
          onChange={(value) => setFields({ ...fields, delegationMode: allowedDelegationModes.find((mode) => mode === value) ?? null })} /></div>}
      </div>
      {scanNotice && <p className="squad-block-hint muted" role={failed ? 'alert' : 'status'}>{scanNotice}
        {failed && <button type="button" className="link-button" onClick={() => void refreshEnvironment()}>{t('Common.retry')}</button>}
        {!scanning && !failed && scansAgents && installed.length === 0 && <button type="button" className="link-button" onClick={() => setSettingsOpen(true, 'agents')}>{t('ConversationDraft.checkAgentsInSettings')}</button>}
      </p>}
      {template && <p className="squad-block-hint muted">{t('AgentTemplates.modelHint')}</p>}
      <p className="squad-block-hint muted" role={readOnlyUnsupported ? 'alert' : undefined}>{t(readOnlyUnsupported ? 'AgentTemplates.readOnlyUnsupported' : fields.capability !== 'develop' ? 'AgentTemplates.readOnlyHint'
        : !modeSupported || !delegationMode ? 'AgentTemplates.developHint' : delegationMode === 'bypass' ? 'AgentTemplates.developBypassHint' : 'AgentTemplates.developModeHint')}</p>
      </section>
    </div>
    <div hidden={section !== 'tools'}>
      <section className="profile-editor-section"><header className="agent-card-head"><span className="agent-card-icon"><PlugIcon /></span><div><h3>{t('AgentProfiles.sectionTools')}</h3><p>{t('AgentTemplates.toolsHint')}</p></div></header>
      <div className="profile-editor-resources">
        <details className="profile-editor-resource"><summary>{t('AgentProfiles.callable')}<span>{fields.callableProfiles?.length ?? 0}</span><ChevronDownIcon /></summary><div className="profile-editor-resource-body"><p className="muted">{t('AgentProfiles.callableHint')}</p>
          {!Object.values(profiles).some((item) => item.archivedAt === null && !forChannels(item) && item.id !== profile?.id) && <p className="muted">{t('ProfileEditor.noAgents')}</p>}
          {Object.values(profiles).filter((item) => item.archivedAt === null && !forChannels(item) && item.id !== profile?.id).map((item) => <label key={item.id} className="agent-profile-check"><input type="checkbox" checked={fields.callableProfiles?.includes(item.id) ?? false} onChange={(event) => setFields({ ...fields, callableProfiles: event.target.checked ? [...(fields.callableProfiles ?? []), item.id] : fields.callableProfiles?.filter((id) => id !== item.id) })} />{item.name}</label>)}
        </div></details>
        <details className="profile-editor-resource"><summary>{t('TeamCalls.callable')}<span>{fields.callableSquads?.length ?? 0}</span><ChevronDownIcon /></summary><div className="profile-editor-resource-body">
          {!Object.values(squads).some((item) => item.archivedAt === null) && <p className="muted">{t('ProfileEditor.noTeams')}</p>}
          {Object.values(squads).filter((item) => item.archivedAt === null).map((item) => <label key={item.id} className="agent-profile-check"><input type="checkbox" checked={fields.callableSquads?.includes(item.id) ?? false} onChange={(event) => setFields({ ...fields, callableSquads: event.target.checked ? [...(fields.callableSquads ?? []), item.id] : fields.callableSquads?.filter((id) => id !== item.id) })} />{item.name}</label>)}
        </div></details>
        <details className="profile-editor-resource"><summary>{t('AgentProfiles.skills')}<span>{fields.skills == null ? t('ProfileEditor.inherited') : fields.skills.length}</span><ChevronDownIcon /></summary><div className="profile-editor-resource-body">
          <label className="agent-profile-check"><input type="checkbox" checked={fields.skills == null} onChange={(event) => setFields({ ...fields, skills: event.target.checked ? null : [] })} />{t('AgentProfiles.inherit')}</label>
          {fields.skills != null && <GroupedChecklist groups={skillGroups(repos)} selected={fields.skills.map(skillId)} searchLabel={t('AgentProfiles.searchSkills')} onChange={(ids) => setFields({ ...fields, skills: skillRefs(ids, repos, fields.skills ?? []) })} />}
        </div></details>
        <details className="profile-editor-resource"><summary>MCP<span>{fields.mcpServers == null ? t('ProfileEditor.inherited') : fields.mcpServers.length}</span><ChevronDownIcon /></summary><div className="profile-editor-resource-body">
          <label className="agent-profile-check"><input type="checkbox" checked={fields.mcpServers == null} onChange={(event) => setFields({ ...fields, mcpServers: event.target.checked ? null : [] })} />{t('AgentProfiles.inherit')}</label>
          {fields.mcpServers != null && <GroupedChecklist groups={[{ id: 'mcp', label: '', items: servers.map((server) => ({ id: server.name, label: server.name })) }]} selected={fields.mcpServers} searchLabel={t('AgentProfiles.searchMcp')} onChange={(mcpServers) => setFields({ ...fields, mcpServers })} />}
        </div></details>
      </div>
      </section>
    </div>
    </fieldset>
  </form>
  {remembering && <div hidden={section !== 'memory'}><AgentMemories profile={remembering} /></div>}
      </div>
    </div>
    <footer className="profile-editor-save">
      <div role="status">{problem ? <p className="modal-error" role="alert">{problem}<SupportActions error={problem} /></p> : draft.dirty ? <><strong>{t('ProfileEditor.unsaved')}</strong>{!draft.persisted && <p>{t('ProfileEditor.draftMemory')}</p>}</> : saved ? <strong>{t('ProfileEditor.saved')}</strong> : section === 'memory' ? <p className="muted">{t('ProfileEditor.memorySaveHint')}</p> : null}</div>
      {draft.dirty && <button type="button" className="button ghost" disabled={busy} onClick={() => void discard()}>{t('ProfileEditor.discard')}</button>}
      <button type="submit" form={formId} className="button primary" data-tooltip={t(section === 'memory' ? 'ProfileEditor.memorySaveHint' : 'ProfileEditor.saveHint')} disabled={busy || modelPending || readOnlyUnsupported || scanBlocked || (!draft.dirty && Boolean(profile))}>{t(busy ? 'ProfileEditor.saving' : 'FileEditor.save')}</button>
    </footer>
  </div>
}
