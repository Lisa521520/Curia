// Modified for Curia; see MODIFICATIONS.md.
import { getLocale, t } from '../i18n'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { closeSplitPane, selectConversation, useCore } from '../core-store'
import type { SplitPanes } from '../conversation-split'
import { setPreference, usePreferences } from '../preferences'
import { ConversationInspector } from './ConversationInspector'
import { useInspectorPresence } from './InspectorMotionPane'
import { ConversationPaneContext, type ConversationPane } from './conversation-pane'
import { ConversationView, useConversationPanel } from './ConversationView'
import { useInspectorConversationListRoom } from './ConversationListToggle'
import { PanelSeparator } from './PanelSeparator'
import { DEFAULT_SIDE_PANEL_RATIO } from './side-panel-size'
import { maskedCredentialTitle } from '../credential-display'

// Narrower than this a column cannot hold the chat's toolbar: below two of them, only the one in
// front shows, the other a keystroke (or a click in the list) away.
const MIN_PANE_WIDTH = 400
// `.conversation-split` gives the separator this width; two panes only get what is left.
const PANE_SEPARATOR_WIDTH = 12
// With the inspector beside two columns, each column keeps its MIN_PANE_WIDTH (and the inner
// separator stays usable): 812px, which also sets the overlay breakpoint for split conversations.
const INSPECTOR_MIN_CHAT_WIDTH = MIN_PANE_WIDTH * 2 + PANE_SEPARATOR_WIDTH

// The share bounds for the right column, and whether both columns fit at all.
export function splitPaneRatioBounds(width: number): { narrow: boolean; low: number; high: number } {
  const usable = Math.max(0, width - PANE_SEPARATOR_WIDTH)
  return {
    narrow: width > 0 && usable < MIN_PANE_WIDTH * 2,
    low: usable > 0 ? MIN_PANE_WIDTH / usable : 0.25,
    high: usable > 0 ? 1 - MIN_PANE_WIDTH / usable : 0.75
  }
}

// Two conversations side by side. The one in front is the selected conversation: it has the full
// composer, the keys and the inspector, which sits at the far right and names its column.
export function ConversationSplit({ panes, active }: { panes: SplitPanes; active: string }) {
  const ratio = usePreferences((p) => p.splitRatio)
  const [inspectorRatio, setInspectorRatio] = useState(DEFAULT_SIDE_PANEL_RATIO)
  const inspectorOpen = useCore((s) => s.conversationInspectorOpen)
  const front = useCore((s) => s.conversations[active])
  const { hasPanel, wire } = useConversationPanel(front)
  const showInspector = Boolean(front && hasPanel && inspectorOpen)
  const inspectorPresent = useInspectorPresence(showInspector)
  const root = useRef<HTMLDivElement>(null)
  useInspectorConversationListRoom(showInspector, root, INSPECTOR_MIN_CHAT_WIDTH)
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  // Measure before the first paint: starting at 0 made a narrow workspace paint both panes
  // compressed for one frame before the observer hid the inactive one.
  useLayoutEffect(() => {
    const element = box.current
    if (!element) return
    const update = () => setWidth(element.getBoundingClientRect().width)
    update()
    const observer = new ResizeObserver(([entry]) => setWidth(entry?.contentRect.width ?? element.getBoundingClientRect().width))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  const [left, right] = panes
  const columns = useMemo(() => [left, right].map((id, index): ConversationPane & { id: string; onClose: () => void } => ({
    id,
    index: index === 0 ? 0 : 1,
    active: id === active,
    focus: () => selectConversation(id),
    onClose: () => closeSplitPane(id)
  })), [left, right, active, getLocale()])
  const frontIndex = panes.indexOf(active)
  // Each side keeps room for a chat toolbar: the stored ratio is clamped to what both panes can hold.
  const { narrow, low, high } = splitPaneRatioBounds(width)
  const share = Math.min(high, Math.max(low, ratio))
  return (
    <div className="conversation-split" data-split-columns="" data-narrow={narrow || undefined} ref={root}>
      <div className="conversation-split-panes" ref={box}>
        {columns.map((column) => (
          <ConversationPaneContext.Provider key={column.id} value={column}>
            {column.index === 1 && !narrow && (
              <PanelSeparator panelName={t('ConversationSplit.rightPane')} ratio={share} onRatioChange={(value) => setPreference('splitRatio', Math.min(high, Math.max(low, value)))} onReset={() => setPreference('splitRatio', 0.5)} minRatio={low} maxRatio={high} />
            )}
            <div
              className="split-pane"
              hidden={narrow && !column.active}
              style={column.index === 1 && !narrow ? { flex: `0 0 calc((100% - var(--side-panel-separator-size)) * ${share})` } : undefined}
            >
              <ConversationView id={column.id} pane={column} />
            </div>
          </ConversationPaneContext.Provider>
        ))}
      </div>
      {front && inspectorPresent && (
        <ConversationInspector
          key={front.id}
          shown={showInspector}
          conversation={front}
          widthRatio={inspectorRatio}
          onWidthRatioChange={setInspectorRatio}
          wire={wire}
          minChatWidth={INSPECTOR_MIN_CHAT_WIDTH}
          owner={<><span className="pane-chip" data-active="true">{frontIndex + 1}</span><span className="inspector-owner-title">{maskedCredentialTitle(front.title)}</span></>}
        />
      )}
    </div>
  )
}
