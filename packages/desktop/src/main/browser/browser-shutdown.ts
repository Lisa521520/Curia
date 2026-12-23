export const BROWSER_SHUTDOWN_TIMEOUT_MS = 5_000

export type BrowserShutdownOptions = {
  cleanup: () => Promise<void>
  forceClose: () => void
  withdrawHost: () => Promise<void>
  timeoutMs?: number
  log?: (message: string, error?: unknown) => void
}

// One deadline covers both graceful cleanup and host-file withdrawal. On expiry the transport is
// force-closed and withdrawal is started, but neither is allowed to hold the app open again.
export function runBrowserShutdown(options: BrowserShutdownOptions): Promise<void> {
  const timeoutMs = options.timeoutMs ?? BROWSER_SHUTDOWN_TIMEOUT_MS
  const log = options.log ?? ((message: string, error?: unknown) => { if (error === undefined) console.error(message); else console.error(message, error) })
  return new Promise<void>((resolve) => {
    let finished = false
    let forced = false
    let withdrawing: Promise<void> | null = null
    const finish = () => {
      if (finished) return
      finished = true
      clearTimeout(timer)
      resolve()
    }
    const forceClose = () => {
      if (forced) return
      forced = true
      try { options.forceClose() }
      catch (error) { log('[browser] forced transport cleanup failed', error) }
    }
    const withdrawHost = () => withdrawing ??= Promise.resolve().then(options.withdrawHost).catch((error: unknown) => {
      log('[browser] could not withdraw the host endpoint', error)
    })
    const timer = setTimeout(() => {
      log(`[browser] shutdown did not finish within ${timeoutMs} ms; forcing transport closed`)
      forceClose()
      void withdrawHost()
      finish()
    }, timeoutMs)
    void (async () => {
      try { await options.cleanup() }
      catch (error) {
        log('[browser] graceful shutdown failed; forcing transport closed', error)
        forceClose()
      }
      await withdrawHost()
      finish()
    })()
  })
}
