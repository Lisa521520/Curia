// Modified for Curia; see MODIFICATIONS.md.
import { z } from 'zod'

// The argument a login launch carries: the window is warmed in the tray instead of popping up.
export const AUTOSTART_ARG = '--autostart'

export const AutostartState = z.object({ supported: z.boolean(), enabled: z.boolean() })
export type AutostartState = z.infer<typeof AutostartState>

export function supportsAutostart(platform: NodeJS.Platform = process.platform): boolean {
  return platform === 'win32' || platform === 'darwin'
}

export function isAutostartLaunch(argv: readonly string[]): boolean {
  return argv.includes(AUTOSTART_ARG)
}
