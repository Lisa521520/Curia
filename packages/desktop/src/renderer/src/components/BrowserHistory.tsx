// Modified for Curia; see MODIFICATIONS.md.
import { t } from '../i18n'
import { useCallback, useEffect, useState } from 'react'
import type { BrowserHistoryEntry, RpcConnection } from '@antumi/protocol'
import { perform, useBrowserHistorySupported, useCore } from '../core-store'
import { focusBrowserTab, useConversationNames } from '../browser-state'
import { useOccludesBrowser } from '../browser-occlusion'
import { BROWSER_SEARCH_NAMES, type BrowserSearchEngine } from '../browser-search'
import { agoText, humanizeRpcError } from '../labels'
import { GlobeIcon, SearchIcon } from './icons'
import { setPreference, usePreferences } from '../preferences'

// Cards the empty panel shows, and rows the address bar suggests.
const FREQUENT = 12
export const ADDRESS_SUGGESTIONS = 6
// The colours a site's letter is drawn in when it has no icon (--graph-1 … --graph-6).
const SITE_COLOURS = 6

type Order = 'recent' | 'frequent'

function siteOf(url: string): { origin: string; host: string } | null {
  try {
    const { origin, hostname } = new URL(url)
    return { origin, host: hostname.replace(/^www\./, '') }
  } catch {
    return null
  }
}

export function hostOf(url: string): string {
  return siteOf(url)?.host ?? url
}

// What the history holds for a query, asked again whenever core says it changed. A snapshot is
// tagged with the request it answers: a query change shows loading at once, and a late reply or
// failure for an older query can never pass for the current one. 'idle' means not offered, not
// wanted, or not connected; agents' pages come too once the user asked for them.
export type BrowserHistoryStatus = 'idle' | 'loading' | 'ready' | 'failed'
export type BrowserHistorySnapshot = {
  entries: BrowserHistoryEntry[]
  status: BrowserHistoryStatus
  error: string | null
}
export type BrowserHistoryAnswer = { request: string; snapshot: BrowserHistorySnapshot }
export type BrowserHistoryResult = BrowserHistorySnapshot & { retry: () => void }
export type BrowserHistoryQuery = { query: string; agents: boolean; order: Order; limit: number }

const IDLE_HISTORY: BrowserHistorySnapshot = { entries: [], status: 'idle', error: null }

function failureMessage(failure: unknown): string {
  return failure instanceof Error ? failure.message : String(failure)
}

// The identity of one search: any change asks again and makes the previous answer stale.
export function browserHistoryRequest(query: string, agents: boolean, order: Order, limit: number, version: number): string {
  return JSON.stringify([query, agents, order, limit, version])
}

export function browserHistoryLoading(request: string): BrowserHistoryAnswer {
  return { request, snapshot: { entries: [], status: 'loading', error: null } }
}

export function browserHistoryReady(request: string, entries: BrowserHistoryEntry[]): BrowserHistoryAnswer {
  return { request, snapshot: { entries, status: 'ready', error: null } }
}

export function browserHistoryFailed(request: string, failure: unknown): BrowserHistoryAnswer {
  return { request, snapshot: { entries: [], status: 'failed', error: failureMessage(failure) } }
}

// What the current request has: its own answer, else loading until it arrives. Only the current
// request's entries are ever returned, so an answer to an earlier query is not shown under a new one.
export function browserHistorySnapshot(answer: BrowserHistoryAnswer | null, request: string | null): BrowserHistorySnapshot {
  if (request === null) return IDLE_HISTORY
  return answer?.request === request ? answer.snapshot : browserHistoryLoading(request).snapshot
}

// Ask once for a query; only the live connection reports, so a late reply or failure can never
// overwrite the query that replaced it. Returns the cleanup for the hook effect.
export function connectBrowserHistory(rpc: RpcConnection, params: BrowserHistoryQuery, request: string, onAnswer: (answer: BrowserHistoryAnswer) => void): () => void {
  let live = true
  void rpc.call('browserHistory.search', params).then(
    (found) => { if (live) onAnswer(browserHistoryReady(request, found)) },
    (failure: unknown) => { if (live) onAnswer(browserHistoryFailed(request, failure)) }
  )
  return () => { live = false }
}

