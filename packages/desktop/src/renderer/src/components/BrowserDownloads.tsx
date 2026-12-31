// Modified for Curia; see MODIFICATIONS.md.
import { useCallback, useEffect, useState } from 'react'
import { create } from 'zustand'
import type { BrowserDownload, RpcConnection } from '@antumi/protocol'
import { perform, useCore } from '../core-store'
import { humanizeRpcError } from '../labels'
import { t } from '../i18n'
import { Popover } from './Popover'
import { DownloadIcon } from './icons'
import './browser-downloads.css'

export type BrowserDownloadsStatus = 'idle' | 'loading' | 'ready' | 'failed'

export type BrowserDownloadsSnapshot = {
  downloads: BrowserDownload[]
  status: BrowserDownloadsStatus
  error: string | null
}

type BrowserDownloadsStore = BrowserDownloadsSnapshot & {
  rpc: RpcConnection | null
  // Each read and each event takes a new token; a reply that does not own the latest token is stale.
  token: number
  // Retrying changes this so the mounted hook reads again on the same connection.
  attempt: number
}

const NO_DOWNLOADS: BrowserDownload[] = []

// The panel's list and its button both read this, so a failed first read reaches the button and the
// popover instead of looking like an empty session.
const useDownloadsStore = create<BrowserDownloadsStore>()(() => ({
  rpc: null, downloads: NO_DOWNLOADS, status: 'idle', error: null, token: 0, attempt: 0
}))

export function browserDownloadsSnapshot(): BrowserDownloadsSnapshot {
  const { downloads, status, error } = useDownloadsStore.getState()
  return { downloads, status, error }
}

function failureMessage(failure: unknown): string {
  return failure instanceof Error ? failure.message : String(failure)
}

// Start a read on this connection. A new connection or retry invalidates older replies, and the
// list is cleared so nothing from a previous read can pass for this one's answer.
function beginBrowserDownloads(rpc: RpcConnection): number {
  useDownloadsStore.setState((state) => ({ rpc, downloads: NO_DOWNLOADS, status: 'loading', error: null, token: state.token + 1 }))
  return useDownloadsStore.getState().token
}

export function clearBrowserDownloads(): void {
  useDownloadsStore.setState((state) => ({ rpc: null, downloads: NO_DOWNLOADS, status: 'idle', error: null, token: state.token + 1 }))
}

export function browserDownloadsLoaded(rpc: RpcConnection, token: number, downloads: BrowserDownload[]): void {
  useDownloadsStore.setState((state) => state.rpc === rpc && state.token === token ? { downloads, status: 'ready', error: null } : state)
}

export function browserDownloadsFailed(rpc: RpcConnection, token: number, error: string): void {
  useDownloadsStore.setState((state) => state.rpc === rpc && state.token === token ? { status: 'failed', error } : state)
}

// An event is the newest word on this connection: it clears a failed read and makes a reply still
// in flight stale, so an older snapshot cannot undo it.
export function browserDownloadsChanged(rpc: RpcConnection, downloads: BrowserDownload[]): void {
  useDownloadsStore.setState((state) => state.rpc === rpc
    ? { downloads, status: 'ready', error: null, token: state.token + 1 }
    : state)
}

export function retryBrowserDownloads(): void {
  // A list an event has just refreshed is no longer failed: leave it rather than reloading it.
  useDownloadsStore.setState((state) => state.status === 'failed'
    ? { status: 'loading', error: null, token: state.token + 1, attempt: state.attempt + 1 }
    : state)
}

// The read and the change subscription for one connection. Returns the cleanup for the hook effect.
export function connectBrowserDownloads(rpc: RpcConnection): () => void {
  const token = beginBrowserDownloads(rpc)
  let live = true
  const off = rpc.on('browser.downloadsChanged', ({ downloads }) => { if (live) browserDownloadsChanged(rpc, downloads) })
  void rpc.call('browser.downloads', {}).then(
    (downloads) => { if (live) browserDownloadsLoaded(rpc, token, downloads) },
    (failure: unknown) => { if (live) browserDownloadsFailed(rpc, token, failureMessage(failure)) }
  )
  return () => { live = false; off() }
}

export function useBrowserDownloads(): BrowserDownload[] {
  const rpc = useCore((state) => state.rpc)
  const downloads = useDownloadsStore((state) => state.downloads)
  const attempt = useDownloadsStore((state) => state.attempt)
  useEffect(() => {
    if (!rpc?.features.includes('browser-file-transfers')) {
      clearBrowserDownloads()
      return
    }
    return connectBrowserDownloads(rpc)
  }, [rpc, attempt])
  return downloads
}

// Whether a download read is still on its way or failed, for the start page to keep its downloads
// entry reachable so the error and retry can be seen even before any tab exists.
export function useBrowserDownloadsStatus(): BrowserDownloadsStatus {
  return useDownloadsStore((state) => state.status)
}

