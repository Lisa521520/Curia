// Modified for Curia; see MODIFICATIONS.md.
import { app } from 'electron'
import { AUTOSTART_ARG, supportsAutostart, type AutostartState } from '../shared/autostart'

// Windows login items carry our argument; macOS login items (SMAppService) start the app with no
// arguments, so only Windows has a path and args to compare.
function loginItem(platform: NodeJS.Platform): { path?: string; args?: string[] } {
  return platform === 'win32' ? { path: process.execPath, args: [AUTOSTART_ARG] } : {}
}

export function autostartState(platform: NodeJS.Platform = process.platform): AutostartState {
  if (!supportsAutostart(platform)) return { supported: false, enabled: false }
  try {
    const settings = app.getLoginItemSettings(loginItem(platform))
    return { supported: true, enabled: Boolean(settings.openAtLogin || settings.executableWillLaunchAtLogin) }
  } catch {
    return { supported: false, enabled: false }
  }
}

// Call after the app is ready: macOS records a login item launch as it finishes launching.
export function wasOpenedAtLogin(platform: NodeJS.Platform = process.platform): boolean {
  if (platform !== 'darwin') return false
  try {
    return app.getLoginItemSettings().wasOpenedAtLogin === true
  } catch {
    return false
  }
}

export function setAutostart(enabled: boolean, platform: NodeJS.Platform = process.platform): AutostartState {
  if (!supportsAutostart(platform)) return { supported: false, enabled: false }
  app.setLoginItemSettings({ ...loginItem(platform), openAtLogin: enabled })
  return autostartState(platform)
}
