import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AnnotationMode, getDocument, GlobalWorkerOptions, TextLayer, type PDFDocumentProxy, type RenderTask } from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { t, useLocale } from '../i18n'
import type { PreviewDocumentResult } from '../../../main/document-preview'
import { columnName, type PreviewCell, type PreviewSheet } from '../document-preview-data'
import { pdfSearchLines, scanPdfPages, type PdfMatch } from '../document-preview-search'
import './document-preview.css'

GlobalWorkerOptions.workerSrc = pdfWorkerUrl

// New preview controls keep their labels here so the shared catalog stays untouched.
const LABELS = {
  outline: ['目录', 'Outline'],
  search: ['搜索', 'Search'],
  searchPlaceholder: ['在文档中搜索', 'Search in document'],
  previousMatch: ['上一处', 'Previous match'],
  nextMatch: ['下一处', 'Next match'],
  closeSearch: ['关闭搜索', 'Close search'],
  filter: ['筛选行', 'Filter rows'],
  sortAscending: ['升序', 'Sort ascending'],
  sortDescending: ['降序', 'Sort descending'],
} as const
function useLabels() {
  const en = useLocale((s) => s.locale) === 'en'
  return (key: keyof typeof LABELS) => LABELS[key][en ? 1 : 0]
}

type OutlineNode = { title: string; dest: string | any[] | null; items: OutlineNode[] }

type RenderedPdfPage = {
  doc: PDFDocumentProxy
  page: number
  canvas: HTMLCanvasElement
  textDivs: HTMLElement[]
}
type PdfTarget = { doc: PDFDocumentProxy; page: number; zoom: number; width: number }


function Status({ label, busy = false }: { label: string; busy?: boolean }) {
  return <p className="inspector-empty muted" role="status" aria-busy={busy}>{label}</p>
}

function scrollToMatch(frame: HTMLDivElement | null, range: Range | null) {
  if (!frame || !range) return
  const hit = range.getBoundingClientRect()
  const view = frame.getBoundingClientRect()
  const top = hit.top < view.top || hit.bottom > view.top + frame.clientHeight
    ? frame.scrollTop + hit.top - view.top - (frame.clientHeight - hit.height) / 2 : frame.scrollTop
  const left = hit.left < view.left || hit.right > view.left + frame.clientWidth
    ? frame.scrollLeft + hit.left - view.left - (frame.clientWidth - hit.width) / 2 : frame.scrollLeft
  frame.scrollTo({ top, left, behavior: 'instant' })
}

