// Modified for Curia; see MODIFICATIONS.md.
import { t } from '../i18n'
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { UTILITY_PANEL_NAME, visibleUtilityPanelOrder, type UtilityPanelKind, type UtilityPanelsOpen } from '../utility-panel-order'
import { hideUtilityPanels, maximizeUtilityPanel } from '../core-store'
import { BrowserSidePanel } from './BrowserSidePanel'
import {
  DEFAULT_STACKED_PANEL_RATIO,
  DEFAULT_UTILITY_PANEL_RATIO,
  MAX_STACKED_PANEL_RATIO,
  MIN_CHAT_COLUMN_WIDTH,
  MIN_STACKED_PANEL_RATIO,
  MIN_UTILITY_PANEL_WIDTH,
  UTILITY_PANEL_KEY_STEP,
  clampStackedPanelRatio,
  clampUtilityPanelWidth,
  stackedPanelRatioAtPointer,
  utilityDockLimits,
  utilityPanelDragAtPointer,
  type UtilityDockLimits,
  type UtilityDockMetrics
} from './side-panel-size'
import { TerminalPanel } from './TerminalPanel'
import { PortsPanel } from './PortsPanel'
import { FilesPanel } from './FilesPanel'
import { GitPanel } from './GitPanel'
import { setAutoHiddenConversationList } from './ConversationListToggle'
import { usePreferences } from '../preferences'
import { COLLAPSED_NAVIGATION_WIDTH, clampSidebarWidth } from '../sidebar-width'
import './utility-panel-dock-motion.css'

