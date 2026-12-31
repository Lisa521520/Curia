import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'
import { t } from '../i18n'
import { BookmarkIcon } from './icons'
import './conversation-rail.css'

export type ChatRailTurn = { key: string; text: string; reply: string; images: number }

const PITCH = 10
const MARKER_MAX = 26
const MARKER_MIN = 0.2308
const DEFAULT_CARD_HEIGHT = 132
const MIN_GUTTER = 62
const RAIL_LEFT = 16
const BOOKMARKS_KEY = 'curia.chatRail.bookmarks.'

type Scrub = { pointerId: number; startY: number; moved: boolean; lastIndex: number }
type Frame = { top: number; left: number; listTop: number; listHeight: number; height: number; show: boolean }
const EMPTY_FRAME: Frame = { top: 0, left: 0, listTop: 0, listHeight: 0, height: 0, show: false }

function clean(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[*_~]+/g, '')
    .replace(/^\s*(?:#{1,6}|>|[-+])\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function titleOf(turn: ChatRailTurn): string {
  const first = turn.text.split(/\r?\n/).map(clean).find(Boolean)
  if (first) return first
  return turn.images > 0 ? t('ConversationRail.imageMessage') : t('ConversationRail.untitled')
}

function bodyOf(turn: ChatRailTurn): string {
  return clean(turn.reply) || t('ConversationRail.noReply')
}

// A hover wave like Codex's: the pointed mark is full length, its neighbours shorten in steps.
function progressOf(index: number, focus: number | null): number {
  if (focus === null) return 0
  const distance = Math.abs(index - focus)
  return distance === 0 ? 1 : distance === 1 ? 0.7 : distance === 2 ? 0.4 : distance === 3 ? 0.2 : 0
}

// One tick is in the tab order at a time: the last focused turn, else the first one in view.
export function railTabStop(tabStop: number | null, active: ReadonlySet<number>, count: number): number {
  if (count <= 0) return 0
  const last = count - 1
  if (tabStop !== null) return Math.min(Math.max(tabStop, 0), last)
  let first = last
  for (const index of active) if (index >= 0 && index < count && index < first) first = index
  return first
}

// Arrow keys walk the rail; Home and End reach its ends. Other keys stay with the browser.
export function railTickTarget(key: string, index: number, count: number): number | null {
  if (count <= 0) return null
  const last = count - 1
  if (key === 'ArrowDown') return Math.min(last, index + 1)
  if (key === 'ArrowUp') return Math.max(0, index - 1)
  if (key === 'Home') return 0
  if (key === 'End') return last
  return null
}

function loadBookmarks(conversationId: string): Set<string> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(BOOKMARKS_KEY + conversationId) ?? '[]')
    return new Set(Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === 'string') : [])
  } catch {
    return new Set()
  }
}

function saveBookmarks(conversationId: string, marks: Set<string>): void {
  try {
    localStorage.setItem(BOOKMARKS_KEY + conversationId, JSON.stringify([...marks]))
  } catch {
    // Bookmarks stay for this session when storage is unavailable.
  }
}

