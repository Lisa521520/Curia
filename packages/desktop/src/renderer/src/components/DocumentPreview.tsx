import { useEffect, useMemo, useRef, useState } from 'react'
import { AnnotationMode, getDocument, GlobalWorkerOptions, TextLayer, type PDFDocumentProxy, type RenderTask } from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { t } from '../i18n'
import type { PreviewDocumentResult } from '../../../main/document-preview'
import { columnName, type PreviewSheet } from '../document-preview-data'
import './document-preview.css'

GlobalWorkerOptions.workerSrc = pdfWorkerUrl


function Status({ label, busy = false }: { label: string; busy?: boolean }) {
  return <p className="inspector-empty muted" role="status" aria-busy={busy}>{label}</p>
}

function PdfPreview({ bytes }: { bytes: Uint8Array }) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null)
  const [failed, setFailed] = useState(false)
  const [page, setPage] = useState(1)
  const [zoom, setZoom] = useState(100)
  const [ready, setReady] = useState(false)
  const [width, setWidth] = useState(600)
  const frame = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const text = useRef<HTMLDivElement>(null)
  const paper = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let live = true
    const base = new URL('./pdf-assets/', document.baseURI)
    const loading = getDocument({ data: bytes.slice(), cMapUrl: new URL('cmaps/', base).href, cMapPacked: true,
      standardFontDataUrl: new URL('standard_fonts/', base).href, isEvalSupported: false, useWasm: false,
      enableXfa: false, disableFontFace: false, isOffscreenCanvasSupported: false })
    void loading.promise.then((document) => { if (live) setDoc(document) }, () => { if (live) setFailed(true) })
    return () => { live = false; void loading.destroy().catch(() => {}) }
  }, [bytes])
  // A refresh keeps the page; a shorter document brings it back within range.
  useEffect(() => { if (doc) setPage((p) => Math.max(1, Math.min(p, doc.numPages))) }, [doc])
  useEffect(() => {
    const element = frame.current
    if (!element) return
    const observer = new ResizeObserver(() => setWidth(Math.max(80, element.clientWidth - 24)))
    observer.observe(element)
    return () => observer.disconnect()
  }, [doc])
  useEffect(() => {
    if (!doc || !canvas.current || !text.current || !paper.current) return
    const surface = canvas.current, layer = text.current, holder = paper.current
    let live = true
    let task: RenderTask | undefined
    let textLayer: TextLayer | undefined
    setReady(false)
    layer.replaceChildren()
    void (async () => {
      const current = await doc.getPage(page)
      if (!live) return
      const original = current.getViewport({ scale: 1 })
      const viewport = current.getViewport({ scale: Math.min(2, width / original.width) * zoom / 100 })
      // Bound canvas pixels, but keep the visual size responsive.
      const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(10_000_000 / (viewport.width * viewport.height)))
      surface.width = Math.max(1, Math.floor(viewport.width * ratio))
      surface.height = Math.max(1, Math.floor(viewport.height * ratio))
      surface.style.width = holder.style.width = `${viewport.width}px`
      surface.style.height = holder.style.height = `${viewport.height}px`
      holder.style.setProperty('--total-scale-factor', String(viewport.scale))
      task = current.render({ viewport, canvas: surface, transform: [ratio, 0, 0, ratio, 0, 0], annotationMode: AnnotationMode.DISABLE })
      await task.promise
      if (!live) return
      textLayer = new TextLayer({ textContentSource: current.streamTextContent(), container: layer, viewport })
      await textLayer.render().catch(() => {}) // Missing text layer does not erase a rendered page.
      if (live) setReady(true)
    })().catch(() => { if (live) setFailed(true) })
    return () => { live = false; task?.cancel(); textLayer?.cancel() }
  }, [doc, page, zoom, width])
  if (failed) return <Status label={t('DocumentPreview.failed')} />
  if (!doc) return <Status label={t('DocumentPreview.loading')} busy />
  return <div className="document-preview">
    <div className="document-preview-toolbar">
      <button type="button" className="tool-button" aria-label={t('DocumentPreview.previousPage')} onClick={() => setPage((n) => n - 1)} disabled={page <= 1}>‹</button>
      <span>{page} / {doc.numPages}</span>
      <button type="button" className="tool-button" aria-label={t('DocumentPreview.nextPage')} onClick={() => setPage((n) => n + 1)} disabled={page >= doc.numPages}>›</button>
      <span className="document-toolbar-spacer" />
      <button type="button" className="tool-button" aria-label={t('DocumentPreview.zoomOut')} disabled={zoom <= 50} onClick={() => setZoom((n) => Math.max(50, n - 25))}>−</button>
      <button type="button" className="document-zoom" title={t('DocumentPreview.fitWidth')} onClick={() => setZoom(100)}>{zoom}%</button>
      <button type="button" className="tool-button" aria-label={t('DocumentPreview.zoomIn')} disabled={zoom >= 250} onClick={() => setZoom((n) => Math.min(250, n + 25))}>+</button>
    </div>
    <div className="document-pdf-scroll" ref={frame} aria-busy={!ready}>
      <div className="document-pdf-paper" ref={paper}>
        <canvas ref={canvas} aria-label={t('DocumentPreview.page', { page })} />
        <div className="document-pdf-text" ref={text} />
      </div>
    </div>
  </div>
}

