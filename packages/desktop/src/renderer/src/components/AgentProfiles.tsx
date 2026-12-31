// Modified for Curia; see MODIFICATIONS.md.
import { useId, useState } from 'react'
import { create } from 'zustand'
import type { AgentProfileFields, AgentProfile, ModelProvider } from '@antumi/protocol'
import { agentProfileTemplateSeed, type AgentProfileTemplate } from '../agent-profile-templates'
import { perform, selectSquad, useCore } from '../core-store'
import { useAgentChoices } from '../installed-agents'
import { discussionModelId } from '../discussion-model-identity'
import { providerFor } from '../model-provider-choice'
import { agentLabel } from '../labels'
import { t } from '../i18n'
import { AgentAvatar } from './AgentAvatar'
import { ArchiveIcon, PinIcon, PlusIcon, RevertIcon, RobotIcon, SquadIcon } from './icons'
import { AgentsPageHeader } from './AgentsPageHeader'
import { SquadsView } from './Squads'
import { Segmented } from './SettingsControls'
import { AgentProfileTemplatesDialog } from './AgentProfileTemplates'
import { forChannels } from '@antumi/protocol'
import { usePreferences } from '../preferences'
import { newAgentConversation, pinAgent } from '../pinned-agents'
import { AgentProfileEditor, type ProfileEditorSection } from './AgentProfileEditor'
import './management-workspace.css'
import './agent-profiles.css'

// section: the one the editor opens on, where something led here about it (an agent's memory).
const useProfileEditor = create<{ editorKey: string; view: 'list' | 'editor'; templatesOpen: boolean; profile: AgentProfile | null; seed: AgentProfileFields | null; template: AgentProfileTemplate | null; section?: ProfileEditorSection }>(() => ({ editorKey: crypto.randomUUID(), view: 'list', templatesOpen: false, profile: null, seed: null, template: null }))
export function openAgentProfile(id: string, section?: ProfileEditorSection): void {
  const profile = useCore.getState().agentProfiles[id]
  if (!profile || forChannels(profile)) return
  selectSquad(null)
  useCore.setState({ agentProfilesTab: 'profiles' })
  useProfileEditor.setState({ editorKey: crypto.randomUUID(), view: 'editor', templatesOpen: false, profile, seed: null, template: null, section })
}
export function editAgentProfile(seed: AgentProfileFields): void {
  selectSquad(null)
  useCore.setState({ agentProfilesTab: 'profiles' })
  useProfileEditor.setState({ editorKey: crypto.randomUUID(), view: 'editor', templatesOpen: false, profile: null, seed, template: null, section: undefined })
}
export function AgentsView() {
  const supported = useCore((state) => state.rpc?.features.includes('agent-profiles') ?? false)
  const squadsSupported = useCore((state) => state.rpc?.features.includes('squads') ?? false)
  const tab = useCore((state) => state.agentProfilesTab)
  const showTeams = !supported || (tab === 'squads' && squadsSupported)
  return <section className="agents-hub management-workspace">
    <nav className="management-nav" aria-label={t('AgentProfiles.title')}>
      <h2 className="management-nav-heading">{t('AgentProfiles.title')}</h2>
      <div className="management-nav-group">
        {supported && <button type="button" className="management-nav-item" aria-current={!showTeams ? 'page' : undefined} onClick={() => useCore.setState({ agentProfilesTab: 'profiles' })}><RobotIcon />{t('AgentProfiles.roles')}</button>}
        {(squadsSupported || !supported) && <button type="button" className="management-nav-item" aria-current={showTeams ? 'page' : undefined} onClick={() => useCore.setState({ agentProfilesTab: 'squads' })}><SquadIcon />{t('Squads.developmentSquads')}</button>}
      </div>
    </nav>
    <div className="management-content agents-hub-content">
      {showTeams ? <SquadsView /> : <ProfilesView />}
    </div>
  </section>
}

// The engine a profile starts on: its own model, else the picked provider's default — the same model
// the launch uses, so every card reads agent · model rather than some showing a bare agent name.
export function profileEngine(item: AgentProfile, providers: readonly ModelProvider[]): string {
  const model = item.model ?? providerFor(providers, item.modelProvider, item.agent)?.defaultModel
  return [agentLabel(item.agent), discussionModelId(item.agent, model)].filter(Boolean).join(' · ')
}