// Codex-style user-message rail floating in the left gutter, vertically centred on the transcript:
// a compact 10px-pitch index of prompts, a hover/scrub wave that lengthens nearby marks, a preview
// card to the right of the pointed mark, click/drag to jump, and per-conversation bookmarks.
export function ConversationRail({ conversationId, list, turns, onJump, hidden = false }: {
  conversationId: string
  list: RefObject<HTMLDivElement | null>
  turns: readonly ChatRailTurn[]
  onJump: (key: string, behavior?: ScrollBehavior) => void
  hidden?: boolean
}) {
  const [frame, setFrame] = useState<Frame>(EMPTY_FRAME)
  const [activeSet, setActiveSet] = useState<ReadonlySet<number>>(() => new Set([Math.max(0, turns.length - 1)]))
  const [hovered, setHovered] = useState<number | null>(null)
  const [railScrollTop, setRailScrollTop] = useState(0)
  const [cardHeight, setCardHeight] = useState(DEFAULT_CARD_HEIGHT)
  const [bookmarks, setBookmarks] = useState<Set<string>>(() => loadBookmarks(conversationId))
  const [tabStop, setTabStop] = useState<number | null>(null)
  const root = useRef<HTMLElement>(null)
  const railList = useRef<HTMLDivElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const ticks = useRef<Array<HTMLButtonElement | null>>([])
  const scrub = useRef<Scrub | null>(null)
  const suppressClick = useRef(false)

  useEffect(() => {
    setBookmarks(loadBookmarks(conversationId))
    setRailScrollTop(0)
    setTabStop(null)
  }, [conversationId])

  const readActive = useCallback(() => {
    const element = list.current
    if (!element || turns.length < 1) return
    const entries = [...element.querySelectorAll<HTMLElement>('[data-user]')]
    let next: Set<number>
    if (entries.length === turns.length && entries.length > 0) {
      const listRect = element.getBoundingClientRect()
      const viewTop = listRect.top + 16
      const viewBottom = listRect.bottom
      const contentBottom = listRect.top + element.scrollHeight - element.scrollTop
      next = new Set<number>()
      entries.forEach((entry, index) => {
        const top = entry.getBoundingClientRect().top
        const bottom = index + 1 < entries.length ? entries[index + 1]!.getBoundingClientRect().top : contentBottom
        if (top < viewBottom && bottom > viewTop) next.add(index)
      })
      if (next.size === 0) {
        let fallback = 0
        entries.forEach((entry, index) => { if (entry.getBoundingClientRect().top <= viewTop) fallback = index })
        next.add(fallback)
      }
    } else {
      const max = element.scrollHeight - element.clientHeight
      const ratio = max > 0 ? Math.min(1, Math.max(0, element.scrollTop / max)) : 0
      next = new Set([Math.round(ratio * (turns.length - 1))])
    }
    setActiveSet((previous) => previous.size === next.size && [...next].every((index) => previous.has(index)) ? previous : next)
  }, [list, turns.length])

  const measure = useCallback(() => {
    const element = list.current
    const view = element?.closest<HTMLElement>('.chat-view')
    if (!element || !view) return
    const rect = element.getBoundingClientRect()
    const viewRect = view.getBoundingClientRect()
    const padding = Number.parseFloat(getComputedStyle(element).paddingLeft) || 0
    const total = turns.length * PITCH
    const maxHeight = Math.max(0, Math.min(window.innerHeight * 0.7, 640, rect.height - 16))
    const height = Math.min(total, maxHeight)
    const listTop = rect.top - viewRect.top
    const next: Frame = {
      left: RAIL_LEFT,
      listTop,
      listHeight: rect.height,
      top: listTop + Math.max(0, (rect.height - height) / 2),
      height,
      show: !hidden && turns.length >= 1 && padding >= MIN_GUTTER && rect.height >= 160 && height > 0
    }
    setFrame((previous) => (
      previous.top === next.top && previous.left === next.left && previous.listTop === next.listTop && previous.listHeight === next.listHeight
      && previous.height === next.height && previous.show === next.show ? previous : next
    ))
  }, [hidden, list, turns.length])

  useLayoutEffect(() => {
    measure()
    readActive()
  }, [measure, readActive])

  useEffect(() => {
    const element = list.current
    if (!element) return
    let raf = 0
    const onScroll = () => {
      if (raf) return
      raf = requestAnimationFrame(() => {
        raf = 0
        readActive()
      })
    }
    element.addEventListener('scroll', onScroll, { passive: true })
    const observer = new ResizeObserver(() => {
      measure()
      readActive()
    })
    observer.observe(element)
    const view = element.closest<HTMLElement>('.chat-view')
    if (view) observer.observe(view)
    return () => {
      element.removeEventListener('scroll', onScroll)
      observer.disconnect()
      if (raf) cancelAnimationFrame(raf)
    }
  }, [list, measure, readActive])

  useEffect(() => {
    if (hidden || !frame.show) setHovered(null)
  }, [frame.show, hidden])

  // The preview follows the chat font size, so centre and clamp it using its real height.
  useLayoutEffect(() => {
    const card = cardRef.current
    if (hovered === null || !card) return
    const update = () => setCardHeight(card.offsetHeight)
    update()
    const observer = new ResizeObserver(update)
    observer.observe(card)
    return () => observer.disconnect()
  }, [hovered])

  if (hidden || !frame.show) return null

  const indexAt = (clientY: number): number => {
    const rail = railList.current
    if (!rail) return 0
    const rect = rail.getBoundingClientRect()
    const y = clientY - rect.top + rail.scrollTop
    return Math.min(turns.length - 1, Math.max(0, Math.floor(y / PITCH)))
  }
  const toggleBookmark = (key: string) => {
    setBookmarks((previous) => {
      const next = new Set(previous)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      saveBookmarks(conversationId, next)
      return next
    })
  }
  const beginScrub = (event: ReactPointerEvent<HTMLButtonElement>, index: number) => {
    if (event.button !== 0) return
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // A synthetic or already-released pointer has no capture target; scrubbing still works without it.
    }
    scrub.current = { pointerId: event.pointerId, startY: event.clientY, moved: false, lastIndex: index }
    suppressClick.current = false
    setHovered(index)
  }
  const onPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const rail = railList.current
    if (!rail) return
    const activeScrub = scrub.current?.pointerId === event.pointerId ? scrub.current : null
    if (!activeScrub) {
      const rect = rail.getBoundingClientRect()
      if (event.clientX > rect.right + 6 || event.clientX < rect.left - 6) return
    }
    const index = indexAt(event.clientY)
    setHovered(index)
    if (!activeScrub) return
    if (Math.abs(event.clientY - activeScrub.startY) > 3) activeScrub.moved = true
    if (activeScrub.moved && index !== activeScrub.lastIndex) {
      activeScrub.lastIndex = index
      onJump(turns[index]!.key, 'instant')
    }
  }
  const endScrub = (event: ReactPointerEvent<HTMLElement>) => {
    const current = scrub.current
    if (!current || current.pointerId !== event.pointerId) return
    scrub.current = null
    if (current.moved) {
      suppressClick.current = true
      window.setTimeout(() => { suppressClick.current = false }, 0)
    }
  }
  const onPointerLeave = () => {
    if (scrub.current) return
    if (root.current?.contains(document.activeElement)) return
    setHovered(null)
  }

  const focus = hovered
  const hoveredTurn = focus === null ? null : turns[focus] ?? null
  const stop = railTabStop(tabStop, activeSet, turns.length)
  const tickScreenY = (index: number) => frame.top + index * PITCH + PITCH / 2 - railScrollTop
  const cardTop = focus === null ? 0 : Math.min(
    Math.max(4, tickScreenY(focus) - cardHeight / 2),
    Math.max(4, frame.listTop + frame.listHeight - cardHeight)
  ) - frame.top

  return (
    <nav
      ref={root}
      className="chat-rail"
      aria-label={t('ConversationRail.label')}
      style={{ top: frame.top, left: frame.left, height: frame.height }}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      onPointerUp={endScrub}
      onPointerCancel={endScrub}
      onLostPointerCapture={() => { scrub.current = null }}
    >
      <div
        ref={railList}
        className="chat-rail-list"
        onScroll={(event) => setRailScrollTop(event.currentTarget.scrollTop)}
      >
        <div className="chat-rail-track" style={{ height: turns.length * PITCH }}>
          {turns.map((turn, index) => {
          const title = titleOf(turn)
          const focused = focus === index
          const current = activeSet.has(index)
          const progress = progressOf(index, focus)
          const factor = MARKER_MIN + (1 - MARKER_MIN) * progress
          const bookmarked = bookmarks.has(turn.key)
          return (
            <button
              key={turn.key}
              ref={(node) => { ticks.current[index] = node }}
              type="button"
              className="chat-rail-tick"
              aria-label={t('ConversationRail.jump', { value1: title })}
              aria-current={current ? 'true' : undefined}
              data-focus={focused ? 'true' : undefined}
              data-bookmarked={bookmarked ? 'true' : undefined}
              tabIndex={index === stop ? 0 : -1}
              style={{ top: index * PITCH }}
              onPointerDown={(event) => beginScrub(event, index)}
              onFocus={() => { setTabStop(index); setHovered(index) }}
              onBlur={(event) => {
                if (!(event.relatedTarget instanceof Node) || !root.current?.contains(event.relatedTarget)) setHovered(null)
              }}
              onKeyDown={(event) => {
                const target = railTickTarget(event.key, index, turns.length)
                if (target === null) return
                event.preventDefault()
                setTabStop(target)
                setHovered(target)
                ticks.current[target]?.focus()
              }}
              onClick={() => {
                if (suppressClick.current) {
                  suppressClick.current = false
                  return
                }
                onJump(turn.key, 'smooth')
              }}
            >
              <span className="chat-rail-line" style={{ transform: `scaleX(${factor})` }} />
              {bookmarked && <span className="chat-rail-flag" style={{ transform: `translateX(${MARKER_MAX * factor}px)` }} />}
            </button>
          )
          })}
        </div>
      </div>
      {hovered !== null && hoveredTurn && (
        <div ref={cardRef} className="chat-rail-card" role="tooltip" style={{ top: cardTop }}>
          <div className="chat-rail-card-head">
            <span className="chat-rail-card-title">{titleOf(hoveredTurn)}</span>
            <button
              type="button"
              className="chat-rail-bookmark"
              aria-label={bookmarks.has(hoveredTurn.key) ? t('ConversationRail.unbookmark') : t('ConversationRail.bookmark')}
              aria-pressed={bookmarks.has(hoveredTurn.key)}
              onBlur={(event) => {
                if (!(event.relatedTarget instanceof Node) || !root.current?.contains(event.relatedTarget)) setHovered(null)
              }}
              onClick={(event) => { event.stopPropagation(); toggleBookmark(hoveredTurn.key) }}
            >
              <BookmarkIcon />
            </button>
          </div>
          <div className="chat-rail-card-body">{bodyOf(hoveredTurn)}</div>
        </div>
      )}
    </nav>
  )
}