function PdfPreview({ bytes }: { bytes: Uint8Array }) {
  const lab = useLabels()
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null)
  const [failed, setFailed] = useState(false)
  const [page, setPage] = useState(1)
  const [zoom, setZoom] = useState(100)
  const [ready, setReady] = useState(false)
  const [width, setWidth] = useState(600)
  const [outline, setOutline] = useState<OutlineNode[] | null>(null)
  const [outlineOpen, setOutlineOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [matches, setMatches] = useState<PdfMatch[]>([])
  const [scanning, setScanning] = useState(false)
  const [matchAt, setMatchAt] = useState(0)
  const frame = useRef<HTMLDivElement>(null)
  const paper = useRef<HTMLDivElement>(null)
  const rendered = useRef<RenderedPdfPage | null>(null)
  const target = useRef<PdfTarget | null>(null)
  const searchToggle = useRef<HTMLButtonElement>(null)
  const searchInput = useRef<HTMLInputElement>(null)
  const pageTexts = useRef(new Map<number, ReturnType<typeof pdfSearchLines>>())
  const currentMatch = useRef<Range | null>(null)
  const restore = useRef<{ page: number; top: number; left: number } | null>(null)
  useEffect(() => {
    let live = true
    const scroll = frame.current
    restore.current = scroll && rendered.current
      ? { page: rendered.current.page, top: scroll.scrollTop, left: scroll.scrollLeft } : null
    rendered.current = null
    target.current = null
    setFailed(false)
    setReady(false)
    setDoc(null)
    const base = new URL('./pdf-assets/', document.baseURI)
    const loading = getDocument({ data: bytes.slice(), cMapUrl: new URL('cmaps/', base).href, cMapPacked: true,
      standardFontDataUrl: new URL('standard_fonts/', base).href, isEvalSupported: false, useWasm: false,
      enableXfa: false, disableFontFace: false, isOffscreenCanvasSupported: false })
    void loading.promise.then((document) => {
      if (!live) return
      setPage((p) => Math.max(1, Math.min(p, document.numPages)))
      setDoc(document)
    }, () => { if (live) setFailed(true) })
    return () => { live = false; void loading.destroy().catch(() => {}) }
  }, [bytes])
  // Outline and search belong to one document; a new file starts them over.
  useEffect(() => {
    pageTexts.current = new Map()
    setMatches([]); setMatchAt(0); setOutline(null); setOutlineOpen(false)
    if (!doc) return
    let live = true
    void doc.getOutline().then((found) => { if (live) setOutline(found as OutlineNode[] | null) }, () => {})
    return () => { live = false }
  }, [doc])
  useEffect(() => {
    const element = frame.current
    if (!element) return
    const observer = new ResizeObserver(() => setWidth(Math.max(80, element.clientWidth - 24)))
    observer.observe(element)
    return () => observer.disconnect()
  }, [doc])
  useEffect(() => {
    if (!doc || !paper.current) return
    const holder = paper.current
    const prior = target.current
    target.current = { doc, page, zoom, width }
    const samePage = rendered.current?.doc === doc && rendered.current.page === page ? rendered.current : null
    // Retain the already rendered page for a zoom or resize. A different page is never shown under
    // the new page number. Only the off-screen buffer receives PDF.js's incremental paint.
    if (!samePage) {
      rendered.current = null
      holder.replaceChildren()
    }
    let live = true
    let task: RenderTask | undefined
    let textLayer: TextLayer | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    setReady(false)
    void (async () => {
      const current = await doc.getPage(page)
      if (!live) return
      const original = current.getViewport({ scale: 1 })
      const viewport = current.getViewport({ scale: Math.min(2, width / original.width) * zoom / 100 })
      // One animated scalar controls the paper's layout and the transform of both the old raster
      // and its selectable text. Resizes from a live splitter remain immediate.
      holder.dataset.zoomMotion = String(Boolean(samePage && prior && prior.doc === doc && prior.page === page && prior.zoom !== zoom && prior.width === width))
      holder.style.width = `calc(${original.width}px * var(--document-pdf-scale))`
      holder.style.height = `calc(${original.height}px * var(--document-pdf-scale))`
      holder.style.setProperty('--document-pdf-scale', String(viewport.scale))
      const render = async () => {
        // Bound canvas pixels, but keep the visual size responsive. The detached canvas is
        // installed atomically once PDF.js has finished drawing it.
        const surface = document.createElement('canvas')
        surface.setAttribute('aria-label', t('DocumentPreview.page', { page }))
        const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(10_000_000 / (viewport.width * viewport.height)))
        surface.width = Math.max(1, Math.floor(viewport.width * ratio))
        surface.height = Math.max(1, Math.floor(viewport.height * ratio))
        task = current.render({ viewport, canvas: surface, transform: [ratio, 0, 0, ratio, 0, 0], annotationMode: AnnotationMode.DISABLE })
        await task.promise
        if (!live) return
        if (samePage) {
          // Reuse the text layer itself (including selection and search marks); its containing
          // transform continues to match the sharper raster, even during the zoom animation.
          samePage.canvas.replaceWith(surface)
          rendered.current = { ...samePage, canvas: surface }
        } else {
          const content = document.createElement('div')
          const layer = document.createElement('div')
          content.className = 'document-pdf-content'
          layer.className = 'document-pdf-text'
          content.style.width = `${viewport.width}px`
          content.style.height = `${viewport.height}px`
          content.style.setProperty('--total-scale-factor', String(viewport.scale))
          content.style.setProperty('--document-pdf-render-scale', String(viewport.scale))
          content.append(surface, layer)
          textLayer = new TextLayer({ textContentSource: current.streamTextContent(), container: layer, viewport })
          await textLayer.render().catch(() => {}) // Missing text layer does not erase a rendered page.
          if (!live) return
          holder.replaceChildren(content)
          rendered.current = { doc, page, canvas: surface, textDivs: textLayer.textDivs }
          if (restore.current?.page === page) frame.current?.scrollTo(restore.current.left, restore.current.top)
          restore.current = null
        }
        setReady(true)
      }
      // A dragged or animating containing panel can report a new width each frame. Keep scaling
      // the current page continuously, then draw the sharp buffer when the width settles.
      if (samePage && prior?.zoom === zoom && prior.width !== width) {
        timer = setTimeout(() => { void render().catch(() => { if (live) setFailed(true) }) }, 100)
      } else await render()
    })().catch(() => { if (live) setFailed(true) })
    return () => { live = false; clearTimeout(timer); task?.cancel(); textLayer?.cancel() }
  }, [doc, page, zoom, width])
  useEffect(() => {
    if (searchOpen) searchInput.current?.focus({ preventScroll: true })
  }, [searchOpen])
  const closeSearch = () => {
    searchToggle.current?.focus({ preventScroll: true })
    setSearchOpen(false)
  }
  // Search every page once per pause in typing; page text is cached for the document.
  useEffect(() => {
    if (!doc || !searchOpen) { setScanning(false); return }
    const q = query.trim()
    setMatches([]); setMatchAt(0)
    setScanning(Boolean(q))
    if (!q) return
    let live = true
    const timer = setTimeout(() => {
      void scanPdfPages(doc.numPages, q, async (p) => {
        const cached = pageTexts.current.get(p)
        if (cached) return cached
        const content = await doc.getPage(p).then((pg) => pg.getTextContent()).catch(() => null)
        if (!live || !content) return null
        const lines = pdfSearchLines(content.items)
        pageTexts.current.set(p, lines)
        return lines
      }, () => live, (found) => {
        setMatches(found)
        if (found[0]) setPage(found[0].page)
      }).then((found) => {
        if (!live || !found) return
        setMatches(found)
        setScanning(false)
      })
    }, 250)
    return () => { live = false; clearTimeout(timer) }
  }, [doc, query, searchOpen])
  // Paint the exact text ranges without changing PDF.js's selectable text layer.
  useEffect(() => {
    const renderedPage = rendered.current
    if (!ready || !searchOpen || renderedPage?.doc !== doc || renderedPage?.page !== page || !matches.length) return
    const ranges: Range[] = []
    const activeRanges: Range[] = []
    for (const [index, match] of matches.entries()) {
      if (match.page !== page) continue
      for (const run of match.runs) {
        const text = renderedPage.textDivs[run.item]?.firstChild
        if (!(text instanceof Text) || run.end > text.length) continue
        const range = new Range()
        range.setStart(text, run.start)
        range.setEnd(text, run.end)
        ranges.push(range)
        if (index === matchAt) activeRanges.push(range)
      }
    }
    const names = ['curia-pdf-match', 'curia-pdf-current'] as const
    const layers = names.map((name, index) => {
      const highlight = CSS.highlights.get(name) ?? new Highlight()
      highlight.priority = index
      CSS.highlights.set(name, highlight)
      return highlight
    })
    ranges.forEach((range) => layers[0]!.add(range))
    activeRanges.forEach((range) => layers[1]!.add(range))
    currentMatch.current = activeRanges[0] ?? null
    scrollToMatch(frame.current, currentMatch.current)
    return () => {
      ranges.forEach((range) => layers[0]!.delete(range))
      activeRanges.forEach((range) => layers[1]!.delete(range))
      names.forEach((name, index) => { if (!layers[index]!.size) CSS.highlights.delete(name) })
      currentMatch.current = null
    }
  }, [doc, page, ready, searchOpen, matches, matchAt])
  const stepMatch = (delta: number) => {
    if (matches.length === 0) return
    const next = (matchAt + delta + matches.length) % matches.length
    const target = matches[next]
    setMatchAt(next)
    if (target) setPage(target.page)
    if (next === matchAt) scrollToMatch(frame.current, currentMatch.current)
  }
  const turnPage = (next: number) => {
    restore.current = null
    frame.current?.scrollTo(0, 0)
    setPage(next)
  }
  const goToOutline = async (dest: string | any[] | null) => {
    if (!doc || !dest) return
    try {
      const explicit = typeof dest === 'string' ? await doc.getDestination(dest) : dest
      if (!Array.isArray(explicit) || !explicit[0]) return
      const next = await doc.getPageIndex(explicit[0])
      if (target.current?.doc !== doc) return
      turnPage(next + 1)
      setOutlineOpen(false)
    } catch { /* a stale destination */ }
  }
  if (failed) return <Status label={t('DocumentPreview.failed')} />
  if (!doc) return <Status label={t('DocumentPreview.loading')} busy />
  return <div className="document-preview">
    <div className="document-preview-toolbar">
      {outline && outline.length > 0 && <button type="button" className="tool-button" aria-label={lab('outline')} aria-expanded={outlineOpen} data-tooltip={lab('outline')} onClick={() => setOutlineOpen(!outlineOpen)}>☰</button>}
      <button ref={searchToggle} type="button" className="tool-button" aria-label={lab('search')} aria-expanded={searchOpen} data-tooltip={lab('search')} onClick={() => setSearchOpen(!searchOpen)}>⌕</button>
      <button type="button" className="tool-button" aria-label={t('DocumentPreview.previousPage')} onClick={() => turnPage(page - 1)} disabled={page <= 1}>‹</button>
      <span>{page} / {doc.numPages}</span>
      <button type="button" className="tool-button" aria-label={t('DocumentPreview.nextPage')} onClick={() => turnPage(page + 1)} disabled={page >= doc.numPages}>›</button>
      <span className="document-toolbar-spacer" />
      <button type="button" className="tool-button" aria-label={t('DocumentPreview.zoomOut')} disabled={zoom <= 50} onClick={() => setZoom((n) => Math.max(50, n - 25))}>−</button>
      <button type="button" className="document-zoom" title={t('DocumentPreview.fitWidth')} onClick={() => setZoom(100)}>{zoom}%</button>
      <button type="button" className="tool-button" aria-label={t('DocumentPreview.zoomIn')} disabled={zoom >= 250} onClick={() => setZoom((n) => Math.min(250, n + 25))}>+</button>
    </div>
    <div className="document-search-reveal" data-open={searchOpen || undefined} inert={!searchOpen} aria-hidden={!searchOpen}>
      <div className="document-search-clip"><div className="document-search-bar">
      <input ref={searchInput} className="input" value={query} placeholder={lab('searchPlaceholder')} aria-label={lab('search')}
        onChange={(event) => { setQuery(event.target.value); setMatches([]); setMatchAt(0) }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); stepMatch(event.shiftKey ? -1 : 1) }
          else if (event.key === 'Escape') closeSearch()
        }} />
      <span className="document-search-count" aria-busy={scanning}>{scanning ? '…' : matches.length > 0 ? `${matchAt + 1}/${matches.length}` : query.trim() ? '0/0' : ''}</span>
      <button type="button" className="tool-button" aria-label={lab('previousMatch')} disabled={matches.length === 0} onClick={() => stepMatch(-1)}>‹</button>
      <button type="button" className="tool-button" aria-label={lab('nextMatch')} disabled={matches.length === 0} onClick={() => stepMatch(1)}>›</button>
      <button type="button" className="tool-button" aria-label={lab('closeSearch')} onClick={closeSearch}>×</button>
      </div></div>
    </div>
    <div className="document-pdf-scroll" ref={frame} aria-busy={!ready}>
      {outline && <div className="document-outline" role="navigation" aria-label={lab('outline')} data-open={outlineOpen || undefined} inert={!outlineOpen} aria-hidden={!outlineOpen}>
        <OutlineTree items={outline} onGo={(dest) => void goToOutline(dest)} />
      </div>}
      <div className="document-pdf-paper" ref={paper} />
    </div>
  </div>
}

