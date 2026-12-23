// Below the lifecycle's 10-second retire wait, so it can observe the exit and start the successor.
export const CORE_SHUTDOWN_TIMEOUT_MS = 8_000

export type CoreShutdownOptions = {
  timeoutMs?: number
  log?: (message: string, error?: unknown) => void
  exit?: (code: number) => void
}

// The timer is deliberately referenced: a hung cleanup may have no event-loop handle of its own.
// Core owns no Agent processes, so its last-resort exit leaves the daemon and sessions alone.
export function runCoreShutdown(cleanup: () => Promise<void>, options: CoreShutdownOptions = {}): Promise<void> {
  const timeoutMs = options.timeoutMs ?? CORE_SHUTDOWN_TIMEOUT_MS
  const log = options.log ?? ((message: string, error?: unknown) => { if (error === undefined) console.error(message); else console.error(message, error) })
  const exit = options.exit ?? ((code: number) => process.exit(code))
  return new Promise<void>((resolve) => {
    let finished = false
    const finish = (code: number) => {
      if (finished) return
      finished = true
      clearTimeout(timer)
      exit(code)
      resolve()
    }
    const timer = setTimeout(() => {
      log(`[antumi-core] shutdown did not finish within ${timeoutMs} ms; exiting with unfinished cleanup`)
      finish(1)
    }, timeoutMs)
    void Promise.resolve().then(cleanup).then(
      () => finish(0),
      (error: unknown) => {
        log('[antumi-core] shutdown cleanup failed; exiting', error)
        finish(1)
      }
    )
  })
}
