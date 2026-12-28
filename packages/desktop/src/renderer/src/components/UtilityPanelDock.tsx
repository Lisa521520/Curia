// Modified for Curia; see MODIFICATIONS.md.
import { t } from '../i18n'
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { UTILITY_PANEL_NAME, visibleUtilityPanelOrder, type UtilityPanelKind, type UtilityPanelsOpen } from '../utility-panel-order'
import { hideUtilityPanel, hideUtilityPanels, maximizeUtilityPanel, restoreUtilityPanels } from '../core-store'
import { BrowserSidePanel } from './BrowserSidePanel'
import {
  DEFAULT_STACKED_PANEL_RATIO,
  DEFAULT_UTILITY_PANEL_RATIO,
  MAX_STACKED_PANEL_RATIO,
  MIN_CHAT_COLUMN_WIDTH,
  MIN_STACKED_PANEL_RATIO,
  MIN_UTILITY_PANEL_WIDTH,
  STACKED_PANEL_KEY_STEP,
  UTILITY_PANEL_KEY_STEP,
  clampStackedPanelRatio,
  clampUtilityPanelWidth,
  dockPullAtPointer,
  stackedPanelDragAtPointer,
  utilityDockLimits,
  utilityPanelDragAtPointer,
  type DockPull,
  type DockPullIntent,
  type StackedPanelDrag,
  type UtilityDockLimits,
  type UtilityDockMetrics
} from './side-panel-size'
import { ArrowDownIcon, ArrowLeftIcon, ArrowRightIcon, ArrowUpIcon } from './icons'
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
// composer, and the dock keeps a fixed minimum of its own. Dragging past either minimum only arms
// that side's collapse; releasing then hides the dock or gives the front tool the workspace, so
// dragging back before letting go always cancels.
function DockSeparator({ panelName, width, limits, disabled, onWidthChange, onCollapsePanel, onCollapseChat, onCollapsePreview }: {
  panelName: string
  width: number
  limits: UtilityDockLimits | null
  disabled: boolean
  onWidthChange: (width: number) => void
  onCollapsePanel: () => void
  onCollapseChat: () => void
  onCollapsePreview: (collapse: 'panel' | 'chat' | null) => void
}) {
  const separator = useRef<HTMLDivElement>(null)
  const drag = useRef<{ pointerId: number; startX: number; startWidth: number; collapse: 'panel' | 'chat' | null } | null>(null)
  const [dragging, setDragging] = useState(false)
  const [collapse, setCollapse] = useState<'panel' | 'chat' | null>(null)

  useEffect(() => {
    if (!dragging) return
    document.body.classList.add('side-panel-resizing')
    return () => document.body.classList.remove('side-panel-resizing')
  }, [dragging])
  useEffect(() => {
    if (!disabled) return
    drag.current = null
    setDragging(false)
    setCollapse(null)
    onCollapsePreview(null)
    document.body.classList.remove('side-panel-resizing')
  }, [disabled, onCollapsePreview])

  const finishDrag = (pointerId: number) => {
    if (drag.current?.pointerId !== pointerId) return
    drag.current = null
    setDragging(false)
    setCollapse(null)
    onCollapsePreview(null)
    document.body.classList.remove('side-panel-resizing')
  }
  const resizeAtPointer = (clientX: number) => {
    const state = drag.current
    if (!state || !limits) return
    const next = utilityPanelDragAtPointer(state.startWidth + (state.startX - clientX), limits)
    const collapse = next.collapse ?? null
    if (collapse !== state.collapse) {
      state.collapse = collapse
      setCollapse(collapse)
      onCollapsePreview(collapse)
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
      data-collapse={collapse || undefined}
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
        drag.current = { pointerId: event.pointerId, startX: event.clientX, startWidth: width, collapse: null }
        setDragging(true)
      }}
      onPointerMove={(event) => {
        if (drag.current?.pointerId !== event.pointerId) return
        resizeAtPointer(event.clientX)
      }}
      onPointerUp={(event) => {
        if (drag.current?.pointerId !== event.pointerId) return
        // The last move may be coalesced into the release; settle on where the pointer let go.
        resizeAtPointer(event.clientX)
        const state = drag.current
        if (!state) return
        const collapse = state.collapse
        if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
        finishDrag(event.pointerId)
        if (collapse === 'panel') onCollapsePanel()
        else if (collapse === 'chat') onCollapseChat()
      }}
      onPointerCancel={(event) => finishDrag(event.pointerId)}
      onLostPointerCapture={(event) => finishDrag(event.pointerId)}
    />
  )
}

