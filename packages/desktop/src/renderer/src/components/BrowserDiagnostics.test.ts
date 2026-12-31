import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { BrowserNetworkDetail, BrowserTab } from '@antumi/protocol'
import { t } from '../i18n'
import { BrowserDiagnostics, detailAfterList, detailState, diagnosticsAlert } from './BrowserDiagnostics'

const detail = (id = 'req-1'): BrowserNetworkDetail => ({
  id, requestHeaders: { accept: 'application/json' }, requestBody: null,
  responseHeaders: { 'content-type': 'application/json' }, responseBody: '{}', bodyNote: null
})
const network = (...ids: string[]) => ids.map((id) => ({ id }))
const tab: BrowserTab = {
  id: '55555555-5555-4555-8555-555555555555', conversationId: null, userOwned: true, url: 'https://example.com/doc', title: 'Example doc',
  loading: false, active: true, userDriving: false, agentActing: false, viewport: null, createdAt: 1
}

describe('the alert above the diagnostics body', () => {
  it('keeps a detail read failure after a later list poll succeeds', () => {
    const missing = '请求已不在最近记录中，请刷新列表'
    // The failure is recorded as the detail error; the 2-second list poll only clears its own error.
    expect(diagnosticsAlert(null, missing)).toBe(missing)
    expect(diagnosticsAlert(null, missing)).toContain(missing)
  })

  it('clears the detail error once its read succeeds, leaving a list failure visible', () => {
    expect(diagnosticsAlert('browser host down', null)).toBe('browser host down')
    expect(diagnosticsAlert(null, null)).toBeNull()
    expect(diagnosticsAlert('browser host down', 'timeout')).toBe('browser host down · timeout')
  })

  it('shows a shared message once when both reads fail the same way', () => {
    expect(diagnosticsAlert('offline', 'offline')).toBe('offline')
  })
})

describe('the detail that belongs to the selected request', () => {
  it('keeps the detail while the selected request is still in the list', () => {
    expect(detailAfterList('req-1', detail(), network('req-3', 'req-1', 'req-2'))).toEqual(detail())
    expect(detailAfterList('req-1', detail(), network('req-1'))).toEqual(detail())
  })

  it('drops an old detail once the selected request has left the recent records', () => {
    expect(detailAfterList('req-1', detail(), network('req-2', 'req-3'))).toBeNull()
    expect(detailAfterList('req-1', detail(), [])).toBeNull()
    // An unread list must not vouch for a detail either.
    expect(detailAfterList('req-1', detail(), null)).toBeNull()
    expect(detailAfterList('req-1', detail(), undefined)).toBeNull()
  })

  it('keeps no detail for another selection or an empty one', () => {
    expect(detailAfterList(null, detail(), network('req-1'))).toBeNull()
    expect(detailAfterList('req-1', null, network('req-1'))).toBeNull()
  })
})

describe('what the detail pane shows', () => {
  const base = { selected: 'req-1', requestPresent: true, loading: false, detail: null, detailError: null }

  it('asks for a selection only when none is chosen', () => {
    expect(detailState({ ...base, selected: null })).toEqual({ kind: 'choose' })
    // A stale detail or error can never bring back a body without a selection.
    expect(detailState({ ...base, selected: null, detail: detail(), detailError: 'offline' })).toEqual({ kind: 'choose' })
  })

  it('shows a failed read with its own message instead of a blank pane or an old detail', () => {
    const missing = '请求已不在最近记录中，请刷新列表'
    expect(detailState({ ...base, detail: detail(), detailError: missing })).toEqual({ kind: 'error', error: missing })
    // The request already left the list while the read failed: the error still explains it.
    expect(detailState({ ...base, requestPresent: false, detailError: missing })).toEqual({ kind: 'error', error: missing })
    expect(detailState({ ...base, requestPresent: false, detail: detail() })).toEqual({ kind: 'loading' })
    // While a re-read after the request left the list is under way, the alert keeps the old error and
    // the pane shows that a read is in progress.
    expect(detailState({ ...base, loading: true, requestPresent: false, detailError: missing })).toEqual({ kind: 'loading' })
  })

  it('shows a read in progress, a loaded detail, and never falls through to an empty body', () => {
    expect(detailState({ ...base, loading: true })).toEqual({ kind: 'loading' })
    expect(detailState({ ...base, detail: detail() })).toEqual({ kind: 'detail', detail: detail() })
    expect(detailState({ ...base })).toEqual({ kind: 'loading' })
    // A request that has left the list never renders its old detail, even while loading is done.
    expect(detailState({ ...base, requestPresent: false, detail: detail() })).toEqual({ kind: 'loading' })
  })
})

