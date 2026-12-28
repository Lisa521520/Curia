import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SIDE_PANEL_RATIO,
  DEFAULT_STACKED_PANEL_RATIO,
  DOCK_CLOSE_PULL,
  DOCK_MAXIMIZE_PULL,
  DOCK_MAXIMIZED_CLOSE_PULL,
  DOCK_RESTORE_PULL,
  MAX_STACKED_PANEL_RATIO,
  MIN_STACKED_PANEL_RATIO,
  clampSidePanelRatio,
  clampStackedPanelRatio,
  clampUtilityPanelWidth,
  dockPullAtPointer,
  inspectorPanelLimits,
  sidePanelRatioAtPointer,
  stackedPanelDragAtPointer,
  utilityDockLimits,
  utilityPanelDragAtPointer
} from './side-panel-size'

describe('side panel sizing', () => {
  it('limits the panel to a quarter through three quarters of the shared width', () => {
    expect(clampSidePanelRatio(0.1)).toBe(0.25)
    expect(clampSidePanelRatio(0.6)).toBe(0.6)
    expect(clampSidePanelRatio(0.9)).toBe(0.75)
  })

  it('excludes the separator from the terminal and panel shared width', () => {
    expect(sidePanelRatioAtPointer(496, 100, 808, 8)).toBeCloseTo(0.51)
  })

  it('clamps pointer positions outside the container', () => {
    expect(sidePanelRatioAtPointer(1_000, 100, 808, 8)).toBe(0.25)
    expect(sidePanelRatioAtPointer(0, 100, 808, 8)).toBe(0.75)
  })

  it('falls back to the default when no shared width is available', () => {
    expect(sidePanelRatioAtPointer(100, 100, 8, 8)).toBe(DEFAULT_SIDE_PANEL_RATIO)
  })
})

describe('stacked panel sizing', () => {
  it('keeps both panels visible', () => {
    expect(clampStackedPanelRatio(0.1)).toBe(0.2)
    expect(clampStackedPanelRatio(0.6)).toBe(0.6)
    expect(clampStackedPanelRatio(0.9)).toBe(0.8)
  })

  it('measures the upper panel without the horizontal separator', () => {
    expect(stackedPanelDragAtPointer(402, 100, 608, 8)).toEqual({ ratio: expect.closeTo(0.4967, 4) })
  })

  // 588px of shared height: the remembered floors are 117.6px (20%) and 470.4px (80%), and a
  // panel is only squeezed out 32px beyond its floor.
  it('lets the pages follow the pointer past the remembered 20% and 80% floors', () => {
    expect(stackedPanelDragAtPointer(196, 100, 600, 12)).toEqual({ ratio: expect.closeTo(90 / 588, 4) })
    expect(stackedPanelDragAtPointer(192, 100, 600, 12)).toEqual({ ratio: expect.closeTo(86 / 588, 4) })
    expect(stackedPanelDragAtPointer(606, 100, 600, 12)).toEqual({ ratio: expect.closeTo(500 / 588, 4) })
  })

  it('squeezes the upper page out only after 32px past its floor', () => {
    expect(stackedPanelDragAtPointer(191, 100, 600, 12).close).toBe('upper')
    expect(stackedPanelDragAtPointer(191, 100, 600, 12).ratio).toBeCloseTo(85 / 588, 4)
    expect(stackedPanelDragAtPointer(191, 100, 600, 12).ratio).toBeLessThan(MIN_STACKED_PANEL_RATIO)
    expect(stackedPanelDragAtPointer(192, 100, 600, 12).close).toBeUndefined()
  })

  it('dismisses the lower page only after 32px past its floor', () => {
    expect(stackedPanelDragAtPointer(609, 100, 600, 12).close).toBe('lower')
    expect(stackedPanelDragAtPointer(609, 100, 600, 12).ratio).toBeCloseTo(503 / 588, 4)
    expect(stackedPanelDragAtPointer(609, 100, 600, 12).ratio).toBeGreaterThan(MAX_STACKED_PANEL_RATIO)
    expect(stackedPanelDragAtPointer(608, 100, 600, 12).close).toBeUndefined()
  })

  it('clamps pointer positions outside the dock and still reaches the closing intent', () => {
    expect(stackedPanelDragAtPointer(50, 100, 600, 12)).toEqual({ ratio: 0, close: 'upper' })
    expect(stackedPanelDragAtPointer(1_000, 100, 600, 12)).toEqual({ ratio: 1, close: 'lower' })
  })

  it('closes a short dock once its panel is squeezed all the way to nothing', () => {
    // 88px of shared height leaves less than 32px between the 20% floor and the top edge.
    expect(stackedPanelDragAtPointer(106, 100, 100, 12)).toEqual({ ratio: 0, close: 'upper' })
    expect(stackedPanelDragAtPointer(115, 100, 100, 12)).toEqual({ ratio: expect.closeTo(9 / 88, 4) })
    expect(stackedPanelDragAtPointer(194, 100, 100, 12)).toEqual({ ratio: 1, close: 'lower' })
  })

  it('falls back to the default when no shared height is available', () => {
    expect(stackedPanelDragAtPointer(100, 100, 8, 8)).toEqual({ ratio: DEFAULT_STACKED_PANEL_RATIO })
  })
})

