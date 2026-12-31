// Modified for Curia; see MODIFICATIONS.md.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { maskedCredentialTitle, RpcError, type HistoryAccess, type HistoryAccessRequest, type RpcConnection } from '@antumi/protocol'
import { useOccludesBrowser } from '../browser-occlusion'
import { askConfirm } from '../confirm-dialog'
import { rpcErrorMessage, setChatSettings, setSettingsOpen, showError, useCore } from '../core-store'
import { getLocale, t } from '../i18n'
import { agentLabel } from '../labels'
import { dshRoute } from '../model-provider-choice'
import { Segmented, SettingsRow } from './SettingsControls'
import './history-consent.css'

export function HistoryAccessSetting({ value }: { value: HistoryAccess }) {
  const owner = useCore(s => s.rpc)
  const change = async (next: HistoryAccess) => {
    if (!owner || value === next) return
    if (next === 'all' && !await askConfirm({
      message: t('History.confirmAll'), confirm: t('History.all'), danger: true
    })) return
    const current = useCore.getState()
    if (current.rpc === owner && current.chatSettings?.historyAccess === value) await setChatSettings({ historyAccess: next })
  }
  return <SettingsRow
    label={t('SettingsPage.letAgentsReadYourAntumiRecords')}
    description={t(value === 'off' ? 'History.disabled' : value === 'all' ? 'History.unrestricted' : 'History.policy')}
    control={labelId => <Segmented<HistoryAccess> labelId={labelId} value={value} onChange={next => void change(next)}
      options={[{ value: 'off', label: t('History.off') }, { value: 'ask', label: t('History.ask') }, { value: 'all', label: t('History.all') }]} />}
  />
}

function safeName(value: string): string {
  return maskedCredentialTitle(value).replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').trim() || t('History.noTitle')
}

function when(time: number): string {
  return new Date(time).toLocaleString(getLocale(), { dateStyle: 'medium', timeStyle: 'short' })
}

// A decision that lost its request is stale; every other failure keeps the reason core or the
// connection gave, so an internal error or a dropped connection is not reported as expiry.
export function historyConsentError(error: unknown): string {
  return error instanceof RpcError && error.reason === 'history-request-gone'
    ? t('History.stale')
    : rpcErrorMessage(error)
}

export type PendingHistoryState = {
  owner: RpcConnection | null
  requests: HistoryAccessRequest[] | null
  error: string | null
}

export const PENDING_HISTORY_INITIAL: PendingHistoryState = { owner: null, requests: null, error: null }

export type PendingHistoryLoad =
  | { ok: true; requests: HistoryAccessRequest[] }
  | { ok: false; error: string }

export async function readPendingHistory(owner: RpcConnection): Promise<PendingHistoryLoad> {
  try {
    return { ok: true, requests: (await owner.call('history.pending', {})).requests }
  } catch (error) {
    return { ok: false, error: rpcErrorMessage(error) }
  }
}

// A failed read keeps the last queue for the same connection: what the user already saw stays
// answerable, and the failure is shown with a retry instead of silently clearing the dialog.
export function settlePendingHistory(state: PendingHistoryState, owner: RpcConnection, load: PendingHistoryLoad): PendingHistoryState {
  if (load.ok) return { owner, requests: load.requests, error: null }
  return { owner, requests: state.owner === owner ? state.requests : null, error: load.error }
}

export function PendingHistoryNotice({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <div className="legacy-history-notice" role="alert">
      <span>{t('ChatMentionMenu.loadFailed')} {error}</span>
      <button type="button" className="button ghost" onClick={onRetry}>{t('Common.retry')}</button>
    </div>
  )
}

export function HistoryRequestDetails({ request }: { request: HistoryAccessRequest }) {
  const { scope, conversationTitle, conversationId, agent, providerName, model } = request
  const route = [agentLabel(agent), providerName ? safeName(providerName) : t('History.local'),
    model ? safeName(dshRoute(model)?.model ?? model) : ''].filter(Boolean).join(' · ')
  const range = scope.from ? t('History.span', { start: when(scope.from), end: when(scope.to) }) : t('History.until', { time: when(scope.to) })
  const read = scope.kind === 'read' ? scope : null
  return <>
    <header className="modal-header"><h2 id="history-heading">{t(read?.unresolved ? 'History.unresolvedTitle' : read ? 'History.titleRead' : 'History.titleList')}</h2></header>
    <dl className="history-scope">
      <dt>{t('History.source')}</dt>
      <dd><bdi>{safeName(conversationTitle)}</bdi> <small>· {conversationId.slice(0, 8)}</small></dd>
      <dt>{t('History.destination')}</dt><dd><bdi>{route}</bdi></dd>
      {read && !read.unresolved && <>
        <dt>{t('History.target')}</dt>
        <dd>{t(read.recordKind === 'task' ? 'History.task' : read.recordKind === 'discussion' ? 'History.discussion' : 'History.conversation')} · <bdi>{safeName(read.recordTitle)}</bdi> <small>· {read.recordId.slice(0, 8)}</small></dd>
      </>}
      <dt>{t(read ? 'History.messageTime' : 'History.time')}</dt><dd>{range}</dd>
    </dl>
    <p id="history-description">{scope.kind === 'list'
      ? [t('History.list', { count: scope.limit }), scope.searching && t('History.search')].filter(Boolean).join(' ')
      : scope.unresolved ? t('History.unresolved')
      : t(scope.recordKind === 'task' ? 'History.readTask' : scope.recordKind === 'discussion' ? 'History.readDiscussion' : 'History.readConversation', { count: scope.maxChars })}</p>
    <p className="muted">{t('History.revocation')}</p>
  </>
}

