// Modified for Curia; see MODIFICATIONS.md.
import { useEffect, useState, type CSSProperties } from 'react'
import type { AgentKind, Environment, ExternalSession } from '@antumi/protocol'
import { getLocale, t } from '../i18n'
import { agentLabel, agoText } from '../labels'
import { externalSessionsScanDue, loadExternalSessions, resumeSession, useExternalSessions } from '../external-sessions'
import { refreshEnvironment, useCore } from '../core-store'
import { usePreferences } from '../preferences'
import { useProviderProbes } from '../provider-probes'
import { canResume, RESUMABLE_SHOWN, resumableSessions } from '../resumable-sessions'
import { AgentIcon, ChevronDownIcon } from './icons'
import { projectName } from './ProjectPicker'
import { Popover } from './Popover'
import './resumable-sessions.css'

// What this connection's environment scan means to the page: until it settles no readiness is known,
// a failed scan is an answer of its own, and a cached environment stays usable while a failed
// refresh is reported beside it.
export type EnvironmentScanState = 'unsupported' | 'pending' | 'failed' | 'cached-failed' | 'ready'
export function environmentScanState(scansEnvironment: boolean, environment: Environment | null, environmentError: string | null, environmentSettled: boolean): EnvironmentScanState {
  if (!scansEnvironment) return 'unsupported'
  if (environment !== null) return environmentError !== null ? 'cached-failed' : 'ready'
  return environmentError !== null || environmentSettled ? 'failed' : 'pending'
}

export function resumableSummary(count: number, agents: readonly AgentKind[]): string {
  const labels = agents.map((agent) => agentLabel(agent))
  // Chinese puts spaces around 和 between Latin names; Intl.ListFormat does not.
  const names = getLocale() === 'en' || labels.length < 2 ? new Intl.ListFormat('en', { type: 'conjunction' }).format(labels) : `${labels.slice(0, -1).join('、')} 和 ${labels.at(-1)}`
  return t('ResumableSessions.found', { count, agents: names })
}

// Sessions run in a terminal, each one click from going on as a conversation here.
export function ResumableSessionList({ sessions, onResumed }: { sessions: readonly ExternalSession[]; onResumed?: () => void }) {
  const [busy, setBusy] = useState<string | null>(null)
  const resume = async (session: ExternalSession) => {
    setBusy(session.sessionId)
    try {
      if (await resumeSession(session)) onResumed?.()
    } finally {
      setBusy(null)
    }
  }
  return (
    <ul className="resumable-sessions">
      {sessions.map((session) => (
        <li key={`${session.agent}:${session.sessionId}`} className="resumable-session">
          <span className="overview-avatar" title={agentLabel(session.agent)}><AgentIcon agent={session.agent} /></span>
          <span className="resumable-session-main">
            <span className="resumable-session-title" title={session.title}>{session.title}</span>
            <span className="resumable-session-meta"><span>{agentLabel(session.agent)}</span><span className="resumable-session-project" title={session.cwd}>{projectName(session.cwd)}</span><span>{agoText(session.updatedAt)}</span>{session.source === 'desktop' && <span>{t('ResumableSessions.desktop')}</span>}{session.continuation === 'handoff' && <span title={t('ResumableSessions.handoffHint')}>{t('ResumableSessions.handoff')}</span>}</span>
          </span>
          <button type="button" className="button" disabled={busy !== null} aria-label={t('ResumableSessions.resumeLabel', { title: session.title })} onClick={() => void resume(session)}>
            {t(busy === session.sessionId ? 'ResumableSessions.resuming' : 'ResumableSessions.resume')}
          </button>
        </li>
      ))}
    </ul>
  )
}

// `wanted` says the view is on screen; only then does an overdue read start.
export function useResumableSessions(wanted = true) {
  const environment = useCore((state) => state.environment)
  const environmentError = useCore((state) => state.environmentError)
  const environmentSettled = useCore((state) => state.environmentSettled)
  const providers = useCore((state) => state.modelProviders)
  const rpc = useCore((state) => state.rpc)
  const disabled = usePreferences((state) => state.disabledAgents)
  const probes = useProviderProbes((state) => state.probes)
  const sessions = useExternalSessions((state) => state.sessions)
  const loading = useExternalSessions((state) => state.loading)
  const rawFailed = useExternalSessions((state) => state.failed)
  const owner = useExternalSessions((state) => state.owner)
  // Opening the page may find the last read too old to reuse and ask for a fresh one. That read
  // has not started before the first paint, so wait for it rather than briefly calling a cached
  // empty list empty; a read already under way is pending too.
  const [awaitingScan, setAwaitingScan] = useState(() => !wanted || externalSessionsScanDue(useExternalSessions.getState(), rpc))
  const [wasWanted, setWasWanted] = useState(wanted)
  // Settings keeps this view mounted while closed: reopening it asks the same question again.
  if (wanted !== wasWanted) {
    setWasWanted(wanted)
    setAwaitingScan(wanted ? externalSessionsScanDue(useExternalSessions.getState(), rpc) : true)
  }
  useEffect(() => {
    if (!wanted || !awaitingScan) return
    let active = true
    void loadExternalSessions().finally(() => { if (active) setAwaitingScan(false) })
    return () => { active = false }
  }, [wanted, awaitingScan])
  // A failed read belongs to the connection that made it; a new connection starts waiting again.
  const failed = Boolean(rawFailed && (!owner || owner === rpc))
  // A list read from the cache is not a finished scan for this connection; only then may we call
  // an empty result empty.
  const settled = Boolean(rpc && owner === rpc && !loading && !failed) && !awaitingScan
  const history = resumableSessions(sessions ?? [], (agent) => canResume(agent, environment, disabled, providers, probes))
  // The scan state belongs to the connection that is reading history; a core without environment
  // scanning keeps the old readiness behavior.
  const environmentState = environmentScanState(rpc ? rpc.features.includes('environment') : true, environment, environmentError, environmentSettled)
  return { sessions, loading, failed, history, settled, environmentState }
}