describe('pulling a single tool by its top grip', () => {
  it('follows a short pull and settles back when released', () => {
    expect(dockPullAtPointer(0, false)).toEqual({ offset: 0 })
    expect(dockPullAtPointer(-20, false)).toEqual({ offset: -6 })
    expect(dockPullAtPointer(30, false)).toEqual({ offset: 30 })
    expect(dockPullAtPointer(DOCK_CLOSE_PULL - 1, false)).toEqual({ offset: DOCK_CLOSE_PULL - 1 })
  })

  it('maximizes only once pulled up past its threshold', () => {
    expect(dockPullAtPointer(-(DOCK_MAXIMIZE_PULL - 1), false)).toEqual({ offset: -16 })
    expect(dockPullAtPointer(-DOCK_MAXIMIZE_PULL, false)).toEqual({ offset: -16, intent: 'maximize' })
    expect(dockPullAtPointer(-200, false)).toEqual({ offset: -16, intent: 'maximize' })
  })

  it('dismisses only once pulled down past its threshold', () => {
    expect(dockPullAtPointer(DOCK_CLOSE_PULL - 1, false).intent).toBeUndefined()
    expect(dockPullAtPointer(DOCK_CLOSE_PULL, false)).toEqual({ offset: 72, intent: 'close' })
    expect(dockPullAtPointer(200, false)).toEqual({ offset: 116.8, intent: 'close' })
  })

  it('restores a maximized tool before a much longer pull closes it', () => {
    expect(dockPullAtPointer(30, true)).toEqual({ offset: 30 })
    expect(dockPullAtPointer(DOCK_RESTORE_PULL - 1, true).intent).toBeUndefined()
    expect(dockPullAtPointer(DOCK_RESTORE_PULL, true)).toEqual({ offset: 64, intent: 'restore' })
    expect(dockPullAtPointer(DOCK_MAXIMIZED_CLOSE_PULL - 1, true)).toEqual({ offset: 131.5, intent: 'restore' })
    expect(dockPullAtPointer(DOCK_MAXIMIZED_CLOSE_PULL, true)).toEqual({ offset: 132, intent: 'close' })
    expect(dockPullAtPointer(300, true)).toEqual({ offset: 182, intent: 'close' })
  })

  it('gives a maximized tool no upward travel', () => {
    expect(dockPullAtPointer(-80, true)).toEqual({ offset: 0 })
  })
})

// Measured on the real window: sidebar 296 (its 240 minimum plus the navigation rail), 12px gap,
// 8px right inset. The dock shares the remaining width with the chat column.
const wide = utilityDockLimits({ workspaceWidth: 1280, sidebarWidth: 296, separatorWidth: 12, inset: 8 })
const maximized = utilityDockLimits({ workspaceWidth: 2060, sidebarWidth: 296, separatorWidth: 12, inset: 8 })

describe('utility dock fixed-width limits', () => {
  it('keeps 500px for the chat and 320px for the dock in a normal window', () => {
    expect(wide).toEqual({ availableWidth: 964, minChatWidth: 500, minPanelWidth: 320, maxPanelWidth: 464, defaultPanelWidth: 420 })
  })

  it('lets the dock grow on a wider window without ever taking the chat below its minimum', () => {
    expect(maximized).toEqual({ availableWidth: 1744, minChatWidth: 500, minPanelWidth: 320, maxPanelWidth: 1244, defaultPanelWidth: 680 })
  })

  it('only lowers the chat minimum when the window itself is too narrow for both', () => {
    const small = utilityDockLimits({ workspaceWidth: 1100, sidebarWidth: 296, separatorWidth: 12, inset: 8 })
    expect(small.availableWidth).toBe(784)
    expect(small.minChatWidth).toBe(464)
    expect(small.minPanelWidth).toBe(320)
    expect(small.maxPanelWidth).toBe(320)
    expect(small.defaultPanelWidth).toBe(320)
  })

  it('gives the dock below 320 before leaving the chat a sliver in a very narrow window', () => {
    const narrow = utilityDockLimits({ workspaceWidth: 720, sidebarWidth: 100, separatorWidth: 12, inset: 8 })
    expect(narrow).toEqual({ availableWidth: 600, minChatWidth: 400, minPanelWidth: 200, maxPanelWidth: 200, defaultPanelWidth: 200 })
    const tiny = utilityDockLimits({ workspaceWidth: 620, sidebarWidth: 100, separatorWidth: 12, inset: 8 })
    expect(tiny.minPanelWidth).toBe(180)
    expect(tiny.minChatWidth).toBe(320)
  })

  it('clamps a stored width after a window or sidebar resize', () => {
    expect(clampUtilityPanelWidth(900, wide)).toBe(464)
    expect(clampUtilityPanelWidth(200, wide)).toBe(320)
    expect(clampUtilityPanelWidth(400, wide)).toBe(400)
  })
})

