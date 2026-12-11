// Modified for Curia; see MODIFICATIONS.md.
import { useEffect, useId, useRef } from 'react'
import { AGENT_PROFILE_TEMPLATES, type AgentProfileTemplate } from '../agent-profile-templates'
import { useOccludesBrowser } from '../browser-occlusion'
import { openConversationDraft } from '../core-store'
import { t } from '../i18n'
import { BookIcon, BugIcon, CheckIcon, ChevronRightIcon, CloseIcon, FileChangesIcon, PlusIcon, SearchIcon } from './icons'

const ICONS = { explorer: <SearchIcon />, reviewer: <FileChangesIcon />, debugger: <BugIcon />, tester: <CheckIcon />, planner: <BookIcon /> }

export function AgentProfileTemplatesDialog({ onPick, onBlank, onClose }: { onPick: (template: AgentProfileTemplate) => void; onBlank: () => void; onClose: () => void }) {
  useOccludesBrowser()
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descriptionId = useId()
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])
  // Close before mounting the editor so its name field can receive focus outside the modal.
  const choose = (action: () => void) => { dialog.current?.close(); action() }
  const dismiss = () => choose(onClose)
  return <dialog ref={dialog} className="modal agent-template-dialog" aria-labelledby={titleId} aria-describedby={descriptionId}
    onCancel={(event) => { event.preventDefault(); dismiss() }}
    onClick={(event) => { if (event.target === event.currentTarget) dismiss() }}>
    <div className="modal-body">
      <header className="modal-header"><h2 id={titleId}>{t('AgentTemplates.title')}</h2><button type="button" className="icon-button modal-close" aria-label={t('Common.close')} onClick={dismiss}><CloseIcon /></button></header>
      <p id={descriptionId} className="agent-template-dialog-description muted">{t('AgentTemplates.chooseHint')}<br />{t('AgentProfiles.createWithAgentHint')}<button type="button" className="link-button" onClick={() => choose(() => { onClose(); openConversationDraft() })}>{t('AgentsPageHeader.openNewConversation')}</button></p>
      <section className="agent-profile-templates" aria-label={t('AgentTemplates.title')}>
        <ul className="agent-template-list">
          <li><button type="button" className="agent-template-card agent-template-new squad-card-new" onClick={() => choose(onBlank)}>
            <span className="agent-template-icon"><PlusIcon /></span>
            <span className="agent-template-copy"><strong>{t('AgentTemplates.blank')}</strong><span>{t('AgentTemplates.blankHint')}</span></span>
            <span className="agent-template-meta" />
            <ChevronRightIcon />
          </button></li>
          {AGENT_PROFILE_TEMPLATES.map((template) => <li key={template.id}>
            <button type="button" className="agent-template-card" onClick={() => choose(() => onPick(template))}>
              <span className="agent-template-icon" aria-hidden="true">{ICONS[template.id]}</span>
              <span className="agent-template-copy">
                <strong>{template.name}</strong><span>{template.description}</span>
                <span className="agent-template-example">{t('AgentTemplates.example', { example: template.example })}</span>
              </span>
              <span className="agent-template-meta"><span>{t(template.capability === 'readOnly' ? 'Squads.readOnlyAnalysis' : 'Squads.developmentTesting')}</span><span>{t(template.model === 'quick' ? 'AgentTemplates.quick' : template.model === 'strong' ? 'AgentTemplates.strong' : 'AgentTemplates.balanced')}</span></span>
              <ChevronRightIcon />
            </button>
          </li>)}
        </ul>
      </section>
    </div>
  </dialog>
}
