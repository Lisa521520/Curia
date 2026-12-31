// Modified for Curia; see MODIFICATIONS.md.
import { useEffect, useMemo } from 'react'
import { create } from 'zustand'
import { maskedCredentialTitle, type AgentKind, type ExternalSession, type RpcConnection } from '@antumi/protocol'
import { askConfirm } from './confirm-dialog'
import { t } from './i18n'
import { agentLabel } from './labels'
import { usePreferences } from './preferences'
import { projectCaption, projectName } from './project-names'
import { externalSessionEntries } from './search-palette'
import { perform, selectConversation, useCore } from './core-store'
import { cacheScopeReady, externalSessionsKey, onCacheScopeChange } from './backend-cache'

function markHistory(label: string): void {
  try {
    const w = window as unknown as { __boot?: [string, number][] }
    ;(w.__boot ??= []).push([`hist:${label}`, Math.round(performance.now())])
  } catch { /* outside the window */ }
}

type ExternalSessionsState = {
  sessions: ExternalSession[] | null
  loading: boolean
  owner?: RpcConnection
  failed?: boolean
  // When this connection's last read finished, so a fresh answer is reused instead of rescanned.
  loadedAt?: number
  unavailable?: AgentKind[]
  importing?: boolean
  importFailed?: ExternalSession
}
function storage(): Storage | null {
  try { return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null } catch { return null }
}

// The last scan, kept across launches so history and Settings show it at once while a fresh scan runs.
function readCachedSessions(): ExternalSession[] | null {
  if (!cacheScopeReady()) return null
  try {
    const raw = storage()?.getItem(externalSessionsKey())
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed as ExternalSession[] : null
  } catch {
    return null
  }
}

function writeCachedSessions(sessions: readonly ExternalSession[]): void {
  if (!cacheScopeReady()) return
  try {
    storage()?.setItem(externalSessionsKey(), JSON.stringify(sessions))
  } catch { /* no storage or over quota: the in-memory list still works */ }
}

// What the first visit offers to go on with; the previous launch's scan until the first fresh one answers.
export const useExternalSessions = create<ExternalSessionsState>()(() => ({ sessions: readCachedSessions(), loading: false }))

// Re-entering the new-conversation page should show the cache it already has, not start another
// scan for the same connection. Failures and a new connection still trigger a fresh read at once.
export const RESCAN_INTERVAL_MS = 15_000

// Whether asking for the history now would read again: the rows belong to another connection, the
// last read failed, or its answer is past the reuse window. A read already under way is the
// answer; a finished read without a timestamp is reused rather than forcing another read.
export function externalSessionsScanDue(
  state: Pick<ExternalSessionsState, 'owner' | 'loading' | 'failed' | 'loadedAt'>,
  rpc: RpcConnection | null,
  now = Date.now()
): boolean {
  if (!rpc || (state.loading && state.owner === rpc)) return false
  if (state.owner !== rpc) return true
  if (state.failed) return true
  return state.loadedAt !== undefined && now - state.loadedAt >= RESCAN_INTERVAL_MS
}

// A backend that fell back to this machine replaces what the window staged for the one it chose.
// A load already under way keeps its owner and loading state, so its answer for the real backend
// still lands; only the rows shown meanwhile change hands. A failed load keeps its failure. Rows
// already loaded for the running backend were written while the scope was unknown, so keep them
// under the scope now known.
onCacheScopeChange(() => {
  const state = useExternalSessions.getState()
  if (state.owner && !state.loading && !state.failed) {
    if (state.sessions) writeCachedSessions(state.sessions)
    return
  }
  const keepFailure = Boolean(state.owner && state.failed && !state.loading)
  useExternalSessions.setState({
    sessions: readCachedSessions(),
    ...(state.owner ? {} : { loading: false }),
    failed: keepFailure,
    loadedAt: undefined,
    unavailable: undefined,
    importFailed: undefined
  })
})

// Quietly: a first visit is no place for an error about a folder the user never opened here.
export async function loadExternalSessions(): Promise<void> {
  const { rpc } = useCore.getState()
  const state = useExternalSessions.getState()
  if (!rpc || !externalSessionsScanDue(state, rpc)) return
  if (!rpc.features.includes('session-import')) {
    useExternalSessions.setState({ owner: rpc, sessions: [], loading: false, failed: false, loadedAt: Date.now() }, true)
    return
  }
  const same = state.owner === rpc
  useExternalSessions.setState({ owner: rpc, loading: true, sessions: state.sessions, importing: same && state.importing }, true)
  markHistory('load-start')
  try {
    const { sessions, warnings } = await rpc.call('sessionImports.list', {})
    if (useExternalSessions.getState().owner !== rpc) return
    const unavailable = [...new Set(warnings?.map(warning => warning.agent))]
    writeCachedSessions(sessions)
    useExternalSessions.setState({ sessions, unavailable, loading: false, failed: false, loadedAt: Date.now() })
    markHistory('load-end')
  } catch {
    if (useExternalSessions.getState().owner === rpc) {
      const kept = useExternalSessions.getState().sessions
      useExternalSessions.setState({ sessions: kept ?? [], loading: false, failed: true, loadedAt: Date.now() })
    }
    markHistory('load-failed')
  }
}