// A scan that failed offered no sessions, not an empty machine: say so and let the user ask again.
function HistoryLoadFailed({ className }: { className?: string }) {
  return <p className={className} role="status">{t('ResumableSessions.loadFailed')} <button type="button" className="link-button" onClick={() => void loadExternalSessions()}>{t('Common.retry')}</button></p>
}

// Readiness cannot be judged without an environment scan, or is based on a cached environment whose
// refresh failed: say so beside whatever is still shown and offer a new check where the page allows.
function EnvironmentRetryNote({ className, message }: { className?: string; message: string }) {
  const [retrying, setRetrying] = useState(false)
  const retry = async () => {
    if (retrying) return
    setRetrying(true)
    try { await refreshEnvironment() } catch { /* the store reports the failure */ } finally { setRetrying(false) }
  }
  return (
    <p className={className} role="status">
      {message}{' '}
      <button type="button" className="link-button" disabled={retrying} onClick={() => void retry()}>
        {t(retrying ? 'InstalledAgentsSettings.scanning' : 'InstalledAgentsSettings.scanAgain')}
      </button>
    </p>
  )
}

// A history row as the rest of Curia lists one: a menu item, the whole row is the action.
function DraftHistoryRow({ session, busy, onResume }: { session: ExternalSession; busy: string | null; onResume: (session: ExternalSession) => void }) {
  return (
    <button type="button" className="menu-item chat-draft-history-item" disabled={busy !== null} title={t('ResumableSessions.resume')}
      aria-label={t('ResumableSessions.resumeLabel', { title: session.title })} onClick={() => onResume(session)}>
      <span className="chat-draft-history-icon" aria-hidden="true"><AgentIcon agent={session.agent} /></span>
      <span className="chat-draft-history-text">
        <span className="chat-draft-history-title">{session.title}</span>
        <span className="chat-draft-history-meta">{projectName(session.cwd)}</span>
      </span>
      <span className="chat-draft-history-side">{busy === session.sessionId ? t('ResumableSessions.resuming') : agoText(session.updatedAt)}</span>
    </button>
  )
}

// While the first scan for this connection is on its way, hold the history rows' shape instead of
// announcing an empty list. The bars and pulse match the startup and chat skeletons.
function DraftHistorySkeleton() {
  return (
    <div className="chat-draft-history-rows chat-draft-history-skeleton" role="status" aria-label={t('SetupGuide.findingSessions')}>
      {[0, 1, 2].map((index) => (
        <div key={index} className="chat-draft-history-placeholder" aria-hidden="true" style={{ '--i': index } as CSSProperties}>
          <span className="chat-draft-history-placeholder-icon" />
          <span className="chat-draft-history-placeholder-text">
            <span className="chat-draft-history-placeholder-title" />
            <span className="chat-draft-history-placeholder-meta" />
          </span>
        </div>
      ))}
    </div>
  )
}

