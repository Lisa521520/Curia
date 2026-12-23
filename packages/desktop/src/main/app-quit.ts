export const APP_QUIT_TIMEOUT_MS = 10_000

export type AppQuitOptions = {
  shutdown: () => Promise<void>
  quit: () => void
  exit: (code: number) => void
  timeoutMs?: number
  log?: (message: string, error?: unknown) => void
}

// A second quit after normal browser cleanup is not blocked by before-quit. The outer deadline is
// the final guard for a cleanup implementation that itself fails to settle; it does not touch backends.
export function quitAfterBrowserShutdown(options: AppQuitOptions): Promise<void> {
  const timeoutMs = options.timeoutMs ?? APP_QUIT_TIMEOUT_MS
  const log = options.log ?? ((message: string, error?: unknown) => { if (error === undefined) console.error(message); else console.error(message, error) })
  return new Promise<void>((resolve) => {
    let finished = false
    const finish = (lastResort: boolean) => {
      if (finished) return
      finished = true
      clearTimeout(timer)
      if (lastResort) options.exit(1)
      else options.quit()
      resolve()
    }
    const timer = setTimeout(() => {
      log(`[antumi] browser shutdown did not finish within ${timeoutMs} ms; forcing app exit`)
      finish(true)
    }, timeoutMs)
    void Promise.resolve().then(options.shutdown).then(
      () => finish(false),
      (error: unknown) => {
        log('[antumi] browser shutdown failed; quitting without waiting again', error)
        finish(false)
      }
    )
  })
}
