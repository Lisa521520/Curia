import { randomUUID } from 'node:crypto'
import type { CallbackResponse, Session, WebRequestFilter } from 'electron'
import { BROWSER_HOST_DECISION_WAIT_MS, browserHostOf, isLocalHost, type BrowserNavigationOutcome } from '@antumi/protocol'
import type { Tab } from './tabs'

export type HostCheck = { checkId: string; tabId: string; conversationId: string | null; host: string; url: string }

// What a browser tab may use without asking: going fullscreen (Chromium still requires the page's
// own gesture and Esc leaves it) and copying to the clipboard. Camera, microphone, screen capture,
// location, notifications, clipboard reads, devices, files and storage stay refused.
export const SAFE_BROWSER_PERMISSIONS: ReadonlySet<string> = new Set(['fullscreen', 'clipboard-sanitized-write'])

export function browserPermissionAllowed(permission: string): boolean {
  return SAFE_BROWSER_PERMISSIONS.has(permission)
}

// Electron's default session grants every permission request. Every session a browser tab runs in
// installs this policy, including the plugin login sessions.
export type BrowserPermissionSession = Pick<Session, 'setPermissionRequestHandler' | 'setPermissionCheckHandler'>

export function applyBrowserPermissionPolicy(target: BrowserPermissionSession): void {
  target.setPermissionRequestHandler((_contents, permission, callback) => {
    callback(browserPermissionAllowed(permission))
  })
  target.setPermissionCheckHandler((_contents, permission) => browserPermissionAllowed(permission))
}

type GatedRequest = { url: string; resourceType: string; webContentsId?: number }
export type GatedSession = {
  webRequest: { onBeforeRequest(filter: WebRequestFilter, listener: (details: GatedRequest, callback: (response: CallbackResponse) => void) => void): void }
}

// Whether a request is a page-level navigation the gate has a say in: a top frame going to a
// web host outside local development. Everything a page loads for itself passes.
export function gatedHost(request: Pick<GatedRequest, 'url' | 'resourceType'>): string | null {
  if (request.resourceType !== 'mainFrame') return null
  let url: URL
  try {
    url = new URL(request.url)
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  return isLocalHost(url.hostname) ? null : url.hostname
}

// A conversation's tab may only load web pages. Chromium refuses file: navigation from a web page,
// but the agent's own goto does not, and a data: document can wrap any site in an iframe. Keep both
// out of a conversation's tabs; the user's own tab keeps its file:/data: pages (tools open them).
// A blob: page comes from a page the tab already has; web apps use those for generated documents, so
// they stay allowed, and core still refuses agent navigation to a blob: URL.
export function navigationBlocked(request: Pick<GatedRequest, 'url' | 'resourceType'>, userOwned: boolean): boolean {
  if (request.resourceType !== 'mainFrame' || userOwned) return false
  let url: URL
  try {
    url = new URL(request.url)
  } catch {
    return false
  }
  if (url.protocol === 'http:' || url.protocol === 'https:' || url.protocol === 'blob:') return false
  return !(url.protocol === 'about:' && url.pathname === 'blank')
}

// A user may open a local HTML preview in its conversation's browser, which arrives as a non-web
// URL; core's agent tools refuse those. Keep such a tab the user's own so the page and its links
// load, while agent-created tabs stay on http(s).
export function openedTabUserOwned(conversationId: string | null, url: string | undefined): boolean {
  return conversationId === null || (url !== undefined && browserHostOf(url) === null)
}

// Holds every top-level navigation to a site outside local development until core says whether
// the user allows it. One place for all of them: the agent's goto, a link the user clicks in the
// live view, a redirect. Core keeps the policy; the gate only asks.
// It holds them in the network stack rather than through the tab's debugger: a page whose requests
// pass through DevTools interception is one Cloudflare's challenge never clears, however often
// the user ticks its box.
export class HostGate {
  private readonly pending = new Map<string, { resolve: (allow: boolean) => void; timer: NodeJS.Timeout }>()
  // Why the tab's last navigation was stopped, for the navigate call to report.
  private readonly blocked = new Map<string, BrowserNavigationOutcome>()
  private readonly sessions = new WeakSet<GatedSession>()

  constructor(
    private readonly tabOf: (webContentsId: number) => Pick<Tab, 'id' | 'conversationId' | 'userOwned'> | null,
    private readonly ask: (check: HostCheck) => void
  ) {}

  // Once per session: a session takes a single listener, and every tab in it shares this one.
  install(session: GatedSession): void {
    if (this.sessions.has(session)) return
    this.sessions.add(session)
    // <all_urls> also sees file: top-level loads; data: loads never reach the network stack, so
    // core and browser-host refuse those before a page can be made.
    session.webRequest.onBeforeRequest({ urls: ['<all_urls>'], types: ['mainFrame'] }, (request, callback) => {
      if (request.resourceType !== 'mainFrame') {
        callback({})
        return
      }
      const tab = request.webContentsId !== undefined ? this.tabOf(request.webContentsId) : null
      if (!tab) {
        callback({})
        return
      }
      if (navigationBlocked(request, tab.userOwned)) {
        this.blocked.set(tab.id, 'denied')
        callback({ cancel: true })
        return
      }
      const host = gatedHost(request)
      if (!host) {
        callback({})
        return
      }
      void this.check({ checkId: randomUUID(), tabId: tab.id, conversationId: tab.conversationId, host, url: request.url }).then((outcome) => {
        if (outcome === 'done') {
          callback({})
        } else {
          this.blocked.set(tab.id, outcome)
          callback({ cancel: true })
        }
      })
    })
  }

  private check(check: HostCheck): Promise<BrowserNavigationOutcome> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pending.delete(check.checkId)
        resolve('awaiting-host')
      }, BROWSER_HOST_DECISION_WAIT_MS)
      this.pending.set(check.checkId, {
        resolve: (allow) => {
          clearTimeout(timer)
          this.pending.delete(check.checkId)
          resolve(allow ? 'done' : 'denied')
        },
        timer
      })
      this.ask(check)
    })
  }

  resolve(checkId: string, allow: boolean): void {
    this.pending.get(checkId)?.resolve(allow)
  }

  // The outcome of the tab's last blocked navigation, once; done when nothing was blocked.
  takeOutcome(tabId: string): BrowserNavigationOutcome {
    const outcome = this.blocked.get(tabId) ?? 'done'
    this.blocked.delete(tabId)
    return outcome
  }

  cancelAll(): void {
    for (const entry of this.pending.values()) entry.resolve(false)
  }
}