// Keep this out of agent permission prompts: neither unattended mode nor a remembered tool choice can answer.
function HistoryQuestion({ request, remaining, owner, refresh, error }: {
  request: HistoryAccessRequest; remaining: number; owner: RpcConnection; refresh: () => void; error: string | null
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const locked = useRef(false)
  const [busy, setBusy] = useState(false)
  useOccludesBrowser()
  useLayoutEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])
  const respond = async (decision: 'deny' | 'once' | 'off') => {
    const state = useCore.getState()
    if (locked.current || state.rpc !== owner || state.connection !== 'connected' || state.chatSettings?.historyAccess !== 'ask') return
    locked.current = true
    setBusy(true)
    try {
      if (decision === 'off') await setChatSettings({ historyAccess: 'off' })
      else await owner.call('history.decide', { requestId: request.requestId, allow: decision === 'once' })
    } catch (failure) {
      if (useCore.getState().rpc === owner) showError(historyConsentError(failure))
    } finally {
      refresh()
      locked.current = false
      setBusy(false)
    }
  }
  return <dialog ref={dialog} className="modal history-consent" aria-labelledby="history-heading" aria-describedby="history-description"
    onCancel={event => { event.preventDefault(); void respond('deny') }}>
    <div className="modal-body">
      <HistoryRequestDetails request={request} />
      {error && <PendingHistoryNotice error={error} onRetry={refresh} />}
      {remaining > 0 && <p className="muted">{t('History.another', { count: remaining })}</p>}
      <footer className="modal-footer">
        <button type="button" className="button" disabled={busy} onClick={() => void respond('deny')}>{t('History.deny')}</button>
        <button type="button" className="button ghost history-off" disabled={busy} onClick={() => void respond('off')}>{t('History.turnOff')}</button>
        <button type="button" className="button primary" disabled={busy} onClick={() => void respond('once')}>{t('History.once')}</button>
      </footer>
    </div>
  </dialog>
}

function PendingHistory({ owner }: { owner: RpcConnection }) {
  const [state, setState] = useState<PendingHistoryState>(PENDING_HISTORY_INITIAL)
  const refresh = useRef(() => {})
  useEffect(() => {
    let active = true
    let version = 0
    const load = () => {
      const current = ++version
      void readPendingHistory(owner).then((result) => {
        if (active && current === version) setState((previous) => settlePendingHistory(previous, owner, result))
      })
    }
    refresh.current = load
    const stop = owner.on('history.pendingChanged', load)
    load()
    return () => { active = false; stop(); refresh.current = () => {} }
  }, [owner])
  const own = state.owner === owner ? state : null
  const first = own?.requests?.[0]
  const retry = () => refresh.current()
  if (own && first && own.requests) return <HistoryQuestion key={first.requestId} owner={owner} request={first}
    remaining={own.requests.length - 1} refresh={retry} error={own.error} />
  return own?.error ? <PendingHistoryNotice error={own.error} onRetry={retry} /> : null
}

export function HistoryConsent() {
  const rpc = useCore(s => s.rpc)
  const ask = useCore(s => s.connection === 'connected' && s.chatSettings?.historyAccess === 'ask')
  return ask && rpc?.features.includes('history-consent') ? <PendingHistory owner={rpc} /> : null
}

export function LegacyHistoryNotice() {
  const unsafe = useCore(s => s.connection === 'connected' && s.rpc && !s.rpc.features.includes('history-consent')
    && s.chatSettings?.readHistory === true && !s.settingsOpen)
  return unsafe ? <div className="legacy-history-notice" role="status">
    <span>{t('History.legacyNotice')}</span>
    <button type="button" className="button ghost" onClick={() => setSettingsOpen(true, 'permissions')}>{t('History.manage')}</button>
  </div> : null
}
