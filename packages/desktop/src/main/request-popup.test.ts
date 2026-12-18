// Modified for Curia; see MODIFICATIONS.md.
import { EventEmitter } from 'node:events'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { POPUP_RECOVERY_LIMIT, POPUP_RECOVERY_MS, POPUP_STABLE_MS, RequestPopup } from './request-popup'

const screenMock = vi.hoisted(() => {
  const state = { on: [] as string[], off: [] as string[] }
  const display = { id: 1, bounds: { x: 0, y: 0, width: 1440, height: 900 }, workArea: { x: 0, y: 0, width: 1440, height: 860 }, internal: true }
  return {
    state,
    display,
    screen: {
      getAllDisplays: () => [display],
      getPrimaryDisplay: () => display,
      getCursorScreenPoint: () => ({ x: 10, y: 10 }),
      getDisplayNearestPoint: () => display,
      on: (event: string) => { state.on.push(event) },
      off: (event: string) => { state.off.push(event) }
    }
  }
})

vi.mock('electron', () => ({ app: { getName: () => 'Curia' }, screen: screenMock.screen }))

class PopupContents extends EventEmitter {
  destroyed = false
  isDestroyed = () => this.destroyed
  send = vi.fn<(channel: string, payload?: unknown) => void>()
  loaded(): void { this.emit('did-finish-load') }
  crashed(): void { this.emit('render-process-gone', {}, { reason: 'crashed' }) }
  failed(errorCode = -2, isMainFrame = true): void { this.emit('did-fail-load', {}, errorCode, 'ERR_FAILED', 'file:///popup', isMainFrame) }
}

class FakePopupWindow extends EventEmitter {
  destroyed = false
  visible = false
  webContents = new PopupContents()
  isDestroyed = () => this.destroyed
  isVisible = () => this.visible
  setBounds = vi.fn()
  showInactive = vi.fn(() => { this.visible = true })
  hide = vi.fn(() => { this.visible = false })
  destroy = vi.fn(() => {
    this.destroyed = true
    this.webContents.destroyed = true
    this.emit('closed')
  })
  setAlwaysOnTop = vi.fn()
  setVisibleOnAllWorkspaces = vi.fn()
  setIgnoreMouseEvents = vi.fn()
}

const platform = Object.getOwnPropertyDescriptor(process, 'platform')

beforeEach(() => {
  screenMock.state.on.length = 0
  screenMock.state.off.length = 0
})

afterEach(() => {
  if (platform) Object.defineProperty(process, 'platform', platform)
  vi.useRealTimers()
  vi.restoreAllMocks()
})

function popupWithWindows() {
  const created: FakePopupWindow[] = []
  const popup = new RequestPopup(() => {
    const window = new FakePopupWindow()
    created.push(window)
    return window
  })
  return { popup, created }
}

