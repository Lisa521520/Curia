// Modified for Curia; see MODIFICATIONS.md.
import { useId, useState, type FormEvent, type KeyboardEvent } from 'react'
import type { BrowserTab } from '@antumi/protocol'
import { t } from '../i18n'
import { deleteBookmark, perform, useBookmarksSupported, useCore } from '../core-store'
import { openUserBrowserTab } from '../browser-state'
import { BROWSER_SEARCH_ENGINES, BROWSER_SEARCH_NAMES, browserDestination, type BrowserSearchEngine } from '../browser-search'
import { setPreference, usePreferences } from '../preferences'
import { FrequentPages, SiteIcon, hostOf } from './BrowserHistory'
import { Segmented } from './SettingsControls'
import { ArrowRightIcon, SearchIcon } from './icons'
import './browser-start-page.css'

// How many bookmarks the start page shows before leaving the rest to the bookmarks menu.
const SHOWN_BOOKMARKS = 10

// A Chrome-like new tab: one box for a word or an address, then the user's bookmarks and the pages
// they visit most. A new tab's start page stands in for its page until something loads; with no
// tab open, it is the whole panel. Every link opens in that tab when there is one, so following
// one does not leave an empty new tab behind.
export function BrowserStartPage({ tab }: { tab: BrowserTab | null }) {
  const [query, setQuery] = useState('')
  const engineLabel = useId()
  const engine = usePreferences((state) => state.browserSearchEngine)
  const supported = useBookmarksSupported()
  const bookmarks = useCore((state) => state.bookmarks)
  const shown = bookmarks.slice(0, SHOWN_BOOKMARKS)

  const go = (url: string) => {
    if (tab) void perform((rpc) => rpc.call('browser.userNavigate', { tabId: tab.id, to: { url } }))
    else void openUserBrowserTab(url)
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const text = query.trim()
    if (!text) return
    setQuery('')
    go(browserDestination(text, engine).url)
  }
  const submitKeys = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && event.nativeEvent.isComposing) event.preventDefault()
  }

  return (
    <div className="browser-start">
      <div className="browser-start-inner">
        <form className="browser-start-search" role="search" onSubmit={submit}>
          <SearchIcon />
          <input
            className="browser-start-input"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={submitKeys}
            placeholder={t('BrowserSearch.placeholder')}
            aria-label={t('BrowserSearch.placeholder')}
            autoFocus
            spellCheck={false}
          />
          <button type="submit" className="browser-start-go" aria-label={t('BrowserSearch.submit')} disabled={!query.trim()}>
            <ArrowRightIcon />
          </button>
        </form>
        <div className="browser-start-engines">
          <span id={engineLabel}>{t('BrowserSearch.engine')}</span>
          <Segmented<BrowserSearchEngine>
            sliding
            labelId={engineLabel}
            value={engine}
            options={BROWSER_SEARCH_ENGINES.map((each) => ({ value: each, label: BROWSER_SEARCH_NAMES[each] }))}
            onChange={(next) => setPreference('browserSearchEngine', next)}
          />
        </div>
        {supported && (
          <section className="browser-start-section" aria-label={t('BrowserStart.bookmarks')}>
            <div className="browser-start-head">
              <strong>{t('BrowserStart.bookmarks')}</strong>
              {bookmarks.length > shown.length && <span>{t('BrowserStart.moreBookmarks', { count: bookmarks.length - shown.length })}</span>}
            </div>
            {shown.length === 0 ? (
              <p className="browser-start-empty">{t('BrowserStart.noBookmarks')}</p>
            ) : (
              <ul className="browser-start-grid">
                {shown.map((bookmark) => {
                  const title = bookmark.title || hostOf(bookmark.url)
                  return (
                    <li key={bookmark.id} className="browser-site">
                      <button type="button" className="browser-site-card" title={bookmark.url} onClick={() => go(bookmark.url)}>
                        <span className="browser-site-head">
                          <SiteIcon url={bookmark.url} />
                          <span className="browser-site-host">{hostOf(bookmark.url)}</span>
                        </span>
                        <span className="browser-site-title">{title}</span>
                      </button>
                      <button type="button" className="icon-button browser-site-forget" aria-label={t('BrowserBookmarks.deleteBookmark', { title })} title={t('BrowserBookmarks.deleteBookmark', { title })} onClick={() => deleteBookmark(bookmark.id)}>×</button>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        )}
        <FrequentPages onOpen={go} />
      </div>
    </div>
  )
}