export function useBrowserHistory(query: string, limit: number, wanted = true, order: Order = 'recent'): BrowserHistoryResult {
  const supported = useBrowserHistorySupported()
  const agents = usePreferences((s) => s.browserHistoryAgents)
  const rpc = useCore((s) => s.rpc)
  const version = useCore((s) => s.browserHistoryVersion)
  const [answer, setAnswer] = useState<BrowserHistoryAnswer | null>(null)
  const [attempt, setAttempt] = useState(0)
  const request = supported && rpc && wanted ? browserHistoryRequest(query, agents, order, limit, version) : null
  const snapshot = browserHistorySnapshot(answer, request)
  useEffect(() => {
    if (request === null || !rpc) return
    // A new query, a history change, another connection or a retry starts from loading, never
    // from the previous answer.
    setAnswer(browserHistoryLoading(request))
    return connectBrowserHistory(rpc, { query, agents, order, limit }, request, setAnswer)
  }, [rpc, request, query, agents, order, limit, attempt])
  const retry = useCallback(() => {
    if (request === null) return
    setAnswer(browserHistoryLoading(request))
    setAttempt((next) => next + 1)
  }, [request])
  return { ...snapshot, retry }
}

async function openInNewTab(url: string): Promise<void> {
  const opened = await perform((rpc) => rpc.call('browser.newTab', { url }))
  if (opened) focusBrowserTab(opened.id)
}

function forget({ url, conversationId }: BrowserHistoryEntry): void {
  void perform((rpc) => rpc.call('browserHistory.delete', { url, conversationId }))
}

const keyOf = (entry: BrowserHistoryEntry) => `${entry.conversationId ?? ''} ${entry.url}`

// A letter in one of the graph colours, the same for a site each time, and a globe for an
// address with no name to take a letter from. The page's CSP only allows local preview images,
// so a remote favicon request would only be blocked and logged; draw the fallback directly.
export function SiteIcon({ url }: { url: string }) {
  const site = siteOf(url)
  const host = site?.host ?? url
  if (!/^\p{L}/u.test(host)) return <span className="browser-site-icon" data-globe><GlobeIcon /></span>
  let hash = 0
  for (const char of host) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return <span className="browser-site-icon" data-letter data-graph={(hash % SITE_COLOURS) + 1}>{(host[0] ?? '?').toUpperCase()}</span>
}

function Opener({ conversationId }: { conversationId: string | null }) {
  const opener = useConversationNames()(conversationId)
  return opener ? <span className="browser-tab-owner" title={opener}>{opener}</span> : null
}

// Whether the section has anything to show: not offered before first use, nor a settled empty
// history with nothing asked and no agents' pages; loading and failure are never hidden as empty.
export function frequentPagesShown(history: BrowserHistorySnapshot, query: string, agents: boolean): boolean {
  if (history.status === 'idle') return false
  return !(history.status === 'ready' && history.entries.length === 0 && !query.trim() && !agents)
}

// Props only, so failed, loading and settled states render the same on the server.
export function FrequentPagesResults({ history, query, onOpen, onRetry }: {
  history: BrowserHistorySnapshot
  query: string
  onOpen: (url: string) => void
  onRetry: () => void
}) {
  if (history.status === 'idle') return null
  if (history.status === 'failed') {
    return (
      <p className="menu-note" role="alert">
        {t('ChatMentionMenu.loadFailed')}{history.error ? ` (${humanizeRpcError(history.error)})` : ''}{' '}
        <button type="button" className="link-button" onClick={onRetry}>{t('Common.retry')}</button>
      </p>
    )
  }
  if (history.status !== 'ready') return <p className="menu-note" role="status">{t('DashboardPanel.loading')}</p>
  if (history.entries.length === 0) return <p className="menu-note">{query.trim() ? t('BrowserHistory.noMatchingPages') : t('BrowserHistory.noPagesYet')}</p>
  return (
    <ul className="browser-site-grid">
      {history.entries.map((entry) => {
        const title = entry.title || hostOf(entry.url)
        return (
          <li key={keyOf(entry)} className="browser-site">
            <button type="button" className="browser-site-card" title={entry.url} onClick={() => onOpen(entry.url)}>
              <span className="browser-site-head">
                <SiteIcon url={entry.url} />
                <span className="browser-site-host">{hostOf(entry.url)}</span>
              </span>
              <span className="browser-site-title">{title}</span>
              <span className="browser-site-foot">
                <Opener conversationId={entry.conversationId} />
                <span>{t('BrowserHistory.visits', { count: entry.visits })} · {agoText(entry.visitedAt)}</span>
              </span>
            </button>
            <button type="button" className="icon-button browser-site-forget" aria-label={t('BrowserHistory.deleteEntry', { title })} title={t('BrowserHistory.deleteEntry', { title })} onClick={() => forget(entry)}>
              ×
            </button>
          </li>
        )
      })}
    </ul>
  )
}