function OutlineTree({ items, onGo }: { items: OutlineNode[]; onGo: (dest: string | any[] | null) => void }) {
  return <ul className="document-outline-list">{items.map((item, index) => <li key={index}>
    <button type="button" className="document-outline-item" title={item.title} onClick={() => onGo(item.dest)}>{item.title}</button>
    {item.items?.length > 0 && <OutlineTree items={item.items} onGo={onGo} />}
  </li>)}</ul>
}

const WINDOW_ROWS = 200
type Sort = { col: number; dir: 1 | -1 } | null
const cellSortKey = (cell: PreviewCell | undefined) => cell?.raw ?? cell?.text ?? ''
function compareCells(a: PreviewCell | undefined, b: PreviewCell | undefined): number {
  const ka = cellSortKey(a), kb = cellSortKey(b)
  const na = a?.sortNumber ?? Number(ka), nb = b?.sortNumber ?? Number(kb)
  if (ka !== '' && kb !== '' && Number.isFinite(na) && Number.isFinite(nb)) return na - nb
  return ka.localeCompare(kb, undefined, { numeric: true })
}
export function DraftTable({ text, format }: { text: string; format: 'csv' | 'tsv' }) {
  const bytes = useMemo(() => new TextEncoder().encode(text), [text])
  return <TablePreview bytes={bytes} format={format} />
}
function TablePreview({ bytes, format }: { bytes: Uint8Array; format: 'xlsx' | 'csv' | 'tsv' }) {
  const lab = useLabels()
  const [parsed, setParsed] = useState<PreviewSheet[] | 'failed' | null>(null)
  const sheets = parsed === 'failed' ? null : parsed
  const [current, setCurrent] = useState(0)
  const [page, setPage] = useState(0)
  const [selected, select] = useState<{ row: number; col: number } | null>(null)
  const [sort, setSort] = useState<Sort>(null)
  const [filter, setFilter] = useState('')
  const scroll = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { if (scroll.current) scroll.current.scrollTop = 0 }, [current, page, sort, filter])
  useEffect(() => {
    // Heavy imports and parsing remain off the renderer; bound the parser's lifetime.
    let live = true
    setParsed((previous) => previous === 'failed' ? null : previous)
    const worker = new Worker(new URL('../document-preview-worker.ts', import.meta.url), { type: 'module' })
    const finish = (result: PreviewSheet[] | 'failed') => {
      if (!live) return
      live = false
      clearTimeout(timer)
      setParsed(result)
      worker.terminate()
    }
    const timer = setTimeout(() => finish('failed'), 20_000)
    worker.onmessage = (event: MessageEvent<{ sheets?: PreviewSheet[]; error?: boolean }>) => finish(event.data.sheets ?? 'failed')
    worker.onerror = () => finish('failed')
    const copy = bytes.slice()
    worker.postMessage({ format, bytes: copy.buffer }, [copy.buffer])
    return () => { live = false; clearTimeout(timer); worker.terminate() }
  }, [bytes, format])
  // A refresh keeps the sheet; fewer sheets bring the index back within range.
  useEffect(() => { if (sheets) setCurrent((c) => Math.max(0, Math.min(c, sheets.length - 1))) }, [sheets])
  const sheet = sheets?.[current]
  // Switching sheets starts ordering and filtering over.
  useEffect(() => { setSort(null); setFilter(''); setPage(0); select(null) }, [current])
  const columns = useMemo(() => sheet?.rows.reduce((max, row) => Math.max(max, row.length), 0) ?? 0, [sheet])
  // Merged cells keep their geometry, so ordering and filtering apply only to flat sheets.
  const hasMerges = useMemo(() => sheet?.rows.some((row) => row.some((cell) => cell.rowSpan || cell.colSpan || cell.covered)) ?? false, [sheet])
  const displayRows = useMemo(() => {
    if (!sheet) return [] as { row: PreviewCell[]; orig: number }[]
    const indexed = sheet.rows.map((row, orig) => ({ row, orig }))
    const q = filter.trim().toLowerCase()
    const kept = q && !hasMerges ? indexed.filter(({ row }) => row.some((cell) => (cell.text ?? '').toLowerCase().includes(q))) : indexed
    if (sort && !hasMerges) kept.sort((a, b) => compareCells(a.row[sort.col], b.row[sort.col]) * sort.dir)
    return kept
  }, [sheet, filter, sort, hasMerges])
  const windowRows = Math.min(WINDOW_ROWS, Math.max(1, Math.floor(10_000 / Math.max(1, columns))))
  const lastPage = Math.max(0, Math.ceil(displayRows.length / windowRows) - 1)
  const offset = Math.min(page, lastPage) * windowRows
  // Keep the current page on refresh when it still exists.
  useEffect(() => { if (sheets) setPage((currentPage) => Math.min(currentPage, lastPage)) }, [lastPage, sheets])
  const visible = displayRows.slice(offset, offset + windowRows)
  const toggleSort = (col: number) => {
    setPage(0)
    setSort((s) => s?.col === col ? (s.dir === 1 ? { col, dir: -1 } : null) : { col, dir: 1 })
  }
  if (parsed === 'failed') return <Status label={t('DocumentPreview.failed')} />
  if (!sheets) return <Status label={t('DocumentPreview.loading')} busy />
  const sheetTabs = sheets.length > 1 && <div className="document-sheet-tabs" role="tablist" onKeyDown={(event) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    event.preventDefault()
    const next = (current + (event.key === 'ArrowRight' ? 1 : -1) + sheets.length) % sheets.length
    setCurrent(next); setPage(0); select(null)
    const tabs = event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')
    tabs[next]?.focus()
  }}>{sheets.map((tab, i) => <button key={i} type="button" role="tab" tabIndex={i === current ? 0 : -1} aria-selected={i === current} onClick={() => { setCurrent(i); setPage(0); select(null) }}>{tab.name}</button>)}</div>
  if (!sheet || !sheet.rows.length || !columns) return <div className="document-preview">
    <div className="document-table-scroll"><Status label={t('DocumentPreview.empty')} /></div>
    {sheetTabs}
  </div>
  const sheetRow = (index: number) => sheet.rowIndices?.[index] ?? index
  const sheetColumn = (index: number) => sheet.columnIndices?.[index] ?? index
  const colName = (index: number) => columnName(sheetColumn(index))
  const cell = selected && visible.find(({ orig }) => sheetRow(orig) === selected.row)?.row[sheet.columnIndices?.indexOf(selected.col) ?? selected.col]
  return <div className="document-preview">
    <div className="document-preview-toolbar document-formula">
      <span className="document-cell-address">{cell && selected ? `${columnName(selected.col)}${selected.row + 1}` : ''}</span>
      <input readOnly aria-label={t('DocumentPreview.cellValue')} value={cell ? cell.formula ?? cell.raw ?? cell.text : ''} />
      {!hasMerges && <input className="input document-table-filter" value={filter} placeholder={lab('filter')} aria-label={lab('filter')} onChange={(event) => { setFilter(event.target.value); setPage(0) }} />}
      <button type="button" className="tool-button" aria-label={t('DocumentPreview.previousRows')} disabled={offset <= 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>‹</button>
      <span>{displayRows.length > 0 ? offset + 1 : 0}–{Math.min(offset + windowRows, displayRows.length)} / {displayRows.length}</span>
      <button type="button" className="tool-button" aria-label={t('DocumentPreview.nextRows')} disabled={page >= lastPage} onClick={() => setPage((p) => Math.min(lastPage, p + 1))}>›</button>
    </div>
    <div ref={scroll} className="document-table-scroll">
      <table className="document-table">
        <thead><tr><th />{Array.from({ length: columns }, (_x, ci) => <th key={ci} scope="col" aria-sort={sort?.col === ci ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}>
          {hasMerges ? colName(ci) : <button type="button" className="document-sort" onClick={() => toggleSort(ci)}>{colName(ci)}{sort?.col === ci ? (sort.dir === 1 ? ' ↑' : ' ↓') : ''}</button>}
        </th>)}</tr></thead>
        <tbody>{visible.map(({ row, orig }, i) => <tr key={sheetRow(orig)}>
          <th scope="row">{sheetRow(orig) + 1}</th>
          {Array.from({ length: columns }, (_x, ci) => {
            const value = row[ci]
            // Covered merged cells in this window are skipped; first rows after a page boundary
            // get a blank to preserve alignment instead of hiding the column.
            if (value?.covered && value.covered.row >= offset) return null
            return <td key={ci} rowSpan={value?.rowSpan && Math.min(value.rowSpan, windowRows - i)} colSpan={value?.colSpan}
              className={selected?.row === sheetRow(orig) && selected.col === sheetColumn(ci) ? 'document-cell-selected' : undefined}
              style={{ fontWeight: value?.bold ? 'bold' : undefined, fontStyle: value?.italic ? 'italic' : undefined,
                color: value?.color, background: value?.background, textAlign: value?.align }}
              onClick={() => select({ row: sheetRow(orig), col: sheetColumn(ci) })}>{value?.text ?? ''}</td>
          })}
        </tr>)}</tbody>
      </table>
    </div>
    {sheetTabs}
  </div>
}

