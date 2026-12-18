// Modified for Curia; see MODIFICATIONS.md.
import { app, screen, type BrowserWindowConstructorOptions } from 'electron'
import { islandDisplay, POPUP_WIDTH, popupArea, popupBounds, type PopupPlacement } from './popup-placement'

// Up only when a request comes while the user is away, or kept up always, as an island at the
// notch (macOS) that the page draws small until pointed at or asked to expand.
export type PopupMode = 'requests' | 'always'
export const POPUP_RECOVERY_MS = 250
export const POPUP_RECOVERY_LIMIT = 2
// A replacement page must stay up this long before its crash budget resets; otherwise a page that
// loads and crashes repeatedly would recover forever.
export const POPUP_STABLE_MS = 10_000

type PopupBounds = { x: number; y: number; width: number; height: number }

interface PopupWindow {
  isDestroyed(): boolean
  isVisible(): boolean
  setBounds(bounds: PopupBounds): void
  showInactive(): void
  hide(): void
  destroy(): void
  setAlwaysOnTop(flag: boolean, level?: 'status'): void
  setVisibleOnAllWorkspaces(visible: boolean, options?: { visibleOnFullScreen?: boolean; skipTransformProcessType?: boolean }): void
  setIgnoreMouseEvents(ignore: boolean, options?: { forward?: boolean }): void
  once(event: 'closed', listener: () => void): void
  webContents: {
    isDestroyed(): boolean
    send(channel: string, payload?: unknown): void
    on(event: 'did-finish-load', listener: () => void): void
    on(event: 'render-process-gone', listener: (event: unknown, details: { reason?: string }) => void): void
    on(event: 'did-fail-load', listener: (event: unknown, errorCode: number, errorDescription: string, validatedURL: string, isMainFrame: boolean) => void): void
  }
}

// The card at the top of the screen with what agents wait on, for answering from another app.
// The main window's renderer asks for it when a request comes in while the user is away; the
// card's own renderer, a client of core like any window, says whether it has anything to show
// and how tall it is. Main only places the window: what is asked and answered is core's.
export class RequestPopup {
  private window: PopupWindow | null = null
  private release: (() => void) | null = null
  private wanted = false
  private mode: PopupMode = 'requests'
  // The display it came up on, kept while it shows so a new height does not move it.
  private placement: PopupPlacement | null = null
  // The page's last height, to put the window back together after the displays change.
  private height = 0
  // The chats with a reply the user has not looked at, from the main window, which alone knows.
  private unseen: string[] = []
  private displaysWatched = false
  private recoveryTimer: ReturnType<typeof setTimeout> | null = null
  private stabilityTimer: ReturnType<typeof setTimeout> | null = null
  private recoveryAttempts = 0

  constructor(private readonly create: () => PopupWindow) {}

  // Asked for (a request came while the user was away) or put away (the user is back). An
  // island kept up always only expands and folds: the page does that on this word.
  want(wanted: boolean): void {
    this.wanted = wanted
    if (!wanted && this.mode === 'requests') {
      this.cancelRecovery()
      this.cancelStability()
      this.recoveryAttempts = 0
      this.hide()
    }
    const window = this.liveWindow()
    if (wanted && !window) {
      this.cancelRecovery()
      this.cancelStability()
      this.recoveryAttempts = 0
      this.place()
      this.open()
      return
    }
    window?.webContents.send('antumi:request-popup-wanted', wanted)
  }

  // Only macOS has the island, over the menu bar: elsewhere always means when asked.
  setMode(mode: PopupMode): void {
    const next = process.platform === 'darwin' ? mode : 'requests'
    if (this.mode === next) return
    this.mode = next
    this.placement = null
    if (next === 'always') {
      if (!this.liveWindow()) {
        this.cancelRecovery()
        this.cancelStability()
        this.recoveryAttempts = 0
        this.place()
        this.open()
      }
    } else if (!this.wanted) {
      this.cancelRecovery()
      this.cancelStability()
      this.recoveryAttempts = 0
      this.hide()
    }
  }