// The divider before the utility dock. Unlike the inspector's ratio, the dock's width is fixed in
// pixels: the chat beside it keeps a fixed minimum wide enough for its header, messages and whole
// composer, and the dock keeps a fixed minimum of its own. Dragging well past either minimum hides
// that side instead of leaving a sliver: past the dock's minimum the dock closes; past the chat's
// minimum the tool in front takes the workspace (its maximize state), hiding the chat just as
// Codex's tabbed right pane covers the conversation when it is made full width.
function DockSeparator({ panelName, width, limits, disabled, onWidthChange, onCollapsePanel, onCollapseChat }: {
  panelName: string
  width: number
  limits: UtilityDockLimits | null
  disabled: boolean
  onWidthChange: (width: number) => void
  onCollapsePanel: () => void
  onCollapseChat: () => void
}) {
  const separator = useRef<HTMLDivElement>(null)
  const drag = useRef<{ pointerId: number; startX: number; startWidth: number } | null>(null)
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    if (!dragging) return
    document.body.classList.add('side-panel-resizing')
    return () => document.body.classList.remove('side-panel-resizing')
  }, [dragging])
  useEffect(() => {
    if (!disabled) return
    drag.current = null
    setDragging(false)
  }, [disabled])

  const endDrag = () => {
    drag.current = null
    setDragging(false)
  }
  const resizeAtPointer = (clientX: number) => {
    const state = drag.current
    if (!state || !limits) return
    const next = utilityPanelDragAtPointer(state.startWidth + (state.startX - clientX), limits)
    if (next.collapse) {
      const element = separator.current
      if (element?.hasPointerCapture(state.pointerId)) element.releasePointerCapture(state.pointerId)
      endDrag()
      if (next.collapse === 'panel') onCollapsePanel()
      else onCollapseChat()
      return
    }
    onWidthChange(next.width)
  }
  const nudge = (delta: number) => {
    if (!limits || disabled) return
    onWidthChange(clampUtilityPanelWidth(width + delta, limits))
  }
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!limits || disabled) return
    if (event.key === 'ArrowLeft') nudge(UTILITY_PANEL_KEY_STEP)
    else if (event.key === 'ArrowRight') nudge(-UTILITY_PANEL_KEY_STEP)
    else if (event.key === 'Home') onWidthChange(limits.minPanelWidth)
    else if (event.key === 'End') onWidthChange(limits.maxPanelWidth)
    else return
    event.preventDefault()
  }

  return (
    <div
      ref={separator}
      className="side-panel-separator"
      data-dragging={dragging}
      data-closing={disabled}
      role="separator"
      aria-label={t('PanelSeparator.resize', { panelName: panelName })}
      aria-orientation="vertical"
      aria-valuemin={limits?.minPanelWidth ?? 0}
      aria-valuemax={limits?.maxPanelWidth ?? 0}
      aria-valuenow={Math.round(width)}
      aria-valuetext={t('UtilityPanelDock.usesPixels', { value1: panelName, value2: Math.round(width) })}
      tabIndex={disabled ? -1 : 0}
      onKeyDown={handleKeyDown}
      onDoubleClick={() => { if (limits && !disabled) onWidthChange(limits.defaultPanelWidth) }}
      onPointerDown={(event) => {
        if (disabled || !limits || event.button !== 0) return
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
        drag.current = { pointerId: event.pointerId, startX: event.clientX, startWidth: width }
        setDragging(true)
      }}
      onPointerMove={(event) => {
        if (drag.current?.pointerId !== event.pointerId) return
        resizeAtPointer(event.clientX)
      }}
      onPointerUp={(event) => {
        if (drag.current?.pointerId !== event.pointerId) return
        if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
        endDrag()
      }}
      onPointerCancel={(event) => {
        if (drag.current?.pointerId !== event.pointerId) return
        endDrag()
      }}
      onLostPointerCapture={() => endDrag()}
    />
  )
}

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
  const [savedWidth, setSavedWidth] = useState<number | null>(null)
  const [metrics, setMetrics] = useState<UtilityDockMetrics | null>(null)
  // Each pair of stacked tools keeps its own split; opening a different pair starts even instead of
  // inheriting a sliver the user once dragged for another pair.
  const [ratios, setRatios] = useState<Record<string, number>>({})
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
  const pairKey = layoutOrder.length > 1 ? layoutOrder.slice(0, 2).join('>') : ''
  const upperRatio = pairKey ? ratios[pairKey] ?? DEFAULT_STACKED_PANEL_RATIO : DEFAULT_STACKED_PANEL_RATIO
  const setUpperRatio = (value: number) => { if (pairKey) setRatios((current) => ({ ...current, [pairKey]: value })) }
  const stacked = layoutOrder.length > 1
  const covering = Boolean(maximized) || coveringWorkspace

  // The dock's pixel limits depend on the real workspace: the window, the conversation list (which
  // the user can also resize), the gap and the window inset. Observe them so a sidebar drag or a
  // window resize clamps the dock's width instead of squeezing the chat below its minimum.
  useLayoutEffect(() => {
    const workspace = dock.current?.parentElement
    if (!workspace) return
    const sidebar = workspace.querySelector<HTMLElement>(':scope > .sidebar')
    const measure = () => {
      // The settings page hides the workspace without unmounting it; its zero widths are not a
      // layout the dock should adopt, or closing settings would replay its opening animation.
      if (workspace.clientWidth <= 0) return
      const style = getComputedStyle(workspace)
      const next: UtilityDockMetrics = {
        workspaceWidth: workspace.clientWidth,
        sidebarWidth: sidebar?.offsetWidth ?? 0,
        separatorWidth: Number.parseFloat(style.getPropertyValue('--side-panel-separator-size')) || 0,
        inset: Number.parseFloat(style.getPropertyValue('--utility-frame-inset')) || 0
      }
      setMetrics((previous) => previous
        && previous.workspaceWidth === next.workspaceWidth
        && previous.sidebarWidth === next.sidebarWidth
        && previous.separatorWidth === next.separatorWidth
        && previous.inset === next.inset ? previous : next)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(workspace)
    if (sidebar) observer.observe(sidebar)
    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [])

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

  const limits = metrics ? utilityDockLimits(metrics) : null
  const listWidth = usePreferences((state) => state.conversationListWidth)
  const workspaceWidth = metrics?.workspaceWidth ?? 0
  const separatorWidth = metrics?.separatorWidth ?? 0
  const inset = metrics?.inset ?? 0
  // The dock and a full chat need more room than a narrow window with the conversation list has.
  // While the dock is open and cannot fit beside the expanded list, put the list away for the
  // session; it comes back when the dock closes or the window is wide enough again.
  useEffect(() => {
    if (!hasOpen || workspaceWidth <= 0) {
      setAutoHiddenConversationList('dock', false)
      return
    }
    const expandedSidebar = COLLAPSED_NAVIGATION_WIDTH + clampSidebarWidth(listWidth, window.innerWidth, COLLAPSED_NAVIGATION_WIDTH)
    const expandedAvailable = workspaceWidth - expandedSidebar - separatorWidth - inset
    setAutoHiddenConversationList('dock', expandedAvailable < MIN_CHAT_COLUMN_WIDTH + MIN_UTILITY_PANEL_WIDTH)
  }, [hasOpen, workspaceWidth, separatorWidth, inset, listWidth])
  useEffect(() => () => setAutoHiddenConversationList('dock', false), [])
  const wantedWidth = savedWidth ?? limits?.defaultPanelWidth ?? 0
  const panelWidth = limits ? clampUtilityPanelWidth(wantedWidth, limits) : 0
  const fallbackBasis = `calc((100% - var(--side-panel-separator-size)) * ${DEFAULT_UTILITY_PANEL_RATIO})`
  const fallbackWidth = `calc((100% - var(--utility-frame-inset) - var(--side-panel-separator-size)) * ${DEFAULT_UTILITY_PANEL_RATIO})`
  const normalBasis = hasOpen ? limits ? `${panelWidth}px` : fallbackBasis : '0px'
  const regularWidth = limits ? `${panelWidth}px` : fallbackWidth
  const separatorVisible = hasOpen && !maximized
  const contentWidth = limits ? `${panelWidth}px` : `calc((100vw - var(--utility-frame-inset) - var(--side-panel-separator-size)) * ${DEFAULT_UTILITY_PANEL_RATIO})`
  const separatorPanelName = visibleOrder.length > 1
    ? t('UtilityPanelDock.andToolbar', { value1: UTILITY_PANEL_NAME[upperPanel], value2: UTILITY_PANEL_NAME[lowerPanel] })
    : t('UtilityPanelDock.panel', { value1: UTILITY_PANEL_NAME[upperPanel] })
  const maximizeDock = () => {
    const panel = visibleOrder[0] ?? openOrder[0]
    if (panel) maximizeUtilityPanel(panel)
  }

  return (
    <>
      <DockSeparator
        panelName={separatorPanelName}
        width={panelWidth}
        limits={limits}
        disabled={!separatorVisible}
        onWidthChange={setSavedWidth}
        onCollapsePanel={hideUtilityPanels}
        onCollapseChat={maximizeDock}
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