// The pages visited most, as cards, for the panel with no tab open: one opens in a new tab of the
// user's own, unless the start page sends it through its own tab instead. A search narrows them,
// most visited still first.
export function FrequentPages({ onOpen }: { onOpen?: (url: string) => void } = {}) {
  const [query, setQuery] = useState('')
  const [clearing, setClearing] = useState(false)
  const agents = usePreferences((s) => s.browserHistoryAgents)
  const history = useBrowserHistory(query.trim(), FREQUENT, true, 'frequent')
  const open = onOpen ?? ((url: string) => void openInNewTab(url))
  // Nothing to show before anything was visited, nor from a core that keeps no history; the
  // switch stays once on, as the agents' pages may be all there is. A failed read is not empty.
  if (!frequentPagesShown(history, query, agents)) return null
  return (
    <section className="browser-history" aria-label={t('BrowserHistory.frequentPages')}>
      <div className="browser-history-header">
        <strong>{t('BrowserHistory.frequentPages')}</strong>
        <label className="browser-history-agents">
          <input type="checkbox" checked={agents} onChange={(event) => setPreference('browserHistoryAgents', event.target.checked)} />
          {t('BrowserHistory.includeAgents')}
        </label>
        {clearing ? (
          <span>
            <button type="button" className="link-button browser-history-confirm" onClick={() => { setClearing(false); void perform((rpc) => rpc.call('browserHistory.clear', {})) }}>{t('BrowserHistory.confirmClear')}</button>
            <button type="button" className="link-button" onClick={() => setClearing(false)}>{t('BrowserHistory.cancel')}</button>
          </span>
        ) : (
          <button type="button" className="link-button" onClick={() => setClearing(true)}>{t('BrowserHistory.clearHistory')}</button>
        )}
      </div>
      <input
        className="input browser-history-search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing && history.status === 'ready' && history.entries[0]) {
            event.preventDefault()
            open(history.entries[0].url)
          }
        }}
        aria-label={t('BrowserHistory.frequentPages')}
        placeholder={t('BrowserHistory.searchPages')}
      />
      <FrequentPagesResults history={history} query={query} onOpen={open} onRetry={history.retry} />
    </section>
  )
}

// What the address bar offers under what is typed: a search of the words when they are no address,
// followed by the pages from the history that match. The page's view is taken down while they show,
// as nothing drawn here can cover it.
export type AddressSuggestion =
  | { kind: 'search'; url: string; query: string; engine: BrowserSearchEngine }
  | { kind: 'history'; url: string; entry: BrowserHistoryEntry }

export function AddressSuggestions({ suggestions, picked, onPick }: { suggestions: readonly AddressSuggestion[]; picked: number; onPick: (suggestion: AddressSuggestion) => void }) {
  useOccludesBrowser()
  return (
    <ul className="menu menu-list browser-suggestions" role="listbox" aria-label={t('BrowserHistory.suggestions')}>
      {suggestions.map((suggestion, index) => (
        <li key={suggestion.kind === 'search' ? 'search' : keyOf(suggestion.entry)} role="option" aria-selected={index === picked}>
          <button
            type="button"
            tabIndex={-1}
            className="menu-item browser-history-item"
            data-picked={index === picked ? '' : undefined}
            // Before the address bar blurs, which would close the list under the click.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onPick(suggestion)}
          >
            {suggestion.kind === 'search' ? (
              <>
                <span className="browser-site-icon" data-globe><SearchIcon /></span>
                <span className="browser-bookmark-text">
                  <span className="menu-item-title">{t('BrowserSearch.searchWith', { engine: BROWSER_SEARCH_NAMES[suggestion.engine], query: suggestion.query })}</span>
                  <span className="browser-bookmark-where">{suggestion.url}</span>
                </span>
              </>
            ) : (
              <>
                <SiteIcon url={suggestion.entry.url} />
                <span className="browser-bookmark-text">
                  <span className="menu-item-title"><Opener conversationId={suggestion.entry.conversationId} />{suggestion.entry.title || hostOf(suggestion.entry.url)}</span>
                  <span className="browser-bookmark-where">{suggestion.entry.url}</span>
                </span>
              </>
            )}
          </button>
        </li>
      ))}
    </ul>
  )
}
