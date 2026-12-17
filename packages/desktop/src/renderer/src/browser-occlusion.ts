import { useEffect, useSyncExternalStore } from 'react'
import { setBrowserOccluded, snapshotBrowserPage } from './desktop-bridge'

// The browser's tab is a native view over the page, so nothing drawn here can cover it: while a
// dialog, menu or the settings page is up, main takes the view down. Before it does, grab the
// page's last frame and keep painting that behind the overlay, so the page freezes in place
// instead of the whole browser area going blank. Counted, as several overlays may be up.
let covering = 0
let frozenFrame: string | null = null
let freezeRequested = false
let clearTimer: ReturnType<typeof setTimeout> | null = null
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

function publish(frame: string | null): void {
  if (frozenFrame === frame) return
  frozenFrame = frame
  emit()
}

function cover(delta: number): void {
  const was = covering > 0
  covering = Math.max(0, covering + delta)
  const is = covering > 0
  if (was === is) return
  if (!is) {
    freezeRequested = false
    setBrowserOccluded(false)
    // Let the native view paint back over the frozen frame before removing it: no white blink.
    if (clearTimer !== null) clearTimeout(clearTimer)
    clearTimer = setTimeout(() => {
      clearTimer = null
      if (covering === 0) publish(null)
    }, 250)
    return
  }
  if (clearTimer !== null) {
    clearTimeout(clearTimer)
    clearTimer = null
  }
  if (freezeRequested) return
  freezeRequested = true
  void (async () => {
    let frame: string | null = null
    try {
      // Never hold an overlay hostage to a slow page: after a moment fall back to the old blank.
      frame = await Promise.race([
        snapshotBrowserPage(),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 1200))
      ])
    } catch {
      frame = null
    }
    if (covering === 0) return
    if (frame) publish(frame)
    // Let the frozen frame reach the screen before main takes the native view down, so the
    // overlay never exposes a blank area for a frame.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (covering > 0) setBrowserOccluded(true)
    }))
  })()
}

// For anything that draws over the workspace: the view is down while it is mounted and active.
export function useOccludesBrowser(active = true): void {
  useEffect(() => {
    if (!active) return
    cover(1)
    return () => cover(-1)
  }, [active])
}

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
const getSnapshot = (): string | null => frozenFrame
const getServerSnapshot = (): string | null => null

// The page's frozen last frame while an overlay is up (and briefly while the view returns).
export function useFrozenBrowserFrame(): string | null {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
