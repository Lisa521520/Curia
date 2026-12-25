import type { WebPreferences } from 'electron'

// Work keeps running while the user is in another app: its indicators, and the fan-out canvas, must
// keep moving when the window loses focus or is covered. Electron throttles both by default.
export function appWindowWebPreferences(preload: string): WebPreferences {
  return {
    preload,
    sandbox: true,
    contextIsolation: true,
    nodeIntegration: false,
    backgroundThrottling: false
  }
}