function ProfilesView() {
  // Template seeds start from what the scan confirmed, as the editor's default does.
  const { agents: installed } = useAgentChoices()
  const profiles = useCore((state) => state.agentProfiles)
  const providers = useCore((state) => state.modelProviders)
  const pinned = usePreferences((state) => state.pinnedAgentIds)
  const [tab, setTab] = useState<'active' | 'archived'>('active')
  const tabsId = useId()
  const { view, templatesOpen, profile, seed, template, editorKey, section } = useProfileEditor()
  const editing = view === 'editor'
  const all = Object.values(profiles).filter((item) => !forChannels(item)).sort((a, b) => b.updatedAt - a.updatedAt)
  const archived = all.filter((item) => item.archivedAt !== null)
  const shown = tab === 'archived' ? archived : all.filter((item) => item.archivedAt === null)
  const [busy, setBusy] = useState(false)
  const create = () => useProfileEditor.setState({ templatesOpen: true })
  const blank = () => useProfileEditor.setState({ editorKey: crypto.randomUUID(), view: 'editor', templatesOpen: false, profile: null, seed: null, template: null, section: undefined })
  const pick = (template: AgentProfileTemplate) => useProfileEditor.setState({ editorKey: crypto.randomUUID(), view: 'editor', templatesOpen: false, profile: null, seed: agentProfileTemplateSeed(template, installed), template, section: undefined })
  const edit = (profile: AgentProfile) => useProfileEditor.setState({ editorKey: crypto.randomUUID(), view: 'editor', templatesOpen: false, profile, seed: null, template: null, section: undefined })
  const leave = () => useProfileEditor.setState({ view: 'list', templatesOpen: false })
  const archive = async (item: AgentProfile) => {
    setBusy(true)
    const saved = await perform((rpc) => rpc.call('agentProfiles.archive', { id: item.id, archived: item.archivedAt === null }))
    if (saved) useCore.setState((state) => ({ agentProfiles: { ...state.agentProfiles, [saved.id]: saved } }))
    setBusy(false)
  }
  return <section className="management-inner agents-page agent-profiles-page" data-editing={editing || undefined} aria-label={t('AgentProfiles.roles')}>
    <AgentsPageHeader title={editing ? t(profile ? 'AgentProfiles.configure' : 'AgentProfiles.create') : t('AgentProfiles.roles')} back={editing ? { label: t('AgentProfiles.back'), onClick: leave } : undefined}
      actions={view === 'list' && <button type="button" className="button primary" onClick={create}><PlusIcon />{t('AgentProfiles.create')}</button>} />
    {editing ? <AgentProfileEditor key={editorKey} profile={profile} seed={seed} template={template} initialSection={section} onSaved={(saved) => { const current = useProfileEditor.getState(); if (current.view !== 'editor' || current.editorKey !== editorKey) return; setTab(saved.archivedAt === null ? 'active' : 'archived'); useProfileEditor.setState({ profile: saved, seed: null, template: null }) }} /> : <section className="agent-profiles-section" aria-label={t('AgentProfiles.roles')}>
      <div className="squads-tabs">
        <span id={tabsId} className="visually-hidden">{t('Common.show')}</span>
        <Segmented sliding labelId={tabsId} value={tab} options={[{ value: 'active', label: t('Squads.activeTab') }, { value: 'archived', label: t('ConversationList.archived') }]} onChange={setTab} />
      </div>
      {tab === 'archived' && shown.length === 0 && <p className="worktrees-empty muted">{t('AgentProfiles.noArchived')}</p>}
      {tab === 'active' && shown.length === 0 ? <p className="agent-templates-empty muted">{t('AgentTemplates.emptyHint')}</p> : <ul className="agent-management-list agent-profile-list">{shown.map((item) => <li key={item.id}>
        <article className="agent-management-row agent-profile-row" data-archived={item.archivedAt !== null || undefined}>
          <button type="button" className="agent-management-identity" onClick={() => edit(item)} title={t('AgentProfiles.configure')}>
            <span className="agent-management-avatar"><AgentAvatar id={item.id} /></span>
            <span className="agent-management-main">
              <strong className="agent-management-name">{item.name}</strong>
              {item.description && <span className="agent-management-description" title={item.description}>{item.description}</span>}
            </span>
          </button>
          <div className="agent-management-meta">
            <span>{t(item.capability === 'readOnly' ? 'Squads.readOnlyAnalysis' : 'Squads.developmentTesting')}</span>
            <span className="agent-profile-engine" title={profileEngine(item, providers)}>{profileEngine(item, providers)}</span>
          </div>
          <div className="agent-management-actions">
            {item.archivedAt === null && <>
              <button type="button" className="button" onClick={() => newAgentConversation(item.id)}>{t('AgentProfiles.chat')}</button>
              <button type="button" className="tool-button" aria-label={t(pinned.includes(item.id) ? 'AgentProfiles.unpinFromSidebar' : 'AgentProfiles.pinToSidebar')} data-tooltip={t(pinned.includes(item.id) ? 'AgentProfiles.unpinFromSidebar' : 'AgentProfiles.pinToSidebar')} aria-pressed={pinned.includes(item.id)} onClick={() => pinAgent(item.id, !pinned.includes(item.id))}><PinIcon /></button>
            </>}
            <button type="button" className="tool-button" aria-label={t(item.archivedAt === null ? 'AgentProfiles.archive' : 'AgentProfiles.restore')} data-tooltip={t(item.archivedAt === null ? 'AgentProfiles.archive' : 'AgentProfiles.restore')} disabled={busy} onClick={() => void archive(item)}>{item.archivedAt === null ? <ArchiveIcon /> : <RevertIcon />}</button>
          </div>
        </article>
      </li>)}
      </ul>}
    </section>}
    {templatesOpen && <AgentProfileTemplatesDialog onPick={pick} onBlank={blank} onClose={() => useProfileEditor.setState({ templatesOpen: false })} />}
  </section>
}
