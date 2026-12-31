// Modified for Curia; see MODIFICATIONS.md.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { motionSettleMs } from './motion'

// How long a "just finished" mark stays, long enough for its animation to play out.
const FINISHED_MS = 1200

// True for a moment after `running` drops from true to false while the component is mounted: a call
// or a step that finished before the user's eyes animates its finish, while one that was already
// finished when the chat opened keeps still.
// `ms` null keeps it until unmount, for a mark that should stay once earned.
export function useJustFinished(running: boolean, ms: number | null = FINISHED_MS): boolean {
  const was = useRef(running)
  const [finished, setFinished] = useState(false)
  useEffect(() => {
    const dropped = was.current && !running
    was.current = running
    if (!dropped) return
    setFinished(true)
    if (ms === null) return
    const timer = setTimeout(() => setFinished(false), ms)
    return () => clearTimeout(timer)
  }, [running, ms])
  return finished
}

// A number that changes while mounted, marked each time it does, so a counter can tick as it
// goes up; `null` until the first change.
export function useTick(value: number | null): number | null {
  const was = useRef(value)
  const [tick, setTick] = useState<number | null>(null)
  useEffect(() => {
    if (was.current === value) return
    was.current = value
    setTick((count) => (count ?? 0) + 1)
  }, [value])
  return tick
}

// Which of a list's keys arrived after the chat was first shown: those enter with a motion, while
// what was already there when it opened, or came in by loading older history, is simply there.
// `seen` is every key shown so far, `null` before the chat's history has arrived.
export function freshKeys(seen: ReadonlySet<string> | null, keys: readonly string[], olderLoaded: boolean): ReadonlySet<string> {
  if (!seen || olderLoaded) return new Set()
  return new Set(keys.filter((key) => !seen.has(key)))
}

// Whether the chat's first screen still belongs behind the skeleton. It waits for its history page,
// and once that page is there, for the stages that place its dividers and delegation cards, so the
// content does not reflow when they arrive later. A chat that already has a page, paints a recent
// snapshot, or shows a first message/prepared chat at once never waits for stages; once the first
// screen has opened, a later stage refresh cannot hide the content behind the skeleton again.
export type ChatFirstScreen = {
  page: boolean
  watchFailed: boolean
  stagesSettled: boolean
  snapshot: boolean
  immediate: boolean
  opened: boolean
}
export function chatFirstScreenPending(screen: ChatFirstScreen): boolean {
  // Without a page, only its own watch can hold the screen; a failure shows the error instead.
  if (!screen.page) return !screen.watchFailed && !screen.immediate
  if (screen.watchFailed || screen.snapshot || screen.immediate || screen.opened) return false
  return !screen.stagesSettled
}


// Keep a fresh mark only while its arrival can still be moving. A streamed update uses the
// same key, and changing the motion preference later cannot replay a settled message.
const ARRIVAL_MS = 900
export function useFreshEntries(scope: string, keys: readonly string[], ready: boolean, olderLoaded = false): ReadonlySet<string> {
  const history = useRef<{ scope: string; seen: Set<string> | null; arrivals: Map<string, number> }>({ scope, seen: null, arrivals: new Map() })
  const [, repaint] = useState(0)
  const current = history.current.scope === scope ? history.current : { scope, seen: null, arrivals: new Map<string, number>() }
  const now = Date.now()
  const fresh = ready ? freshKeys(current.seen, keys, olderLoaded) : new Set<string>()
  const entering = new Set([...current.arrivals].filter(([, until]) => until > now).map(([key]) => key))
  for (const key of fresh) entering.add(key)

  useLayoutEffect(() => {
    history.current = current
    if (!ready) return
    current.seen = new Set([...(current.seen ?? []), ...keys])
    for (const [key, until] of current.arrivals) if (until <= now) current.arrivals.delete(key)
    for (const key of fresh) current.arrivals.set(key, now + ARRIVAL_MS)
    if (!current.arrivals.size) return
    const earliest = Math.min(...current.arrivals.values())
    const timer = setTimeout(() => repaint((value) => value + 1), Math.max(0, earliest - Date.now()))
    return () => clearTimeout(timer)
  })
  return entering
}

