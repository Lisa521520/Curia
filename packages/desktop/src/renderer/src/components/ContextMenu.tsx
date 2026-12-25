// Modified for Curia; see MODIFICATIONS.md.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { CheckIcon, ChevronRightIcon } from './icons'
import { useOccludesBrowser } from '../browser-occlusion'
import { registerKeyboardOverlay, topKeyboardOverlay } from '../overlay-keyboard'

// origin: what the menu was opened on, so that only a scroll moving it closes the menu.
export type MenuPoint = { x: number; y: number; origin?: Element }

// Opened from the keyboard (context-menu key, Shift+F10) there is no pointer, so it opens under the row.
export function menuPoint(event: MouseEvent<HTMLElement>, anchor = event.currentTarget): MenuPoint {
  if (event.clientX === 0 && event.clientY === 0) {
    const box = anchor.getBoundingClientRect()
    return { x: box.left + 12, y: box.bottom, origin: anchor }
  }
  return { x: event.clientX, y: event.clientY, origin: anchor }
}

type Nested = { parentNode: Nested | null }

// The scrollers that would carry the menu's origin away: the origin and everything around it, up to
// the document. A chat streaming in another pane scrolls too, and must leave the menu open. Taken
// when the menu opens, as the origin's row may be rendered again while it is open. null when the
// origin is unknown, and then any scroll closes the menu.
export function originScrollers(origin: Nested | null | undefined): ReadonlySet<unknown> | null {
  if (!origin) return null
  const scrollers = new Set<unknown>()
  for (let node: Nested | null = origin; node; node = node.parentNode) scrollers.add(node)
  return scrollers
}

const EDGE = 8
// Items may sit inside a group wrapper (the chat history list), so look through the menu rather
// than only at its direct children.
export const MENU_ITEM_SELECTOR = '[role^="menuitem"]:not(:disabled)'

export function menuPortalHost(
  origin: { closest(selector: string): Element | null } | null | undefined,
  fallback: Element
): Element {
  return origin?.closest('dialog, [popover]') ?? fallback
}

export function placeContextMenu(
  at: MenuPoint,
  align: 'start' | 'end',
  above: boolean,
  { width, height }: { width: number; height: number },
  viewport: { width: number; height: number }
): MenuPoint {
  const horizontal = align === 'end' || at.x + width > viewport.width - EDGE ? at.x - width : at.x
  const vertical = above || at.y + height > viewport.height - EDGE ? at.y - height - (above ? 4 : 0) : at.y
  const x = Math.max(EDGE, Math.min(horizontal, viewport.width - width - EDGE))
  const y = Math.max(EDGE, Math.min(vertical, viewport.height - height - EDGE))
  return { x, y }
}

export function placeSubmenu(
  row: { left: number; right: number; top: number },
  { width, height }: { width: number; height: number },
  viewport: { width: number; height: number }
): MenuPoint {
  const right = row.right + 4
  return {
    x: Math.max(EDGE, Math.min(right + width > viewport.width - EDGE ? row.left - width - 4 : right, viewport.width - width - EDGE)),
    y: Math.max(EDGE, Math.min(row.top - 5, viewport.height - height - EDGE))
  }
}

export function liftMenuPopover(element: {
  popover: string | null
  isConnected: boolean
  matches(selector: string): boolean
  showPopover?(): void
  hidePopover?(): void
}): () => void {
  if (typeof element.showPopover !== 'function') return () => {}
  element.popover = 'manual'
  if (element.isConnected && !element.matches(':popover-open')) element.showPopover()
  return () => {
    if (typeof element.hidePopover === 'function' && element.isConnected && element.matches(':popover-open')) {
      element.hidePopover()
    }
    element.popover = null
  }
}

// The items of whichever menu (or open submenu) holds the focus.
export function menuItems(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(MENU_ITEM_SELECTOR)]
}

function focusedMenuItems(root: HTMLElement): HTMLElement[] {
  const menu = document.activeElement?.closest<HTMLElement>('[role="menu"]')
  return menuItems(menu && root.contains(menu) ? menu : root)
}

// Tab must not strand focus behind an open menu. Both directions return to the control that opened
// it, just as Escape does; the next Tab then proceeds through the page's normal order.
export function closeMenuForTab(event: { key: string; shiftKey?: boolean; preventDefault(): void }, opener: { focus(options?: { preventScroll?: boolean }): void } | null, close: () => void): boolean {
  if (event.key !== 'Tab') return false
  event.preventDefault()
  opener?.focus({ preventScroll: true })
  close()
  return true
}