// Between two stacked tools the divider is the page's top edge. It follows the pointer past the
// remembered 20%/80% floors so the upper page can be squeezed away or the lower one pulled down;
// letting go past a floor closes that page, while letting go inside them settles back.
function StackedPanelSeparator({ ratio, close, upperPanel, lowerPanel, onRatioChange, onPreview, onClose, visible }: {
  ratio: number
  close?: 'upper' | 'lower'
  upperPanel: UtilityPanelKind
  lowerPanel: UtilityPanelKind
  onRatioChange: (ratio: number) => void
  onPreview: (preview: StackedPanelDrag | null) => void
  // The pair captured when the drag began, so a panel closing mid-gesture cannot retarget it.
  onClose: (target: UtilityPanelKind, pair: string) => void
  visible: boolean
}) {
  const separator = useRef<HTMLDivElement>(null)
  const drag = useRef<{ pointerId: number; upper: UtilityPanelKind; lower: UtilityPanelKind; close?: 'upper' | 'lower' } | null>(null)
  const [dragging, setDragging] = useState(false)

  const cancelDrag = () => {
    if (!drag.current) return
    drag.current = null
    setDragging(false)
    onPreview(null)
    document.body.classList.remove('stacked-panel-resizing')
  }
  useEffect(() => {
    if (!dragging) return
    document.body.classList.add('stacked-panel-resizing')
    return () => document.body.classList.remove('stacked-panel-resizing')
  }, [dragging])
  useEffect(() => { if (!visible) cancelDrag() }, [visible])
  // Reordering the pair mid-drag ends the gesture instead of applying it to another tool.
  useEffect(() => { cancelDrag() }, [upperPanel, lowerPanel])

  const dragAtPointer = (clientY: number) => {
    const element = separator.current
    const container = element?.parentElement
    if (!element || !container) return
    const bounds = container.getBoundingClientRect()
    const next = stackedPanelDragAtPointer(clientY, bounds.top, bounds.height, element.offsetHeight)
    if (drag.current) drag.current.close = next.close
    onPreview(next)
  }
  const finishDrag = (pointerId: number): 'upper' | 'lower' | null => {
    const state = drag.current
    if (!state || state.pointerId !== pointerId) return null
    drag.current = null
    setDragging(false)
    onPreview(null)
    document.body.classList.remove('stacked-panel-resizing')
    return state.close ?? null
  }
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const direction = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0
    if (direction !== 0) {
      event.preventDefault()
      onRatioChange(clampStackedPanelRatio(ratio + direction * STACKED_PANEL_KEY_STEP))
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      onRatioChange(event.key === 'Home' ? MIN_STACKED_PANEL_RATIO : MAX_STACKED_PANEL_RATIO)
    }
  }

  return (
    <div
      ref={separator}
      className="stacked-panel-separator"
      data-dragging={dragging || undefined}
      data-close={close}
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
      onDoubleClick={() => onRatioChange(DEFAULT_STACKED_PANEL_RATIO)}
      onPointerDown={(event) => {
        if (event.button !== 0 || !visible) return
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
        drag.current = { pointerId: event.pointerId, upper: upperPanel, lower: lowerPanel }
        setDragging(true)
        dragAtPointer(event.clientY)
      }}
      onPointerMove={(event) => { if (drag.current?.pointerId === event.pointerId) dragAtPointer(event.clientY) }}
      onPointerUp={(event) => {
        if (drag.current?.pointerId !== event.pointerId) return
        // The last move may be coalesced into the release; settle on where the pointer let go.
        dragAtPointer(event.clientY)
        const state = drag.current
        if (!state) return
        const close = finishDrag(event.pointerId)
        if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
        if (close) onClose(close === 'upper' ? state.upper : state.lower, `${state.upper}>${state.lower}`)
      }}
      onPointerCancel={(event) => { finishDrag(event.pointerId) }}
      onLostPointerCapture={(event) => { finishDrag(event.pointerId) }}
    />
  )
}