describe('the diagnostics dialog wiring', () => {
  const source = readFileSync(new URL('./BrowserDiagnostics.tsx', import.meta.url), 'utf8')
  const refresh = /const refresh = useCallback\(async[\s\S]*?\}, \[tab\.id\]\)/.exec(source)?.[0] ?? ''

  it('lets the list poll clear only the list error, never a detail read failure', () => {
    expect(refresh).toContain('setListError(null)')
    expect(refresh).toContain('setListError(error instanceof Error ? error.message : String(error))')
    expect(refresh).not.toContain('setDetailError')
  })

  it('renders the alert from both errors and keeps the detail effect managing its own error and loading', () => {
    expect(source).toContain('const alert = diagnosticsAlert(listError, detailError)')
    expect(source).toContain('{alert && <p className="modal-error" role="alert">{alert}<SupportActions error={alert} /></p>}')
    expect(source).toContain('setDetailError(null)')
    expect(source).toContain('setDetailError(error instanceof Error ? error.message : String(error))')
    expect(source).toContain('setDetailLoading(true)')
    expect(source).toContain('setDetailLoading(false)')
  })

  it('keeps a detail error through a re-read and clears it only when the selection changes or the read succeeds', () => {
    const reset = /useEffect\(\(\) => \{\n    setDetail\(null\)\n    setDetailError\(null\)\n    setDetailLoading\(false\)\n  \}, \[selected, tab\.id\]\)/.exec(source)
    expect(reset).not.toBeNull()
    const fetchEffect = /useEffect\(\(\) => \{\n    if \(!selected\) return[\s\S]*?\}, \[selected, tab\.id, detailVersion, requestPresent\]\)/.exec(source)?.[0] ?? ''
    const beforeCall = fetchEffect.slice(0, fetchEffect.indexOf("rpc.call('browser.userConsole'"))
    expect(beforeCall).toContain('setDetail(null)')
    expect(beforeCall).toContain('setDetailLoading(true)')
    expect(beforeCall).not.toContain('setDetailError(null)')
    expect(fetchEffect).toContain('setDetail(value.request ?? null); setDetailError(null)')
    expect(fetchEffect).toContain('setDetail(null); setDetailError(error instanceof Error ? error.message : String(error))')
  })

  it('shows the detail error in the detail pane with a retry that re-reads the request', () => {
    const errorBranch = source.slice(source.indexOf("detailView.kind === 'error'"), source.indexOf(": <>", source.indexOf("detailView.kind === 'error'")))
    expect(errorBranch).toContain('detailView.error')
    expect(errorBranch).toContain('role="alert"')
    expect(errorBranch).toContain('onClick={retryDetail}')
    expect(errorBranch).toContain("t('Common.retry')")
    expect(source).toContain('const retryDetail = () => { setDetailVersion((value) => value + 1) }')
  })

  it('drops an old detail when its request leaves the list and re-reads the request details', () => {
    expect(source).toContain('const detailView = detailState({ selected, requestPresent, loading: detailLoading, detail: detailAfterList(selected, detail, data?.network), detailError })')
    expect(source).toContain('}, [selected, tab.id, detailVersion, requestPresent])')
    // The send action and its button follow the shown detail, not a stale state value.
    expect(source).toContain("request && detailView.kind === 'detail'")
    expect(source).toContain("detailView.kind !== 'detail' || !request || detailLoading")
  })
})

describe('the diagnostics dialog on its first server render', () => {
  it('renders the dialog with an explanatory detail pane and a disabled send action instead of a blank body', () => {
    const html = renderToStaticMarkup(createElement(BrowserDiagnostics, { tab, onClose: () => {} }))
    expect(html).toContain('browser-diagnostics-dialog')
    expect(html).toContain(t('BrowserActions.requestDetails'))
    expect(html).toContain(t('BrowserActions.chooseRequest'))
    expect(html).not.toContain(t('BrowserActions.loadingDetails'))
    expect(html).toContain(`disabled=""`)
    expect(html).not.toContain('role="alert"')
  })
})
