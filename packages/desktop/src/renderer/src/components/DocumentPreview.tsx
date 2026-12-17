import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AnnotationMode, getDocument, GlobalWorkerOptions, TextLayer, type PDFDocumentProxy, type RenderTask } from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { t, useLocale } from '../i18n'
import type { PreviewDocumentResult } from '../../../main/document-preview'
import { columnName, type PreviewCell, type PreviewSheet } from '../document-preview-data'
import { findPdfMatches, pdfSearchLines, type PdfMatch } from '../document-preview-search'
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
  page: number
  canvas: HTMLCanvasElement
  textDivs: HTMLElement[]
}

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

// A document scrolls as one column of pages: every page has its place and paper size up front, and
// only the pages around the one in view are rasterised. Moving between pages by wheel, the toolbar
// arrows, an outline entry or a search hit all scroll this one container; the render window follows
// the current page, so a long PDF never keeps more canvases on screen than the reader is near.
function PdfPreview({ bytes }: { bytes: Uint8Array }) {
  const lab = useLabels()
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null)
  const [failed, setFailed] = useState(false)
  const [page, setPage] = useState(1)
  const [zoom, setZoom] = useState(100)
  const [width, setWidth] = useState(600)
  const [sizes, setSizes] = useState<Array<{ width: number; height: number }> | null>(null)
  const [ready, setReady] = useState(false)
  const [renderVersion, setRenderVersion] = useState(0)
  const [outline, setOutline] = useState<OutlineNode[] | null>(null)
  const [outlineOpen, setOutlineOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [matches, setMatches] = useState<PdfMatch[]>([])
  const [matchAt, setMatchAt] = useState(0)
  const frame = useRef<HTMLDivElement>(null)
  const pageEls = useRef(new Map<number, HTMLDivElement>())
  const rendered = useRef(new Map<number, RenderedPdfPage>())
  const tasks = useRef(new Map<number, { task?: RenderTask; textLayer?: TextLayer }>())
  const generation = useRef(0)
  const currentPage = useRef(1)
  const zoomAnchor = useRef<number | null>(null)
  const scrollPending = useRef<number | null>(null)
  const searchToggle = useRef<HTMLButtonElement>(null)
  const searchInput = useRef<HTMLInputElement>(null)
  const pageTexts = useRef(new Map<number, ReturnType<typeof pdfSearchLines>>())
  const currentMatch = useRef<Range | null>(null)

  // One document at a time: drop every canvas, text layer and pending paint when the file changes.
  useEffect(() => {
    let live = true
    generation.current += 1
    for (const entry of tasks.current.values()) { entry.task?.cancel(); entry.textLayer?.cancel() }
    tasks.current.clear()
    rendered.current.clear()
    setFailed(false)
    setReady(false)
    setDoc(null)
    setSizes(null)
    setPage(1)
    currentPage.current = 1
    zoomAnchor.current = null
    scrollPending.current = null
    setOutline(null); setOutlineOpen(false)
    setMatches([]); setMatchAt(0); setQuery('')
    pageTexts.current = new Map()
    const base = new URL('./pdf-assets/', document.baseURI)
    const loading = getDocument({ data: bytes.slice(), cMapUrl: new URL('cmaps/', base).href, cMapPacked: true,
      standardFontDataUrl: new URL('standard_fonts/', base).href, isEvalSupported: false, useWasm: false,
      enableXfa: false, disableFontFace: false, isOffscreenCanvasSupported: false })
    void loading.promise.then(async (document) => {
      if (!live) return
      const next = await Promise.all(Array.from({ length: document.numPages }, (_, index) =>
        document.getPage(index + 1).then((sheet) => { const viewport = sheet.getViewport({ scale: 1 }); return { width: viewport.width, height: viewport.height } })))
      if (!live) return
      setSizes(next)
      setDoc(document)
      frame.current?.scrollTo(0, 0)
    }, () => { if (live) setFailed(true) })
    return () => { live = false; void loading.destroy().catch(() => {}) }
  }, [bytes])

  useEffect(() => {
    if (!doc) return
    let live = true
    void doc.getOutline().then((found) => { if (live) setOutline(found as OutlineNode[] | null) }, () => {})
    return () => { live = false }
  }, [doc])

  useEffect(() => {
    const element = frame.current
    if (!element || !doc) return
    const measure = () => setWidth(Math.max(80, element.clientWidth - 24))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [doc])

  const renderPage = useCallback(async (n: number, token: number) => {
    if (!doc || !sizes || n < 1 || n > sizes.length) return
    if (rendered.current.has(n) || tasks.current.has(n)) return
    const host = pageEls.current.get(n)
    const size = sizes[n - 1]
    if (!host || !size) return
    const entry: { task?: RenderTask; textLayer?: TextLayer } = {}
    tasks.current.set(n, entry)
    try {
      const sheet = await doc.getPage(n)
      if (token !== generation.current) return
      const scale = Math.min(2, width / size.width) * zoom / 100
      const viewport = sheet.getViewport({ scale })
      const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(10_000_000 / (viewport.width * viewport.height)))
      const surface = document.createElement('canvas')
      surface.setAttribute('aria-label', t('DocumentPreview.page', { page: n }))
      surface.width = Math.max(1, Math.floor(viewport.width * ratio))
      surface.height = Math.max(1, Math.floor(viewport.height * ratio))
      entry.task = sheet.render({ viewport, canvas: surface, transform: [ratio, 0, 0, ratio, 0, 0], annotationMode: AnnotationMode.DISABLE })
      await entry.task.promise
      if (token !== generation.current) return
      const content = document.createElement('div')
      content.className = 'document-pdf-content'
      content.style.width = `${viewport.width}px`
      content.style.height = `${viewport.height}px`
      content.style.setProperty('--total-scale-factor', String(viewport.scale))
      content.style.setProperty('--document-pdf-render-scale', String(viewport.scale))
      const layer = document.createElement('div')
      layer.className = 'document-pdf-text'
      content.append(surface, layer)
      const textLayer = new TextLayer({ textContentSource: sheet.streamTextContent(), container: layer, viewport })
      entry.textLayer = textLayer
      await textLayer.render().catch(() => {}) // Missing text layer does not erase a rendered page.
      if (token !== generation.current) return
      host.replaceChildren(content)
      rendered.current.set(n, { page: n, canvas: surface, textDivs: textLayer.textDivs })
      setReady(true)
      setRenderVersion((value) => value + 1)
    } catch {
      // A render cancelled by a new zoom, width or page window is simply dropped.
    } finally {
      if (tasks.current.get(n) === entry) tasks.current.delete(n)
    }
  }, [doc, sizes, width, zoom])

  // Paper sizes and the window of rendered pages follow the zoom, the panel width and the page in
  // view. A zoom re-anchors at the top of the page the reader is on; a resize keeps the scroll.
  useLayoutEffect(() => {
    if (!doc || !sizes) return
    generation.current += 1
    const token = generation.current
    for (const entry of tasks.current.values()) { entry.task?.cancel(); entry.textLayer?.cancel() }
    tasks.current.clear()
    rendered.current.clear()
    for (const element of pageEls.current.values()) element.replaceChildren()
    for (let index = 0; index < sizes.length; index++) {
      const element = pageEls.current.get(index + 1)
      if (!element) continue
      const size = sizes[index]!
      const scale = Math.min(2, width / size.width) * zoom / 100
      element.style.width = `${Math.round(size.width * scale)}px`
      element.style.height = `${Math.round(size.height * scale)}px`
      element.style.setProperty('--document-pdf-scale', String(scale))
    }
    setReady(false)
    const anchor = zoomAnchor.current
    zoomAnchor.current = null
    const at = Math.min(Math.max(1, anchor ?? currentPage.current), sizes.length)
    const timer = setTimeout(() => {
      for (let n = Math.max(1, at - 2); n <= Math.min(sizes.length, at + 2); n++) void renderPage(n, token)
      if (anchor !== null) {
        const element = pageEls.current.get(at)
        if (element && frame.current) frame.current.scrollTop = Math.max(0, element.getBoundingClientRect().top - frame.current.getBoundingClientRect().top + frame.current.scrollTop - 12)
      }
    }, 55)
    return () => clearTimeout(timer)
  }, [doc, sizes, zoom, width, renderPage])

  // Scrolling the page column changes which page is current, and that page's neighbours are
  // rendered ahead of it. A page keeps its canvas once drawn, so scrolling back is instant.
  useEffect(() => {
    currentPage.current = page
    if (!doc || !sizes) return
    const token = generation.current
    for (let n = Math.max(1, page - 2); n <= Math.min(sizes.length, page + 2); n++) void renderPage(n, token)
  }, [page, doc, sizes, renderPage])

  useEffect(() => {
    const element = frame.current
    if (!element || !doc || !sizes) return
    let raf = 0
    const update = () => {
      raf = 0
      const marker = element.getBoundingClientRect().top + Math.min(160, element.clientHeight * 0.35)
      let current = 1
      for (let n = 1; n <= sizes.length; n++) {
        const paper = pageEls.current.get(n)
        if (!paper) continue
        if (paper.getBoundingClientRect().top <= marker) current = n
        else break
      }
      currentPage.current = current
      setPage((was) => was === current ? was : current)
    }
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update) }
    element.addEventListener('scroll', onScroll, { passive: true })
    update()
    return () => { element.removeEventListener('scroll', onScroll); if (raf) cancelAnimationFrame(raf) }
  }, [doc, sizes])

  const scrollToPage = useCallback((next: number) => {
    const element = frame.current
    if (!element || !sizes) return
    const target = Math.max(1, Math.min(sizes.length, next))
    currentPage.current = target
    setPage(target)
    const paper = pageEls.current.get(target)
    if (paper) element.scrollTo({ top: Math.max(0, paper.getBoundingClientRect().top - element.getBoundingClientRect().top + element.scrollTop - 12), behavior: 'instant' })
  }, [sizes])

  useEffect(() => { if (searchOpen) searchInput.current?.focus({ preventScroll: true }) }, [searchOpen])
  const closeSearch = () => {
    searchToggle.current?.focus({ preventScroll: true })
    setSearchOpen(false)
  }
  // Every page's text is read once, on a pause in typing, to find every hit in the document.
  useEffect(() => {
    if (!doc || !searchOpen) return
    const q = query.trim()
    if (!q) { setMatches([]); setMatchAt(0); return }
    let live = true
    const timer = setTimeout(() => {
      void (async () => {
        const found: PdfMatch[] = []
        for (let p = 1; p <= doc.numPages; p++) {
          let lines = pageTexts.current.get(p)
          if (!lines) {
            const content = await doc.getPage(p).then((pg) => pg.getTextContent()).catch(() => null)
            if (!live) return
            if (!content) continue
            lines = pdfSearchLines(content.items)
            pageTexts.current.set(p, lines)
          }
          for (const match of findPdfMatches(lines, p, q)) found.push(match)
        }
        if (!live) return
        setMatches(found); setMatchAt(0)
        if (found[0]) { scrollPending.current = 0; scrollToPage(found[0].page) }
      })()
    }, 250)
    return () => { live = false; clearTimeout(timer) }
  }, [doc, query, searchOpen, scrollToPage])
  // Highlight every hit already on screen; only a search step moves the viewport to its hit, so
  // scrolling by hand never snaps back to the active match.
  useEffect(() => {
    if (!searchOpen || !matches.length) return
    const names = ['curia-pdf-match', 'curia-pdf-current'] as const
    const layers = names.map((name, index) => {
      const highlight = CSS.highlights.get(name) ?? new Highlight()
      highlight.priority = index
      CSS.highlights.set(name, highlight)
      return highlight
    })
    const ranges: Range[] = []
    const active: Range[] = []
    for (const [index, match] of matches.entries()) {
      const painted = rendered.current.get(match.page)
      if (!painted) continue
      for (const run of match.runs) {
        const text = painted.textDivs[run.item]?.firstChild
        if (!(text instanceof Text) || run.end > text.length) continue
        const range = new Range()
        range.setStart(text, run.start)
        range.setEnd(text, run.end)
        ranges.push(range)
        if (index === matchAt) active.push(range)
      }
    }
    ranges.forEach((range) => layers[0]!.add(range))
    active.forEach((range) => layers[1]!.add(range))
    currentMatch.current = active[0] ?? null
    if (active[0] && scrollPending.current === matchAt) {
      scrollPending.current = null
      scrollToMatch(frame.current, active[0])
    }
    return () => {
      ranges.forEach((range) => layers[0]!.delete(range))
      active.forEach((range) => layers[1]!.delete(range))
      names.forEach((name, index) => { if (!layers[index]!.size) CSS.highlights.delete(name) })
      currentMatch.current = null
    }
  }, [searchOpen, matches, matchAt, renderVersion])
  const stepMatch = (delta: number) => {
    if (matches.length === 0) return
    const next = (matchAt + delta + matches.length) % matches.length
    const target = matches[next]
    if (!target) return
    scrollPending.current = next
    setMatchAt(next)
    if (target.page !== currentPage.current || !rendered.current.has(target.page)) scrollToPage(target.page)
  }
  const changeZoom = (next: number) => {
    const clamped = Math.max(50, Math.min(250, next))
    if (clamped === zoom) return
    zoomAnchor.current = currentPage.current
    setZoom(clamped)
  }
  const goToOutline = async (dest: string | any[] | null) => {
    if (!doc || !dest) return
    try {
      const explicit = typeof dest === 'string' ? await doc.getDestination(dest) : dest
      if (!Array.isArray(explicit) || !explicit[0]) return
      const next = await doc.getPageIndex(explicit[0])
      scrollToPage(next + 1)
      setOutlineOpen(false)
    } catch { /* a stale destination */ }
  }
  if (failed) return <Status label={t('DocumentPreview.failed')} />
  if (!doc || !sizes) return <Status label={t('DocumentPreview.loading')} busy />
  return <div className="document-preview">
    <div className="document-preview-toolbar">
      {outline && outline.length > 0 && <button type="button" className="tool-button" aria-label={lab('outline')} aria-expanded={outlineOpen} data-tooltip={lab('outline')} onClick={() => setOutlineOpen(!outlineOpen)}>☰</button>}
      <button ref={searchToggle} type="button" className="tool-button" aria-label={lab('search')} aria-expanded={searchOpen} data-tooltip={lab('search')} onClick={() => setSearchOpen(!searchOpen)}>⌕</button>
      <button type="button" className="tool-button" aria-label={t('DocumentPreview.previousPage')} onClick={() => scrollToPage(page - 1)} disabled={page <= 1}>‹</button>
      <span>{page} / {sizes.length}</span>
      <button type="button" className="tool-button" aria-label={t('DocumentPreview.nextPage')} onClick={() => scrollToPage(page + 1)} disabled={page >= sizes.length}>›</button>
      <span className="document-toolbar-spacer" />
      <button type="button" className="tool-button" aria-label={t('DocumentPreview.zoomOut')} disabled={zoom <= 50} onClick={() => changeZoom(zoom - 25)}>−</button>
      <button type="button" className="document-zoom" title={t('DocumentPreview.fitWidth')} onClick={() => changeZoom(100)}>{zoom}%</button>
      <button type="button" className="tool-button" aria-label={t('DocumentPreview.zoomIn')} disabled={zoom >= 250} onClick={() => changeZoom(zoom + 25)}>+</button>
    </div>
    <div className="document-search-reveal" data-open={searchOpen || undefined} inert={!searchOpen} aria-hidden={!searchOpen}>
      <div className="document-search-clip"><div className="document-search-bar">
      <input ref={searchInput} className="input" value={query} placeholder={lab('searchPlaceholder')} aria-label={lab('search')}
        onChange={(event) => { setQuery(event.target.value); setMatches([]); setMatchAt(0) }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); stepMatch(event.shiftKey ? -1 : 1) }
          else if (event.key === 'Escape') closeSearch()
        }} />
      <span className="document-search-count">{matches.length > 0 ? `${matchAt + 1}/${matches.length}` : query.trim() ? '0/0' : ''}</span>
      <button type="button" className="tool-button" aria-label={lab('previousMatch')} disabled={matches.length === 0} onClick={() => stepMatch(-1)}>‹</button>
      <button type="button" className="tool-button" aria-label={lab('nextMatch')} disabled={matches.length === 0} onClick={() => stepMatch(1)}>›</button>
      <button type="button" className="tool-button" aria-label={lab('closeSearch')} onClick={closeSearch}>×</button>
      </div></div>
    </div>
    <div className="document-pdf-scroll" ref={frame} aria-busy={!ready}>
      {outline && <div className="document-outline" role="navigation" aria-label={lab('outline')} data-open={outlineOpen || undefined} inert={!outlineOpen} aria-hidden={!outlineOpen}>
        <OutlineTree items={outline} onGo={(dest) => void goToOutline(dest)} />
      </div>}
      <div className="document-pdf-pages">
        {sizes.map((_size, index) => <div key={index} className="document-pdf-paper" data-page={index + 1}
          ref={(element) => { if (element) pageEls.current.set(index + 1, element); else pageEls.current.delete(index + 1) }} />)}
      </div>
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
