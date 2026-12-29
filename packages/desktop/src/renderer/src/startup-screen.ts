import { useCore } from './core-store'
import { motionMs } from './motion'

// Static startup skeleton in index.html: show it until the first core connection has loaded the
// lists the app opens on. A core that never answers must not hold the window on the skeleton, so
// the app (and its connection status) is revealed after this grace period.
export const STARTUP_SCREEN_TIMEOUT_MS = 8_000
// A warm restart (core still running) can be ready before the window has even painted the
// skeleton; keep it up briefly so opening the app reads as one intentional buffer, not a flash.
export const MIN_STARTUP_SCREEN_MS = 600

type BootWindow = Window & { __boot?: [string, number][] }

function clearBootFlags(): void {
  const root = document.documentElement
  root.removeAttribute('data-booting')
  root.removeAttribute('data-boot-skip')
}

// The real app sits under the skeleton; keep it out of the tab order and accessibility tree until
// the skeleton leaves, so keyboard and screen-reader users do not land on something they cannot see.
function setAppHidden(hidden: boolean): void {
  const app = document.getElementById('root')
  if (!app) return
  if (hidden) {
    app.setAttribute('inert', '')
    app.setAttribute('aria-hidden', 'true')
  } else {
    app.removeAttribute('inert')
    app.removeAttribute('aria-hidden')
  }
}

// Utility windows (panels, request card, dev settings preview) never wait for main's boot.
export function removeStartupScreen(): void {
  document.getElementById('boot')?.remove()
  setAppHidden(false)
  clearBootFlags()
}

export function startStartupScreen(): void {
  const boot = document.getElementById('boot')
  if (!boot) return
  const root = document.documentElement
  setAppHidden(true)
  const firstPaint = (window as BootWindow).__boot?.find(([name]) => name === 'boot:html')?.[1]
  const shownAt = firstPaint ?? performance.now()
  let done = false
  let stop: (() => void) | null = null
  let timeout: ReturnType<typeof setTimeout> | null = null
  // A cached environment paints the page early, but the skeleton waits for this connection's own
  // scan to settle so agent cards and notices do not change right after the reveal.
  const ready = (state: ReturnType<typeof useCore.getState>): boolean => state.connection === 'connected' &&
    (!state.rpc?.features.includes('environment') || state.environmentSettled)
  const finish = (immediate = false): void => {
    if (done) return
    done = true
    if (timeout !== null) clearTimeout(timeout)
    stop?.()
    const hide = (): void => {
      ;(window as BootWindow).__boot?.push(['boot:hidden', Math.round(performance.now())])
      boot.setAttribute('data-hidden', '')
      boot.setAttribute('aria-hidden', 'true')
      const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const motionOff = root.dataset.bootMotion === 'off' || (root.dataset.bootMotion !== 'on' && reduce)
      // A tick for React to commit the connected state under the fading skeleton.
      setTimeout(() => {
        boot.remove()
        clearBootFlags()
        setAppHidden(false)
      }, motionOff ? 0 : motionMs('enter') + 60)
    }
    // The timeout is the escape hatch for a backend that never answers, so it does not wait out
    // the minimum display; a ready app keeps the skeleton up until the minimum has passed.
    const wait = immediate ? 0 : Math.max(0, MIN_STARTUP_SCREEN_MS - (performance.now() - shownAt))
    if (wait > 0) setTimeout(hide, wait)
    else hide()
  }
  stop = useCore.subscribe((state) => { if (ready(state)) finish() })
  timeout = setTimeout(() => finish(true), STARTUP_SCREEN_TIMEOUT_MS)
  if (ready(useCore.getState())) finish()
}