// A menu at a point: the pointer for a right-click, or under a button with `align: 'end'`; with
// `above`, over the point, as for a control at the bottom whose menu should not cover what is below.
// Keeps the host's DOM ancestry so the menu can be used inside a modal dialog. Lifting it to the
// top layer keeps its viewport coordinates valid even when the host has backdrop-filter.
export function ContextMenu({ at, align = 'start', above = false, anchor, trigger, scrollBoundary, width, noScroll = false, label, onClose, children }: {
  at: MenuPoint
  align?: 'start' | 'end'
  above?: boolean
  // A right-click origin inside a dialog or popover. Clicking it still dismisses the menu.
  anchor?: HTMLElement | null
  // The button that toggles the menu; pressing it isn't an outside click.
  trigger?: HTMLElement | null
  // The scroller whose scrolling closes the menu, when not the one around `anchor`, `trigger` or `at.origin`.
  scrollBoundary?: HTMLElement | null
  // Form pickers keep their menu as wide as the field, including in narrow dialogs.
  width?: number
  // Show every row at once instead of capping the height and scrolling inside the menu.
  noScroll?: boolean
  label: string
  onClose: () => void
  children: ReactNode
}) {
  useOccludesBrowser()
  const panel = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState(at)
  const [opener] = useState(() => document.activeElement)
  const closeMenu = useRef(onClose)
  closeMenu.current = onClose
  const picked = useRef(false)
  const returnTo = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    returnTo.current = trigger?.isConnected ? trigger
      : opener instanceof HTMLElement && opener.isConnected && opener !== document.body ? opener
        : at.origin instanceof HTMLElement && at.origin.isConnected ? at.origin : null
  })
  // A menu item that copies, pins or otherwise leaves the page in place removes the focused item
  // with the menu; give the keyboard back to the row/button that opened it instead of the page body.
  // Focus it during layout cleanup, before a dialog opened by the item calls showModal(), so the
  // dialog records the row/button as its opener and native cancel returns there too.
  useLayoutEffect(() => () => {
    if (!picked.current) return
    picked.current = false
    const restore = () => {
      if (window.document.activeElement !== window.document.body) return
      const target = returnTo.current
      if (target?.isConnected) target.focus({ preventScroll: true })
    }
    restore()
    requestAnimationFrame(() => requestAnimationFrame(restore))
  }, [])
  const safeWidth = width === undefined ? undefined : Math.min(width, Math.max(0, document.documentElement.clientWidth - 2 * EDGE))
  const host = menuPortalHost(anchor ?? trigger ?? at.origin, document.body)
  const origin = scrollBoundary ?? anchor ?? trigger ?? at.origin
  const scrollers = useMemo(() => originScrollers(origin), [origin])

  useLayoutEffect(() => {
    const element = panel.current
    if (!element) return
    const lower = liftMenuPopover(element)
    const releaseKeyboard = registerKeyboardOverlay(element, () => {
      if (opener instanceof HTMLElement) opener.focus()
      closeMenu.current()
    })
    return () => { releaseKeyboard(); lower() }
  }, [host])

  // Flips up or left like a native menu when it would run off the window. Placed again whenever
  // the panel changes size: a menu that fills in after it opens (the project picker fetches its
  // recent list) would otherwise keep the top it got while short and grow down past the window.
  useLayoutEffect(() => {
    const element = panel.current
    if (!element) return
    const position = () => {
      const size = element.getBoundingClientRect()
      const { clientWidth, clientHeight } = document.documentElement
      setPlace(placeContextMenu(at, align, above, size, { width: clientWidth, height: clientHeight }))
    }
    position()
    const first = element.querySelector<HTMLElement>('[data-menu-search]') ?? element.querySelector<HTMLElement>(MENU_ITEM_SELECTOR)
    first?.focus({ preventScroll: true })
    const observer = new ResizeObserver(position)
    observer.observe(element)
    return () => observer.disconnect()
  }, [at, align, above, host])

  useEffect(() => {
    const outside = (event: Event) =>
      !(event.target instanceof Node && (panel.current?.contains(event.target) || trigger?.contains(event.target)))
    const onPointerDown = (event: PointerEvent) => {
      if (outside(event)) onClose()
    }
    const onScroll = (event: Event) => {
      if (outside(event) && (!scrollers || scrollers.has(event.target))) onClose()
    }
    const onKeyDown = (event: KeyboardEvent) => {
      // Pointer opening may leave document.activeElement on body. The actual trigger, or the
      // right-clicked row, is a meaningful return target even when the old focused node is gone.
      const returnTo = trigger?.isConnected ? trigger
        : opener instanceof HTMLElement && opener.isConnected && opener !== document.body ? opener
        : at.origin instanceof HTMLElement && at.origin.isConnected ? at.origin
        : null
      if (closeMenuForTab(event, returnTo, () => closeMenu.current())) return
      const top = topKeyboardOverlay()
      if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && panel.current && top && panel.current.contains(top)) {
        event.preventDefault()
        const items = focusedMenuItems(panel.current)
        const current = items.findIndex((item) => item === document.activeElement)
        const step = event.key === 'ArrowDown' ? 1 : -1
        const next = current < 0 ? (step > 0 ? 0 : items.length - 1) : (current + step + items.length) % items.length
        items[next]?.focus()
      }
    }
    const source = trigger ?? anchor ?? origin
    const containers = [source?.closest('.workspace'), source?.closest('.settings-inner'), source?.closest('.setup-guide')].filter((element): element is Element => Boolean(element))
    const visibility = new MutationObserver(() => {
      if (containers.some((element) => element.getAttribute('data-settings-hidden') === 'true' || element.getAttribute('data-blocked') === 'true')) onClose()
    })
    for (const element of containers) visibility.observe(element, { attributes: true, attributeFilter: ['data-settings-hidden', 'data-blocked'] })
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('scroll', onScroll, true)
    document.addEventListener('keydown', onKeyDown)
    window.addEventListener('blur', onClose)
    window.addEventListener('resize', onClose)
    return () => {
      visibility?.disconnect()
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('scroll', onScroll, true)
      document.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('blur', onClose)
      window.removeEventListener('resize', onClose)
    }
  }, [onClose, opener, trigger, anchor, scrollers, origin])

  return createPortal(
    <div
      className={noScroll ? 'menu context-menu menu-no-scroll' : 'menu context-menu'}
      data-setup-guide-menu={Boolean((trigger ?? anchor ?? origin)?.closest('.setup-guide')) || undefined}
      data-settings-menu={Boolean((trigger ?? anchor ?? origin)?.closest('.settings, [data-settings-menu]')) || undefined}
      ref={panel}
      role="menu"
      aria-label={label}
      style={{ left: place.x, top: place.y, width: safeWidth, minWidth: safeWidth, maxWidth: safeWidth }}
      onClickCapture={(event) => {
        picked.current = true
        // A plain menu item usually closes the menu and may open a dialog. Focus the row/button
        // that opened the menu before its action runs, so a modal records it as the opener (and
        // native cancel restores it). Check/radio items and submenu rows keep their own focus.
        const item = event.target instanceof Element ? event.target.closest('[role="menuitem"]') : null
        if (item && !item.matches('[aria-haspopup]')) {
          const target = returnTo.current
          if (target?.isConnected) target.focus({ preventScroll: true })
        }
      }}
      onContextMenu={(event) => { event.preventDefault(); event.stopPropagation() }}
    >
      {children}
    </div>,
    host
  )
}