export function useExternalSessionsWhen(wanted: boolean): ExternalSession[] | null {
  const connected = useCore((state) => state.connection === 'connected')
  const rpc = useCore(state => state.rpc)
  const owner = useExternalSessions(state => state.owner)
  const sessions = useExternalSessions(state => state.sessions)
  const loading = useExternalSessions(state => state.loading)
  const current = owner && owner !== rpc ? null : sessions
  // A cached list still refreshes once this connection is up; the cached rows stay visible meanwhile.
  useEffect(() => {
    if (wanted && connected && rpc && owner !== rpc && !(loading && owner === rpc)) void loadExternalSessions()
  }, [wanted, connected, current, owner, rpc, loading])
  return current
}

// Disambiguate identical titles only on demand, never as a permanent second line.
export function externalSessionTitle(session: ExternalSession, sessions: readonly ExternalSession[]): string {
  const title = maskedCredentialTitle(session.title)
  if (!sessions.some(other => other.agent === session.agent && other.sessionId !== session.sessionId &&
      other.title === session.title && other.status === 'new' && !other.problem && !other.conversationId)) return title
  const project = projectCaption(session.cwd)
  return [title, project && maskedCredentialTitle(project), new Date(session.updatedAt).toLocaleString()].filter(Boolean).join(' · ')
}

// One scan for a search, then filter its summaries locally as the user types.
export function useExternalSearch(query: string) {
  const rpc = useCore(state => state.rpc)
  const disabled = usePreferences(state => state.disabledAgents)
  const { owner, sessions, loading, failed, unavailable, importing, importFailed } = useExternalSessions(state => state)
  const enabled = Boolean(query && rpc?.features.includes('session-import'))
  useEffect(() => { if (enabled) void loadExternalSessions() }, [enabled, rpc])
  const current = enabled && owner === rpc
  const entries = useMemo(() => current && sessions
    ? externalSessionEntries(sessions, query, disabled, session => agentLabel(session.agent), projectName)
    : [], [current, sessions, query, disabled])
  const partial = current && !loading && unavailable?.filter(agent => !disabled.includes(agent)).map(agentLabel).join(' / ')
  return {
    entries, pending: enabled && (!current || loading), failed: current && Boolean(failed), retry: loadExternalSessions,
    partial, importing: current && importing,
    choiceTitle: (session: ExternalSession) => externalSessionTitle(session, sessions ?? []),
    importFailed: importFailed && entries.some(entry => entry.external.agent === importFailed.agent && entry.id === importFailed.sessionId)
  }
}

export async function confirmExternalSession(session: ExternalSession, onImported?: () => void): Promise<boolean> {
  const { rpc } = useCore.getState()
  const available = () => {
    const current = useExternalSessions.getState()
    return rpc && !current.importing && current.owner === rpc && useCore.getState().rpc === rpc && current.sessions?.some(item =>
      item.agent === session.agent && item.sessionId === session.sessionId && item.status === 'new' && !item.problem &&
      item.cwd === session.cwd && item.title === session.title && item.continuation === session.continuation
    ) && !usePreferences.getState().disabledAgents.includes(session.agent)
  }
  if (!available()) return false
  const question = t('SearchPalette.importQuestion', { agent: agentLabel(session.agent), title: externalSessionTitle(session, useExternalSessions.getState().sessions ?? []) })
  const message = session.continuation === 'handoff' ? question + '\n' + t('ResumableSessions.handoffHint') : question
  if (!await askConfirm({ message, confirm: t('SearchPalette.importContinue'), focusCancel: true }) || !available()) return false
  useExternalSessions.setState({ importing: true, importFailed: undefined })
  try {
    const opened = await resumeSession(session)
    if (opened) onImported?.()
    else if (useExternalSessions.getState().owner === rpc) useExternalSessions.setState({ importFailed: session })
    return opened
  } finally {
    if (useExternalSessions.getState().owner === rpc) useExternalSessions.setState({ importing: false })
  }
}

export async function resumeSession(session: ExternalSession): Promise<boolean> {
  const owner = useCore.getState().rpc
  const result = await perform((rpc) => rpc.call('sessionImports.import', { sessions: [{ agent: session.agent, sessionId: session.sessionId }] }))
  const conversation = result?.conversations[0]
  if (!conversation || useCore.getState().rpc !== owner) return false
  useExternalSessions.setState(({ sessions }) => {
    const next: ExternalSession[] | null = sessions?.map((each): ExternalSession => each.agent === session.agent && each.sessionId === session.sessionId ? { ...each, status: 'imported' as const, conversationId: conversation.id } : each) ?? null
    if (next) writeCachedSessions(next)
    return { sessions: next }
  })
  selectConversation(conversation.id)
  return true
}
