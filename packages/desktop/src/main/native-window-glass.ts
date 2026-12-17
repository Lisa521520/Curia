// Modified for Curia; see MODIFICATIONS.md.
// Native acrylic backdrop and window commands for the main window.
//
// Electron's own backgroundMaterial is a focus-dependent system material: Windows drops it to
// a solid fallback while another app is active. Instead the main window stays a transparent,
// frameless surface and a tiny compiled helper applies the classic DWM acrylic accent
// (SetWindowCompositionAttribute / ACCENT_ENABLE_ACRYLICBLURBEHIND) to its HWND, plus native
// rounded corners and a border-less edge. The accent lives for the lifetime of the HWND and
// survives focus changes, minimise/restore and maximise/restore. When the helper is unavailable
// the renderer keeps its CSS-only translucency fallback.
//
// The same helper also performs native maximize/restore/minimize for the custom caption:
// Electron's win.maximize() on a frameless transparent window only resizes it to the work area
// without setting WS_MAXIMIZE, so isMaximized() stays false and the caption button turns dead.
import { execFile, execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

type NativeWindow = {
  getNativeWindowHandle(): Buffer
  isDestroyed?(): boolean
}

type HelperOptions = { resourcesPath?: string; platform?: string; arch?: string; onError?: (error: unknown) => void }

export type NativeWindowCommand = 'maximize' | 'restore' | 'minimize'

export function glassHelperPath(resourcesPath: string): string {
  return join(resourcesPath, 'curia-glass-window.exe')
}

// Electron hands over the HWND as a native-endian pointer-sized Buffer. Pass it to the helper as
// a decimal string so no JS number precision is lost.
export function windowHandleArgument(handle: Buffer, arch: string = process.arch): string | null {
  const wide = handle.length >= 8 && (arch === 'x64' || arch === 'arm64')
  if (wide) {
    const value = handle.readBigUInt64LE(0)
    return value === 0n ? null : value.toString()
  }
  if (handle.length < 4) return null
  const value = handle.readUInt32LE(0)
  return value === 0 ? null : String(value)
}

function runNativeHelper(win: NativeWindow, args: string[], options: HelperOptions): boolean {
  if ((options.platform ?? process.platform) !== 'win32') return false
  try {
    if (win.isDestroyed?.()) return false
    const helper = glassHelperPath(options.resourcesPath ?? process.resourcesPath)
    if (!existsSync(helper)) {
      options.onError?.(new Error(`native window helper not found: ${helper}`))
      return false
    }
    const hwnd = windowHandleArgument(win.getNativeWindowHandle(), options.arch)
    if (!hwnd) return false
    execFileSync(helper, [hwnd, ...args], { windowsHide: true, timeout: 4000, stdio: 'ignore' })
    return true
  } catch (error) {
    options.onError?.(error)
    return false
  }
}

export function applyNativeWindowGlass(win: NativeWindow, options: HelperOptions = {}): boolean {
  return runNativeHelper(win, [], options)
}

// Native maximize/restore through ShowWindow. Electron then sees the real WS_MAXIMIZE state,
// updates isMaximized(), emits maximize/unmaximize and the caption icon flips to "restore".
//
// This one must be asynchronous: ShowWindow on the window's own thread waits for that thread to
// pump messages. Blocking main with execFileSync made the helper time out after 4 s (the thread
// could not answer), and the fallback win.maximize() brought back the same fake-maximized state.
export function controlNativeWindow(win: NativeWindow, command: NativeWindowCommand, options: HelperOptions = {}): Promise<boolean> {
  return new Promise((resolve) => {
    if ((options.platform ?? process.platform) !== 'win32') {
      resolve(false)
      return
    }
    try {
      if (win.isDestroyed?.()) {
        resolve(false)
        return
      }
      const helper = glassHelperPath(options.resourcesPath ?? process.resourcesPath)
      if (!existsSync(helper)) {
        options.onError?.(new Error(`native window helper not found: ${helper}`))
        resolve(false)
        return
      }
      const hwnd = windowHandleArgument(win.getNativeWindowHandle(), options.arch)
      if (!hwnd) {
        resolve(false)
        return
      }
      execFile(helper, [hwnd, command], { windowsHide: true, timeout: 4000 }, (error) => {
        if (error) options.onError?.(error)
        resolve(!error)
      })
    } catch (error) {
      options.onError?.(error)
      resolve(false)
    }
  })
}
