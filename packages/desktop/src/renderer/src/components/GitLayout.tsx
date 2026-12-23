import { Children, useEffect, useRef, useState, type ReactNode } from 'react'
import { t } from '../i18n'
import { setPreference, usePreferences } from '../preferences'

function PaneDivider({ side, width, maximum, change }: { side: 'branches' | 'details'; width: number; maximum: number; change: (width: number) => void }) {
  const [dragging, setDragging] = useState(false)
  const grab = useRef({ x: 0, width })
  const minimum = side === 'branches' ? 160 : 240
  const adjust = (value: number) => change(Math.max(minimum, Math.min(maximum, value)))
  useEffect(() => {
    if (!dragging) return
    document.body.classList.add('side-panel-resizing')
    return () => document.body.classList.remove('side-panel-resizing')
  }, [dragging])
  return <div role="separator" className="git-pane-divider" aria-label={t(side === 'branches' ? 'GitPage.resizeBranches' : 'GitPage.resizeDetails')} aria-orientation="vertical" tabIndex={0}
    aria-valuemin={minimum} aria-valuemax={maximum} aria-valuenow={Math.round(width)} data-dragging={dragging || undefined}
    onDoubleClick={() => adjust(side === 'branches' ? 240 : 320)}
    onKeyDown={(event) => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); adjust(width + (event.key === 'ArrowRight' ? 16 : -16) * (side === 'branches' ? 1 : -1)) }
      if (event.key === 'Home' || event.key === 'End') { event.preventDefault(); adjust(event.key === 'Home' ? minimum : maximum) }
    }}
    onPointerDown={(event) => {
      if (event.button !== 0) return
      event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId)
      const pane = side === 'branches' ? event.currentTarget.previousElementSibling : event.currentTarget.nextElementSibling
      grab.current = { x: event.clientX, width: pane?.getBoundingClientRect().width ?? width }
      setDragging(true)
    }}
    onPointerMove={(event) => { if (dragging) adjust(grab.current.width + (event.clientX - grab.current.x) * (side === 'branches' ? 1 : -1)) }}
    onPointerUp={(event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); setDragging(false) }}
    onPointerCancel={() => { setDragging(false) }}
    onLostPointerCapture={() => { setDragging(false) }} />
}

export function GitLayout({ detail, children }: { detail: boolean; children: ReactNode }) {
  const branches = usePreferences((s) => s.gitBranchWidth)
  const details = usePreferences((s) => s.gitDetailWidth)
  const layout = useRef<HTMLDivElement>(null)
  const [layoutWidth, setLayoutWidth] = useState(0)
  useEffect(() => {
    const element = layout.current
    if (!element) return
    const measure = () => setLayoutWidth(element.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  const panes = Children.toArray(children)
  // The wide grid caps the branch pane at 28% and the detail pane at 36%; report and clamp against
  // those visible limits (and keep the middle column's 260px), so the handle cannot stop while the
  // stored width and aria-valuenow keep growing past it.
  const wide = layoutWidth >= 960
  const branchCap = wide ? Math.min(480, Math.floor(layoutWidth * 0.28)) : 480
  const detailCap = wide ? Math.min(640, Math.floor(layoutWidth * 0.36)) : 640
  const branchesNow = wide ? Math.min(branches, branchCap) : branches
  const detailsNow = wide ? Math.min(details, detailCap) : details
  const branchMax = wide ? Math.min(branchCap, Math.max(160, layoutWidth - detailsNow - 268)) : 480
  const detailMax = wide ? Math.min(detailCap, Math.max(240, layoutWidth - branchesNow - 268)) : 640
  const style = { '--git-branch-width': `${branchesNow}px`, '--git-detail-width': `${detailsNow}px` }
  return <div ref={layout} className="git-layout" data-detail={detail || undefined} style={style}>
    {panes[0]}
    <PaneDivider side="branches" width={branchesNow} maximum={branchMax} change={(width) => setPreference('gitBranchWidth', width)} />
    {panes[1]}
    <PaneDivider side="details" width={detailsNow} maximum={detailMax} change={(width) => setPreference('gitDetailWidth', width)} />
    {panes[2]}
  </div>
}
