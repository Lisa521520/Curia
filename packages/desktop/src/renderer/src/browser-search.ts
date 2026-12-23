// Modified for Curia; see MODIFICATIONS.md.
import { normalizeBrowserUrl } from '@antumi/protocol'

// What the browser's address bar and start page search with when what was typed is no address.
export const BROWSER_SEARCH_ENGINES = ['bing', 'baidu', 'google'] as const
export type BrowserSearchEngine = typeof BROWSER_SEARCH_ENGINES[number]
export const BROWSER_SEARCH_NAMES: Record<BrowserSearchEngine, string> = { bing: 'Bing', baidu: '百度', google: 'Google' }
const SEARCH_URLS: Record<BrowserSearchEngine, string> = {
  bing: 'https://www.bing.com/search?q=',
  baidu: 'https://www.baidu.com/s?wd=',
  google: 'https://www.google.com/search?q='
}

// A scheme, a local server or a dotted host is an address; a bare word or phrase is a search. A
// dotted Chinese phrase stays a search, since only a Latin TLD is a host name here.
export function looksLikeBrowserAddress(input: string): boolean {
  const text = input.trim()
  if (!text) return false
  if (/^(https?|file|about|data|blob):/i.test(text)) return true
  if (/\s/.test(text)) return false
  if (/^(?:localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)(?::\d{1,5})?(?:[/?#]\S*)?$/i.test(text)) return true
  if (/^(?:\d{1,3}\.){3}\d{1,3}(?::\d{1,5})?(?:[/?#]\S*)?$/.test(text)) return true
  return /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(?::\d{1,5})?(?:[/?#]\S*)?$/i.test(text)
}

export function browserSearchUrl(query: string, engine: BrowserSearchEngine = 'bing'): string {
  return `${SEARCH_URLS[engine]}${encodeURIComponent(query.trim())}`
}

// Where the address bar or the start page goes for what was typed.
export function browserDestination(input: string, engine: BrowserSearchEngine = 'bing'): { url: string; search: boolean } {
  const text = input.trim()
  if (looksLikeBrowserAddress(text)) return { url: normalizeBrowserUrl(text), search: false }
  return { url: browserSearchUrl(text, engine), search: true }
}
