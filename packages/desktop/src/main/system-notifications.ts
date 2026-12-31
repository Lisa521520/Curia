export type SystemNotice = { title: string; body: string; target: unknown }

export type SystemNotification = {
  on(event: 'click', listener: () => void): unknown
  on(event: 'show', listener: () => void): unknown
  on(event: 'close', listener: () => void): unknown
  on(event: 'failed', listener: (event: unknown, error: string) => void): unknown
  show(): void
}

export type ActivationDetails = { arguments: string; type: string }

export type SystemNotificationOptions = {
  supported: () => boolean
  create: (options: { title: string; body: string; id: string }) => SystemNotification
  reveal: (target: unknown) => void
  platform?: NodeJS.Platform
  // Electron's Notification.handleActivation on Windows. Absent on older runtimes.
  handleActivation?: (listener: (details: ActivationDetails) => void) => void
  log?: (message: string, error?: unknown) => void
  deliveryTimeoutMs?: number
}

export type SystemNotifications = {
  // Registers the Windows process-wide activation handler. A notification that is gone from memory
  // (the app was restarted, or the object was released) still brings the app to the front.
  listen: () => void
  // Resolves true only after the platform reports the notification as shown; false when unsupported,
  // when showing fails, or when no confirmation arrives. The promise never rejects or hangs.
  notify: (notice: SystemNotice) => Promise<boolean>
  // How many notifications are kept referenced so their click handlers survive GC; for tests and
  // diagnostics.
  held: () => number
}

// Notifications shown and never closed or clicked must not hold native objects forever.
const HELD_LIMIT = 100
const DEFAULT_DELIVERY_TIMEOUT_MS = 5_000

export function createSystemNotifications(options: SystemNotificationOptions): SystemNotifications {
  const log = options.log ?? ((message: string, error?: unknown) => {
    if (error === undefined) console.error(message)
    else console.error(message, error)
  })
  const live = new Map<string, { notification: SystemNotification; target: unknown }>()
  const timeoutMs = options.deliveryTimeoutMs ?? DEFAULT_DELIVERY_TIMEOUT_MS
  let sequence = 0
  let listening = false

  const listen = (): void => {
    if (listening) return
    if ((options.platform ?? process.platform) !== 'win32' || !options.handleActivation) return
    listening = true
    options.handleActivation((details) => {
      if (details.type !== 'click') return
      // A notification still held fires its own click event, which routes the target; the
      // activation callback only fills in when that object is gone or was evicted.
      if ([...live.keys()].some((id) => details.arguments.includes(id))) return
      options.reveal(undefined)
    })
  }

  const notify = async (notice: SystemNotice): Promise<boolean> => {
    if (!options.supported()) return false
    const id = `curia-notice-${++sequence}`
    let notification: SystemNotification
    try {
      notification = options.create({ title: notice.title, body: notice.body, id })
    } catch (error) {
      log('[antumi] the system notification could not be created', error)
      return false
    }
    // Electron releases a Notification whose object is collected, taking its click handler (and
    // so the target it would open) with it; keep it referenced until it closes or fails.
    live.set(id, { notification, target: notice.target })
    while (live.size > HELD_LIMIT) {
      const oldest = live.keys().next().value
      if (oldest === undefined) break
      live.delete(oldest)
    }
    return new Promise<boolean>((resolve) => {
      let settled = false
      let timer: ReturnType<typeof setTimeout> | undefined
      const settle = (delivered: boolean) => {
        if (settled) return
        settled = true
        if (timer !== undefined) clearTimeout(timer)
        resolve(delivered)
      }
      const release = () => { live.delete(id) }
      notification.on('show', () => settle(true))
      notification.on('click', () => {
        options.reveal(notice.target)
        settle(true)
      })
      notification.on('failed', (_event, error) => {
        release()
        log('[antumi] the system notification failed', error)
        settle(false)
      })
      notification.on('close', () => {
        release()
        // A close without a failure means it was shown and then dismissed; never report it lost.
        settle(true)
      })
      timer = setTimeout(() => {
        log('[antumi] the system notification was not confirmed shown')
        settle(false)
      }, timeoutMs)
      try {
        notification.show()
      } catch (error) {
        release()
        log('[antumi] the system notification could not be shown', error)
        settle(false)
      }
    })
  }

  return { listen, notify, held: () => live.size }
}
