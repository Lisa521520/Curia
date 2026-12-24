import { useCallback, useEffect, useLayoutEffect, useState, type RefObject } from 'react'
import { t } from '../i18n'
import './conversation-rail.css'

export type ChatRailTurn = { key: string; text: string; reply: string; images: number }

const RAIL_PAD = 14
const TICK_HIT = 14
const PITCH = 15
const CARD_EST = 132
const MIN_GUTTER = 62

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

// Longer prompts leave a longer mark in the rail, as in a scroll map; short ones stay fine.
function tickWidth(text: string): number {
  const length = clean(text).length
  return Math.min(15, Math.max(8, Math.round(7 + Math.sqrt(length) * 0.65)))
}

// Codex-style turn rail beside the transcript: one mark per user prompt, the current one dark,
// hover for the prompt and reply preview, click to jump. It lives in the empty left gutter of the
// reading column, so narrow panes (no gutter) simply do not draw it.
export function ConversationRail({ list, turns, onJump, hidden = false }: {
  list: RefObject<HTMLDivElement | null>
  turns: readonly ChatRailTurn[]
  onJump: (key: string) => void
  hidden?: boolean
}) {
  const [frame, setFrame] = useState({ top: 0, left: 0, height: 0, show: false })
  const [active, setActive] = useState(0)
  const [hovered, setHovered] = useState<number | null>(null)

  const readActive = useCallback(() => {
    const element = list.current
    if (!element || turns.length < 1) return
    const entries = [...element.querySelectorAll<HTMLElement>('[data-user]')]
    let next = 0
    if (entries.length === turns.length) {
      if (element.scrollTop + element.clientHeight >= element.scrollHeight - 16) {
        next = turns.length - 1
      } else {
        const threshold = element.getBoundingClientRect().top + Math.min(150, element.clientHeight * 0.32)
        for (const [index, entry] of entries.entries()) {
          if (entry.getBoundingClientRect().top <= threshold) next = index
          else break
        }
      }
    } else {
      const max = element.scrollHeight - element.clientHeight
      next = max > 0 ? Math.round(Math.min(1, Math.max(0, element.scrollTop / max)) * (turns.length - 1)) : 0
    }
    setActive((previous) => previous === next ? previous : next)
  }, [list, turns.length])

  const measure = useCallback(() => {
    const element = list.current
    const view = element?.closest<HTMLElement>('.chat-view')
    if (!element || !view) return
    const rect = element.getBoundingClientRect()
    const viewRect = view.getBoundingClientRect()
    const padding = Number.parseFloat(getComputedStyle(element).paddingLeft) || 0
    const show = !hidden && turns.length >= 2 && padding >= MIN_GUTTER && rect.height >= 160
    const next = { top: rect.top - viewRect.top, left: padding - 48, height: rect.height, show }
    setFrame((previous) => (
      previous.top === next.top && previous.left === next.left && previous.height === next.height && previous.show === next.show ? previous : next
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
    if (hidden) setHovered(null)
  }, [hidden])

  if (hidden || !frame.show || turns.length < 2) return null

  // Fixed pitch like a compact index; only a long list compresses to fit the rail height.
  const pitch = Math.min(PITCH, Math.max(1, frame.height - RAIL_PAD * 2) / turns.length)
  const hit = Math.max(2, Math.min(TICK_HIT, pitch))
  const center = (index: number) => RAIL_PAD + pitch * (index + 0.5)
  const hoveredTurn = hovered === null ? null : turns[hovered] ?? null
  const highlight = hovered === null ? active : hovered
  const cardTop = hovered === null ? 0 : Math.min(Math.max(4, center(hovered) - CARD_EST / 2), Math.max(4, frame.height - CARD_EST))

  return (
    <nav className="chat-rail" aria-label={t('ConversationRail.label')} style={{ top: frame.top, left: frame.left, height: frame.height }}>
      {turns.map((turn, index) => {
        const title = titleOf(turn)
        const narrow = tickWidth(turn.text)
        const emphasized = index === highlight
        return (
          <button
            key={turn.key}
            type="button"
            className="chat-rail-tick"
            aria-label={t('ConversationRail.jump', { value1: title })}
            aria-current={index === active ? 'true' : undefined}
            data-emphasized={emphasized ? 'true' : undefined}
            style={{ top: center(index), height: hit, width: emphasized ? 23 : narrow }}
            onMouseEnter={() => setHovered(index)}
            onMouseLeave={() => setHovered((current) => current === index ? null : current)}
            onFocus={() => setHovered(index)}
            onBlur={() => setHovered((current) => current === index ? null : current)}
            onClick={() => { setActive(index); onJump(turn.key) }}
          >
            <span className="chat-rail-line" />
          </button>
        )
      })}
      {hovered !== null && hoveredTurn && (
        <div className="chat-rail-card" role="tooltip" style={{ top: cardTop }}>
          <div className="chat-rail-card-title">{titleOf(hoveredTurn)}</div>
          <div className="chat-rail-card-body">{bodyOf(hoveredTurn)}</div>
        </div>
      )}
    </nav>
  )
}