  // The card's say: shown at its height, or put away with nothing left to show.
  layout(visible: boolean, height: number): void {
    const window = this.liveWindow()
    if (!window) return
    // Down while it loads or between chats, it may still come up; once put away, a late word from
    // the card does not bring it back.
    if (!visible || (!this.wanted && this.mode === 'requests')) {
      this.hide()
      return
    }
    this.height = height
    const { area, gap } = this.place()
    window.setBounds(popupBounds(area, height, gap))
    // Never takes the keyboard from the app the user is in: a number key there must not answer.
    if (!window.isVisible()) window.showInactive()
  }

  // From the card: whether the pointer is on it. An island's window lies over the menu bar and
  // whatever is under the card, so its clear parts let clicks through until the card is pointed
  // at. Pointer moves still reach the page, which is how it knows.
  setInteractive(interactive: boolean): void {
    if (this.placement?.island) this.liveWindow()?.setIgnoreMouseEvents(!interactive, { forward: true })
  }

  setAttention(unseen: string[]): void {
    this.unseen = unseen
    this.liveWindow()?.webContents.send('antumi:request-popup-attention', unseen)
  }

  owns(contents: unknown): boolean {
    const window = this.window
    return window !== null && !window.isDestroyed() && !window.webContents.isDestroyed() && window.webContents === contents
  }

  destroy(): void {
    this.cancelRecovery()
    this.cancelStability()
    const window = this.window
    this.release?.()
    this.release = null
    this.window = null
    this.placement = null
    if (window && !window.isDestroyed()) window.destroy()
    this.recoveryAttempts = 0
  }

  private hide(): void {
    this.setInteractive(false)
    this.placement = null
    const window = this.liveWindow()
    if (window?.isVisible()) window.hide()
  }

  // The display the card is on, chosen once per showing and told to the page, which draws the
  // card to fit: an island joined to the notch, or a plain card. When asked for, the display
  // under the pointer, where the user is; kept up always, the built-in one with the notch.
  private place(): PopupPlacement {
    if (!this.placement) {
      const display = this.mode === 'always' ? islandDisplay(screen.getAllDisplays(), screen.getPrimaryDisplay()) : screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
      this.placement = popupArea(display, process.platform)
      this.tellGeometry()
    }
    return this.placement
  }

  private tellGeometry(): void {
    const window = this.liveWindow()
    if (!window || !this.placement) return
    const { island, notch } = this.placement
    window.webContents.send('antumi:request-popup-geometry', { island, notch })
    // Clear until pointed at; a page that never asks (one too old to) keeps the whole window.
    this.setInteractive(false)
  }

  // The displays changed under an island kept up always: back onto the built-in one, where it
  // belongs now. The page hears the new geometry and lays itself out again.
  private readonly displaysChanged = (): void => {
    if (this.mode !== 'always') return
    const window = this.liveWindow()
    if (!window || !window.isVisible()) return
    this.placement = null
    const { area, gap } = this.place()
    window.setBounds(popupBounds(area, this.height, gap))
  }

  // The window there is, provided it can still take a page. A destroyed window or webContents is
  // let go here so the next request opens a fresh card instead of sending into nothing.
  private liveWindow(): PopupWindow | null {
    const window = this.window
    if (!window) return null
    if (!window.isDestroyed() && !window.webContents.isDestroyed()) return window
    this.release?.()
    this.release = null
    this.window = null
    this.placement = null
    if (!window.isDestroyed()) window.destroy()
    return null
  }

  private watchDisplays(): void {
    if (this.displaysWatched) return
    this.displaysWatched = true
    screen.on('display-added', this.displaysChanged)
    screen.on('display-removed', this.displaysChanged)
    screen.on('display-metrics-changed', this.displaysChanged)
  }