// Exact enough to watch a download move: bytes under a kilobyte, a decimal while the number is small.
export function downloadSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const [value, unit] = bytes < 1024 ** 2 ? [bytes / 1024, 'KB'] : bytes < 1024 ** 3 ? [bytes / 1024 ** 2, 'MB'] : [bytes / 1024 ** 3, 'GB']
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${unit}`
}

type BrowserDownloadsBody =
  | { kind: 'loading' }
  | { kind: 'failed'; message: string }
  | { kind: 'list'; downloads: BrowserDownload[] }
  | { kind: 'empty' }

// What the popover shows: only a settled read with nothing in it says there are no downloads.
export function browserDownloadsBody(state: BrowserDownloadsSnapshot): BrowserDownloadsBody {
  if (state.status === 'failed') return { kind: 'failed', message: state.error ?? '' }
  if (state.status !== 'ready') return { kind: 'loading' }
  return state.downloads.length > 0 ? { kind: 'list', downloads: state.downloads } : { kind: 'empty' }
}

function DownloadRow({ download }: { download: BrowserDownload }) {
  const [busy, setBusy] = useState(false)
  const syncing = download.syncing === true
  // A syncing download has all its bytes here and nothing left to cancel, so it is no longer active.
  const active = download.finishedAt === null && !syncing
  const percentage = download.totalBytes > 0 ? Math.min(100, Math.floor(download.receivedBytes / download.totalBytes * 100)) : null
  const action = async (action: 'open' | 'reveal' | 'cancel') => {
    setBusy(true)
    try { await perform((rpc) => rpc.call('browser.downloadAction', { id: download.id, action })) }
    finally { setBusy(false) }
  }
  const state = syncing ? t('BrowserDownloads.syncing') : download.paused ? t('BrowserDownloads.paused') : download.state === 'completed' ? t('BrowserDownloads.completed') : download.state === 'cancelled' ? t('BrowserDownloads.cancelled') : download.state === 'interrupted' ? t('BrowserDownloads.interrupted') : t('BrowserDownloads.downloading')
  return <li className="browser-download-row">
    <div className="browser-download-heading"><span className="browser-download-name" title={download.path || download.filename}>{download.filename}</span><span className="muted">{state}</span></div>
    <div className="browser-download-meta"><span>{downloadSize(download.receivedBytes)}{download.totalBytes > 0 ? ` / ${downloadSize(download.totalBytes)}` : ''}{active && percentage !== null ? ` · ${percentage}%` : ''}</span>
      {active ? <button type="button" className="link-button" disabled={busy} onClick={() => void action('cancel')}>{t('Common.cancel')}</button>
        : download.state === 'completed' && <><button type="button" className="link-button" disabled={busy} onClick={() => void action('open')}>{t('ChatBrowserCard.open')}</button><button type="button" className="link-button" disabled={busy} onClick={() => void action('reveal')}>{t('BrowserDownloads.reveal')}</button></>}
    </div>
    {active && <progress className="browser-download-progress" aria-label={t('BrowserDownloads.progress', { name: download.filename })} max={download.totalBytes || undefined} value={download.totalBytes > 0 ? download.receivedBytes : undefined} />}
  </li>
}

// Props-only popover body so the failed, loading and settled states render the same on the server.
export function BrowserDownloadsPanel({ downloads, status, error, onRetry }: BrowserDownloadsSnapshot & { onRetry: () => void }) {
  const body = browserDownloadsBody({ downloads, status, error })
  if (body.kind === 'loading') return <p className="menu-note" role="status">{t('DashboardPanel.loading')}</p>
  if (body.kind === 'failed') return <p className="menu-note" role="alert">
    {t('ChatMentionMenu.loadFailed')}{body.message ? ` (${humanizeRpcError(body.message)})` : ''}{' '}
    <button type="button" className="link-button" onClick={onRetry}>{t('Common.retry')}</button>
  </p>
  if (body.kind === 'list') return <ul className="browser-download-list">{body.downloads.map((download) => <DownloadRow key={download.id} download={download} />)}</ul>
  return <p className="menu-note">{t('BrowserDownloads.empty')}</p>
}

export function BrowserDownloadsButton({ downloads }: { downloads: BrowserDownload[] }) {
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const supported = useCore((state) => state.rpc?.features.includes('browser-file-transfers'))
  const status = useDownloadsStore((state) => state.status)
  const error = useDownloadsStore((state) => state.error)
  const active = downloads.filter((download) => download.finishedAt === null).length
  if (!supported) return null
  const failed = status === 'failed'
  const label = failed ? `${t('BrowserDownloads.title')} · ${t('ChatMentionMenu.loadFailed')}` : t('BrowserDownloads.title')
  return <span className="menu-anchor">
    <button type="button" className="tool-button browser-downloads-button" aria-label={label} data-tooltip={label} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}>
      <DownloadIcon />
      {failed ? <span className="tool-button-badge" aria-hidden="true">!</span> : active > 0 && <span className="tool-button-badge">{active}</span>}
    </button>
    {open && <Popover label={t('BrowserDownloads.title')} onClose={close} align="end"><div className="browser-downloads">
      <div className="browser-downloads-header"><strong>{t('BrowserDownloads.title')}</strong><span className="muted">{t('BrowserDownloads.session')}</span></div>
      <BrowserDownloadsPanel downloads={downloads} status={status} error={error} onRetry={retryBrowserDownloads} />
    </div></Popover>}
  </span>
}
