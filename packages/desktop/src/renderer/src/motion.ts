// Timers that unmount a closed surface must follow the CSS motion roles in styles.css. Reading the
// tokens keeps a token change from leaving the DOM behind after its transition has ended.
const FALLBACK_MS = { tint: 120, enter: 200, popover: 145, layout: 380, panel: 380 } as const

export type MotionRole = keyof typeof FALLBACK_MS

function tokenMs(value: string): number | null {
  const trimmed = value.trim()
  const parsed = Number.parseFloat(trimmed)
  if (!Number.isFinite(parsed) || parsed < 0) return null
  // Tokens are authored in milliseconds; accept seconds too so an override still works.
  return trimmed.endsWith('s') && !trimmed.endsWith('ms') ? parsed * 1000 : parsed
}

export function motionMs(role: MotionRole): number {
  if (typeof window === 'undefined' || typeof document === 'undefined' || !document.documentElement) return FALLBACK_MS[role]
  if (typeof window.getComputedStyle !== 'function') return FALLBACK_MS[role]
  return tokenMs(window.getComputedStyle(document.documentElement).getPropertyValue(`--motion-${role}`)) ?? FALLBACK_MS[role]
}

// A little slack after the role so transitionend/animationend wins whenever it fires; the timer is
// only the fallback for a transition that was canceled or never started.
export function motionSettleMs(role: MotionRole): number {
  return motionMs(role) + 60
}

// Navigation jumps stay smooth while motion is on, and land immediately when it is off.
export function motionScrollBehavior(): ScrollBehavior {
  return typeof document !== 'undefined' && document.documentElement?.dataset.uiMotion === 'on' ? 'smooth' : 'auto'
}

let instantTimer: ReturnType<typeof setTimeout> | null = null

// Keyboard resizing and double-click resets are direct manipulation, like dragging: suppress the
// size tweens for a moment so each step lands where the user put it.
export function instantMotion(): void {
  if (typeof document === 'undefined' || !document.documentElement) return
  const root = document.documentElement
  root.dataset.motionInstant = ''
  if (instantTimer !== null) clearTimeout(instantTimer)
  instantTimer = setTimeout(() => {
    instantTimer = null
    delete root.dataset.motionInstant
  }, motionMs('panel') + 60)
}
