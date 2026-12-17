// Modified for Curia; see MODIFICATIONS.md.
import { app } from 'electron'
import { AUTOSTART_ARG, supportsAutostart, type AutostartState } from '../shared/autostart'

// One OS login item; the same path and argument are what both get and set ask about.
function loginItem() {
  return { path: process.execPath, args: [AUTOSTART_ARG] }
}

export function autostartState(platform: NodeJS.Platform = process.platform): AutostartState {
  if (!supportsAutostart(platform)) return { supported: false, enabled: false }
  try {
    const settings = app.getLoginItemSettings(loginItem())
    return { supported: true, enabled: Boolean(settings.openAtLogin || settings.executableWillLaunchAtLogin) }
  } catch {
    return { supported: false, enabled: false }
  }
}

export function setAutostart(enabled: boolean): AutostartState {
  if (!supportsAutostart()) return { supported: false, enabled: false }
  app.setLoginItemSettings({ ...loginItem(), openAtLogin: enabled })
  return autostartState()
}
