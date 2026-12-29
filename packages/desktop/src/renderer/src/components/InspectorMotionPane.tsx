import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { PanelSeparator } from './PanelSeparator'
import { inspectorPanelLimits, type InspectorPanelLimits } from './side-panel-size'
import { motionSettleMs } from '../motion'
import './inspector-motion.css'

// Keep the real inspector mounted during its exit, and reuse it if the user reverses direction.
// Once closed, its subscriptions and local work can stop as they did before.
export function useInspectorPresence(open: boolean): boolean {
  const [present, setPresent] = useState(open)
  useEffect(() => {
    if (open) {
      setPresent(true)
      return
    }
    if (!present) return
    if (document.documentElement.dataset.uiMotion !== 'on') {
      setPresent(false)
      return
    }
    // The slot's own transitionend ends the keep-alive as soon as the width has settled; the timer
    // is the fallback for a transition that never started (a hidden workspace, a canceled tween).
    const done = (event: TransitionEvent) => {
      if (event.propertyName === 'flex-basis' && event.target instanceof Element && event.target.classList.contains('inspector-motion-slot')) setPresent(false)
    }
    document.addEventListener('transitionend', done)
    const observer = new MutationObserver(() => {
      if (document.documentElement.dataset.uiMotion !== 'on') setPresent(false)
    })
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-ui-motion'] })
    const timer = window.setTimeout(() => setPresent(false), motionSettleMs('panel'))
    return () => {
      document.removeEventListener('transitionend', done)
      observer.disconnect()
      window.clearTimeout(timer)
    }
  }, [open, present])
  return open || present
}

// The slot changes the layout while the actual pane slides at its full width behind the edge.
// Keeping the separator beside the slot means its drag still measures their shared parent.
export function InspectorMotionPane({ shown, maximized = false, ratio, onRatioChange, onReset, label, minChatWidth, children }: {
  shown: boolean
  maximized?: boolean
  ratio: number
  onRatioChange: (ratio: number) => void
  onReset?: () => void
  label: string
  // The room the inspector must leave for the content beside it: 500px for a chat, 812px for
  // two split columns. The matching overlay breakpoint is set in inspector-motion.css.
  minChatWidth?: number
  children: ReactNode
}) {
  const slot = useRef<HTMLDivElement>(null)
  const [limits, setLimits] = useState<InspectorPanelLimits | null>(null)
  // Beside a conversation, keep the chat's fixed minimum: the inspector's ratio is clamped by the
  // real column width. Other hosts (the discussion members panel) keep the plain ratio bounds.
  useLayoutEffect(() => {
    const parent = slot.current?.parentElement
    if (!parent || !parent.classList.contains('conversation-split')) return
    const measure = () => {
      const separator = Number.parseFloat(getComputedStyle(parent).getPropertyValue('--side-panel-separator-size')) || 0
      const next = inspectorPanelLimits(parent.clientWidth, separator, minChatWidth)
      setLimits((previous) => previous
        && previous.availableWidth === next.availableWidth
        && previous.overlay === next.overlay ? previous : next)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(parent)
    return () => observer.disconnect()
  }, [minChatWidth])
  const effective = limits
    ? Math.min(limits.maxRatio, Math.max(limits.minRatio, ratio))
    : ratio
  return (
    <>
      <PanelSeparator panelName={label} ratio={effective} onRatioChange={onRatioChange} onReset={onReset} disabled={!shown || maximized} minRatio={limits?.minRatio} maxRatio={limits?.maxRatio} />
      <div
        ref={slot}
        className="inspector-motion-slot"
        data-shown={shown}
        data-maximized={maximized || undefined}
        inert={!shown || undefined}
        style={{ '--inspector-motion-ratio': effective } as CSSProperties}
      >
        {children}
      </div>
    </>
  )
}
