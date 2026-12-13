// Modified for Curia; see MODIFICATIONS.md.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ChatToolStatus } from '@antumi/protocol'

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

// A completed run may include failed calls. Only the aggregate success gets a confirmation.
export function useToolCompleted(status: ChatToolStatus | undefined): boolean {
  return useJustFinished(status === 'running', 640) && status === 'done'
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