export function DocumentPreview({ path, refresh }: { path: string; refresh: string }) {
  type Ready = Extract<PreviewDocumentResult, { kind: 'ready' }>
  type Visible = Ready | Extract<PreviewDocumentResult, { kind: 'error' }>
  const [result, setResult] = useState<Visible | null>(null)
  const shown = useRef<{ path: string; result: Ready } | null>(null)
  useEffect(() => {
    let current = true
    const prior = shown.current?.path === path ? shown.current.result : undefined
    if (!prior) { shown.current = null; setResult(null) }
    const failed: Visible = { kind: 'error', reason: 'unavailable' }
    const showFailure = (error: Visible = failed) => { shown.current = null; setResult(error) }
    void (window.antumi?.previewDocument?.(path, prior?.revision) ?? Promise.resolve(failed)).then(value => {
      if (!current) return
      const response = value as PreviewDocumentResult
      if (response?.kind === 'unchanged' && prior && response.revision === prior.revision) return
      if (response?.kind === 'ready' && response.bytes instanceof Uint8Array) {
        // Compatibility with older bridges that do not yet return a source fingerprint.
        const same = prior && prior.format === response.format && (
          (response.revision && prior.revision ? response.revision === prior.revision :
            prior.bytes.length === response.bytes.length && prior.bytes.every((byte, index) => byte === response.bytes[index])))
        shown.current = { path, result: same ? { ...prior, revision: response.revision ?? prior.revision } : response }
        if (!same) setResult(response)
        return
      }
      showFailure(response?.kind === 'error' ? response : failed)
    }).catch(() => { if (current) showFailure() })
    return () => { current = false }
  }, [path, refresh])
  if (!result) return <Status label={t('DocumentPreview.loading')} busy />
  if (result.kind === 'error') return <Status label={result.reason === 'too-large' ? t('DocumentPreview.tooLarge') : result.reason === 'conversion-unavailable' ? t('DocumentPreview.conversionUnavailable') : t('DocumentPreview.failed')} />
  return result.format === 'pdf' ? <PdfPreview bytes={result.bytes} />
    : <TablePreview bytes={result.bytes} format={result.format} />
}
