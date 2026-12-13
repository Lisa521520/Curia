// Modified for Curia; see MODIFICATIONS.md.
import { TeamCalls } from './TeamCalls'
import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { agentCallOpen, type AgentCall, type Conversation } from '@antumi/protocol'
import { openGit, perform, showError, useCore } from '../core-store'
import { callModelDetails, worktreeStatusText } from '../delegation-worktree'
import { scopeDirs } from '../delegation-scope'
import { t } from '../i18n'
import { chatDayAndTime } from '../labels'
import { ProfileAvatar } from './AgentAvatar'
import { ChevronDownIcon } from './icons'
import { filterAgentCalls, openAgentCall, QUEUED_HINT, revealAgentCall, useAgentCalls, type CallFilter } from '../agent-calls'
import { workedFor } from '../chat-tools'
import { modeLabel } from './ChatOptionsBar'
import { SlidingSegments } from './SlidingSegments'
import { CopyButton } from './CopyButton'
import { CredentialText } from './CredentialText'
import { failureDetail, failureHint } from '../call-failure'
import { AgentCallMemoryCount, AgentCallMemoryNote } from './AgentCallMemory'
import './agent-calls.css'
import './collaboration-panel.css'

// A record starts open for active work, but its subsequent state must not collapse the user's
// reading position. An explicit detail reveal opens its DOM details and the toggle keeps that.
function RecordDisclosure({ className, initialOpen, children }: { className: string; initialOpen: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(initialOpen)
  return <details className={className} open={open || undefined} onToggle={(event) => setOpen(event.currentTarget.open)}>{children}</details>
}

export function AgentCalls({ conversation }: { conversation: Conversation }) {
  return <CallHistory key={conversation.id} conversation={conversation} />
}

const batch = 40

function CallHistory({ conversation }: { conversation: Conversation }) {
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
  const [filter, setFilter] = useState<CallFilter>('all')
  const [search, setSearch] = useState('')
  const [limit, setLimit] = useState(batch)
  const [pinned, setPinned] = useState<string | null>(null)
  const query = useDeferredValue(search)
  const reveal = useCore((state) => state.agentCallReveal)
  const revealReady = Boolean(reveal && calls?.some((call) => call.id === reveal.id))
  const ordered = useMemo(() => filterAgentCalls(calls ?? [], parentId, filter, query), [calls, parentId, filter, query])
  const resetPage = () => { setLimit(batch); setPinned(null) }
  const clear = () => { setFilter('all'); setSearch(''); resetPage() }
  // Keep the requested detail first, even as new records arrive. Opening an old
  // call must not require mounting the entire intervening history.
  const entries = useMemo(() => {
    if (!pinned || pinned !== focus) return ordered
    const item = ordered.find(call => call.id === pinned)
    return item ? [item, ...ordered.filter(call => call !== item)] : ordered
  }, [ordered, focus, pinned])
  useLayoutEffect(() => {
    if (!reveal || !revealReady) return
    if (!ordered.some(call => call.id === reveal.id)) clear()
    setPinned(reveal.id)
  }, [reveal, revealReady, ordered])
  const gitProjects = useCore((state) => state.rpc?.features.includes('git-projects') ?? false)
  const [copied, setCopied] = useState<string | null>(null)
  const copyBranch = async (call: AgentCall) => {
    if (!call.worktree) return
    try { await navigator.clipboard.writeText(call.worktree.branch); setCopied(call.id); setTimeout(() => setCopied((current) => current === call.id ? null : current), 2000) } catch { showError(t('fileActions.copyFailedTryAgain')) }
  }
  const list = useRef<HTMLOListElement>(null)
  // Only the card's explicit 详情 request scrolls. Adding another call must not replay it.
  useEffect(() => {
    if (!reveal || !revealReady || entries[0]?.id !== reveal.id) return
    const record = list.current?.querySelector<HTMLElement>(`[data-call-id="${CSS.escape(reveal.id)}"]`)
    if (record) revealAgentCall(reveal, record)
  }, [reveal, revealReady, entries])
  const working = calls?.filter(agentCallOpen).length ?? 0
  const active = filter !== 'all' || search !== ''
  return <div className="collaboration-calls"><TeamCalls conversationId={conversation.id} /><section aria-label={t('AgentProfiles.calls')}>
    <header className="delegation-panel-header"><h3>{t('AgentProfiles.history')}</h3>{working > 0 && <span className="muted">{t('AgentProfiles.running')} {working}</span>}</header>
    {calls && (calls.length > 1 || active) && <div className="delegation-find">
      <SlidingSegments className="task-workspace-view-switch" role="group" selection={filter} aria-label={t('AgentProfiles.filter')}>
        {(['all', 'running', 'attention', 'completed'] as const).map(key => <button key={key} type="button" aria-pressed={filter === key}
          onClick={() => { setFilter(key); resetPage() }}>{key === 'completed' ? t('AgentProfiles.completed') : t(`WorkQueue.${key}`)}</button>)}
      </SlidingSegments>
      <input className="input" type="search" value={search} aria-label={t('AgentProfiles.find')} placeholder={t('AgentProfiles.find')}
        onChange={event => { setSearch(event.target.value); resetPage() }} />
      {active && <span className="muted" role="status">{ordered.length} / {calls.length}
        <button type="button" className="link-button" onClick={clear}>{t('WorkQueue.clear')}</button>
      </span>}
    </div>}
    {error && <p className="inspector-empty" role="alert">{error}</p>}
    {!error && calls === null && <p className="inspector-empty muted">{t('AgentProfiles.loadingCalls')}</p>}
    {calls?.length === 0 && <p className="inspector-empty muted">{t('AgentProfiles.noCalls')}</p>}
    {ordered.length > 0 && <ol ref={list} className="delegation-list" aria-label={t('AgentProfiles.history')}>
    {entries.slice(0, limit).map((call) => {
      const model = callModelDetails(call, providers)
      const detail = call.error && failureDetail(call.error)
      const hint = detail && failureHint(detail)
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
          <time className="muted" dateTime={new Date(call.createdAt).toISOString()}>{chatDayAndTime(call.createdAt)}
            {!agentCallOpen(call) && ' · ' + workedFor(Math.max(0, (call.endedAt ?? call.updatedAt) - call.createdAt))}
          </time>
          <div className="muted">{t('AgentProfiles.recordPermission', { mode: modeLabel(call.profile.agent, call.permissionMode) })}
            {call.readOnly && ' · ' + t('Squads.readOnlyAnalysis')}
          </div>
          {call.state === 'queued' && <p className="muted">{t(QUEUED_HINT[call.waiting ?? 'unknown'])}</p>}
          <p className="collaboration-instruction"><CredentialText text={call.instruction} /></p>
          {(() => { const worktree = worktreeStatusText(call); return worktree && <p className="delegation-worktree" data-warn={worktree.warn || undefined}><span className="delegation-badge">{t('AgentProfiles.worktreeBadge')}</span>{call.worktree && <span className="mono" title={call.worktree.dir}>{call.worktree.branch}</span>}{worktree.text && <span>{worktree.text}</span>}</p> })()}
          {(() => { const scope = scopeDirs(call, conversation.projectPaths); return scope && <p className="delegation-worktree"><span className="delegation-badge">{t('AgentProfiles.scopeBadge')}</span><span className="mono" title={call.scope?.join('\n')}>{scope.join(' · ')}</span></p> })()}
          {call.result && <RecordDisclosure className="delegation-result" initialOpen={call.id === focus}><summary><span>{t('AgentProfiles.result')}</span><ChevronDownIcon /></summary><p><CredentialText text={call.result} /></p></RecordDisclosure>}
          {detail && <p className="modal-error" role="status">{detail}</p>}
          {hint && <p className="muted">{t(hint)}</p>}
          <footer className="delegation-record-actions">
            {call.result && <CopyButton text={call.result} label={t('AgentProfiles.copyResult')} />}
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
    {ordered.length > limit && <button type="button" className="link-button" onClick={() => setLimit(limit + batch)}>
      {t('WorkQueue.more', { count: Math.min(batch, ordered.length - limit) })}
    </button>}
  </section></div>
}
