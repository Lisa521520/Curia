// Modified for Curia; see MODIFICATIONS.md.
import { localized, t, tr } from '../i18n'
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react'
import type { BrowserTab, BrowserViewport } from '@antumi/protocol'
import { ALL_TABS, browserPanelPhase, closeBrowserTab, focusBrowserTab, isStartPageTab, openUserBrowserTab, reloadBrowserTab, selectBrowserTab, useBrowserReload, useBrowserTabs, useConversationAgents, useConversationNames, useWatchAllBrowser } from '../browser-state'
import { perform, useCore } from '../core-store'
import { canShowNativeBrowser, reportBrowserBounds, showNativeBrowserTab } from '../desktop-bridge'
import { browserDestination } from '../browser-search'
import { usePreferences } from '../preferences'
import { BookmarksButton, BookmarkStar } from './BrowserBookmarks'
import { ChatPicker } from './ChatPicker'
import { ContextMenu, MenuItem, menuPoint, type MenuPoint } from './ContextMenu'
import { AgentIcon, ArrowLeftIcon, ArrowRightIcon, CameraIcon, CloseIcon, CopyIcon, CustomSizeIcon, FitPanelIcon, GlobeIcon, LaptopIcon, MonitorIcon, PhoneIcon, PlusIcon, RefreshIcon, TabletIcon } from './icons'
import { Spinner } from './Spinner'
import { BrowserCaptureButton, BrowserDeveloperButton, BrowserShareButton } from './BrowserActions'
import { BrowserDownloadsButton, useBrowserDownloads, useBrowserDownloadsStatus } from './BrowserDownloads'
import { useFrozenBrowserFrame } from '../browser-occlusion'
import { ADDRESS_SUGGESTIONS, AddressSuggestions, useBrowserHistory, type AddressSuggestion } from './BrowserHistory'
import { BrowserStartPage } from './BrowserStartPage'

// The hostname a tab shows in its strip, or what it has while it has no page.
function tabName(tab: BrowserTab): string {
  if (tab.title) return tab.title
  if (!tab.url || tab.url === 'about:blank') return t('BrowserPanel.newTab')
  try {
    return new URL(tab.url).hostname || tab.url
  } catch {
    return tab.url
  }
}

