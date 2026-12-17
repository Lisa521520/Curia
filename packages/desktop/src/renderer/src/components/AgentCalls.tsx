// Modified for Curia; see MODIFICATIONS.md.
import { TeamCalls } from './TeamCalls'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { agentCallOpen, type AgentCall, type Conversation } from '@antumi/protocol'
import { openGit, perform, showError, useCore } from '../core-store'
import { callModelDetails, worktreeStatusText } from '../delegation-worktree'
import { scopeDirs } from '../delegation-scope'
import { t } from '../i18n'
import { chatDayAndTime } from '../labels'
import { ProfileAvatar } from './AgentAvatar'
import { ChevronDownIcon } from './icons'
import { openAgentCall, revealAgentCall, useAgentCalls } from '../agent-calls'
import { AgentCallMemoryCount, AgentCallMemoryNote } from './AgentCallMemory'
import './agent-calls.css'
import './collaboration-panel.css'

// A record starts open for active work, but its subsequent state must not collapse the user's
// reading position. An explicit detail reveal opens its DOM details and the toggle keeps that.
function RecordDisclosure({ className, initialOpen, children }: { className: string; initialOpen: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(initialOpen)
  return <details className={className} open={open || undefined} onToggle={(event) => setOpen(event.currentTarget.open)}>{children}</details>
}

export function AgentCalls({ conversation, historyInHeader = false }: { conversation: Conversation; historyInHeader?: boolean }) {
  const { calls, error } = useAgentCalls(conversation.id)
  const providers = useCore((state) => state.modelProviders)
  const [cancelling, setCancelling] = useState<string[]>([])
  const parentId = conversation.id
  const cancel = async (call: AgentCall) => {
    setCancelling((items) => [...items, call.id])
    await perform((rpc) => rpc.call('agentCalls.cancel', { id: parentId, callId: call.id }))
    setCancelling((items) => items.filter((id) => id !== call.id))
  }
  const focus = useCore((state) => state.agentCallFocus)
  const reveal = useCore((state) => state.agentCallReveal)
  const revealReady = Boolean(reveal && calls?.some((call) => call.id === reveal.id))
  const gitProjects = useCore((state) => state.rpc?.features.includes('git-projects') ?? false)
  const [copied, setCopied] = useState<string | null>(null)
  const copyBranch = async (call: AgentCall) => {
    if (!call.worktree) return
    try { await navigator.clipboard.writeText(call.worktree.branch); setCopied(call.id); setTimeout(() => setCopied((current) => current === call.id ? null : current), 2000) } catch { showError(t('fileActions.copyFailedTryAgain')) }
  }
  const list = useRef<HTMLOListElement>(null)
  // Only the card's explicit 详情 request scrolls. Adding another call must not replay it.
  useEffect(() => {
    if (!reveal || !revealReady) return
    const record = list.current?.querySelector<HTMLElement>(`[data-call-id="${CSS.escape(reveal.id)}"]`)
    if (record) revealAgentCall(reveal, record)
  }, [reveal, revealReady])
  const working = calls?.filter(agentCallOpen).length ?? 0
  const ordered = [...(calls ?? [])].sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id))
  return <div className="collaboration-calls"><TeamCalls conversationId={conversation.id} /><section aria-label={t('AgentProfiles.calls')} data-history-in-header={historyInHeader || undefined}>
    {(!historyInHeader || working > 0) && <header className="delegation-panel-header">
      {!historyInHeader && <h3>{t('AgentProfiles.history')}</h3>}
      {working > 0 && <span className="muted">{t('AgentProfiles.running')} {working}</span>}
    </header>}
    {error && <p className="inspector-empty" role="alert">{error}</p>}
    {!error && calls === null && <p className="inspector-empty muted">{t('AgentProfiles.loadingCalls')}</p>}
    {calls?.length === 0 && <p className="inspector-empty muted">{t('AgentProfiles.noCalls')}</p>}
    {ordered.length > 0 && <ol ref={list} className="delegation-list" aria-label={t('AgentProfiles.history')}>
    {ordered.map((call) => {
      const model = callModelDetails(call, providers)
      return <li className="delegation-item" key={call.id} data-call-id={call.id} data-focused={call.id === focus || undefined}>
      <RecordDisclosure className="delegation-record collaboration-record" initialOpen={call.id === focus || agentCallOpen(call)}>
        <summary className="collaboration-record-row">
          <ProfileAvatar profile={call.profile} reportedModel={call.reportedModel} />
          <span className="collaboration-record-identity">
            <strong title={call.profile.name}>{call.teamMember?.memberName ?? call.profile.name}</strong>
            <span className="muted" title={model.title}>{model.title}</span>
          </span>
          <span className="delegation-status" data-state={call.state}>{t(`AgentProfiles.${call.state}`)}</span>
          <ChevronDownIcon />
        </summary>
        <div className="collaboration-record-detail">
          <span className="delegation-model muted">{model.detail}</span>
          <time className="muted" dateTime={new Date(call.createdAt).toISOString()}>{chatDayAndTime(call.createdAt)}</time>
          <p className="collaboration-instruction">{call.instruction}</p>
          {(() => { const worktree = worktreeStatusText(call); return worktree && <p className="delegation-worktree" data-warn={worktree.warn || undefined}><span className="delegation-badge">{t('AgentProfiles.worktreeBadge')}</span>{call.worktree && <span className="mono" title={call.worktree.dir}>{call.worktree.branch}</span>}{worktree.text && <span>{worktree.text}</span>}</p> })()}
          {(() => { const scope = scopeDirs(call, conversation.projectPaths); return scope && <p className="delegation-worktree"><span className="delegation-badge">{t('AgentProfiles.scopeBadge')}</span><span className="mono" title={call.scope?.join('\n')}>{scope.join(' · ')}</span></p> })()}
          {call.result && <RecordDisclosure className="delegation-result" initialOpen={call.id === focus}><summary><span>{t('AgentProfiles.result')}</span><ChevronDownIcon /></summary><p>{call.result}</p></RecordDisclosure>}
          {call.error && <p className="modal-error" role="status">{call.error}</p>}
          <footer className="delegation-record-actions">
            {call.state !== 'queued' && call.state !== 'starting' && <button type="button" className="link-button" onClick={() => void openAgentCall(call)}>{t('AgentProfiles.openConversation')}</button>}
            {call.worktree && <button type="button" className="link-button" onClick={() => void copyBranch(call)}>{copied === call.id ? t('AgentProfiles.branchCopied') : t('AgentProfiles.copyBranch')}</button>}
            {call.worktree && gitProjects && <button type="button" className="link-button" onClick={() => openGit(call.worktree?.source)}>{t('GitPage.openInGit')}</button>}
            {agentCallOpen(call) && <button type="button" className="link-button" disabled={cancelling.includes(call.id)} onClick={() => void cancel(call)}>{t('AgentProfiles.cancelCall')}</button>}
            <AgentCallMemoryCount call={call} />
            <AgentCallMemoryNote call={call} />
          </footer>
        </div>
      </RecordDisclosure>
    </li>})}
    </ol>}
  </section></div>
}
