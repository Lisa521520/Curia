import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
vi.hoisted(() => {
  vi.stubGlobal('window', { antumi: undefined, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) })
  vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel' })
})
const { pullRequestPush } = await import('./pull-request-push')
const { PushRowView } = await import('./components/PullRequestPanel')
const { t } = await import('./i18n')

describe('what the pull request panel pushes', () => {
  it('offers a push when the remote branch is gone, even with nothing counted ahead', () => {
    expect(pullRequestPush({ branch: 'feature', upstream: 'origin/feature', ahead: 0, upstreamGone: true }, 'feature'))
      .toEqual({ kind: 'gone', branch: 'feature', name: 'origin/feature' })
  })

  it('keeps counting commits ahead and leaves an old core without the flag as before', () => {
    expect(pullRequestPush({ branch: 'feature', upstream: 'origin/feature', ahead: 2 }, 'feature'))
      .toEqual({ kind: 'ahead', branch: 'feature', count: 2 })
    expect(pullRequestPush({ branch: 'feature', upstream: 'origin/feature', ahead: 0 }, 'feature')).toBeNull()
    expect(pullRequestPush({ branch: 'feature', upstream: null, ahead: 0, upstreamGone: false }, 'feature')).toBeNull()
    expect(pullRequestPush({ branch: 'other', upstream: 'origin/feature', ahead: 1 }, 'feature')).toBeNull()
  })
})

describe('the push row shown for a pull request', () => {
  it('says the branch must be published again and offers Push when its remote branch is gone', () => {
    const html = renderToStaticMarkup(createElement(PushRowView, { push: { kind: 'gone', branch: 'feature', name: 'origin/feature' }, busy: false, onPush: () => {} }))
    expect(html).toContain(t('GitPush.creates', { name: 'origin/feature' }))
    expect(html).toContain(t('PullRequest.push'))
    expect(html).not.toContain('disabled')
  })

  it('keeps showing the unpushed commit count when commits are ahead', () => {
    const html = renderToStaticMarkup(createElement(PushRowView, { push: { kind: 'ahead', branch: 'feature', count: 2 }, busy: false, onPush: () => {} }))
    expect(html).toContain(t('PullRequest.unpushed', { count: 2 }))
    expect(html).toContain(t('PullRequest.push'))
  })
})

describe('the pull request panel wiring', () => {
  it('lets the git status gone flag and the branch decide the row', () => {
    const source = readFileSync(new URL('./components/PullRequestPanel.tsx', import.meta.url), 'utf8')
    expect(source).toContain('pullRequestPush(status, link.headBranch)')
    expect(source).toContain("action: { kind: 'push', from: push.branch }")
  })
})