// The top edge of a lone tool: pulling it up takes the workspace, pulling it down dismisses the
// page, and when the tool already covers the workspace the first pull restores it instead.
function DockGrip({ panel, maximized, settled, onPreview, onRelease, onToggle }: {
  panel: UtilityPanelKind
  maximized: boolean
  // False while the page is still replacing a stacked neighbor or a maximize started from a stack
  // is settling: the handle stays out of the layout and inert until there is room for it.
  settled: boolean
  onPreview: (pull: DockPull | null) => void
  onRelease: (intent: DockPullIntent | null, target: { panel: UtilityPanelKind; maximized: boolean }) => void
  onToggle: () => void
}) {
  const drag = useRef<{ pointerId: number; startY: number; panel: UtilityPanelKind; maximized: boolean; intent?: DockPullIntent } | null>(null)
  const [dragging, setDragging] = useState(false)

  const cancelDrag = () => {
    if (!drag.current) return
    drag.current = null
    setDragging(false)
    onPreview(null)
    document.body.classList.remove('utility-dock-pulling')
  }
  useEffect(() => {
    if (!dragging) return
    document.body.classList.add('utility-dock-pulling')
    return () => document.body.classList.remove('utility-dock-pulling')
  }, [dragging])
  // Another tool being revealed or the mode changing ends the gesture instead of retargeting it.
  useEffect(() => { cancelDrag() }, [panel, maximized])

  const finishDrag = (pointerId: number): DockPullIntent | null => {
    const state = drag.current
    if (!state || state.pointerId !== pointerId) return null
    drag.current = null
    setDragging(false)
    onPreview(null)
    document.body.classList.remove('utility-dock-pulling')
    return state.intent ?? null
  }

  return (
    <div
      className="utility-dock-grip"
      data-dragging={dragging || undefined}
      data-settled={settled || undefined}
      role="separator"
      aria-orientation="horizontal"
      aria-label={maximized
        ? t('UtilityPanelDock.dragHandleMaximized', { value1: UTILITY_PANEL_NAME[panel] })
        : t('UtilityPanelDock.dragHandle', { value1: UTILITY_PANEL_NAME[panel] })}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={maximized ? 100 : 0}
      aria-hidden={!settled || undefined}
      inert={!settled || undefined}
      tabIndex={settled ? 0 : -1}
      onKeyDown={(event) => {
        if (!settled) return
        if ((event.key === 'ArrowUp' && !maximized) || (event.key === 'ArrowDown' && maximized)) {
          event.preventDefault()
          onToggle()
        }
      }}
      onDoubleClick={() => { if (settled) onToggle() }}
      onPointerDown={(event) => {
        if (!settled || event.button !== 0) return
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
        drag.current = { pointerId: event.pointerId, startY: event.clientY, panel, maximized }
        setDragging(true)
      }}
      onPointerMove={(event) => {
        const state = drag.current
        if (!state || state.pointerId !== event.pointerId) return
        const pull = dockPullAtPointer(event.clientY - state.startY, state.maximized)
        state.intent = pull.intent
        onPreview(pull)
      }}
      onPointerUp={(event) => {
        const state = drag.current
        if (!state || state.pointerId !== event.pointerId) return
        // The last move may be coalesced into the release; settle on where the pointer let go.
        state.intent = dockPullAtPointer(event.clientY - state.startY, state.maximized).intent
        const target = { panel: state.panel, maximized: state.maximized }
        const intent = finishDrag(event.pointerId)
        if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
        onRelease(intent, target)
      }}
      onPointerCancel={(event) => { finishDrag(event.pointerId) }}
      onLostPointerCapture={(event) => { finishDrag(event.pointerId) }}
    />
  )
}

