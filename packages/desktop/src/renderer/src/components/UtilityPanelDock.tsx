// Modified for Curia; see MODIFICATIONS.md.
import { t } from '../i18n'
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { UTILITY_PANEL_NAME, visibleUtilityPanelOrder, type UtilityPanelKind, type UtilityPanelsOpen } from '../utility-panel-order'
import { BrowserSidePanel } from './BrowserSidePanel'
import { PanelSeparator } from './PanelSeparator'
import {
  DEFAULT_UTILITY_PANEL_RATIO,
  DEFAULT_STACKED_PANEL_RATIO,
  MAX_STACKED_PANEL_RATIO,
  MIN_STACKED_PANEL_RATIO,
  clampStackedPanelRatio,
  stackedPanelRatioAtPointer
} from './side-panel-size'
import { TerminalPanel } from './TerminalPanel'
import { PortsPanel } from './PortsPanel'
import { FilesPanel } from './FilesPanel'
import { GitPanel } from './GitPanel'
import './utility-panel-dock-motion.css'

function StackedPanelSeparator({ ratio, upperPanel, lowerPanel, onRatioChange, visible }: {
  ratio: number
  upperPanel: UtilityPanelKind
  lowerPanel: UtilityPanelKind
  onRatioChange: (ratio: number) => void
  visible: boolean
}) {
  const separator = useRef<HTMLDivElement>(null)
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    if (!dragging) return
    document.body.classList.add('stacked-panel-resizing')
    return () => document.body.classList.remove('stacked-panel-resizing')
  }, [dragging])

  const resizeAtPointer = (event: PointerEvent<HTMLDivElement>) => {
    const element = separator.current
    const container = element?.parentElement
    if (!element || !container) return
    const bounds = container.getBoundingClientRect()
    onRatioChange(stackedPanelRatioAtPointer(event.clientY, bounds.top, bounds.height, element.offsetHeight))
  }
  const stopDragging = (event: PointerEvent<HTMLDivElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    setDragging(false)
  }
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const direction = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0
    if (direction === 0) return
    event.preventDefault()
    onRatioChange(clampStackedPanelRatio(ratio + direction * 0.02))
  }

  return (
    <div
      ref={separator}
      className="stacked-panel-separator"
      data-dragging={dragging || undefined}
      data-visible={visible}
      inert={!visible || undefined}
      role="separator"
      aria-label={t('UtilityPanelDock.resizeAnd', { value1: UTILITY_PANEL_NAME[upperPanel], value2: UTILITY_PANEL_NAME[lowerPanel] })}
      aria-orientation="horizontal"
      aria-valuemin={MIN_STACKED_PANEL_RATIO * 100}
      aria-valuemax={MAX_STACKED_PANEL_RATIO * 100}
      aria-valuenow={Math.round(ratio * 100)}
      aria-valuetext={t('UtilityPanelDock.uses', { value1: UTILITY_PANEL_NAME[upperPanel], value2: Math.round(ratio * 100) })}
      tabIndex={visible ? 0 : -1}
      onKeyDown={handleKeyDown}
      onPointerDown={(event) => {
        if (event.button !== 0 || !visible) return
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
        setDragging(true)
        resizeAtPointer(event)
      }}
      onPointerMove={(event) => dragging && resizeAtPointer(event)}
      onPointerUp={stopDragging}
      onPointerCancel={stopDragging}
      onLostPointerCapture={() => setDragging(false)}
    />
  )
}