  private unwatchDisplays(): void {
    if (!this.displaysWatched) return
    this.displaysWatched = false
    screen.off('display-added', this.displaysChanged)
    screen.off('display-removed', this.displaysChanged)
    screen.off('display-metrics-changed', this.displaysChanged)
  }

  private cancelRecovery(): void {
    if (this.recoveryTimer !== null) clearTimeout(this.recoveryTimer)
    this.recoveryTimer = null
  }

  private cancelStability(): void {
    if (this.stabilityTimer !== null) clearTimeout(this.stabilityTimer)
    this.stabilityTimer = null
  }

  // A crashed page or one that could not load is replaced by a fresh card while the user still
  // wants it; a page that keeps failing stops after a couple of attempts and waits for a new ask.
  private recover(window: PopupWindow): void {
    if (this.window !== window) return
    this.cancelStability()
    this.release?.()
    this.release = null
    this.window = null
    this.placement = null
    if (!window.isDestroyed()) window.destroy()
    if (!this.wanted && this.mode !== 'always') return
    if (this.recoveryAttempts >= POPUP_RECOVERY_LIMIT) return
    this.recoveryAttempts += 1
    this.recoveryTimer = setTimeout(() => {
      this.recoveryTimer = null
      if (this.liveWindow()) return
      if (!this.wanted && this.mode !== 'always') return
      this.place()
      this.open()
    }, POPUP_RECOVERY_MS)
  }

  private open(): void {
    const window = this.create()
    this.window = window
    const release = () => {
      if (this.window !== window) return
      this.cancelStability()
      this.window = null
      this.placement = null
      this.release = null
      this.unwatchDisplays()
    }
    this.release = release
    // Above other apps' windows. On macOS a panel also floats over a full-screen app, on every
    // Space; at the status level it draws over the menu bar too, where the island sits. Wayland
    // lets no app place or raise its own window: there the card is a plain window wherever the
    // compositor puts it. Left to itself, Electron turns the whole app into a UI element to reach
    // full-screen Spaces, and does not always turn it back: the app lost its Dock icon. A panel
    // reaches them as it is, so the app's type is left alone.
    if (process.platform === 'darwin') {
      window.setAlwaysOnTop(true, 'status')
      window.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true })
    } else {
      window.setAlwaysOnTop(true)
    }
    // A fresh page is a fresh showing: placed again, so it hears where it is even after the last
    // one was put away (which forgets the display).
    window.webContents.on('did-finish-load', () => {
      if (this.window !== window) return
      this.cancelRecovery()
      this.cancelStability()
      this.stabilityTimer = setTimeout(() => {
        this.stabilityTimer = null
        if (this.window === window) this.recoveryAttempts = 0
      }, POPUP_STABLE_MS)
      window.webContents.send('antumi:request-popup-wanted', this.wanted)
      window.webContents.send('antumi:request-popup-attention', this.unseen)
      this.placement = null
      this.place()
    })
    window.webContents.on('render-process-gone', () => { this.recover(window) })
    window.webContents.on('did-fail-load', (_event, errorCode, _errorDescription, _validatedURL, isMainFrame) => {
      if (isMainFrame && errorCode !== -3) this.recover(window)
    })
    window.once('closed', release)
    this.watchDisplays()
  }
}

// The window itself; the caller loads the page and keeps it from navigating.
export function popupWindowOptions(preload: string): BrowserWindowConstructorOptions {
  return {
    width: POPUP_WIDTH,
    height: 200,
    show: false,
    frame: false,
    // The card draws its own corners and shadow (styles.css), on a window that is clear around it.
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    title: app.getName(),
    // An NSPanel: floats over full-screen apps without bringing Curia's other windows forward.
    // macOS keeps a window out of the menu bar unless told it may be larger than the screen, and
    // Electron rounds a frameless window's corners by itself, which would clip the island's top
    // corners where it is flush with the screen's edge.
    ...(process.platform === 'darwin' ? { type: 'panel', enableLargerThanScreen: true, roundedCorners: false } : {}),
    webPreferences: {
      preload,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false
    }
  }
}