const WINDOW_ROWS = 200
function TablePreview({ bytes, format }: { bytes: Uint8Array; format: 'xlsx' | 'csv' | 'tsv' }) {
  const [sheets, setSheets] = useState<PreviewSheet[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [current, setCurrent] = useState(0)
  const [offset, setOffset] = useState(0)
  const [selected, select] = useState<{ row: number; col: number } | null>(null)
  useEffect(() => {
    // Heavy imports and parsing remain off the renderer; bound the parser's lifetime.
    let live = true
    const worker = new Worker(new URL('../document-preview-worker.ts', import.meta.url), { type: 'module' })
    const timer = setTimeout(() => { if (live) { setFailed(true); worker.terminate() } }, 20_000)
    const fail = () => { if (live) { clearTimeout(timer); setFailed(true); worker.terminate() } }
    worker.onmessage = (event: MessageEvent<{ sheets?: PreviewSheet[]; error?: boolean }>) => {
      if (!live) return
      clearTimeout(timer)
      if (event.data.sheets) setSheets(event.data.sheets)
      else setFailed(true)
      worker.terminate()
    }
    worker.onerror = fail
    const copy = bytes.slice()
    worker.postMessage({ format, bytes: copy.buffer }, [copy.buffer])
    return () => { live = false; clearTimeout(timer); worker.terminate() }
  }, [bytes, format])
  // A refresh keeps the sheet; fewer sheets bring the index back within range.
  useEffect(() => { if (sheets) setCurrent((c) => Math.max(0, Math.min(c, sheets.length - 1))) }, [sheets])
  const sheet = sheets?.[current]
  const columns = useMemo(() => sheet?.rows.reduce((max, row) => Math.max(max, row.length), 0) ?? 0, [sheet])
  const windowRows = Math.min(WINDOW_ROWS, Math.max(1, Math.floor(10_000 / Math.max(1, columns))))
  const visible = sheet?.rows.slice(offset, offset + windowRows) ?? []
  if (failed) return <Status label={t('DocumentPreview.failed')} />
  if (!sheets) return <Status label={t('DocumentPreview.loading')} busy />
  const sheetTabs = sheets.length > 1 && <div className="document-sheet-tabs" role="tablist" onKeyDown={(event) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    event.preventDefault()
    const next = (current + (event.key === 'ArrowRight' ? 1 : -1) + sheets.length) % sheets.length
    setCurrent(next); setOffset(0); select(null)
    const tabs = event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')
    tabs[next]?.focus()
  }}>{sheets.map((tab, i) => <button key={i} type="button" role="tab" tabIndex={i === current ? 0 : -1} aria-selected={i === current} onClick={() => { setCurrent(i); setOffset(0); select(null) }}>{tab.name}</button>)}</div>
  if (!sheet || !sheet.rows.length || !columns) return <div className="document-preview">
    <div className="document-table-scroll"><Status label={t('DocumentPreview.empty')} /></div>
    {sheetTabs}
  </div>
  const cell = selected && sheet.rows[selected.row]?.[selected.col]
  return <div className="document-preview">
    <div className="document-preview-toolbar document-formula">
      <span className="document-cell-address">{selected ? `${columnName(selected.col)}${selected.row + 1}` : ''}</span>
      <input readOnly aria-label={t('DocumentPreview.cellValue')} value={cell ? cell.formula ?? cell.raw ?? cell.text : ''} />
      <button type="button" className="tool-button" aria-label={t('DocumentPreview.previousRows')} disabled={offset <= 0} onClick={() => setOffset((x) => Math.max(0, x - windowRows))}>‹</button>
      <span>{offset + 1}–{Math.min(offset + windowRows, sheet.rows.length)} / {sheet.rows.length}</span>
      <button type="button" className="tool-button" aria-label={t('DocumentPreview.nextRows')} disabled={offset + windowRows >= sheet.rows.length} onClick={() => setOffset((x) => x + windowRows)}>›</button>
    </div>
    <div className="document-table-scroll">
      <table className="document-table">
        <thead><tr><th />{Array.from({ length: columns }, (_x, ci) => <th key={ci} scope="col">{columnName(ci)}</th>)}</tr></thead>
        <tbody>{visible.map((row, i) => <tr key={offset + i}>
          <th scope="row">{offset + i + 1}</th>
          {Array.from({ length: columns }, (_x, ci) => {
            const value = row[ci]
            // Covered merged cells in this window are skipped; first rows after a page boundary
            // get a blank to preserve alignment instead of hiding the column.
            if (value?.covered && value.covered.row >= offset) return null
            return <td key={ci} rowSpan={value?.rowSpan && Math.min(value.rowSpan, windowRows - i)} colSpan={value?.colSpan}
              className={selected?.row === offset + i && selected.col === ci ? 'document-cell-selected' : undefined}
              style={{ fontWeight: value?.bold ? 'bold' : undefined, fontStyle: value?.italic ? 'italic' : undefined,
                color: value?.color, background: value?.background, textAlign: value?.align }}
              onClick={() => select({ row: offset + i, col: ci })}>{value?.text ?? ''}</td>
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
