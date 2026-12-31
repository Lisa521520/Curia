// Modified for Curia; see MODIFICATIONS.md.
import { SlidingSegments } from './SlidingSegments'
import { SupportActions } from './ContactAuthor'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import type { BrowserConsole, BrowserNetworkDetail, BrowserTab } from '@antumi/protocol'
import { useOccludesBrowser } from '../browser-occlusion'
import { sendBrowserContextToComposer } from '../browser-context'
import { useCore } from '../core-store'
import { t } from '../i18n'
import { CloseIcon, RefreshIcon } from './icons'

const BODY_NOTES = { unavailable: 'BrowserActions.bodyUnavailable', binary: 'BrowserActions.bodyBinary', large: 'BrowserActions.bodyLarge', pending: 'BrowserActions.bodyPending', truncated: 'BrowserActions.bodyTruncated' } as const

// Pure view decisions, kept out of the dialog so tests can cover them without a DOM.
// A list poll only owns the list error; a detail read failure stays until that read is retried or succeeds.
export function diagnosticsAlert(listError: string | null, detailError: string | null): string | null {
  if (listError && detailError && listError !== detailError) return `${listError} · ${detailError}`
  return detailError ?? listError ?? null
}

// A detail belongs to the selected request only while that request is still in the list. An older
// detail must not stay on screen after the request has scrolled out of the latest records.
export function detailAfterList(selected: string | null, detail: BrowserNetworkDetail | null, network: readonly { id: string }[] | null | undefined): BrowserNetworkDetail | null {
  if (!selected || !detail) return null
  return network?.some((request) => request.id === selected) ? detail : null
}

export type DiagnosticsDetailView =
  | { kind: 'choose' }
  | { kind: 'loading' }
  | { kind: 'error'; error: string }
  | { kind: 'detail'; detail: BrowserNetworkDetail }

// The detail pane never falls through to a blank body: a failed read shows its error and retry, and
// while a request is leaving the list the old detail is hidden before the re-read answers.
export function detailState({ selected, requestPresent, loading, detail, detailError }: {
  selected: string | null
  requestPresent: boolean
  loading: boolean
  detail: BrowserNetworkDetail | null
  detailError: string | null
}): DiagnosticsDetailView {
  if (!selected) return { kind: 'choose' }
  if (loading) return { kind: 'loading' }
  if (detailError) return { kind: 'error', error: detailError }
  if (!requestPresent) return { kind: 'loading' }
  if (detail) return { kind: 'detail', detail }
  return { kind: 'loading' }
}

