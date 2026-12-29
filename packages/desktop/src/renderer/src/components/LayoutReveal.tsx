import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { motionSettleMs } from '../motion'

// Exit keeps the actual content alive, but a closed disclosure does not keep subscriptions running.
function useLayoutPresence(open: boolean, immediate: boolean) {
  const [retained, setRetained] = useState(open)
  const seen = useRef(false)
  useLayoutEffect(() => { seen.current = true }, [])
  useLayoutEffect(() => {
    if (open) { setRetained(true); return }
    if (!retained) return
    const root = document.documentElement
    const settle = () => setRetained(false)
    if (immediate || root.dataset.uiMotion !== 'on') { settle(); return }
    // Also covers zero-height content and a transition that was interrupted.
    const timer = window.setTimeout(settle, motionSettleMs('layout'))
    const observer = new MutationObserver(() => { if (root.dataset.uiMotion !== 'on') settle() })
    observer.observe(root, { attributes: true, attributeFilter: ['data-ui-motion'] })
    return () => { window.clearTimeout(timer); observer.disconnect() }
  }, [open, retained, immediate])
  return { present: open || (retained && !immediate), animateEnter: seen.current, settle: () => setRetained(false) }
}

/** Keep a disclosure's existing content through its exit without mounting closed content. */
export function LayoutReveal({ open, immediate = false, children }: {
  open: boolean
  immediate?: boolean
  children: ReactNode
}) {
  const { present, animateEnter, settle } = useLayoutPresence(open, immediate)
  if (!present) return null
  return <div className="layout-reveal" data-open={open} data-animate-enter={animateEnter || undefined} data-immediate={immediate || undefined}
    inert={!open || undefined} aria-hidden={!open || undefined}
    onTransitionEnd={(event) => {
      if (!open && event.target === event.currentTarget && event.propertyName === 'grid-template-rows') settle()
    }}>
    <div className="layout-reveal-content">{children}</div>
  </div>
}

/** A tree's guide follows its real list; preserve the direct ul/li structure while it retracts. */
export function LayoutFoldList({ open, immediate = false, children }: { open: boolean; immediate?: boolean; children: ReactNode }) {
  const { present, animateEnter, settle } = useLayoutPresence(open, immediate)
  if (!present) return null
  return <ul data-layout-fold data-folded={!open} data-animate-enter={animateEnter || undefined} data-immediate={immediate || undefined}
    inert={!open || undefined} aria-hidden={!open || undefined}
    onTransitionEnd={(event) => {
      if (!open && event.target === event.currentTarget && (event.propertyName === 'block-size' || event.propertyName === 'height')) settle()
    }}>
    {children}
  </ul>
}

// Mark only an explicit maximize/restore action, never continuous container or window resize.
export function useLayoutSizeMotion() {
  const [sizing, setSizing] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const begin = useCallback(() => {
    setSizing(true)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setSizing(false), motionSettleMs('layout'))
  }, [])
  useEffect(() => () => window.clearTimeout(timer.current), [])
  return { sizing, begin }
}
