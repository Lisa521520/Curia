import { useLayoutEffect, useRef, type HTMLAttributes, type KeyboardEvent, type ReactNode } from 'react'
import { rovingTabIndexes, segmentItemRole, segmentKeyTarget, tabKeyTarget } from './segment-navigation'
import './sliding-segments.css'

type SegmentGeometry = { x: number; y: number; w: number; h: number }
const selectedSelector = ':scope > button[aria-checked="true"], :scope > button[aria-pressed="true"], :scope > button[aria-selected="true"]'

function segmentGeometry(container: HTMLElement, button: HTMLElement): SegmentGeometry | null {
  const a = container.getBoundingClientRect(), b = button.getBoundingClientRect()
  if (!b.width || !b.height) return null
  // The pill is an absolute child of the container, so it scrolls with the buttons. Add the
  // container's own scroll offset so a self-scrolling strip (mention tabs, pending requests) keeps
  // the pill on its button; an outer scroller (inspector) leaves this at 0.
  return {
    x: b.left - a.left - container.clientLeft + container.scrollLeft,
    y: b.top - a.top - container.clientTop + container.scrollTop,
    w: b.width,
    h: b.height
  }
}

function same(a: SegmentGeometry | null, b: SegmentGeometry): boolean {
  return a !== null && Math.abs(a.x - b.x) < .1 && Math.abs(a.y - b.y) < .1 &&
    Math.abs(a.w - b.w) < .1 && Math.abs(a.h - b.h) < .1
}

// A real, independently positioned selected surface. Changes in selected option animate; changes
// in the container's actual dimensions (including a window drag) are followed immediately.
export function SlidingSegments({ as = 'div', className = '', selection, initialFrom, children, onKeyDown, ...props }: {
  as?: 'div' | 'span'
  selection: string | boolean
  // A draft switches component when its mode changes. Seed the new control with the old segment.
  initialFrom?: string
  children: ReactNode
} & Omit<HTMLAttributes<HTMLElement>, 'children'>) {
  const container = useRef<HTMLElement | null>(null)
  const last = useRef<SegmentGeometry | null>(null)
  const frame = useRef(0)
  const start = useRef(initialFrom)
  const initialPending = useRef(Boolean(initialFrom))

  const write = (geometry: SegmentGeometry, animate: boolean) => {
    const node = container.current
    if (!node || same(last.current, geometry)) return
    if (!animate || last.current === null) node.dataset.segmentMotion = 'off'
    node.style.setProperty('--segment-x', `${geometry.x}px`)
    node.style.setProperty('--segment-y', `${geometry.y}px`)
    node.style.setProperty('--segment-width', `${geometry.w}px`)
    node.style.setProperty('--segment-height', `${geometry.h}px`)
    last.current = geometry
    node.dataset.segmentReady = 'true'
  }
  const read = (animate: boolean) => {
    const node = container.current
    const button = node?.querySelector<HTMLElement>(selectedSelector)
    if (!node || !button) return
    const geometry = segmentGeometry(node, button)
    if (!geometry || same(last.current, geometry)) return
    write(geometry, animate)
    if (!animate || node.dataset.segmentMotion !== 'on') {
      window.cancelAnimationFrame(frame.current)
      frame.current = window.requestAnimationFrame(() => { node.dataset.segmentMotion = 'on' })
    }
  }

  useLayoutEffect(() => {
    const node = container.current
    if (!node) return
    last.current = null
    initialPending.current = Boolean(start.current)
    const from = start.current
    const previous = from === undefined ? undefined :
      [...node.querySelectorAll<HTMLElement>(':scope > button[data-segment-value]')].find(button => button.dataset.segmentValue === from)
    const seed = previous && segmentGeometry(node, previous)
    if (seed) {
      write(seed, false)
      frame.current = window.requestAnimationFrame(() => {
        frame.current = window.requestAnimationFrame(() => {
          node.dataset.segmentMotion = 'on'
          initialPending.current = false
          read(true)
        })
      })
    } else {
      initialPending.current = false
      read(false)
    }
    const observer = new ResizeObserver(() => { if (!initialPending.current) read(false) })
    observer.observe(node)
    for (const button of node.querySelectorAll(':scope > button')) observer.observe(button)
    return () => { observer.disconnect(); window.cancelAnimationFrame(frame.current) }
  }, [])

  useLayoutEffect(() => { if (!initialPending.current) read(true) }, [selection, children])

  // A tab list is one Tab stop: the selected tab. Callers render the same stop on the server; this
  // keeps tabs that mount later, or lose their selected state, in step.
  useLayoutEffect(() => {
    const node = container.current
    if (!node || props.role !== 'tablist') return
    const tabs = [...node.querySelectorAll<HTMLButtonElement>(':scope > button[role="tab"]')]
    const stops = rovingTabIndexes(tabs.map((tab) => ({
      selected: tab.getAttribute('aria-selected') === 'true',
      disabled: tab.disabled || tab.getAttribute('aria-disabled') === 'true'
    })))
    tabs.forEach((tab, at) => { tab.tabIndex = stops[at] ?? -1 })
  }, [selection, children, props.role])

  // Tabs can appear after mount (pending requests, inspector tabs); observe their own size changes
  // as well, not only the initial set.
  useLayoutEffect(() => {
    const node = container.current
    if (!node) return
    const observer = new ResizeObserver(() => { if (!initialPending.current) read(false) })
    for (const button of node.querySelectorAll(':scope > button')) observer.observe(button)
    return () => observer.disconnect()
  }, [children])

  const key = (event: KeyboardEvent<HTMLElement>) => {
    if (onKeyDown) { onKeyDown(event); return }
    // A tab's own key handler (mention tabs) wins when it already handled the key.
    if (event.defaultPrevented) return
    const itemRole = segmentItemRole(props.role)
    if (!itemRole) return
    const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>(`:scope > button[role="${itemRole}"]:not(:disabled):not([aria-disabled="true"])`)]
    const at = buttons.findIndex(button => button === event.target)
    if (at === -1) return
    const next = itemRole === 'tab' ? tabKeyTarget(event.key, at, buttons.length) : segmentKeyTarget(event.key, at, buttons.length)
    if (next === null) return
    event.preventDefault()
    buttons[next]?.focus()
    buttons[next]?.click()
    // A tab's click can hand focus on (the palette returns to its search field). Arrow keys stay on
    // the tab so the next key keeps browsing the list.
    if (itemRole === 'tab') buttons[next]?.focus()
  }

  const contents = <><span className="sliding-segment-pill" aria-hidden="true" />{children}</>
  const common = { ...props, className: `${className} sliding-segments`, onKeyDown: key, ref: (node: HTMLElement | null) => { container.current = node } }
  return as === 'span' ? <span {...common}>{contents}</span> : <div {...common}>{contents}</div>
}
