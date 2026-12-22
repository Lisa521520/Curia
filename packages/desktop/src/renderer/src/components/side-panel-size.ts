// Leave the conversation as the primary reading surface when the inspector first opens.
export const DEFAULT_SIDE_PANEL_RATIO = 1 / 3
// The terminal and browser open on a third of the window, beside the chat rather than over it.
export const DEFAULT_UTILITY_PANEL_RATIO = 1 / 3
export const MIN_SIDE_PANEL_RATIO = 0.25
export const MAX_SIDE_PANEL_RATIO = 0.75
export const DEFAULT_STACKED_PANEL_RATIO = 0.5
export const MIN_STACKED_PANEL_RATIO = 0.2
export const MAX_STACKED_PANEL_RATIO = 0.8

// The utility dock (browser, terminal, files, git, ports) is measured in fixed pixels instead of
// a share of the window: the chat beside it must keep enough room for its header, messages and
// the whole composer (input card + options row + statistics), and a panel too narrow to read is
// not worth showing. Codex's right-hand tabbed pane uses the same idea: its own fixed minimum (320)
// and a reserve for the conversation. Past either limit a continued drag hides that side instead
// of squeezing it to a sliver.
export const MIN_CHAT_COLUMN_WIDTH = 500
export const MIN_UTILITY_PANEL_WIDTH = 320
export const UTILITY_PANEL_COLLAPSE_PAST = 32
export const UTILITY_PANEL_KEY_STEP = 16
// The conversation inspector beside a chat: never narrower than this, and never so wide that the
// chat loses its fixed minimum. Where both cannot fit, the inspector floats over the chat instead.
export const MIN_INSPECTOR_WIDTH = 220
// A window too narrow for the two fixed minimums above: the chat keeps this smaller floor and
// the dock gives way below its usual 320px rather than leaving the chat a sliver.
const MIN_NARROW_CHAT_WIDTH = 400
const MIN_NARROW_UTILITY_PANEL_WIDTH = 180

// Sizes measured from the workspace: its width, the conversation list beside the chat, the gap
// the separator occupies, and the right-hand window inset the dock sits inside.
export type UtilityDockMetrics = {
  workspaceWidth: number
  sidebarWidth: number
  separatorWidth: number
  inset: number
}

export type UtilityDockLimits = {
  // Room shared by the chat column, the gap and the dock.
  availableWidth: number
  minChatWidth: number
  minPanelWidth: number
  maxPanelWidth: number
  defaultPanelWidth: number
}

export function utilityDockLimits(metrics: UtilityDockMetrics): UtilityDockLimits {
  const availableWidth = Math.max(0, metrics.workspaceWidth - metrics.sidebarWidth - metrics.separatorWidth - metrics.inset)
  // A small window can make the fixed minimums impossible together. There the chat keeps a
  // smaller floor and the dock gives way; at normal sizes neither moves because of a drag.
  const minPanelWidth = availableWidth >= MIN_CHAT_COLUMN_WIDTH + MIN_UTILITY_PANEL_WIDTH
    ? MIN_UTILITY_PANEL_WIDTH
    : Math.min(MIN_UTILITY_PANEL_WIDTH, Math.max(MIN_NARROW_UTILITY_PANEL_WIDTH, availableWidth - MIN_NARROW_CHAT_WIDTH))
  const minChatWidth = Math.min(MIN_CHAT_COLUMN_WIDTH, Math.max(0, availableWidth - minPanelWidth))
  const maxPanelWidth = Math.max(minPanelWidth, availableWidth - minChatWidth)
  const base = Math.max(0, metrics.workspaceWidth - metrics.inset - metrics.separatorWidth)
  const defaultPanelWidth = Math.min(maxPanelWidth, Math.max(minPanelWidth, Math.round(base * DEFAULT_UTILITY_PANEL_RATIO)))
  return { availableWidth, minChatWidth, minPanelWidth, maxPanelWidth, defaultPanelWidth }
}