// The new-conversation page offers the same history, from the list preloaded when the app connected.
// The full list drops down in the app's own menu surface, with a search field first; three recent
// chats sit flat on the page meanwhile, in the same row style as the sidebar.
export function DraftHistorySessions() {
  const connected = useCore((state) => state.connection === 'connected')
  const { sessions, loading, failed, history, settled, environmentState } = useResumableSessions(connected)
  // Still looking (this connection has not settled its scan yet, or the agent scan has not answered):
  // cached rows stay visible, but without rows we show the history skeleton instead of "none".
  // A failed agent scan is settled: it is reported below rather than waited on.
  const pendingScan = connected && (loading || !settled || environmentState === 'pending')
  const [expanded, setExpanded] = useState(false)
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const all = history.all
  const needle = query.trim().toLowerCase()
  const matches = needle ? all.filter((session) => [session.title, session.firstPrompt, session.cwd, projectName(session.cwd), agentLabel(session.agent)]
    .some((value) => value.toLowerCase().includes(needle))) : all
  const close = () => { setExpanded(false); setQuery('') }
  const resume = async (session: ExternalSession) => {
    if (busy !== null) return
    setBusy(session.sessionId)
    try { if (await resumeSession(session)) close() } finally { setBusy(null) }
  }
  const rows = (list: readonly ExternalSession[]) => list.map((session) =>
    <DraftHistoryRow key={`${session.agent}:${session.sessionId}`} session={session} busy={busy} onResume={(picked) => void resume(picked)} />)
  return (
    <section className="chat-draft-history" aria-label={t('Start.historyButton')}>
      <div className="chat-draft-history-heading">
        <h3 className="chat-draft-section-title">{t('Start.historyButton')}</h3>
        {all.length > 0 && <div className="menu-anchor chat-draft-history-actions">
          <button type="button" className="chat-picker chat-draft-history-toggle" aria-haspopup="menu" aria-expanded={expanded} onClick={() => expanded ? close() : setExpanded(true)}>
            <span className="chat-picker-value">{getLocale() === 'en' ? `All ${all.length}` : `全部 ${all.length}`}</span>
            <ChevronDownIcon />
          </button>
          {expanded && <Popover label={t('Start.historyButton')} align="end" side="below" onClose={close}>
            <input className="input menu-search chat-draft-history-search" data-menu-search autoComplete="off"
              aria-label={t('ResumableSessions.search')} placeholder={t('ResumableSessions.search')} value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
                event.preventDefault()
                const first = matches[0]
                if (first) void resume(first)
              }} />
            <div className="chat-draft-history-rows">{rows(matches)}</div>
            {matches.length === 0 && <p className="menu-note">{t('ResumableSessions.noMatches')}</p>}
          </Popover>}
        </div>}
      </div>
      {all.length > 0
        ? <>
            {!expanded && <div className="chat-draft-history-rows">{rows(all.slice(0, RESUMABLE_SHOWN))}</div>}
            {failed && !loading && <HistoryLoadFailed className="chat-draft-history-note muted" />}
          </>
        : failed && !loading
          ? <HistoryLoadFailed className="chat-draft-history-note muted" />
          : environmentState === 'failed'
            ? <EnvironmentRetryNote className="chat-draft-history-note muted" message={t('ResumableSessions.environmentFailed')} />
            : pendingScan
              ? <DraftHistorySkeleton />
              : sessions !== null && !pendingScan
                ? <p className="chat-draft-history-note muted" role="status">{t('ResumableSessions.empty')}</p>
                : <p className="chat-draft-history-note muted" role="status">{t('SetupGuide.findingSessions')}</p>}
    </section>
  )
}

export function HistorySessionsSettings() {
  const open = useCore((state) => state.settingsOpen)
  const connected = useCore((state) => state.connection === 'connected')
  const { sessions, loading, failed, history, settled, environmentState } = useResumableSessions(open && connected)
  const environmentPending = open && connected && environmentState === 'pending'
  const environmentUnavailable = open && connected && environmentState === 'failed'
  const environmentRefreshFailed = open && connected && environmentState === 'cached-failed'
  const [query, setQuery] = useState('')
  const search = query.trim().toLowerCase()
  const matches = history.all.filter((session) => [
    session.title, session.firstPrompt, session.cwd, projectName(session.cwd), agentLabel(session.agent)
  ].some((value) => value.toLowerCase().includes(search)))
  return (
    <div className="history-sessions-settings" aria-busy={loading || environmentPending || undefined}>
      <div className="history-sessions-toolbar">
        <input type="search" className="input" value={query} placeholder={t('ResumableSessions.search')}
          aria-label={t('ResumableSessions.search')} onChange={(event) => setQuery(event.target.value)} />
      </div>
      {history.count === 0
        ? failed && !loading
          ? <HistoryLoadFailed />
          : environmentUnavailable
            ? <EnvironmentRetryNote message={t('ResumableSessions.environmentFailed')} />
            : (loading || sessions === null || (open && connected && !settled) || environmentPending)
              ? <p role="status">{t(connected ? 'SetupGuide.findingSessions' : 'ResumableSessions.disconnected')}</p>
              : environmentRefreshFailed
                ? <>
                    <EnvironmentRetryNote message={t('ResumableSessions.environmentRefreshFailed')} />
                    <p role="status">{t('ResumableSessions.empty')}</p>
                  </>
                : <p role="status">{t('ResumableSessions.empty')}</p>
        : <>
          {failed && !loading && <HistoryLoadFailed />}
          {environmentRefreshFailed && <EnvironmentRetryNote message={t('ResumableSessions.environmentRefreshFailed')} />}
          {matches.length === 0
            ? <p role="status">{t('ResumableSessions.noMatches')}</p>
            : <>
              <p role="status">{t('SetupGuide.sessionsFound', { count: matches.length })}</p>
              <ResumableSessionList sessions={matches} />
            </>}
        </>}
    </div>
  )
}
