// Modified for Curia; see MODIFICATIONS.md.
import { z } from 'zod'
import { supportsSystemTray } from './close-behavior'

// The argument a Windows login launch carries: the window is warmed out of sight instead of
// popping up.
export const AUTOSTART_ARG = '--autostart'

export const AutostartState = z.object({ supported: z.boolean(), enabled: z.boolean() })
export type AutostartState = z.infer<typeof AutostartState>

export function supportsAutostart(platform: NodeJS.Platform = process.platform): boolean {
  return platform === 'win32' || platform === 'darwin'
}

export function isAutostartLaunch(argv: readonly string[]): boolean {
  return argv.includes(AUTOSTART_ARG)
}

// Windows login items carry AUTOSTART_ARG; macOS starts the app through SMAppService with no
// arguments, so its login launches are known only from wasOpenedAtLogin.
export function isLoginLaunch(platform: NodeJS.Platform, argv: readonly string[], wasOpenedAtLogin: boolean): boolean {
  return isAutostartLaunch(argv) || (platform === 'darwin' && wasOpenedAtLogin)
}

// A login launch starts out of sight: the tray holds the hidden window on Windows and Linux. macOS
// has no tray, so the hidden window waits there for the Dock or a second launch. A user launch, or
// one already asked to reveal, shows the window.
export function shouldStartHidden(platform: NodeJS.Platform, loginLaunch: boolean, trayActive: boolean, revealWhenReady: boolean): boolean {
  if (!loginLaunch || revealWhenReady) return false
  return platform === 'darwin' || (supportsSystemTray(platform) && trayActive)
}