describe('request popup lifecycle', () => {
  it('replaces a destroyed window or dead webContents instead of reusing it', () => {
    const { popup, created } = popupWithWindows()
    popup.want(true)
    const first = created[0]!
    first.webContents.loaded()
    popup.want(true)
    expect(created).toHaveLength(1)
    expect(first.webContents.send).toHaveBeenLastCalledWith('antumi:request-popup-wanted', true)

    first.destroy()
    popup.want(true)
    expect(created).toHaveLength(2)
    const second = created[1]!
    second.webContents.loaded()
    expect(second.webContents.send).toHaveBeenCalledWith('antumi:request-popup-wanted', true)
    second.webContents.destroyed = true
    popup.want(true)
    expect(second.destroyed).toBe(true)
    expect(created).toHaveLength(3)
    popup.destroy()
    expect(screenMock.state.on.length).toBe(screenMock.state.off.length)
  })

  it('replaces a crashed renderer while the card is wanted and bounds recovery attempts', () => {
    vi.useFakeTimers()
    const { popup, created } = popupWithWindows()
    popup.want(true)
    const first = created[0]!
    first.webContents.loaded()
    first.webContents.crashed()
    expect(first.destroyed).toBe(true)
    expect(created).toHaveLength(1)
    vi.advanceTimersByTime(POPUP_RECOVERY_MS)
    expect(created).toHaveLength(2)

    created[1]!.webContents.crashed()
    vi.advanceTimersByTime(POPUP_RECOVERY_MS)
    expect(created).toHaveLength(3)

    created[2]!.webContents.crashed()
    vi.advanceTimersByTime(POPUP_RECOVERY_MS * 2)
    expect(created).toHaveLength(1 + POPUP_RECOVERY_LIMIT)
    expect(vi.getTimerCount()).toBe(0)
    expect(screenMock.state.on.length).toBe(screenMock.state.off.length)
  })

  it('does not reset the crash budget just because a replacement page loaded', () => {
    vi.useFakeTimers()
    const { popup, created } = popupWithWindows()
    popup.want(true)
    const first = created[0]!
    first.webContents.loaded()
    first.webContents.crashed()
    vi.advanceTimersByTime(POPUP_RECOVERY_MS)
    expect(created).toHaveLength(2)

    created[1]!.webContents.loaded()
    created[1]!.webContents.crashed()
    vi.advanceTimersByTime(POPUP_RECOVERY_MS)
    expect(created).toHaveLength(3)

    created[2]!.webContents.loaded()
    created[2]!.webContents.crashed()
    vi.advanceTimersByTime(POPUP_RECOVERY_MS * 2)
    expect(created).toHaveLength(1 + POPUP_RECOVERY_LIMIT)
    popup.destroy()
  })

  it('resets the crash budget after a replacement page stays up', () => {
    vi.useFakeTimers()
    const { popup, created } = popupWithWindows()
    popup.want(true)
    created[0]!.webContents.crashed()
    vi.advanceTimersByTime(POPUP_RECOVERY_MS)
    created[1]!.webContents.crashed()
    vi.advanceTimersByTime(POPUP_RECOVERY_MS)
    expect(created).toHaveLength(3)

    created[2]!.webContents.loaded()
    vi.advanceTimersByTime(POPUP_STABLE_MS)
    created[2]!.webContents.crashed()
    vi.advanceTimersByTime(POPUP_RECOVERY_MS)
    expect(created).toHaveLength(4)
    popup.destroy()
  })

  it('lets a crashed card go when nobody wants it and opens a fresh one on the next request', () => {
    vi.useFakeTimers()
    const { popup, created } = popupWithWindows()
    popup.want(true)
    const first = created[0]!
    first.webContents.loaded()
    popup.want(false)
    expect(first.webContents.send).toHaveBeenLastCalledWith('antumi:request-popup-wanted', false)

    first.webContents.crashed()
    expect(first.destroyed).toBe(true)
    vi.advanceTimersByTime(POPUP_RECOVERY_MS * 2)
    expect(created).toHaveLength(1)

    popup.want(true)
    expect(created).toHaveLength(2)
    created[1]!.webContents.loaded()
    expect(created[1]!.webContents.send).toHaveBeenCalledWith('antumi:request-popup-wanted', true)
    popup.destroy()
  })

  it('recovers from a failed main-frame load but ignores aborted and subframe failures', () => {
    vi.useFakeTimers()
    const { popup, created } = popupWithWindows()
    popup.want(true)
    const first = created[0]!
    first.webContents.failed(-3, true)
    first.webContents.failed(-2, false)
    expect(first.destroyed).toBe(false)
    expect(created).toHaveLength(1)

    first.webContents.failed()
    expect(first.destroyed).toBe(true)
    vi.advanceTimersByTime(POPUP_RECOVERY_MS)
    expect(created).toHaveLength(2)
    created[1]!.webContents.loaded()
    expect(created[1]!.webContents.send).toHaveBeenCalledWith('antumi:request-popup-wanted', true)
    popup.destroy()
  })

  it('cancels pending recovery and display listeners on destroy', () => {
    vi.useFakeTimers()
    const { popup, created } = popupWithWindows()
    popup.want(true)
    created[0]!.webContents.crashed()
    expect(screenMock.state.on.length).toBe(3)
    expect(screenMock.state.off.length).toBe(3)

    popup.destroy()
    vi.advanceTimersByTime(POPUP_RECOVERY_MS * 2)
    expect(created).toHaveLength(1)
    expect(vi.getTimerCount()).toBe(0)
    expect(screenMock.state.on.length).toBe(screenMock.state.off.length)
  })

  it('keeps an always-on island coming back after a crash on macOS', () => {
    Object.defineProperty(process, 'platform', { value: 'darwin', configurable: true })
    vi.useFakeTimers()
    const { popup, created } = popupWithWindows()
    popup.setMode('always')
    expect(created).toHaveLength(1)
    const first = created[0]!
    first.webContents.loaded()
    first.webContents.crashed()
    expect(first.destroyed).toBe(true)
    vi.advanceTimersByTime(POPUP_RECOVERY_MS)
    expect(created).toHaveLength(2)
    expect(created[1]!.setAlwaysOnTop).toHaveBeenCalledWith(true, 'status')
    popup.destroy()
  })
})
