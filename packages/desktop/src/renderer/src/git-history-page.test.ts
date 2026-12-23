import { expect, it } from 'vitest'
import type { GitHistory } from '@antumi/protocol'
import { gitHistoryView, shownGitHistory, type GitHistoryPage } from './git-history-page'

const history = (next: number | null = null): GitHistory => ({ commits: [], tips: [], next })

it('keeps the previous page visible while the same ref and query refreshes', () => {
  const first: GitHistoryPage = { request: 'HEAD::r1', view: gitHistoryView('HEAD', ''), history: history(20) }
  expect(shownGitHistory(first, gitHistoryView('HEAD', ''))).toBe(first.history)
  const refreshed: GitHistoryPage = { ...first, request: 'HEAD::r2' }
  expect(shownGitHistory(refreshed, gitHistoryView('HEAD', ''))).toBe(first.history)
})

it('hides the previous page when the ref or the search changes', () => {
  const first: GitHistoryPage = { request: 'HEAD::r1', view: gitHistoryView('HEAD', ''), history: history() }
  expect(shownGitHistory(first, gitHistoryView('main', ''))).toBeNull()
  expect(shownGitHistory(first, gitHistoryView('HEAD', 'fix'))).toBeNull()
  expect(shownGitHistory(null, gitHistoryView('HEAD', ''))).toBeNull()
})
