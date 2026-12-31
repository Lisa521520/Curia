// Modified for Curia; see MODIFICATIONS.md.
import './conversation-workspace.css'
import { ModelBrandIcon } from './ModelBrandIcon'
import { t, tr } from '../i18n'
import { useCallback, useEffect, useState } from 'react'
import { agentDescriptor, checkAddDiscussionMember, type AgentKind, type Discussion } from '@antumi/protocol'
import { resolveModel, useAgentCatalog } from '../agent-models'
import { addDiscussionMember, defaultMemberName, freeDiscussionName } from '../discussions'
import { useAgentChoices } from '../installed-agents'
import { agentLabel } from '../labels'
import { providerFor } from '../model-provider-choice'
import { refreshEnvironment, useCore, useDiscussionModelProvidersSupported } from '../core-store'
import { ChatPicker } from './ChatPicker'
import { Popover } from './Popover'
import { PlusIcon } from './icons'
import { ProviderPicker } from './ProviderPicker'
import { DiscussionModels } from './DiscussionModels'
import { checkRosterRoute } from '../discussion-rosters'

// The form waits for a scan that has not answered (or failed) instead of offering an unverified engine.
export function MemberForm({ discussion, onDone }: { discussion: Discussion; onDone: () => void }) {
  const { agents, scanning, failed, scansAgents } = useAgentChoices()
  if (scanning || failed || (scansAgents && agents.length === 0)) {
    return (
      <form className="note-form discussion-member-form" onSubmit={(event) => event.preventDefault()}>
        <p className="note-form-title">{t('DiscussionMemberForm.addAMember')}</p>
        {scanning ? <p className="menu-note" role="status">{t('ConversationDraft.scanningAgents')}</p>
        : failed ? <p className="menu-note discussion-draft-error" role="alert">{t('ConversationDraft.agentsScanFailed')}</p>
        : <p className="menu-note" role="status">{t('ConversationDraft.noAgentsFound')}</p>}
        <div className="note-form-actions">
          {failed && <button type="button" className="button ghost" onClick={() => void refreshEnvironment()}>{t('Common.retry')}</button>}
          <button type="button" className="button ghost" onClick={onDone}>{t('Common.cancel')}</button>
        </div>
      </form>
    )
  }
  return <MemberFormFields discussion={discussion} onDone={onDone} installed={agents} />
}