type DockHint = {
  direction: 'up' | 'down' | 'left' | 'right'
  title: string
  detail?: string
  placement: 'top' | 'bottom' | 'above-separator'
  tone?: 'close'
}

function HintArrow({ direction }: { direction: DockHint['direction'] }) {
  return direction === 'up' ? <ArrowUpIcon /> : direction === 'down' ? <ArrowDownIcon /> : direction === 'left' ? <ArrowLeftIcon /> : <ArrowRightIcon />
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
  // Live gesture previews. They are dropped before a panel closes or maximizes so the committed
  // state animates from whatever the pointer left behind.
  const [stackDrag, setStackDrag] = useState<StackedPanelDrag | null>(null)
  const [sheetDrag, setSheetDrag] = useState<DockPull | null>(null)
  const [dockCollapse, setDockCollapse] = useState<'panel' | 'chat' | null>(null)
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
  const singlePanel = visibleOrder.length === 1 ? visibleOrder[0] : null
  const covering = Boolean(maximized) || coveringWorkspace
  // A handle only takes its 12px once the page has the dock to itself: during a stacked exit or a
  // maximize started from a stack, the remaining tool fills the dock first and the handle slides in.
  const gripSettled = singlePanel !== null
    && renderedOrder.every((panel) => open[panel])
    && !(openOrder.length > 1 && Boolean(maximized) && settled !== maximized)
  const setStackPreview = (next: StackedPanelDrag | null) => {
    setStackDrag(next)
    // Remember only a legal split, so letting go between the floor and the collapse distance
    // settles back to that floor; the preview itself keeps following the pointer.
    if (next) setUpperRatio(clampStackedPanelRatio(next.ratio))
  }
  const changeUpperRatio = (value: number) => {
    setStackDrag(null)
    setUpperRatio(clampStackedPanelRatio(value))
  }
  const closeStackedPanel = (target: UtilityPanelKind, pair: string) => {
    setStackDrag(null)
    // Squeezing a page out forgets this pair's split, so reopening it starts even rather than
    // coming back at the edge it was dragged to.
    setRatios((current) => {
      if (!(pair in current)) return current
      const next = { ...current }
      delete next[pair]
      return next
    })
    hideUtilityPanel(target)
  }
  const releaseSheet = (intent: DockPullIntent | null, target: { panel: UtilityPanelKind; maximized: boolean }) => {
    setSheetDrag(null)
    // The gesture belongs to the tool it started on; a swap mid-drag must not close its replacement.
    if (!intent || singlePanel !== target.panel || Boolean(maximized) !== target.maximized) return
    if (intent === 'maximize') maximizeUtilityPanel(target.panel)
    else if (intent === 'restore') restoreUtilityPanels()
    else hideUtilityPanel(target.panel)
  }
  // A preview belongs to the mode it started in; opening, closing or maximizing another tool ends it.
  useEffect(() => {
    setStackDrag(null)
    setSheetDrag(null)
  }, [stacked, maximized, hasOpen, visibleKey, upperPanel, lowerPanel])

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
  const displayRatio = Math.min(1, Math.max(0, stackDrag?.ratio ?? upperRatio))
  let hint: DockHint | null = null
  if (stackDrag?.close) {
    hint = stackDrag.close === 'upper'
      ? { direction: 'up', placement: 'top', tone: 'close', title: t('UtilityPanelDock.releaseToClose', { value1: UTILITY_PANEL_NAME[upperPanel] }) }
      : {
          direction: 'down',
          // A browser page is a native view above the DOM: near the dock bottom it would hide the
          // hint, and above the divider it would hide it too. Float it over the upper page instead,
          // or at the dock top when that page is the browser.
          placement: upperPanel === 'browser' ? 'top' : 'above-separator',
          tone: 'close',
          title: t('UtilityPanelDock.releaseToClose', { value1: UTILITY_PANEL_NAME[lowerPanel] })
        }
  } else if (sheetDrag?.intent && singlePanel) {
    const name = UTILITY_PANEL_NAME[singlePanel]
    hint = sheetDrag.intent === 'maximize'
      ? { direction: 'up', placement: 'top', title: t('UtilityPanelDock.releaseToMaximize', { value1: name }) }
      : sheetDrag.intent === 'restore'
        ? { direction: 'down', placement: 'top', title: t('UtilityPanelDock.releaseToRestore'), detail: t('UtilityPanelDock.keepPullingToClose', { value1: name }) }
        : { direction: 'down', placement: 'top', tone: 'close', title: t('UtilityPanelDock.releaseToClose', { value1: name }) }
  } else if (dockCollapse) {
    const name = UTILITY_PANEL_NAME[visibleOrder[0] ?? openOrder[0] ?? upperPanel]
    hint = dockCollapse === 'panel'
      ? { direction: 'right', placement: 'top', tone: 'close', title: stacked ? t('UtilityPanelDock.releaseToCloseAll') : t('UtilityPanelDock.releaseToClose', { value1: name }) }
      : { direction: 'left', placement: 'top', title: t('UtilityPanelDock.releaseToMaximize', { value1: name }) }
  }
  const hintStyle = hint?.placement === 'above-separator'
    ? { bottom: `calc((100% - var(--stacked-panel-separator-size)) * ${1 - displayRatio} + var(--stacked-panel-separator-size) + 10px)` }
    : undefined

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
        onCollapsePreview={setDockCollapse}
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
        data-pulling={sheetDrag ? 'true' : undefined}
        inert={!hasOpen || undefined}
        aria-hidden={!hasOpen || undefined}
        style={{
          width: maximized ? '100%' : hasOpen ? regularWidth : '0px',
          minInlineSize: 0,
          transform: sheetDrag ? `translateY(${sheetDrag.offset}px)` : undefined
        }}
        onTransitionEnd={(event) => finishWidth(event.target, event.propertyName)}
      >
        {singlePanel && (
          <DockGrip
            panel={singlePanel}
            maximized={Boolean(maximized)}
            settled={gripSettled}
            onPreview={setSheetDrag}
            onRelease={releaseSheet}
            onToggle={() => { if (maximized) restoreUtilityPanels(); else maximizeUtilityPanel(singlePanel) }}
          />
        )}
        {renderedOrder.map((panel, index) => {
          const visible = layoutOrder.includes(panel)
          const lower = stacked && panel === lowerPanel
          const separator = index > 0
          const fraction = stacked ? panel === upperPanel ? displayRatio : 1 - displayRatio : 1
          const basis = visible
            ? stacked
              ? `calc((100% - var(--stacked-panel-separator-size)) * ${fraction})`
              : gripSettled ? 'calc(100% - var(--utility-grip-size))' : '100%'
            : '0px'
          const slotStyle: CSSProperties & { '--utility-slot-basis': string } = { '--utility-slot-basis': basis, minWidth: contentWidth }
          return <Fragment key={panel}>
            {separator && <StackedPanelSeparator
              ratio={upperRatio}
              close={stackDrag?.close}
              upperPanel={upperPanel}
              lowerPanel={lowerPanel}
              onRatioChange={changeUpperRatio}
              onPreview={setStackPreview}
              onClose={closeStackedPanel}
              visible={lower}
            />}
            <div className="utility-panel-slot" data-visible={visible}
              data-first={index === 0 || undefined}
              data-last={index === renderedOrder.length - 1 || undefined}
              data-stacked={stacked || undefined}
              inert={!visibleOrder.includes(panel) || undefined}
              aria-hidden={!visibleOrder.includes(panel) || undefined}
              style={slotStyle}>
              {panel === 'browser' ? <BrowserSidePanel /> : panel === 'terminal' ? <TerminalPanel /> : panel === 'files' ? <FilesPanel /> : panel === 'git' ? <GitPanel /> : <PortsPanel />}
            </div>
          </Fragment>
        })}
        {hint && (
          <div className="utility-dock-hint" data-placement={hint.placement} data-tone={hint.tone} role="status" style={hintStyle}>
            <span className="utility-dock-hint-title"><HintArrow direction={hint.direction} />{hint.title}</span>
            {hint.detail && <span className="utility-dock-hint-detail">{hint.detail}</span>}
          </div>
        )}
      </section>
    </>
  )
}
