import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { motionScrollBehavior } from './motion'

// Windowing over the chat's turn blocks. Each block has its own height, so the window is found from
// cumulative heights rather than index arithmetic. Heights start at a fixed estimate and are
// corrected by a ResizeObserver, which keeps the scroll extent stable: blocks entering and leaving
// the DOM do not change it, so the chat's follow-at-bottom logic keeps working unchanged.
export type BlockWindow = { start: number; end: number; offsets: number[]; total: number }

export const BLOCK_ESTIMATE = 140
const OVERSCAN_BLOCKS = 6

export function blockOffsets(count: number, heightOf: (index: number) => number): number[] {
  const offsets = new Array<number>(count + 1)
  offsets[0] = 0
  for (let i = 0; i < count; i++) offsets[i + 1] = offsets[i]! + Math.max(1, heightOf(i))
  return offsets
}

// The half-open range of blocks intersecting [top, top + viewport). Without a laid-out viewport
// (first paint) it draws the tail of the list, where a chat opens.
export function blockWindow(offsets: readonly number[], top: number, viewport: number, count: number): { start: number; end: number } {
  if (count <= 0) return { start: 0, end: 0 }
  if (viewport <= 0) return { start: Math.max(0, count - 20), end: count }
  const overscan = OVERSCAN_BLOCKS * BLOCK_ESTIMATE
  const from = top - overscan
  const to = top + viewport + overscan
  let lo = 0, hi = count
  while (lo < hi) { const mid = (lo + hi) >> 1; if (offsets[mid + 1]! > from) hi = mid; else lo = mid + 1 }
  const start = lo
  lo = start; hi = count
  while (lo < hi) { const mid = (lo + hi) >> 1; if (offsets[mid]! >= to) hi = mid; else lo = mid + 1 }
  return { start, end: Math.max(start + 1, Math.min(count, lo)) }
}

// Windows the chat's blocks inside its own scroll container. `enabled` is false for short
// conversations, while a find is searching the DOM, and while a jump is settling; the caller then
// renders every block.
export function useChatBlockWindow({ scrollerRef, count, enabled }: {
  scrollerRef: { current: HTMLElement | null }
  count: number
  enabled: boolean
}): { enabled: boolean; start: number; end: number; total: number; offsets: number[]; measure: (index: number) => (element: HTMLElement | null) => void; scrollToIndex: (index: number, slack?: number) => void; indexAtTop: (element: HTMLElement, slack: number) => number } {
  const measured = useRef(new Map<number, number>())
  const [version, setVersion] = useState(0)
  const [viewport, setViewport] = useState(0)
  const [top, setTop] = useState(0)
  const heightOf = useCallback((index: number) => measured.current.get(index) ?? BLOCK_ESTIMATE, [])
  const offsets = useMemo(() => blockOffsets(count, heightOf), [count, heightOf, version])
  const total = offsets[count] ?? 0
  const { start, end } = enabled ? blockWindow(offsets, top, viewport, count) : { start: 0, end: count }

  const read = useCallback(() => {
    const element = scrollerRef.current
    if (!element) return
    setTop(element.scrollTop)
    setViewport(element.clientHeight)
  }, [scrollerRef])

  useLayoutEffect(() => { read() }, [read, count])
  useEffect(() => {
    const element = scrollerRef.current
    if (!element) return
    const onScroll = () => read()
    element.addEventListener('scroll', onScroll, { passive: true })
    const resize = new ResizeObserver(() => read())
    resize.observe(element)
    read()
    return () => { element.removeEventListener('scroll', onScroll); resize.disconnect() }
  }, [read, scrollerRef])

  const observer = useRef<ResizeObserver | null>(null)
  const elementIndex = useRef(new Map<Element, number>())
  const measure = useCallback((index: number) => (element: HTMLElement | null) => {
    if (!element) return
    if (!observer.current) {
      observer.current = new ResizeObserver((entries) => {
        let changed = false
        for (const entry of entries) {
          const at = elementIndex.current.get(entry.target)
          if (at === undefined) continue
          const height = entry.target.getBoundingClientRect().height
          if (height > 0 && measured.current.get(at) !== height) { measured.current.set(at, height); changed = true }
        }
        if (changed) setVersion((value) => value + 1)
      })
    }
    elementIndex.current.set(element, index)
    observer.current.observe(element)
    return () => { observer.current?.unobserve(element); elementIndex.current.delete(element) }
  }, [])

  // Scrolls the chat's own container to a block, by its measured offset.
  const scrollToIndex = useCallback((index: number, slack = 0) => {
    const element = scrollerRef.current
    const target = offsets[Math.max(0, Math.min(count, index))]
    if (!element || target === undefined) return
  element.scrollTo({ top: Math.max(0, target - slack), behavior: motionScrollBehavior() })
  }, [offsets, count, scrollerRef])

  // The block whose top is nearest above a given scroll position.
  const indexAtTop = useCallback((_element: HTMLElement, slack: number) => {
    const position = top - slack
    let lo = 0, hi = count
    while (lo < hi) { const mid = (lo + hi) >> 1; if (offsets[mid + 1]! > position) hi = mid; else lo = mid + 1 }
    return Math.min(count - 1, lo)
  }, [offsets, count, top])

  return { enabled, start, end, total, offsets, measure, scrollToIndex, indexAtTop }
}