export function clampUtilityPanelWidth(width: number, limits: UtilityDockLimits): number {
  return Math.min(limits.maxPanelWidth, Math.max(limits.minPanelWidth, width))
}

export type UtilityPanelDrag = {
  width: number
  // Set once the pointer has kept going well past a limit: 'panel' hides the dock, 'chat' gives
  // the dock the whole workspace (its maximize/restore state hides and brings back the chat).
  collapse?: 'panel' | 'chat'
}

// `rawWidth` is the panel width the pointer asks for. Up to the limit it clamps normally; only
// after another UTILITY_PANEL_COLLAPSE_PAST pixels of insistence does that side collapse, so
// stopping at the minimum stays easy and a small overshoot does not hide anything.
export function utilityPanelDragAtPointer(
  rawWidth: number,
  limits: UtilityDockLimits,
  overshoot = UTILITY_PANEL_COLLAPSE_PAST
): UtilityPanelDrag {
  if (rawWidth > limits.maxPanelWidth + overshoot) {
    return { width: limits.maxPanelWidth, collapse: 'chat' }
  }
  if (rawWidth < limits.minPanelWidth - overshoot) {
    return { width: limits.minPanelWidth, collapse: 'panel' }
  }
  return { width: clampUtilityPanelWidth(rawWidth, limits) }
}

export function clampSidePanelRatio(ratio: number, min = MIN_SIDE_PANEL_RATIO, max = MAX_SIDE_PANEL_RATIO): number {
  return Math.min(max, Math.max(min, ratio))
}

export function sidePanelRatioAtPointer(
  clientX: number,
  containerLeft: number,
  containerWidth: number,
  separatorWidth: number,
  minRatio = MIN_SIDE_PANEL_RATIO,
  maxRatio = MAX_SIDE_PANEL_RATIO
): number {
  const availableWidth = containerWidth - separatorWidth
  if (availableWidth <= 0) {
    return DEFAULT_SIDE_PANEL_RATIO
  }

  const panelWidth = containerLeft + containerWidth - clientX - separatorWidth / 2
  return clampSidePanelRatio(panelWidth / availableWidth, minRatio, maxRatio)
}

export type InspectorPanelLimits = {
  // Room shared by the chat column and the inspector, without the gap.
  availableWidth: number
  minRatio: number
  maxRatio: number
  // True when chat minimum + inspector minimum cannot sit side by side in this column.
  overlay: boolean
}

export function inspectorPanelLimits(containerWidth: number, separatorWidth: number, minChatWidth = MIN_CHAT_COLUMN_WIDTH): InspectorPanelLimits {
  const availableWidth = Math.max(0, containerWidth - separatorWidth)
  if (availableWidth <= 0) return { availableWidth: 0, minRatio: MIN_SIDE_PANEL_RATIO, maxRatio: MAX_SIDE_PANEL_RATIO, overlay: true }
  const overlay = availableWidth < minChatWidth + MIN_INSPECTOR_WIDTH
  const minRatio = Math.min(1, MIN_INSPECTOR_WIDTH / availableWidth)
  const maxRatio = overlay
    ? minRatio
    : Math.min(1, (availableWidth - minChatWidth) / availableWidth)
  return { availableWidth, minRatio, maxRatio, overlay }
}

export function clampStackedPanelRatio(ratio: number): number {
  return Math.min(MAX_STACKED_PANEL_RATIO, Math.max(MIN_STACKED_PANEL_RATIO, ratio))
}

export function stackedPanelRatioAtPointer(
  clientY: number,
  containerTop: number,
  containerHeight: number,
  separatorHeight: number
): number {
  const availableHeight = containerHeight - separatorHeight
  if (availableHeight <= 0) {
    return DEFAULT_STACKED_PANEL_RATIO
  }

  const upperPanelHeight = clientY - containerTop - separatorHeight / 2
  return clampStackedPanelRatio(upperPanelHeight / availableHeight)
}
