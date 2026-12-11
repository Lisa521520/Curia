import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { PanelSeparator } from './PanelSeparator'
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
    const timer = window.setTimeout(() => setPresent(false), 420)
    return () => window.clearTimeout(timer)
  }, [open, present])
  return open || present
}

// The slot changes the layout while the actual pane slides at its full width behind the edge.
// Keeping the separator beside the slot means its drag still measures their shared parent.
export function InspectorMotionPane({ shown, maximized = false, ratio, onRatioChange, onReset, label, children }: {
  shown: boolean
  maximized?: boolean
  ratio: number
  onRatioChange: (ratio: number) => void
  onReset?: () => void
  label: string
  children: ReactNode
}) {
  return (
    <>
      <PanelSeparator panelName={label} ratio={ratio} onRatioChange={onRatioChange} onReset={onReset} disabled={!shown || maximized} />
      <div
        className="inspector-motion-slot"
        data-shown={shown}
        data-maximized={maximized || undefined}
        inert={!shown || undefined}
        style={{ '--inspector-motion-ratio': ratio } as CSSProperties}
      >
        {children}
      </div>
    </>
  )
}