export function BrowserDiagnostics({ tab, onClose }: { tab: BrowserTab; onClose(): void }) {
  useOccludesBrowser()
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [view, setView] = useState<'network' | 'console'>('network')
  const [data, setData] = useState<BrowserConsole | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [detail, setDetail] = useState<BrowserNetworkDetail | null>(null)
  const [listError, setListError] = useState<string | null>(null)
  const [detailError, setDetailError] = useState<string | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailVersion, setDetailVersion] = useState(0)
  const fetching = useRef(false)
  const alive = useRef(true)
  const refresh = useCallback(async () => {
    const rpc = useCore.getState().rpc
    if (!rpc || fetching.current) return
    fetching.current = true
    try {
      const next = await rpc.call('browser.userConsole', { tabId: tab.id })
      if (alive.current) { setData(next); setListError(null) }
    } catch (error) { if (alive.current) setListError(error instanceof Error ? error.message : String(error)) }
    finally { fetching.current = false }
  }, [tab.id])
  useEffect(() => {
    alive.current = true
    dialog.current?.showModal()
    void refresh()
    const timer = setInterval(() => void refresh(), 2000)
    return () => { alive.current = false; clearInterval(timer); dialog.current?.close() }
  }, [refresh])
  const request = data?.network?.find((item) => item.id === selected)
  const requestPresent = Boolean(request)
  useEffect(() => {
    setDetail(null)
    setDetailError(null)
    setDetailLoading(false)
  }, [selected, tab.id])
  useEffect(() => {
    if (!selected) return
    const rpc = useCore.getState().rpc
    if (!rpc) return
    let current = true
    setDetail(null)
    setDetailLoading(true)
    void rpc.call('browser.userConsole', { tabId: tab.id, requestId: selected }).then(
      (value) => { if (current) { setDetail(value.request ?? null); setDetailError(null) } },
      (error: unknown) => { if (current) { setDetail(null); setDetailError(error instanceof Error ? error.message : String(error)) } }
    ).finally(() => { if (current) setDetailLoading(false) })
    return () => { current = false }
    // A request leaving the list re-reads its detail, so a stale detail is dropped and the browser
    // host's own "no longer in the recent records" message explains the failure. A previous detail
    // error stays in the alert until this read succeeds, so a list poll or retry cannot hide it.
  }, [selected, tab.id, detailVersion, requestPresent])
  const alert = diagnosticsAlert(listError, detailError)
  const detailView = detailState({ selected, requestPresent, loading: detailLoading, detail: detailAfterList(selected, detail, data?.network), detailError })
  const retryDetail = () => { setDetailVersion((value) => value + 1) }
  const consoleText = [...(data?.errors ?? []).map((text) => `[error] ${text}`), ...(data?.messages ?? []).map((entry) => `[${entry.level}] ${entry.text}`), ...(data?.failedRequests ?? []).map((entry) => `${entry.method} ${entry.url} — ${entry.failure}`)].join('\n')
  const send = async () => {
    const text = view === 'console' ? consoleText.slice(-16000) : request && detailView.kind === 'detail' ? `${request.method} ${request.url}\nHTTP ${request.status ?? '—'} ${request.statusText}\n\n${JSON.stringify(detailView.detail, null, 2).slice(0, 24000)}` : ''
    if (!text) return
    if (await sendBrowserContextToComposer(tab, `${t(view === 'console' ? 'BrowserActions.console' : 'BrowserActions.network')} · ${tab.title}\n${tab.url}\n\n${text}`)) {
      dialog.current?.close()
      onClose()
    }
  }
  return <dialog ref={dialog} className="modal browser-diagnostics-dialog" aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); onClose() }} onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <div className="modal-body">
      <header className="modal-header"><h2 id={titleId}>{t('BrowserActions.diagnostics')}</h2><button type="button" className="icon-button" aria-label={t('Common.close')} onClick={onClose}><CloseIcon /></button></header>
      <p className="browser-diagnostics-page muted">{tab.title || tab.url}</p>
      <div className="browser-diagnostics-toolbar">
        <SlidingSegments className="segmented browser-diagnostics-tabs" selection={view} role="group" aria-label={t('BrowserActions.diagnostics')}><button type="button" aria-pressed={view === 'network'} onClick={() => setView('network')}>{t('BrowserActions.network')} · {data?.network?.length ?? 0}</button><button type="button" aria-pressed={view === 'console'} onClick={() => setView('console')}>{t('BrowserActions.console')} · {(data?.messages.length ?? 0) + (data?.errors.length ?? 0)}</button></SlidingSegments>
        <button type="button" className="tool-button" aria-label={t('BrowserPanel.reload')} data-tooltip={t('BrowserPanel.reload')} onClick={() => { void refresh(); setDetailVersion((value) => value + 1) }}><RefreshIcon /></button>
      </div>
      {alert && <p className="modal-error" role="alert">{alert}<SupportActions error={alert} /></p>}
      {view === 'network' ? <div className="browser-network-content">
        <div className="browser-network-list">
          {data?.network?.length ? <table><thead><tr><th>{t('BrowserActions.status')}</th><th>{t('BrowserActions.method')}</th><th>URL</th><th>{t('BrowserActions.duration')}</th></tr></thead><tbody>{[...data.network].reverse().map((item) => <tr key={item.id} data-selected={selected === item.id || undefined} data-failed={(item.status ?? 0) >= 400 || Boolean(item.failure) || undefined}><td>{item.status ?? (item.failure ? '×' : '…')}</td><td>{item.method}</td><td><button type="button" className="browser-network-url" title={item.url} onClick={() => setSelected(item.id)}>{item.url}</button></td><td>{item.durationMs === null ? '—' : `${item.durationMs} ms`}</td></tr>)}</tbody></table> : <p className="menu-note">{t('BrowserActions.noNetwork')}</p>}
        </div>
        <section className="browser-network-detail" aria-label={t('BrowserActions.requestDetails')}>
          {detailView.kind === 'choose' ? <p className="menu-note">{t('BrowserActions.chooseRequest')}</p>
            : detailView.kind === 'loading' ? <p className="menu-note">{t('BrowserActions.loadingDetails')}</p>
            : detailView.kind === 'error' ? <div>
              <p className="modal-error" role="alert">{detailView.error}<SupportActions error={detailView.error} /></p>
              <button type="button" className="button" onClick={retryDetail}>{t('Common.retry')}</button>
            </div>
            : <>
              <h3>{t('BrowserActions.requestHeaders')}</h3><pre>{JSON.stringify(detailView.detail.requestHeaders, null, 2)}</pre>
              {detailView.detail.requestBody && <><h3>{t('BrowserActions.requestBody')}</h3><pre>{detailView.detail.requestBody}</pre></>}
              <h3>{t('BrowserActions.responseHeaders')}</h3><pre>{JSON.stringify(detailView.detail.responseHeaders, null, 2)}</pre>
              <h3>{t('BrowserActions.responseBody')}</h3><pre>{detailView.detail.responseBody ?? '—'}</pre>
              {detailView.detail.bodyNote && <p className="menu-note">{t(BODY_NOTES[detailView.detail.bodyNote])}</p>}
            </>}
        </section>
      </div> : <pre className="browser-console-output">{consoleText || t('BrowserActions.noConsole')}</pre>}
      <footer className="browser-dialog-actions"><span className="muted">{t('BrowserActions.diagnosticsHint')}</span><button type="button" className="button primary" disabled={view === 'console' ? !consoleText : detailView.kind !== 'detail' || !request || detailLoading} onClick={send}>{t('BrowserActions.sendToChat')}</button></footer>
    </div>
  </dialog>
}