export function MenuItem({ label, icon, hint, danger, disabled, onSelect }: {
  label: string
  // Before the label; a menu gives every item one or none, so the labels line up.
  icon?: ReactNode
  hint?: string | null
  danger?: boolean
  disabled?: boolean
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      role="menuitem"
      className={danger ? 'menu-item menu-item-danger' : 'menu-item'}
      disabled={disabled}
      onClick={onSelect}
    >
      {icon && <span className="menu-item-icon">{icon}</span>}
      <span className="menu-item-title">{label}</span>
      {hint && <span className="menu-item-path">{hint}</span>}
    </button>
  )
}

// A row that opens a menu of its own beside it: on hover, or on click, Enter or → (which also
// move the focus in). ← inside it goes back. The parent decides which one is open.
// Its panel stays inside the parent menu for events, and lifts above it to escape blur and clipping.
export function MenuSubmenu({ label, icon, value, disabled, open, onOpen, onClose, children }: {
  label: string
  icon?: ReactNode
  value: string
  disabled?: boolean
  open: boolean
  onOpen: () => void
  onClose: () => void
  children: ReactNode
}) {
  const row = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState<MenuPoint | null>(null)
  const focusOnOpen = useRef(false)
  const close = useRef(onClose)
  close.current = onClose

  const focusInside = () =>
    (panel.current?.querySelector<HTMLElement>('[aria-checked="true"]') ?? panel.current?.querySelector<HTMLElement>(MENU_ITEM_SELECTOR))?.focus()

  useLayoutEffect(() => {
    const element = panel.current
    if (!open || !element) {
      setPlace(null)
      return
    }
    const lower = liftMenuPopover(element)
    const releaseKeyboard = registerKeyboardOverlay(element, () => {
      row.current?.focus()
      close.current()
    })
    const position = () => {
      const box = row.current?.getBoundingClientRect()
      if (!box) return
      const size = element.getBoundingClientRect()
      const { clientWidth, clientHeight } = document.documentElement
      setPlace(placeSubmenu(box, size, { width: clientWidth, height: clientHeight }))
    }
    position()
    const observer = new ResizeObserver(position)
    observer.observe(element)
    return () => {
      releaseKeyboard()
      observer.disconnect()
      lower()
    }
  }, [open])

  // The pointer moving on to another item of the menu it opened from closes it, as native menus do;
  // a sibling submenu's row opens its own instead, the parent keeping one open at a time.
  useEffect(() => {
    const menu = row.current?.closest('[role="menu"]')
    if (!open || !menu) return
    // Give the pointer a moment to cross the diagonal into the submenu: sweeping over a sibling row
    // on the way must not slam it shut (native menus tolerate that path).
    let closeTimer: number | undefined
    const cancelClose = () => { if (closeTimer !== undefined) { clearTimeout(closeTimer); closeTimer = undefined } }
    const onPointerOver = (event: Event) => {
      const target = event.target
      if (!(target instanceof Element) || panel.current?.contains(target) || row.current?.contains(target)) { cancelClose(); return }
      const item = target.closest('[role^="menuitem"]')
      if (item && item.closest('[role="menu"]') === menu && item.getAttribute('aria-haspopup') !== 'menu') {
        cancelClose()
        closeTimer = window.setTimeout(() => close.current(), 200)
      }
    }
    menu.addEventListener('pointerover', onPointerOver)
    return () => { cancelClose(); menu.removeEventListener('pointerover', onPointerOver) }
  }, [open])
  // A menu closed with its submenu open must not open with it the next time.
  useEffect(() => () => close.current(), [])

  // Only once placed: until then the panel is hidden, and hidden elements can't take focus.
  useLayoutEffect(() => {
    if (place && focusOnOpen.current) {
      focusOnOpen.current = false
      focusInside()
    }
  }, [place])

  const reveal = () => {
    if (open) {
      focusInside()
    } else {
      focusOnOpen.current = true
      onOpen()
    }
  }

  return (
    <>
      <button
        ref={row}
        type="button"
        role="menuitem"
        className="menu-item"
        aria-haspopup="menu"
        disabled={disabled}
        aria-expanded={open}
        onMouseEnter={onOpen}
        onClick={reveal}
        onKeyDown={(event) => {
          if (event.key === 'ArrowRight') {
            event.preventDefault()
            reveal()
          }
        }}
      >
        {icon && <span className="menu-item-icon">{icon}</span>}
        <span className="menu-item-title">{label}</span>
        <span className="menu-item-path">{value}</span>
        <ChevronRightIcon />
      </button>
      {open && (
        <div
          ref={panel}
          className="menu submenu"
          role="menu"
          aria-label={label}
          style={place ? { left: place.x, top: place.y } : { visibility: 'hidden' }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowLeft') {
              event.preventDefault()
              onClose()
              row.current?.focus()
            }
          }}
        >
          {children}
        </div>
      )}
    </>
  )
}

// A setting turned on and off from the menu; the menu stays open, so the change shows behind it.
export function MenuCheckboxItem({ label, checked, onSelect }: { label: string; checked: boolean; onSelect: () => void }) {
  return (
    <button type="button" role="menuitemcheckbox" aria-checked={checked} className="menu-item" onClick={onSelect}>
      <span className="menu-item-title">{label}</span>
      {checked && (
        <span className="menu-check">
          <CheckIcon />
        </span>
      )}
    </button>
  )
}

export function MenuRadioItem({ label, checked, onSelect }: { label: string; checked: boolean; onSelect: () => void }) {
  return (
    <button type="button" role="menuitemradio" aria-checked={checked} className="menu-item" onClick={onSelect}>
      <span className="menu-item-title">{label}</span>
      {checked && (
        <span className="menu-check">
          <CheckIcon />
        </span>
      )}
    </button>
  )
}