// The tool's native/browser state survives maximizing another tool. Closed panels are kept only
// for the sliding exit; reopening during the exit reverses it without replacing their React node.
export function UtilityPanelDock({ open, maximized, order, onMaximizeSettled }: {
  open: UtilityPanelsOpen
  maximized?: UtilityPanelKind
  order: readonly UtilityPanelKind[]
  onMaximizeSettled?: (kind: UtilityPanelKind | undefined) => void
}) {
  const [widthRatio, setWidthRatio] = useState(DEFAULT_UTILITY_PANEL_RATIO)
  const [upperRatio, setUpperRatio] = useState(DEFAULT_STACKED_PANEL_RATIO)
  const openOrder = visibleUtilityPanelOrder(order, open)
  const visibleOrder = openOrder.filter((panel) => !maximized || panel === maximized)
  const hasOpen = visibleOrder.length > 0
  const openKey = openOrder.join(',')
  const visibleKey = visibleOrder.join(',')
  const [retained, setRetained] = useState(openOrder)
  const [coveringWorkspace, setCoveringWorkspace] = useState(Boolean(maximized))
  const [settled, setSettled] = useState(maximized)
  const lastVisible = useRef(visibleOrder)
  const dock = useRef<HTMLElement>(null)
  const finishRef = useRef<(() => void) | null>(null)
  let nextActivePosition = 0
  const retainedOrder = [...retained, ...openOrder.filter((panel) => !retained.includes(panel))]
  // If a recently closed tool reopens below a remaining tool, honor that new order even while
  // preserving the React node which was still visible during the interrupted close.
  const renderedOrder = retainedOrder.map((panel) => open[panel] ? openOrder[nextActivePosition++] ?? panel : panel)
  const layoutOrder = hasOpen ? visibleOrder : lastVisible.current.filter((panel) => renderedOrder.includes(panel))
  const [upperPanel = 'browser', lowerPanel = 'terminal'] = layoutOrder
  const stacked = layoutOrder.length > 1
  const covering = Boolean(maximized) || coveringWorkspace

  useLayoutEffect(() => {
    // New entries appear now; the old position of any departing entry stays until the exit ends.
    setRetained(renderedOrder)
    if (hasOpen) lastVisible.current = visibleOrder
    if (maximized) setCoveringWorkspace(true)
    if (!maximized) {
      setSettled(undefined)
      onMaximizeSettled?.(undefined)
    }
    let timer: number | undefined
    let done = false
    const finish = () => {
      if (done) return
      done = true
      if (timer !== undefined) window.clearTimeout(timer)
      setRetained(openOrder)
      if (!hasOpen) lastVisible.current = []
      setCoveringWorkspace(Boolean(maximized))
      setSettled(maximized)
      onMaximizeSettled?.(maximized)
    }
    finishRef.current = finish

    const canAnimate = () => document.documentElement.dataset.uiMotion === 'on'
    const motionChange = () => { if (!canAnimate()) finish() }
    const observer = new MutationObserver(motionChange)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-ui-motion'] })
    if (canAnimate()) {
      // No width transition fires for some stacked/reordered states. A fallback also covers a
      // hidden settings workspace and a transition canceled by a preference change.
      timer = window.setTimeout(finish, 420)
    } else finish()
    return () => {
      if (timer !== undefined) window.clearTimeout(timer)
      if (finishRef.current === finish) finishRef.current = null
      observer.disconnect()
    }
  }, [openKey, visibleKey, maximized])

  // Finish on the dock's own width transition; stacked changes use the bounded fallback because
  // several entries can end at once, and an early child event must not remove a leaving panel.
  const finishWidth = (target: EventTarget, property: string) => {
    if (target === dock.current && property === 'width') finishRef.current?.()
  }
  const normalBasis = `calc((100% - var(--side-panel-separator-size)) * ${widthRatio})`
  const regularWidth = `calc((100% - var(--utility-frame-inset) - var(--side-panel-separator-size)) * ${widthRatio})`
  const separatorVisible = hasOpen && !maximized
  const contentWidth = `calc((100vw - var(--utility-frame-inset) - var(--side-panel-separator-size)) * ${widthRatio})`

  return (
    <>
      <PanelSeparator
        panelName={visibleOrder.length > 1 ? t('UtilityPanelDock.andToolbar', { value1: UTILITY_PANEL_NAME[upperPanel], value2: UTILITY_PANEL_NAME[lowerPanel] }) : t('UtilityPanelDock.panel', { value1: UTILITY_PANEL_NAME[visibleOrder[0] ?? 'browser'] })}
        ratio={widthRatio}
        onRatioChange={setWidthRatio}
        disabled={!separatorVisible}
      />
      <div className="utility-dock-spacer" aria-hidden="true" data-open={separatorVisible}
        style={{ flexBasis: hasOpen ? normalBasis : '0px' }} />
      <section
        ref={dock}
        className="utility-panel-dock utility-dock-motion"
        aria-label={t('UtilityPanelDock.toolbar')}
        data-maximized={maximized || undefined}
        data-covering={covering || undefined}
        data-settled={settled === maximized && Boolean(maximized) || undefined}
        data-open={hasOpen}
        data-present={renderedOrder.length > 0}
        data-stacked={stacked || undefined}
        inert={!hasOpen || undefined}
        aria-hidden={!hasOpen || undefined}
        style={{ width: maximized ? '100%' : hasOpen ? regularWidth : '0px', minInlineSize: 0 }}
        onTransitionEnd={(event) => finishWidth(event.target, event.propertyName)}
      >
        {renderedOrder.map((panel, index) => {
          const visible = layoutOrder.includes(panel)
          const lower = stacked && panel === lowerPanel
          const separator = index > 0
          const fraction = stacked ? panel === upperPanel ? upperRatio : 1 - upperRatio : 1
          const basis = visible ? stacked ? `calc((100% - var(--stacked-panel-separator-size)) * ${fraction})` : '100%' : '0px'
          const slotStyle: CSSProperties & { '--utility-slot-basis': string } = { '--utility-slot-basis': basis, minWidth: contentWidth }
          return <Fragment key={panel}>
            {separator && <StackedPanelSeparator
              ratio={upperRatio}
              upperPanel={upperPanel}
              lowerPanel={lowerPanel}
              onRatioChange={setUpperRatio}
              visible={lower}
            />}
            <div className="utility-panel-slot" data-visible={visible}
              data-stacked={stacked || undefined}
              inert={!visibleOrder.includes(panel) || undefined}
              aria-hidden={!visibleOrder.includes(panel) || undefined}
              style={slotStyle}>
              {panel === 'browser' ? <BrowserSidePanel /> : panel === 'terminal' ? <TerminalPanel /> : panel === 'files' ? <FilesPanel /> : panel === 'git' ? <GitPanel /> : <PortsPanel />}
            </div>
          </Fragment>
        })}
      </section>
    </>
  )
}