// The tabs as pills in the panel's top bar, the one shown filled in, each with its close, and a
// plus for a tab of the user's own after them. The pills share the width and shrink as tabs come,
// so the plus stays in reach however many there are. A tab a conversation holds leads with its
// agent's logo rather than the globe, the page keeping the width; which conversation, on hover.
export function BrowserTabStrip() {
  const ownerName = useConversationNames()
  const ownerAgent = useConversationAgents()
  const { tabs, selectedId } = useBrowserTabs((s) => s[ALL_TABS]) ?? { tabs: [], selectedId: null }
  const strip = useRef<HTMLDivElement>(null)
  const drag = useRef<{ id: string; startX: number; active: boolean } | null>(null)
  const suppressClick = useRef(false)
  const [dragging, setDragging] = useState<string | null>(null)
  const [drop, setDrop] = useState<{ id: string; after: boolean } | null>(null)
  const [menu, setMenu] = useState<{ at: MenuPoint; tab: BrowserTab } | null>(null)
  // Every close from the strip (×, middle click, context menu) goes through the one action that
  // also ends a wait for a conversation's tab to come forward.
  const close = (tabId: string) => {
    void closeBrowserTab(tabId).then((closed) => {
      if (!closed) return
      // Closing from the × removes the focused button; keep the keyboard in the strip instead of
      // dropping to the page body — the remaining active tab, or the new-tab button when none remain.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (window.document.activeElement !== window.document.body) return
        const next = strip.current?.querySelector<HTMLElement>('.browser-tab[data-active] [role="tab"]')
          ?? strip.current?.parentElement?.querySelector<HTMLElement>('.browser-tab-add')
        next?.focus()
      }))
    })
  }
  // The shown tab is scrolled into the strip when there are more than fit, and again when the
  // strip is resized (narrowing the panel can otherwise leave that tab off-screen).
  useEffect(() => {
    if (!selectedId) return
    const element = strip.current
    if (!element) return
    const show = () => element.querySelector<HTMLElement>(`[data-tab-id="${selectedId}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    show()
    const observer = new ResizeObserver(show)
    observer.observe(element)
    return () => observer.disconnect()
  }, [selectedId, tabs.length])
  // Dragging a tab reorders the strip: a bar marks where it lands, the strip scrolls at either end,
  // and dropping asks the host. The wheel rolls the strip sideways, as a browser's tab bar does.
  useEffect(() => {
    const place = (id: string, clientX: number): { id: string; after: boolean } | null => {
      const element = strip.current
      if (!element) return null
      const others = [...element.querySelectorAll<HTMLElement>('.browser-tab')].filter((tab) => tab.getAttribute('data-tab-id') !== id)
      if (others.length === 0) return null
      for (const tab of others) {
        const rect = tab.getBoundingClientRect()
        if (clientX < rect.left + rect.width / 2) return { id: tab.getAttribute('data-tab-id') ?? '', after: false }
      }
      const last = others.at(-1)
      return last ? { id: last.getAttribute('data-tab-id') ?? '', after: true } : null
    }
    const onMove = (event: PointerEvent) => {
      const state = drag.current
      if (!state) return
      if (!state.active) {
        if (Math.abs(event.clientX - state.startX) < 5) return
        state.active = true
        suppressClick.current = true
        setDragging(state.id)
      }
      event.preventDefault()
      const element = strip.current
      if (element) {
        const bounds = element.getBoundingClientRect()
        if (event.clientX < bounds.left + 28) element.scrollLeft -= 12
        else if (event.clientX > bounds.right - 28) element.scrollLeft += 12
      }
      setDrop(place(state.id, event.clientX))
    }
    const onUp = (event: PointerEvent) => {
      const state = drag.current
      if (!state) return
      drag.current = null
      if (!state.active) return
      const target = place(state.id, event.clientX)
      setDragging(null)
      setDrop(null)
      if (!target) return
      const order = useBrowserTabs.getState()[ALL_TABS]?.tabs.map((tab) => tab.id) ?? []
      const rest = order.filter((id) => id !== state.id)
      const at = rest.indexOf(target.id)
      const beforeId = target.after ? rest[at + 1] ?? null : target.id
      // Dropping a tab back where it already sits asks the host for nothing.
      const currentlyNext = order.slice(order.indexOf(state.id) + 1).find((id) => id !== state.id) ?? null
      if (beforeId !== currentlyNext) void perform((rpc) => rpc.call('browser.moveTab', { tabId: state.id, beforeId }))
    }
    const onCancel = () => { drag.current = null; setDragging(null); setDrop(null) }
    const onWheel = (event: WheelEvent) => {
      const element = strip.current
      if (!element || element.scrollWidth <= element.clientWidth || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return
      element.scrollLeft += event.deltaY
      event.preventDefault()
    }
    const element = strip.current
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
    element?.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onCancel)
      element?.removeEventListener('wheel', onWheel)
    }
  }, [])
  const openMenu = (event: ReactMouseEvent<HTMLDivElement>, tab: BrowserTab): void => {
    event.preventDefault()
    setMenu({ at: menuPoint(event), tab })
  }
  const closeOthers = (keepId: string): void => {
    // The tab that was right-clicked becomes the one left, as a browser leaves it.
    selectBrowserTab(ALL_TABS, keepId)
    for (const each of useBrowserTabs.getState()[ALL_TABS]?.tabs ?? []) {
      if (each.id !== keepId) close(each.id)
    }
  }
  const closeRight = (keepId: string): void => {
    const list = useBrowserTabs.getState()[ALL_TABS]?.tabs ?? tabs
    const at = list.findIndex((each) => each.id === keepId)
    if (at < 0) return
    for (const each of list.slice(at + 1)) close(each.id)
  }
  const duplicate = (tab: BrowserTab): void => {
    void perform(async (rpc) => {
      const opened = await rpc.call('browser.newTab', { ...(tab.conversationId ? { conversationId: tab.conversationId } : {}), ...(tab.newTab ? {} : { url: tab.url }) })
      if (opened) focusBrowserTab(opened.id)
      return opened
    })
  }
  const rightCount = menu ? tabs.findIndex((each) => each.id === menu.tab.id) : -1
  const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key) || tabs.length === 0) return
    const index = tabs.findIndex((each) => each.id === selectedId)
    if (index < 0) return
    event.preventDefault()
    const next = event.key === 'Home' ? tabs[0]
      : event.key === 'End' ? tabs.at(-1)
        : tabs[(index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length]
    if (!next) return
    selectBrowserTab(ALL_TABS, next.id)
    requestAnimationFrame(() => { strip.current?.querySelector<HTMLElement>(`[data-tab-id="${CSS.escape(next.id)}"] [role="tab"]`)?.focus() })
  }
  return (
    <>
    <div className="browser-tab-strip">
    <div
      className="browser-tabs"
      role="tablist"
      aria-label={t('chatTools.tabs')}
      ref={strip}
      data-dragging={dragging || undefined}
      onKeyDown={onTabKey}
      // Double-clicking empty tab-bar space opens a tab, as a browser does.
      onDoubleClick={(event) => { if (event.target === event.currentTarget) void openUserBrowserTab() }}
    >
      {tabs.map((each) => {
        const owner = ownerName(each.conversationId)
        const agent = ownerAgent(each.conversationId)
        return (
        <div
          key={each.id}
          className="browser-tab"
          data-tab-id={each.id}
          data-active={each.id === selectedId || undefined}
          data-loading={each.loading || undefined}
          data-dragging={each.id === dragging || undefined}
          data-drop={drop?.id === each.id ? (drop.after ? 'after' : 'before') : undefined}
          onPointerDown={(event) => {
            suppressClick.current = false
            if (event.button !== 0 || (event.target instanceof Element && event.target.closest('.browser-tab-close'))) return
            drag.current = { id: each.id, startX: event.clientX, active: false }
          }}
          // The middle button closes a tab, as it does in a browser; it never starts autoscroll here.
          onMouseDown={(event) => { if (event.button === 1) event.preventDefault() }}
          onAuxClick={(event) => { if (event.button === 1) { event.preventDefault(); close(each.id) } }}
          onContextMenu={(event) => openMenu(event, each)}
          onKeyDown={(event) => {
            if (event.key !== 'ContextMenu' && !(event.key === 'F10' && event.shiftKey)) return
            event.preventDefault()
            const bounds = event.currentTarget.getBoundingClientRect()
            setMenu({ tab: each, at: { x: bounds.left + 12, y: bounds.bottom } })
          }}
        >
          <button type="button" role="tab" tabIndex={each.id === selectedId ? 0 : -1} aria-selected={each.id === selectedId} aria-label={owner ? t('BrowserPanel.tabOfConversation', { value1: tabName(each), value2: owner }) : undefined} title={owner ? t('BrowserPanel.tabOwnerTooltip', { value1: owner, value2: each.url }) : each.url} onClick={(event) => { if (suppressClick.current) { event.preventDefault(); return } selectBrowserTab(ALL_TABS, each.id) }}>
            <span className="browser-tab-icon" aria-hidden="true">{agent ? <AgentIcon agent={agent} /> : <GlobeIcon />}</span>
            <span className="browser-tab-name">{tabName(each)}</span>
          </button>
          <button type="button" className="browser-tab-close" tabIndex={each.id === selectedId ? 0 : -1} aria-label={t('BrowserPanel.closeTab', { value1: tabName(each) })} onClick={() => close(each.id)}>
            <CloseIcon />
          </button>
        </div>
        )
      })}
    </div>
    <button type="button" className="tool-button browser-tab-add" aria-label={t('BrowserPanel.newTab')} data-tooltip={t('BrowserPanel.newTab')} onClick={() => void openUserBrowserTab()}><PlusIcon /></button>
    </div>
    {menu && (
      <ContextMenu at={menu.at} align="end" label={t('BrowserPanel.tabActions')} onClose={() => setMenu(null)}>
        <MenuItem label={t('BrowserPanel.reloadTab')} icon={<RefreshIcon />} disabled={menu.tab.newTab === true} onSelect={() => { setMenu(null); void reloadBrowserTab(menu.tab.id) }} />
        <MenuItem label={t('BrowserPanel.duplicateTab')} icon={<CopyIcon />} onSelect={() => { setMenu(null); duplicate(menu.tab) }} />
        <MenuItem label={t('BrowserPanel.copyTabUrl')} icon={<CopyIcon />} disabled={!menu.tab.url || menu.tab.url === 'about:blank'} onSelect={() => { setMenu(null); void navigator.clipboard.writeText(menu.tab.url).catch(() => {}) }} />
        <MenuItem label={t('BrowserPanel.closeOtherTabs')} icon={<CloseIcon />} disabled={tabs.length <= 1} onSelect={() => { setMenu(null); closeOthers(menu.tab.id) }} />
        <MenuItem label={t('BrowserPanel.closeTabsRight')} icon={<CloseIcon />} disabled={rightCount < 0 || rightCount >= tabs.length - 1} onSelect={() => { setMenu(null); closeRight(menu.tab.id) }} />
        <MenuItem label={t('BrowserPanel.closeThisTab')} icon={<CloseIcon />} onSelect={() => { setMenu(null); close(menu.tab.id) }} />
      </ContextMenu>
    )}
    </>
  )
}

// The sizes a page can be held at from the panel, besides following it. A size the agent chose
// that is none of these is offered as it is.
const PRESETS: ReadonlyArray<{ label: string; viewport: BrowserViewport; icon: ReactNode }> = localized(() => ([
  { label: t('BrowserPanel.phone390844'), viewport: { width: 390, height: 844 }, icon: <PhoneIcon /> },
  { label: t('BrowserPanel.tablet7681024'), viewport: { width: 768, height: 1024 }, icon: <TabletIcon /> },
  { label: t('BrowserPanel.desktop1280800'), viewport: { width: 1280, height: 800 }, icon: <LaptopIcon /> },
  { label: t('BrowserPanel.wide19201080'), viewport: { width: 1920, height: 1080 }, icon: <MonitorIcon /> }
]))
const FOLLOW = 'panel'
// A held page is keyed by its size, not by the viewport object a fresh tab list carries, so a
// broadcast with the same size does not tear the native view down and take the keyboard from it.
export function viewportKey(viewport: BrowserViewport | null): string {
  return viewport ? `${viewport.width}x${viewport.height}` : ''
}
const keyOf = (viewport: BrowserViewport | null) => viewportKey(viewport) || FOLLOW

function ViewportPicker({ tab }: { tab: BrowserTab }) {
  const current = keyOf(tab.viewport)
  const options = [
    { value: FOLLOW, label: t('BrowserPanel.matchPanel'), description: t('BrowserPanel.pageMatchesPanelSize'), icon: <FitPanelIcon /> },
    ...PRESETS.map((preset) => ({ value: keyOf(preset.viewport), label: preset.label, icon: preset.icon })),
    ...(tab.viewport && !PRESETS.some((preset) => keyOf(preset.viewport) === current) ? [{ value: current, label: `${tab.viewport.width}×${tab.viewport.height}`, description: t('BrowserPanel.setByAgent'), icon: <CustomSizeIcon /> }] : [])
  ]
  const choose = (value: string) => {
    const match = /^(\d+)x(\d+)$/.exec(value)
    const viewport = match ? { width: Number(match[1]), height: Number(match[2]) } : null
    void perform((rpc) => rpc.call('browser.userViewport', { tabId: tab.id, viewport }))
  }
  return <ChatPicker label={t('BrowserPanel.pageSize')} value={current} placeholder={t('BrowserPanel.matchPanel')} options={options} onChange={choose} align="end" placement="below" disabled={tab.debugging} tone={tab.viewport ? 'held' : undefined} iconOnly />
}

// How long the per-frame watch keeps measuring after the rectangle last moved, so a drag or a
// slide stays glued across the frames where nothing happens to change.
const SETTLE_MS = 400
// What can move the stage without resizing it: a drag on a separator, a scroll, a panel sliding,
// and (watched apart, below) any change to the page's elements. Each only wakes the watch; what
// actually moved is read off the rectangle.
const WAKE_EVENTS = ['resize', 'scroll', 'pointerdown', 'pointerup', 'transitionstart', 'transitionend', 'animationstart', 'animationend'] as const

// Where the page goes: the tab's native view, placed by main over this rectangle and kept there
// as the panel moves. The events that move it (a separator dragged, the sidebar folding, the panel
// sliding in) are too many to place by hand, so each only starts a per-frame watch that follows the
// rectangle until it settles and then stops: standing still costs no frames, which matters because
// a panel left open otherwise holds the compositor awake for as long as it is on screen. Only a
// change is reported. A tab held at a size stands centred here, framed, as main places it.
function NativeStage({ tab }: { tab: BrowserTab }) {
  const stage = useRef<HTMLDivElement>(null)
  const [frame, setFrame] = useState<{ width: number; height: number } | null>(null)
  // While a popover or dialog takes the native view down, this is the page's frozen last frame.
  const frozen = useFrozenBrowserFrame()
  const held = tab.viewport
  const heldKey = viewportKey(held)
  useLayoutEffect(() => {
    const element = stage.current
    if (!element || !canShowNativeBrowser()) return
    let shown = false
    let last = ''
    let handle = 0
    let until = 0
    const measure = () => {
      const rect = element.getBoundingClientRect()
      // A native WebContentsView is independent of CSS overflow. Intersect its stage with any
      // sliding dock/stack slot so the page cannot paint over the chat or its neighboring tool.
      let left = rect.left, top = rect.top, right = rect.right, bottom = rect.bottom
      for (const selector of ['.utility-panel-slot', '.utility-dock-motion']) {
        const bounds = element.closest(selector)?.getBoundingClientRect()
        if (!bounds) continue
        left = Math.max(left, bounds.left)
        top = Math.max(top, bounds.top)
        right = Math.min(right, bounds.right)
        bottom = Math.min(bottom, bounds.bottom)
      }
      const visible = { x: left, y: top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) }
      const key = `${visible.x},${visible.y},${visible.width},${visible.height}`
      if (key === last) return false
      last = key
      const shouldShow = visible.width >= 1 && visible.height >= 1
      if (shouldShow !== shown) {
        shown = shouldShow
        // Showing a page hands it the keyboard, as a browser does when a tab comes to the front.
        showNativeBrowserTab(shown ? tab.id : null, shown)
      }
      if (shown) reportBrowserBounds(visible)
      if (held && shown) {
        const scale = Math.min(1, visible.width / held.width, visible.height / held.height)
        setFrame({ width: Math.round(held.width * scale), height: Math.round(held.height * scale) })
      }
      return true
    }
    const tick = () => {
      if (measure()) until = performance.now() + SETTLE_MS
      handle = performance.now() < until ? requestAnimationFrame(tick) : 0
    }
    const wake = () => {
      until = performance.now() + SETTLE_MS
      if (!handle) handle = requestAnimationFrame(tick)
    }
    measure()
    const observer = new ResizeObserver(wake)
    observer.observe(element)
    observer.observe(document.documentElement)
    // A panel shown beside the stage by a key, with no transition, moves it without resizing it.
    const changes = new MutationObserver(wake)
    changes.observe(document.body, { subtree: true, childList: true, attributes: true })
    for (const name of WAKE_EVENTS) window.addEventListener(name, wake, { capture: true, passive: true })
    return () => {
      if (handle) cancelAnimationFrame(handle)
      observer.disconnect()
      changes.disconnect()
      for (const name of WAKE_EVENTS) window.removeEventListener(name, wake, { capture: true })
      showNativeBrowserTab(null)
    }
  }, [tab.id, heldKey])
  // Main places the view on whole CSS pixels; give the frozen frame the same origin, or it can
  // sit a device pixel off while the view is lifted.
  const box = stage.current?.getBoundingClientRect()
  const align = !held && box ? { left: Math.round(box.left) - box.left, top: Math.round(box.top) - box.top, right: 'auto', bottom: 'auto' } : undefined
  return (
    <div ref={stage} className="browser-stage" data-held={held ? '' : undefined}>
      {frozen && <img className="browser-stage-snapshot" src={frozen} alt="" aria-hidden="true" draggable={false} style={held && frame ? { width: frame.width, height: frame.height } : align} />}
      {!canShowNativeBrowser() && <span className="browser-stage-note">{t('BrowserPanel.pagesAreDisplayedInTheAntumiApp')}</span>}
      {held && frame && <div className="browser-stage-frame" style={{ width: frame.width, height: frame.height }} />}
    </div>
  )
}

// An address the user submitted from the bar, with the address its tab showed before it: kept
// until the tab reaches the submitted URL or moves on to another real one (a redirect).
export type SubmittedAddress = { tabId: string; url: string; previous: string }
export type AddressBarState = { address: string; pending: SubmittedAddress | null }

// A submitted address still waits only while its own tab is shown and has not moved on: another
// tab, the submitted URL arriving, or a different real address (a redirect) ends the wait. The
// address the tab started from and a blank page keep it, so a failed navigation keeps the input
// and a new tab does not flash about:blank on its way.
export function pendingAddressFor(shownAddress: string, tabId: string | null, pending: SubmittedAddress | null): SubmittedAddress | null {
  if (!pending || pending.tabId !== tabId) return null
  if (pending.url === shownAddress) return null
  if (pending.previous === shownAddress || shownAddress === '' || shownAddress === 'about:blank') return pending
  return null
}

// What the bar shows: what the user is typing, else the address they submitted while the tab is
// still catching up, else the tab's own (empty on a new tab's start page).
export function shownAddressFor(shownAddress: string, editing: boolean, value: string, pending: SubmittedAddress | null): string {
  return editing ? value : pending?.url ?? shownAddress
}

// The bar after the tab, its URL, or focus changes. Editing keeps the typed value, except that
// typing over a submitted address ends its wait; leaving the bar settles on the tab or on the
// submitted address still on its way.
export function settleAddressBar(state: AddressBarState, shownAddress: string, tabId: string | null, editing: boolean): AddressBarState {
  const waiting = pendingAddressFor(shownAddress, tabId, state.pending)
  const edited = editing && waiting !== null && state.address !== waiting.url
  const pending = edited ? null : waiting
  if (editing && pending === state.pending) return state
  return { address: shownAddressFor(shownAddress, editing, state.address, pending), pending }
}

// Esc puts the page's own address back and ends any submitted wait.
export function addressBarAfterEscape(shownAddress: string): AddressBarState {
  return { address: shownAddress, pending: null }
}

// Reloading the page runs the address it already had, so a submitted address still on its way is
// dropped and the bar returns to the reloaded page's own URL. Reloading another tab leaves it be.
export function addressBarAfterReload(state: AddressBarState, shownAddress: string, reloadedTabId: string): AddressBarState {
  if (state.pending?.tabId !== reloadedTabId) return state
  return { address: shownAddress, pending: null }
}

// Every tab there is, the agents' and the user's own: the one chosen shown with the address and
// the usual buttons, and a word on who is driving. The strip of tabs is the panel's top bar.
export function BrowserPanel() {
  const status = useCore((s) => s.browser)
  const collaboration = useCore((state) => state.rpc?.features.includes('browser-collaboration') ?? false)
  const engine = usePreferences((state) => state.browserSearchEngine)
  const { tabs, selectedId, loaded } = useWatchAllBrowser()
  const downloads = useBrowserDownloads()
  const downloadsStatus = useBrowserDownloadsStatus()
  const tab = tabs.find((each) => each.id === selectedId) ?? null
  const startPage = tab ? isStartPageTab(tab) : false
  // A new tab's address waits empty, as a browser's new tab does, until something is loaded.
  const shownAddress = startPage ? '' : tab?.url ?? ''
  const [bar, setBar] = useState<AddressBarState>(() => ({ address: shownAddress, pending: null }))
  const [editing, setEditing] = useState(false)
  useEffect(() => {
    // A submitted address survives the new tab's about:blank and a failed navigation, so the bar
    // keeps showing it until the tab reaches it or moves on (a redirect), or the user edits,
    // presses Esc, or chooses another tab.
    setBar((current) => {
      const next = settleAddressBar(current, shownAddress, tab?.id ?? null, editing)
      return next.address === current.address && next.pending === current.pending ? current : next
    })
  }, [shownAddress, editing, tab?.id])
  const reload = useBrowserReload((state) => state.reload)
  const seenReload = useRef(reload?.count ?? 0)
  useEffect(() => {
    // A reload from the keyboard or a tab's menu settles a submitted address on the page reloaded.
    if (!reload || reload.count <= seenReload.current) return
    seenReload.current = reload.count
    setBar((current) => addressBarAfterReload(current, shownAddress, reload.tabId))
  }, [reload, shownAddress])
  // What is typed in the address bar is a search or a page in the history; Esc puts the list away
  // until the next keystroke.
  const [picked, setPicked] = useState(-1)
  const [dismissed, setDismissed] = useState(false)
  const query = bar.address.trim()
  const typed = editing && !dismissed && query !== '' && (startPage || bar.address !== tab?.url)
  const destination = typed ? browserDestination(query, engine) : null
  const historyState = useBrowserHistory(query, ADDRESS_SUGGESTIONS, typed)
  // Suggestions use the current query's settled answer only: loading, failed, or an older
  // query's pages are never offered as history rows.
  const historyMatches = historyState.status === 'ready' ? historyState.entries : []
  const suggestions: AddressSuggestion[] = destination
    ? [
        ...(destination.search ? [{ kind: 'search' as const, url: destination.url, query, engine }] : []),
        ...historyMatches.map((entry) => ({ kind: 'history' as const, url: entry.url, entry }))
      ]
    : []
  const suggesting = suggestions.length > 0

  const navigate = (url: string) => {
    if (!tab) return
    const tabId = tab.id
    setEditing(false)
    setBar({ address: url, pending: url === shownAddress ? null : { tabId, url, previous: shownAddress } })
    void perform((rpc) => rpc.call('browser.userNavigate', { tabId, to: { url } }))
    // Enter in the address bar hands the keyboard back to the page, as a browser does; a new tab's
    // page is shown (and focused) by its stage once the start page steps aside.
    if (!startPage) requestAnimationFrame(() => { if (useBrowserTabs.getState()[ALL_TABS]?.selectedId === tabId) showNativeBrowserTab(tabId, true) })
  }
  const go = (event: FormEvent) => {
    event.preventDefault()
    const chosen = picked >= 0 ? suggestions[picked] : undefined
    // Enter on words that are no address searches for them, as a browser does.
    const target = chosen?.url ?? (query ? browserDestination(query, engine).url : null)
    if (target) navigate(target)
  }
  const suggestionKeys = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      // Esc puts back the page's address and leaves the bar, as a browser's does.
      if (bar.address !== shownAddress) {
        event.preventDefault()
        setBar(addressBarAfterEscape(shownAddress))
        setEditing(false)
        setDismissed(true)
        event.currentTarget.blur()
      } else if (suggesting) {
        event.preventDefault()
        setDismissed(true)
      }
      return
    }
    if (!suggesting) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      setPicked((was) => Math.max(-1, Math.min(suggestions.length - 1, was + step)))
    }
  }
  const history = (step: 'back' | 'forward' | 'reload') => {
    if (!tab) return
    if (step === 'reload') void reloadBrowserTab(tab.id)
    else void perform((rpc) => rpc.call('browser.userNavigate', { tabId: tab.id, to: { history: step } }))
  }

  const phase = browserPanelPhase({ selected: Boolean(tab), status, loaded })
  if (phase === 'status' || phase === 'loading') {
    return (
      <div className="browser-empty">
        {phase === 'status' && status?.state === 'app-closed' && <p>{status.message ?? t('BrowserPanel.theBrowserRunsInTheAntumiAppCore')}</p>}
        {(phase === 'loading' || status?.state === 'starting') && <p>{tr('BrowserPanel.isConnectingToTheBrowser', { value1: <Spinner label={t('BrowserPanel.connecting')} /> })}</p>}
        {phase === 'status' && status?.state === 'error' && <p className="browser-error">{tr('BrowserPanel.browserError', { value1: status.message ?? t('BrowserPanel.unknownError') })}</p>}
      </div>
    )
  }
  return (
    <div className="browser-panel">
      {tab ? (
        <>
          <form className="browser-address" onSubmit={go}>
            <button type="button" className="tool-button" disabled={tab.debugging || !tab.canGoBack} aria-label={t('BrowserPanel.back')} data-tooltip={t('BrowserPanel.back')} onClick={() => history('back')}><ArrowLeftIcon /></button>
            <button type="button" className="tool-button" disabled={tab.debugging || !tab.canGoForward} aria-label={t('BrowserPanel.forward')} data-tooltip={t('BrowserPanel.forward')} onClick={() => history('forward')}><ArrowRightIcon /></button>
            <button type="button" className="tool-button" disabled={tab.debugging} aria-label={t('BrowserPanel.reload')} data-tooltip={t('BrowserPanel.reload')} onClick={() => history('reload')}><RefreshIcon /></button>
            <div className="browser-url-field">
              <input
                className="input browser-url mono"
                disabled={tab.debugging}
                value={bar.address}
                placeholder={t('BrowserSearch.placeholder')}
                aria-label={t('BrowserPanel.address')}
                aria-autocomplete="list"
                aria-expanded={suggesting}
                spellCheck={false}
                // Selected whole on focus, as a browser's own address bar is: typing replaces it.
                onFocus={(event) => {
                  setEditing(true)
                  event.currentTarget.select()
                }}
                onBlur={() => setEditing(false)}
                onKeyDown={suggestionKeys}
                onChange={(event) => {
                  // Typing after Enter (the bar can still hold focus while the page loads) starts a
                  // new edit, so suggestions come back and the loaded URL does not overwrite it.
                  setEditing(true)
                  setDismissed(false)
                  setPicked(-1)
                  setBar({ address: event.target.value, pending: null })
                }}
              />
              <BookmarkStar tab={tab} />
              {suggesting && <AddressSuggestions suggestions={suggestions} picked={picked} onPick={(suggestion) => navigate(suggestion.url)} />}
            </div>
            <BookmarksButton tab={tab} />
            <BrowserDownloadsButton downloads={downloads} />
            <div className="browser-page-actions">
            <ViewportPicker tab={tab} />
            {collaboration ? <><BrowserCaptureButton key={`capture:${tab.id}`} tab={tab} /><BrowserShareButton key={`share:${tab.id}`} tab={tab} /><BrowserDeveloperButton key={`developer:${tab.id}`} tab={tab} /></> : <button
              type="button"
              className="tool-button"
              aria-label={t('BrowserPanel.attachScreenshotToChat')}
              data-tooltip={t('BrowserPanel.saveScreenshotAsImage')}
              onClick={() => void perform((rpc) => rpc.call('browser.userScreenshot', { tabId: tab.id }))}
            >
              <CameraIcon />
            </button>}
            </div>
          </form>
          {startPage ? <BrowserStartPage key={tab.id} tab={tab} /> : <NativeStage key={tab.id} tab={tab} />}
        </>
      ) : (
        <div className="browser-start-host">
          {/* Downloads outlive the tabs that made them, so the list stays reachable, but only once there is one. */}
              {(downloads.length > 0 || downloadsStatus === 'loading' || downloadsStatus === 'failed') && <div className="browser-empty-actions"><BrowserDownloadsButton downloads={downloads} /></div>}
          <BrowserStartPage tab={null} />
        </div>
      )}
    </div>
  )
}
