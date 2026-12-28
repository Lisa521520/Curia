// Leave the conversation as the primary reading surface when the inspector first opens.
export const DEFAULT_SIDE_PANEL_RATIO = 1 / 3
// The terminal and browser open on a third of the window, beside the chat rather than over it.
export const DEFAULT_UTILITY_PANEL_RATIO = 1 / 3
export const MIN_SIDE_PANEL_RATIO = 0.25
export const MAX_SIDE_PANEL_RATIO = 0.75
export const DEFAULT_STACKED_PANEL_RATIO = 0.5
export const MIN_STACKED_PANEL_RATIO = 0.2
export const MAX_STACKED_PANEL_RATIO = 0.8
// The stacked divider follows the pointer past the remembered minimums; a release only squeezes a
// panel out after this many extra pixels, so stopping at the minimum stays easy.
export const STACKED_PANEL_COLLAPSE_PAST = 32
export const STACKED_PANEL_KEY_STEP = 0.02
// Pulling a docked tool's top grip up takes the workspace (its maximize state); pulling it down
// dismisses the tool. A maximized tool restores on a short pull and closes only on a much longer one.
export const DOCK_MAXIMIZE_PULL = 56
export const DOCK_CLOSE_PULL = 72
export const DOCK_RESTORE_PULL = 64
export const DOCK_MAXIMIZED_CLOSE_PULL = 200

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

export type StackedPanelDrag = {
  // The upper panel's share while dragging: it may pass the remembered minimums so the page visibly
  // gives way under the pointer. Releasing outside them animates back to the nearest one.
  ratio: number
  // Set once the pointer is past a panel's minimum by STACKED_PANEL_COLLAPSE_PAST pixels:
  // 'upper' squeezes the upper panel out, 'lower' dismisses the lower one.
  close?: 'upper' | 'lower'
}

export function stackedPanelDragAtPointer(
  clientY: number,
  containerTop: number,
  containerHeight: number,
  separatorHeight: number,
  overshoot = STACKED_PANEL_COLLAPSE_PAST
): StackedPanelDrag {
  const availableHeight = containerHeight - separatorHeight
  if (availableHeight <= 0) {
    return { ratio: DEFAULT_STACKED_PANEL_RATIO }
  }

  const upperHeight = clientY - containerTop - separatorHeight / 2
  const ratio = Math.min(1, Math.max(0, upperHeight / availableHeight))
  // Also treat the edge as the end of the stack, so a short dock still closes when a panel is
  // squeezed all the way to nothing.
  if (upperHeight < MIN_STACKED_PANEL_RATIO * availableHeight - overshoot || upperHeight <= 0) {
    return { ratio, close: 'upper' }
  }
  if (upperHeight > MAX_STACKED_PANEL_RATIO * availableHeight + overshoot || upperHeight >= availableHeight) {
    return { ratio, close: 'lower' }
  }
  return { ratio }
}

export type DockPullIntent = 'maximize' | 'restore' | 'close'

export type DockPull = {
  // Pixels the dock follows the pointer by. Pulling up is kept small and damped so the dock does not
  // peel away from the window top; travel past the distance that arms an action is damped the same way.
  offset: number
  // Set once releasing should do something. A maximized tool restores first and closes only after a
  // much longer pull, so restoring cannot dismiss it by accident.
  intent?: DockPullIntent
}

function followPast(distance: number, limit: number, damping: number): number {
  return distance <= limit ? distance : limit + (distance - limit) * damping
}

export function dockPullAtPointer(deltaY: number, maximized: boolean): DockPull {
  if (maximized) {
    // A full-window tool has nowhere to rise; it only gives way downward.
    if (deltaY <= 0) return { offset: 0 }
    const offset = followPast(deltaY, DOCK_RESTORE_PULL, 0.5)
    if (deltaY >= DOCK_MAXIMIZED_CLOSE_PULL) return { offset, intent: 'close' }
    if (deltaY >= DOCK_RESTORE_PULL) return { offset, intent: 'restore' }
    return { offset }
  }
  if (deltaY < 0) {
    // A docked tool already fills the dock's height, so an upward pull only lifts it a little
    // before releasing takes the whole workspace.
    const offset = -Math.min(16, -deltaY * 0.3)
    return deltaY <= -DOCK_MAXIMIZE_PULL ? { offset, intent: 'maximize' } : { offset }
  }
  const offset = followPast(deltaY, DOCK_CLOSE_PULL, 0.35)
  return deltaY >= DOCK_CLOSE_PULL ? { offset, intent: 'close' } : { offset }
}