function MemberFormFields({ discussion, onDone, installed }: { discussion: Discussion; onDone: () => void; installed: readonly AgentKind[] }) {
  const [agent, setAgent] = useState<AgentKind>(installed[0] ?? 'claude')
  const [modelProvider, setModelProvider] = useState<string | undefined>()
  const [model, setModel] = useState<string | undefined>()
  const [effort, setEffort] = useState<string | undefined>()
  const [name, setName] = useState<string | null>(null)
  const [role, setRole] = useState('')
  const [busy, setBusy] = useState(false)
  const providersSupported = useDiscussionModelProvidersSupported()
  const providers = useCore((state) => state.modelProviders)
  // A fresh scan can remove the engine picked while the form was open.
  useEffect(() => {
    if (installed.includes(agent)) return
    const next = installed[0]
    if (!next) return
    setAgent(next)
    setModelProvider(undefined)
    setModel(undefined)
    setEffort(undefined)
  }, [installed, agent])
  const provider = providersSupported ? providerFor(providers, modelProvider, agent) : null
  const catalog = useAgentCatalog(agent, true, provider, modelProvider)
  const effectiveModel = model ?? resolveModel(catalog, { model, effort }).model?.id
  const issue = checkRosterRoute({ agent, modelProvider, model, effort }, installed, providers, providersSupported, catalog)
  const names = discussion.members.map((member) => member.name)
  const shownName = name ?? freeDiscussionName(defaultMemberName(agent, model ?? null), names)
  const taken = names.some((each) => each.toLowerCase() === shownName.trim().toLowerCase())
  const add = async () => {
    if (busy || taken || issue || !shownName.trim()) return
    setBusy(true)
    const added = await addDiscussionMember(discussion.id, {
      agent, name: shownName.trim(), role: role.trim(),
      ...(modelProvider ? { modelProvider } : {}),
      ...(model ? { model } : {}), ...(effort ? { effort } : {})
    })
    setBusy(false)
    if (added) onDone()
  }
  return (
    <form className="note-form discussion-member-form" data-provider={providersSupported || undefined} onSubmit={(event) => { event.preventDefault(); void add() }}>
      <p className="note-form-title">{t('DiscussionMemberForm.addAMember')}</p>
      <p className="menu-note">{t('DiscussionMemberForm.theySeeAllEarlierPostsAndJoinFrom')}</p>
      <div className="discussion-member-form-pickers">
        <div className="discussion-member-picker-field">
          <span>{t('AgentProfiles.engine')}</span>
        <ChatPicker size="field"
          label={t('AgentProfiles.engine')}
          value={agent}
          placeholder={t('AgentProfiles.engine')}
          placement="below"
          disabled={busy}
          options={installed.map((each) => ({ value: each, label: agentLabel(each), icon: <ModelBrandIcon agent={each} model={each === agent ? effectiveModel : null} /> }))}
          onChange={(value) => {
            const next = installed.find((each) => each === value)
            if (next) { setAgent(next); setModelProvider(undefined); setModel(undefined); setEffort(undefined) }
          }}
        />
        </div>
        {providersSupported && agent !== 'dsh' && agentDescriptor(agent).capabilities.modelProviders.length > 0 && <div className="discussion-member-picker-field">
          <span>{t('ProviderPicker.provider')}</span>
          <ProviderPicker size="field"
          agent={agent}
          value={modelProvider ?? null}
          placement="below"
          disabled={busy}
          onChange={(next) => { setModelProvider(next ?? undefined); setModel(undefined); setEffort(undefined) }}
        /></div>}
        <div className="discussion-member-picker-field discussion-member-model-field"><span>{t('ChatPicker.modelAndReasoningEffort')}</span><DiscussionModels size="field" agent={agent} selection={{ modelProvider, model, effort }} catalog={catalog} providersSupported={providersSupported} busy={busy} placement="below"
          onChange={(next) => { setModelProvider(next.modelProvider); setModel(next.model); setEffort(next.effort) }} /></div>
      </div>
      <label className="discussion-member-form-field">
        <span>{t('DiscussionDraft.nameForMentions')}</span>
        <input className="input" value={shownName} maxLength={60} disabled={busy} onChange={(event) => setName(event.target.value)} />
      </label>
      <label className="discussion-member-form-field">
        <span>{t('DiscussionDraft.positionOrPerspective')}</span>
        <input className="input" value={role} maxLength={2000} placeholder={t('DiscussionMemberForm.optionalEGCritic')} disabled={busy} onChange={(event) => setRole(event.target.value)} />
      </label>
      {issue && issue !== 'catalog' && <p className="discussion-draft-error" role="alert">{t(({
        agent: 'DiscussionRosters.invalidAgent', provider: 'DiscussionRosters.invalidProvider',
        model: 'DiscussionRosters.invalidModel', effort: 'DiscussionRosters.invalidEffort'
      } as const)[issue], { name: shownName })}</p>}
      {taken && <p className="discussion-draft-error">{tr('DiscussionMemberForm.aMemberNamedAlreadyExistsChooseAnotherName', { value1: shownName.trim() })}</p>}
      <div className="note-form-actions">
        <button type="button" className="button ghost" disabled={busy} onClick={onDone}>{t('Common.cancel')}</button>
        <button type="submit" className="button primary" disabled={busy || taken || Boolean(issue) || !shownName.trim()}>{t('DiscussionMemberForm.join')}</button>
      </div>
    </form>
  )
}

// The end of the member row: a member joins from here.
export function AddMemberButton({ discussion }: { discussion: Discussion }) {
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const blocked = checkAddDiscussionMember(discussion) !== null
  return (
    <span className="menu-anchor discussion-member-add">
      <button
        type="button"
        className="tool-button"
        aria-label={t('DiscussionMemberForm.addAMember')}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={blocked}
        data-tooltip={blocked ? t('DiscussionView.aReviewKeepsItsMembers') : t('DiscussionMemberForm.addAMemberToSpeakFromTheNext')}
        onClick={() => setOpen((current) => !current)}
      ><PlusIcon /></button>
      {open && <Popover align="end" label={t('DiscussionMemberForm.addAMember')} onClose={close}><MemberForm discussion={discussion} onDone={close} /></Popover>}
    </span>
  )
}
