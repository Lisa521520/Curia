import { quitAfterBrowserShutdown } from './app-quit'

export type BrowserHostLifecycleOptions<Host extends { shutdown(): Promise<void> }> = {
  start: () => Promise<Host>
  onStarted: (host: Host) => void
  log?: (message: string, error?: unknown) => void
  quit: () => void
  exit: (code: number) => void
  timeoutMs?: number
}

// Owns the one browser host start and its shutdown, so a quit that arrives while the backend or
// the host is still starting cannot leave the host file behind or skip closing the host.
export class BrowserHostLifecycle<Host extends { shutdown(): Promise<void> }> {
  private host: Host | null = null
  private starting: Promise<void> | null = null
  private running = false
  private quitting = false
  private shutdownStarted = false
  private readonly log: (message: string, error?: unknown) => void

  constructor(private readonly options: BrowserHostLifecycleOptions<Host>) {
    this.log = options.log ?? ((message: string, error?: unknown) => {
      if (error === undefined) console.error(message)
      else console.error(message, error)
    })
  }

  // Resolves once the startup attempt has finished, whether it succeeded or failed; never rejects.
  start(): Promise<void> {
    if (this.starting) return this.starting
    this.starting = this.run()
    return this.starting
  }

  // Returns true when the quit must wait for the host to be closed. A start still in flight is
  // included: the host it is about to publish has to be shut down before the app can leave.
  beforeQuit(): boolean {
    this.quitting = true
    if (this.shutdownStarted) return false
    if (!this.host && !this.running) return false
    this.shutdownStarted = true
    void quitAfterBrowserShutdown({
      shutdown: () => this.closeWhenReady(),
      quit: () => this.options.quit(),
      exit: (code) => this.options.exit(code),
      ...(this.options.timeoutMs === undefined ? {} : { timeoutMs: this.options.timeoutMs }),
      log: this.log
    })
    return true
  }

  private async run(): Promise<void> {
    this.running = true
    try {
      await this.startAndHandOver()
    } finally {
      this.running = false
    }
  }

  private async startAndHandOver(): Promise<void> {
    let host: Host
    try {
      host = await this.options.start()
    } catch (error) {
      this.log('[antumi] the browser host did not start', error)
      return
    }
    // Quit arrived while the host was starting: nothing will ever use it, so close it here and
    // skip handing it to core. closeWhenReady awaits this same start promise, so its shutdown is
    // awaited before the app is allowed to quit.
    if (this.quitting) {
      await this.close(host)
      return
    }
    this.host = host
    try {
      this.options.onStarted(host)
    } catch (error) {
      this.log('[antumi] the browser host could not be handed over', error)
    }
  }

  private async closeWhenReady(): Promise<void> {
    if (this.starting) await this.starting
    if (!this.host) return
    const host = this.host
    this.host = null
    await this.close(host)
  }

  private async close(host: Host): Promise<void> {
    try {
      await host.shutdown()
    } catch (error) {
      this.log('[antumi] browser shutdown failed; quitting without waiting again', error)
    }
  }
}
