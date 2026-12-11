// Modified for Curia; see MODIFICATIONS.md.
import { useEffect, useState } from 'react'
import type { AgentKind, ExternalSession } from '@antumi/protocol'
import { getLocale, t } from '../i18n'
import { agentLabel, agoText } from '../labels'
import { loadExternalSessions, resumeSession, useExternalSessions } from '../external-sessions'
import { useCore } from '../core-store'
import { usePreferences } from '../preferences'
import { useProviderProbes } from '../provider-probes'
import { canResume, resumableSessions } from '../resumable-sessions'
import { AgentIcon } from './icons'
import { projectName } from './ProjectPicker'
import './resumable-sessions.css'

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
            <span className="resumable-session-title" title={session.firstPrompt}>{session.title}</span>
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

export function HistorySessionsSettings() {
  const open = useCore((state) => state.settingsOpen)
  const connected = useCore((state) => state.connection === 'connected')
  const environment = useCore((state) => state.environment)
  const providers = useCore((state) => state.modelProviders)
  const disabled = usePreferences((state) => state.disabledAgents)
  const probes = useProviderProbes((state) => state.probes)
  const { sessions, loading } = useExternalSessions()
  const [query, setQuery] = useState('')
  const history = resumableSessions(sessions ?? [], (agent) => canResume(agent, environment, disabled, providers, probes))
  const search = query.trim().toLowerCase()
  const matches = history.all.filter((session) => [
    session.title, session.firstPrompt, session.cwd, projectName(session.cwd), agentLabel(session.agent)
  ].some((value) => value.toLowerCase().includes(search)))
  useEffect(() => {
    if (open && connected) void loadExternalSessions()
  }, [open, connected])
  return (
    <div className="history-sessions-settings">
      <div className="history-sessions-toolbar">
        <input type="search" className="input" value={query} placeholder={t('ResumableSessions.search')}
          aria-label={t('ResumableSessions.search')} onChange={(event) => setQuery(event.target.value)} />
      </div>
      {!connected ? <p role="status">{t('SetupGuide.disconnected')}</p>
        : loading || sessions === null ? <p role="status">{t('SetupGuide.findingSessions')}</p>
        : history.count === 0 ? <p role="status">{t('ResumableSessions.empty')}</p>
        : matches.length === 0 ? <p role="status">{t('ResumableSessions.noMatches')}</p>
        : <>
          <p role="status">{t('SetupGuide.sessionsFound', { count: matches.length })}</p>
          <ResumableSessionList sessions={matches} />
        </>}
    </div>
  )
}
