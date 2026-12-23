import type { GitHistory } from '@antumi/protocol'

/** A loaded history page and what it was read for. */
export interface GitHistoryPage {
  /** The exact request that produced this page, including the refresh token. */
  request: string
  /** Ref and search query only: what the user is looking at. */
  view: string
  history: GitHistory
}

export const gitHistoryView = (gitRef: string, query: string): string => `${gitRef}:${query}`

/**
 * Keep the previous page on screen while a refresh of the same ref and query is in flight, so a
 * status update or the refresh button does not blank the commit list and lose the scroll position.
 */
export function shownGitHistory(page: GitHistoryPage | null, view: string): GitHistory | null {
  return page?.view === view ? page.history : null
}
