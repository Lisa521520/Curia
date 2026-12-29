// Modified for Curia; see MODIFICATIONS.md.
import { t } from '../i18n'
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from 'react'
import { setPreference, usePreferences } from '../preferences'
import { clampSidebarWidth, COLLAPSED_NAVIGATION_WIDTH, DEFAULT_CONVERSATION_LIST_WIDTH, MIN_SIDEBAR_WIDTH, SIDEBAR_WIDTH_STEP, sidebarMaxWidth } from '../sidebar-width'
import { SidebarNavigation } from './SidebarNavigation'
import { SidebarCollapseContext, useConversationListAvailable, useConversationListHidden } from './ConversationListToggle'
import { startsSidebarCollapse } from './sidebar-motion'
import { instantMotion, motionMs } from '../motion'

// The drawer closes like a curtain: while the width shrinks, the list keeps its expanded layout and is
// clipped by the shrinking viewport, so the text slides under the edge instead of vanishing or
// reflowing into the icon rail. The icon layout takes over once the slide is over.
function useCollapsing(active: boolean, available: boolean, drawer: RefObject<HTMLDivElement | null>): boolean {
  const [collapsing, setCollapsing] = useState(false)
  const previous = useRef(active)
  const previousAvailable = useRef(available)
  // Derived during render so the first commit already has the expanded layout; an effect would let
  // the icon layout paint for a frame, blinking the text out and back.
  if (active !== previous.current || available !== previousAvailable.current) {
    const was = previous.current
    const wasAvailable = previousAvailable.current
    previous.current = active
    previousAvailable.current = available
    const next = startsSidebarCollapse(active, was, available, wasAvailable, document.documentElement.dataset.uiMotion === 'on')
    if (next !== collapsing) setCollapsing(next)
  }
  useEffect(() => {
    if (!collapsing) return
    const node = drawer.current
    // The icon layout takes over exactly when the width tween ends; a fixed timer alone leaves the
    // first character of each title showing beside the icons for a few frames.
    const done = (event: TransitionEvent) => {
      if (event.target === node && event.propertyName === 'width') setCollapsing(false)
    }
    node?.addEventListener('transitionend', done)
    node?.addEventListener('transitioncancel', done)
    // Turning motion off cancels the width tween without a transitionend; let the icon layout in.
    const observer = new MutationObserver(() => {
      if (document.documentElement.dataset.uiMotion !== 'on') setCollapsing(false)
    })
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-ui-motion'] })
    const fallback = window.setTimeout(() => setCollapsing(false), motionMs('panel') + 60)
    return () => {
      node?.removeEventListener('transitionend', done)
      node?.removeEventListener('transitioncancel', done)
      observer.disconnect()
      window.clearTimeout(fallback)
    }
  }, [collapsing, drawer])
  return collapsing
}

// The lists down the window's left. Its right edge drags to resize it between the limits in
// sidebar-width.ts, the arrow keys nudge it, and a double-click puts it back. While dragging only
// this element re-renders (the lists come in as children); the width is saved on release.
// With the menu collapsed to icons, they stand in a column of their own beside it, with a width
// of its own, and can be put away while the icons stay.
export function Sidebar({ children }: { children: ReactNode }) {
  // The menu is always the icon rail beside the conversation list; there is no expanded mode.
  const widthKey = 'conversationListWidth' as const
  const saved = usePreferences((p) => p[widthKey])
  const available = useConversationListAvailable()
  const hidden = useConversationListHidden()
  const sidebar = useRef<HTMLDivElement>(null)
  const collapsing = useCollapsing(hidden && available, available, sidebar)
  const navigationWidth = COLLAPSED_NAVIGATION_WIDTH
  const [windowWidth, setWindowWidth] = useState(() => typeof window === 'undefined' ? 1280 : window.innerWidth)
  const [dragged, setDragged] = useState<number | null>(null)
  // Where on the edge it was grabbed, so a click without a move leaves the width as it is.
  const grab = useRef(0)
  const width = dragged ?? saved
  const dragging = dragged !== null
  // What shows: a small window caps the saved width (styles.css does the same as it resizes).
  const shown = clampSidebarWidth(width, windowWidth, navigationWidth)

  useEffect(() => {
    const resize = () => setWindowWidth(window.innerWidth)
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])

  useEffect(() => {
    if (!dragging) {
      return
    }
    document.body.classList.add('side-panel-resizing')
    return () => document.body.classList.remove('side-panel-resizing')
  }, [dragging])

  const pointerOffset = (event: PointerEvent<HTMLDivElement>) => event.clientX - (sidebar.current?.getBoundingClientRect().left ?? 0)
  const commit = () => {
    if (dragged !== null) {
      setPreference(widthKey, dragged)
    }
    setDragged(null)
  }
  const stopDragging = (event: PointerEvent<HTMLDivElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    commit()
  }
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const next =
      event.key === 'ArrowLeft' ? shown - SIDEBAR_WIDTH_STEP :
      event.key === 'ArrowRight' ? shown + SIDEBAR_WIDTH_STEP :
      event.key === 'Home' ? MIN_SIDEBAR_WIDTH :
      event.key === 'End' ? sidebarMaxWidth(windowWidth, navigationWidth) :
      null
    if (next === null) {
      return
    }
    event.preventDefault()
    instantMotion()
    setPreference(widthKey, clampSidebarWidth(next, windowWidth, navigationWidth))
  }

  return (
    <aside id="sidebar" className="sidebar" data-menu-collapsed="true" data-list-hidden={hidden} style={{ '--sidebar-width': `${width}px` }}>
      <SidebarNavigation />
      <div ref={sidebar} id="sidebar-conversation-panel" className="sidebar-conversations" data-icon-list={hidden && available && !collapsing || undefined} data-collapsing={collapsing || undefined} hidden={!available}>
      <div className="sidebar-conversation-viewport"><SidebarCollapseContext.Provider value={collapsing}>{children}</SidebarCollapseContext.Provider></div>
      <div
        className="sidebar-resizer"
        data-dragging={dragging}
        role="separator"
        aria-label={t('Sidebar.resizeSidebar')}
        aria-orientation="vertical"
        aria-valuemin={MIN_SIDEBAR_WIDTH}
        aria-valuemax={sidebarMaxWidth(windowWidth, navigationWidth)}
        aria-valuenow={shown}
        aria-valuetext={t('Sidebar.sidebarWidthPixels', { shown: shown })}
        title={t('Sidebar.dragToResizeDoubleClickToReset')}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onDoubleClick={() => { instantMotion(); setPreference(widthKey, DEFAULT_CONVERSATION_LIST_WIDTH) }}
        onPointerDown={(event) => {
          if (event.button !== 0) {
            return
          }
          event.preventDefault()
          event.currentTarget.setPointerCapture(event.pointerId)
          grab.current = pointerOffset(event) - shown
          setDragged(shown)
        }}
        onPointerMove={(event) => dragging && setDragged(clampSidebarWidth(pointerOffset(event) - grab.current, windowWidth, navigationWidth))}
        onPointerUp={stopDragging}
        onPointerCancel={stopDragging}
        onLostPointerCapture={commit}
      />
      </div>
    </aside>
  )
}