describe('dragging the utility divider past its limits', () => {
  it('follows the pointer between the fixed limits', () => {
    expect(utilityPanelDragAtPointer(400, wide)).toEqual({ width: 400 })
    expect(utilityPanelDragAtPointer(320, wide)).toEqual({ width: 320 })
    expect(utilityPanelDragAtPointer(464, wide)).toEqual({ width: 464 })
  })

  it('holds the minimum and expands back when the pointer turns around', () => {
    expect(utilityPanelDragAtPointer(480, wide)).toEqual({ width: 464 })
    expect(utilityPanelDragAtPointer(300, wide)).toEqual({ width: 320 })
    expect(utilityPanelDragAtPointer(496, wide)).toEqual({ width: 464 })
  })

  it('hides the dock only after dragging well below 320px', () => {
    expect(utilityPanelDragAtPointer(289, wide)).toEqual({ width: 320 })
    expect(utilityPanelDragAtPointer(287, wide).collapse).toBe('panel')
    expect(utilityPanelDragAtPointer(0, wide).collapse).toBe('panel')
  })

  it('gives the dock the workspace (hides the chat) only after dragging well past the chat minimum', () => {
    expect(utilityPanelDragAtPointer(495, wide)).toEqual({ width: 464 })
    expect(utilityPanelDragAtPointer(497, wide).collapse).toBe('chat')
    expect(utilityPanelDragAtPointer(600, wide).collapse).toBe('chat')
  })
})

describe('the conversation inspector beside the chat', () => {
  it('keeps the chat at its fixed minimum and the inspector at its own minimum', () => {
    const roomy = inspectorPanelLimits(976, 12)
    expect(roomy.overlay).toBe(false)
    expect(roomy.availableWidth).toBe(964)
    expect(roomy.minRatio).toBeCloseTo(220 / 964)
    expect(roomy.maxRatio).toBeCloseTo((964 - 500) / 964)
    expect(Math.round(roomy.maxRatio * 964)).toBe(464)
  })

  it('floats over the chat when a full chat and an inspector cannot share the column', () => {
    expect(inspectorPanelLimits(544, 12).overlay).toBe(true)
    expect(inspectorPanelLimits(731, 12).overlay).toBe(true)
    expect(inspectorPanelLimits(732, 12).overlay).toBe(false)
    const tight = inspectorPanelLimits(732, 12)
    expect(tight.minRatio).toBeCloseTo(220 / 720)
    expect(tight.maxRatio).toBeCloseTo(220 / 720)
  })

  it('clamps a ratio saved at a wider window into the current limits', () => {
    expect(clampSidePanelRatio(0.5, 0.27, 0.48)).toBe(0.48)
    expect(clampSidePanelRatio(0.1, 0.27, 0.48)).toBe(0.27)
    expect(clampSidePanelRatio(0.33, 0.27, 0.48)).toBe(0.33)
  })

  it('keeps room for both split columns beside the inspector', () => {
    const split = inspectorPanelLimits(1080, 12, 812)
    expect(split.overlay).toBe(false)
    expect(split.availableWidth).toBe(1068)
    expect(split.minRatio).toBeCloseTo(220 / 1068)
    expect(split.maxRatio).toBeCloseTo((1068 - 812) / 1068)
    expect(Math.round(split.maxRatio * 1068)).toBe(256)
    expect(inspectorPanelLimits(1044, 12, 812).overlay).toBe(false)
    expect(inspectorPanelLimits(1043, 12, 812).overlay).toBe(true)
  })

  it('stops the inspector drag where the chat would drop below 500px', () => {
    const limits = inspectorPanelLimits(976, 12)
    expect(sidePanelRatioAtPointer(540, 0, 976, 12, limits.minRatio, limits.maxRatio)).toBeCloseTo(430 / 964)
    expect(sidePanelRatioAtPointer(976 - 12 - 700, 0, 976, 12, limits.minRatio, limits.maxRatio)).toBeCloseTo(limits.maxRatio)
    expect(sidePanelRatioAtPointer(970, 0, 976, 12, limits.minRatio, limits.maxRatio)).toBeCloseTo(limits.minRatio)
  })
})