// A chat whose history is still being read shows no skeleton until the wait is long enough to
// notice; once shown, it stays for at least one beat so an answer that lands just after the delay
// does not flash it, and the content it gives way to enters with the chat's ordinary motion.
export const CHAT_SKELETON_DELAY_MS = 150
export const CHAT_SKELETON_MIN_SHOWN_MS = 300

export type ChatSkeletonTiming =
  | { phase: 'idle' }
  | { phase: 'waiting'; since: number }
  | { phase: 'shown'; since: number; ready: boolean }
  | { phase: 'entering'; until: number }

export type ChatSkeletonEvent =
  | { kind: 'pending'; at: number }
  | { kind: 'ready'; at: number }
  | { kind: 'timer'; at: number }

export const CHAT_SKELETON_IDLE: ChatSkeletonTiming = { phase: 'idle' }

// Advance the skeleton timing for a history that became pending (`pending`), whose content is now
// ready (`ready`), or whose next deadline passed (`timer`). `timer` fires at or after the deadline
// `chatSkeletonDeadline` gave; `enterMs` is how long the content entrance runs, during which the
// component keeps the reveal mark.
export function chatSkeletonStep(timing: ChatSkeletonTiming, event: ChatSkeletonEvent, enterMs = 0): ChatSkeletonTiming {
  if (event.kind === 'pending') {
    if (timing.phase === 'waiting') return timing
    if (timing.phase === 'shown') return timing.ready ? { ...timing, ready: false } : timing
    return { phase: 'waiting', since: event.at }
  }
  if (event.kind === 'ready') {
    if (timing.phase === 'waiting') return CHAT_SKELETON_IDLE
    if (timing.phase !== 'shown') return timing
    return event.at - timing.since >= CHAT_SKELETON_MIN_SHOWN_MS
      ? { phase: 'entering', until: event.at + enterMs }
      : { ...timing, ready: true }
  }
  if (timing.phase === 'waiting') {
    return event.at - timing.since >= CHAT_SKELETON_DELAY_MS ? { phase: 'shown', since: event.at, ready: false } : timing
  }
  if (timing.phase === 'shown') {
    return timing.ready && event.at - timing.since >= CHAT_SKELETON_MIN_SHOWN_MS ? { phase: 'entering', until: event.at + enterMs } : timing
  }
  if (timing.phase === 'entering') return event.at >= timing.until ? CHAT_SKELETON_IDLE : timing
  return timing
}

// When the timing next changes on its own, or null while it waits for pending to settle.
export function chatSkeletonDeadline(timing: ChatSkeletonTiming): number | null {
  if (timing.phase === 'waiting') return timing.since + CHAT_SKELETON_DELAY_MS
  if (timing.phase === 'shown') return timing.ready ? timing.since + CHAT_SKELETON_MIN_SHOWN_MS : null
  if (timing.phase === 'entering') return timing.until
  return null
}

// `loading` is true while the chat's watch has not answered yet. A quick answer never shows the
// skeleton; one that arrives after it showed waits out the minimum before the content enters.
export function useChatSkeleton(loading: boolean): { skeleton: boolean; reveal: boolean } {
  const [timing, setTiming] = useState<ChatSkeletonTiming>(() => (loading ? { phase: 'waiting', since: Date.now() } : CHAT_SKELETON_IDLE))
  const wasLoading = useRef(loading)
  useEffect(() => {
    if (wasLoading.current === loading) return
    wasLoading.current = loading
    const at = Date.now()
    const enterMs = motionSettleMs('enter')
    setTiming((current) => chatSkeletonStep(current, loading ? { kind: 'pending', at } : { kind: 'ready', at }, enterMs))
  }, [loading])
  useEffect(() => {
    const deadline = chatSkeletonDeadline(timing)
    if (deadline === null) return
    const timer = setTimeout(() => {
      const at = Math.max(Date.now(), deadline)
      const enterMs = motionSettleMs('enter')
      setTiming((current) => chatSkeletonStep(current, { kind: 'timer', at }, enterMs))
    }, Math.max(0, deadline - Date.now()))
    return () => clearTimeout(timer)
  }, [timing])
  return { skeleton: timing.phase === 'shown', reveal: timing.phase === 'entering' }
}
