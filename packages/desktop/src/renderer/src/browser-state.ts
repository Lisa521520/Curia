import { createContext, useEffect, useState } from 'react'
import { create } from 'zustand'
import { isBrowserTool, type AgentKind, type BrowserStatus, type BrowserTab, type RpcConnection } from '@antumi/protocol'
import { perform, showBrowserPanel, showBrowserTab, useCore } from './core-store'
import { focusPanelWindow, sendPanelCommand } from './desktop-bridge'
import { urlPath } from './file-links'
import { usePreferences } from './preferences'
import { browserHomepage } from './desktop-bridge'
import { t } from './i18n'

// Browser tabs as core reports them while a view watches: a conversation's under its id, the
// user's own under USER_TABS, every tab there is under ALL_TABS (the browser panel's scope); and
// which one each scope's live view shows.
type BrowserTabs = { tabs: BrowserTab[]; selectedId: string | null }
export const USER_TABS = 'user'
export const ALL_TABS = '*'
export const useBrowserTabs = create<Record<string, BrowserTabs>>()(() => ({}))
export const ChatBrowserTabs = createContext<readonly BrowserTab[] | undefined>(undefined)

// Whether the watch of every tab has answered on the connection that asked it. Until it does, an
// empty ALL_TABS is unknown rather than empty, so the panel waits instead of showing its start
// page; tabs already known keep the panel on them meanwhile.
type BrowserWatch = { rpc: RpcConnection | null; answered: boolean }
export const useBrowserWatch = create<BrowserWatch>()(() => ({ rpc: null, answered: false }))

export function browserTabsLoaded(watch: BrowserWatch, rpc: RpcConnection | null, tabs: readonly BrowserTab[]): boolean {
  if (tabs.length > 0) return true
  if (!rpc) return false
  if (!rpc.features.includes('browser')) return true
  return watch.rpc === rpc && watch.answered
}

// What the browser panel shows: a tab when one is selected, the browser's own status while it is
// not ready (an error included), a loading state while the first watch of every tab has not
// answered, and the start page only for a settled, empty browser.
export type BrowserPanelPhase = 'tab' | 'status' | 'loading' | 'start'

export function browserPanelPhase(state: { selected: boolean; status: BrowserStatus | null; loaded: boolean }): BrowserPanelPhase {
  if (state.selected) return 'tab'
  if (state.status && state.status.state !== 'ready') return 'status'
  return state.loaded ? 'start' : 'loading'
}

// Watches every tab and records when this connection's watch answers. A failed watch has not
// answered, so the panel keeps waiting instead of claiming the browser is empty; the browser's
// own status reports a connection error. The returned stop makes a late answer ignored and
// unwatches.
export function beginWatchAllBrowser(rpc: RpcConnection): () => void {
  useBrowserWatch.setState({ rpc, answered: false })
  let live = true
  void rpc.call('browser.watchAll', {}).then((tabs) => {
    if (!live) return
    receiveAllBrowserTabs(tabs)
    useBrowserWatch.setState((watch) => watch.rpc === rpc ? { ...watch, answered: true } : watch)
  }).catch(() => {})
  return () => {
    live = false
    void rpc.call('browser.unwatchAll', {}).catch(() => {})
  }
}

// One watch per chat, shared by every historical browser card without opening the browser panel.
export function useWatchBrowserTabs(conversationId: string | null): readonly BrowserTab[] | undefined {
  const rpc = useCore((state) => state.rpc)
  const tabs = useBrowserTabs((state) => conversationId ? state[conversationId]?.tabs : undefined)
  const [known, setKnown] = useState<{ rpc: RpcConnection; id: string } | null>(null)
  useEffect(() => {
    if (!rpc || !conversationId || !rpc.features.includes('browser')) return
    let current = true
    let changed = false
    const off = rpc.on('browser.tabsChanged', (change) => {
      if (!receiveWatchedBrowserTabs(conversationId, change)) return
      changed = true
      setKnown({ rpc, id: conversationId })
    })
    void rpc.call('browser.watch', { conversationId }).then((next) => {
      if (!current) return
      if (!changed) {
        // A first answer carries only this conversation's tabs. When the panel watches every tab the
        // strip already has the host's order; keep it rather than rebuilding the strip by owner.
        const watch = useBrowserWatch.getState()
        const hostOrder = watch.rpc === rpc && watch.answered
          ? hostOrderForConversation(useBrowserTabs.getState()[ALL_TABS]?.tabs, conversationId, next)
          : undefined
        receiveBrowserTabs(conversationId, next, hostOrder)
      }
      setKnown({ rpc, id: conversationId })
    }).catch(() => {})
    return () => {
      current = false
      off()
      void rpc.call('browser.unwatch', { conversationId }).catch(() => {})
    }
  }, [rpc, conversationId])
  return known?.rpc === rpc && known?.id === conversationId ? tabs : undefined
}

function scopeOf(conversationId: string | null): string {
  return conversationId ?? USER_TABS
}

// Every tab, grouped by owner, with the scope of all kept in step. `all` is the host's order when a
// watcher of every tab heard a change: the strip's order, which dragging reorders. A tab a page
// opened in front of the user (a link click) or that the user reopened takes the panel when it
// first appears, as a browser's new tab does, and ends a wait for a conversation's tab.
function mergeAll(state: Record<string, BrowserTabs>, all?: readonly BrowserTab[]): Record<string, BrowserTabs> {
  const tabs = all ?? Object.entries(state).filter(([key]) => key !== ALL_TABS).flatMap(([, each]) => each.tabs)
  const previous = state[ALL_TABS]
  // Bringing a tab forward for the user is their own doing: an older wait for a conversation's tab
  // must not take the view from them instead or later.
  const opened = previous ? tabs.find((tab) => tab.userFocus && !previous.tabs.some((each) => each.id === tab.id)) : undefined
  if (opened) forgetAwaitedBrowserTab()
  const awaited = opened ? undefined : wantedAmong(tabs)
  if (awaited) forgetAwaitedBrowserTab()
  const next = selectAfter(previous, tabs)
  return { ...state, [ALL_TABS]: { ...next, selectedId: opened?.id ?? awaited?.id ?? next.selectedId } }
}

// The selection stays where it was while that tab is open; otherwise the one the agent last used,
// else the newest. When the shown tab closes, the one to its right takes over, else the one to its
// left, as in a browser.
export function selectAfter(current: BrowserTabs | undefined, tabs: readonly BrowserTab[]): BrowserTabs {
  const list = [...tabs]
  const selected = current?.selectedId ?? null
  if (selected && list.some((tab) => tab.id === selected)) return { tabs: list, selectedId: selected }
  const before = current?.tabs ?? []
  const index = selected ? before.findIndex((tab) => tab.id === selected) : -1
  if (index >= 0) {
    const open = new Set(list.map((tab) => tab.id))
    const next = before.slice(index + 1).find((tab) => open.has(tab.id)) ?? before.slice(0, index).reverse().find((tab) => open.has(tab.id))
    if (next) return { tabs: list, selectedId: next.id }
  }
  return { tabs: list, selectedId: list.find((tab) => tab.active)?.id ?? list.at(-1)?.id ?? null }
}

export function receiveBrowserTabs(conversationId: string | null, tabs: readonly BrowserTab[], all?: readonly BrowserTab[]): void {
  const scope = scopeOf(conversationId)
  useBrowserTabs.setState((s) => mergeAll({ ...s, [scope]: selectAfter(s[scope], tabs) }, all))
}

// A conversation's watcher hears the same browser.tabsChanged as the global listener. It takes its
// scope's tabs and, when the change carries every tab, the host's order for the strip: merging the
// scopes without it would put a dragged or interleaved strip back together by owner.
export function receiveWatchedBrowserTabs(watched: string, change: {
  conversationId: string | null
  tabs: readonly BrowserTab[]
  all?: readonly BrowserTab[]
}): boolean {
  if (change.conversationId !== watched) return false
  receiveBrowserTabs(change.conversationId, change.tabs, change.all)
  return true
}

// The strip's order for a conversation's first watch answer, which has no host order of every tab:
// keep the tabs already in the strip where they are, take the answer's state for its open tabs, and
// add tabs it opened at the end. Without a known strip, merging the scopes is all there is.
export function hostOrderForConversation(all: readonly BrowserTab[] | undefined, conversationId: string, next: readonly BrowserTab[]): readonly BrowserTab[] | undefined {
  if (!all) return undefined
  const answered = new Map(next.map((tab) => [tab.id, tab]))
  const kept: BrowserTab[] = []
  const seen = new Set<string>()
  for (const tab of all) {
    const updated = answered.get(tab.id)
    if (updated) {
      kept.push(updated)
      seen.add(tab.id)
    } else if (tab.conversationId !== conversationId) {
      kept.push(tab)
      seen.add(tab.id)
    }
  }
  for (const tab of next) if (!seen.has(tab.id)) kept.push(tab)
  return kept
}

// Everything at once, as watchAll answers: each owner's tabs replace what was known of them, in the
// order the host has them.
export function receiveAllBrowserTabs(tabs: readonly BrowserTab[]): void {
  useBrowserTabs.setState((s) => {
    const next: Record<string, BrowserTabs> = {}
    for (const key of Object.keys(s)) if (key !== ALL_TABS) next[key] = selectAfter(s[key], [])
    for (const tab of tabs) {
      const scope = scopeOf(tab.conversationId)
      next[scope] = selectAfter(s[scope], [...(next[scope]?.tabs ?? []), tab])
    }
    return mergeAll({ ...next, ...(s[ALL_TABS] ? { [ALL_TABS]: s[ALL_TABS] } : {}) }, tabs)
  })
}

const NO_TABS: BrowserTabs = { tabs: [], selectedId: null }

// What the panel should show once it knows the tabs: a conversation's own, or one tab by id,
// asked for before the list has arrived (the panel just opened, or the tab is being made).
let wanted: { conversationId: string } | { tabId: string } | null = null

// Choosing, closing or reopening a tab, or a link opening in front for the user, is the user taking
// the wheel: a tab still awaited for a conversation must not take the view from them once it
// appears. Internal focusing sets a new wait instead.
export function forgetAwaitedBrowserTab(): void {
  wanted = null
}

// scope: a conversation's id, or ALL_TABS for the browser panel.
export function selectBrowserTab(scope: string, tabId: string | null): void {
  // Internal focusing clears `wanted` before calling, then sets its own wait.
  forgetAwaitedBrowserTab()
  useBrowserTabs.setState((s) => ({ [scope]: { tabs: s[scope]?.tabs ?? [], selectedId: tabId } }))
}

function wantedAmong(tabs: readonly BrowserTab[]): BrowserTab | undefined {
  if (!wanted) return undefined
  if ('tabId' in wanted) {
    const id = wanted.tabId
    return tabs.find((tab) => tab.id === id)
  }
  const conversationId = wanted.conversationId
  const own = tabs.filter((tab) => tab.conversationId === conversationId)
  return own.find((tab) => tab.active) ?? own.at(-1)
}

function focus(want: NonNullable<typeof wanted>): void {
  wanted = want
  const found = wantedAmong(useBrowserTabs.getState()[ALL_TABS]?.tabs ?? [])
  if (found) {
    wanted = null
    selectBrowserTab(ALL_TABS, found.id)
  }
}

export function focusBrowserConversation(conversationId: string): void {
  focus({ conversationId })
}

export function focusBrowserTab(tabId: string): void {
  focus({ tabId })
}

// Only tabs the user starts without an address inherit the local browser's homepage.
export async function openUserBrowserTab(url?: string): Promise<void> {
  const target = url ?? await browserHomepage()
  const opened = await perform((rpc) => rpc.call('browser.newTab', target ? { url: target } : {}))
  if (opened) focusBrowserTab(opened.id)
}

// Closing a tab the user chose, from its ×, a middle click, the menu or the keyboard, ends any wait
// for another tab to come forward: after closing one, a conversation's tab must not take the view.
export function closeBrowserTab(tabId: string): Promise<{ ok: true } | null> {
  forgetAwaitedBrowserTab()
  return perform((rpc) => rpc.call('browser.closeTab', { tabId }))
}

// The last reload the user asked for, so the panel can settle its address bar on the page being
// reloaded instead of keeping a submitted address that was still on its way.
export const useBrowserReload = create<{ reload: { tabId: string; count: number } | null }>()(() => ({ reload: null }))

// Reloading the page the user is on is their choice to stay: an earlier wait for another tab must
// not take the view once it arrives, and the address bar returns to the page's own address.
export function reloadBrowserTab(tabId: string): Promise<BrowserTab | null> {
  forgetAwaitedBrowserTab()
  useBrowserReload.setState((state) => ({ reload: { tabId, count: (state.reload?.count ?? 0) + 1 } }))
  return perform((rpc) => rpc.call('browser.userNavigate', { tabId, to: { history: 'reload' } }))
}

// A new tab of the user's own with nothing loaded yet shows the start page; a conversation's blank
// tab stays a blank page for its agent.
export function isStartPageTab(tab: Pick<BrowserTab, 'newTab' | 'conversationId'>): boolean {
  return tab.newTab === true && tab.conversationId === null
}

export type BrowserShortcut = 'new-tab' | 'close-tab' | 'reopen-tab' | 'next-tab' | 'previous-tab' | 'reload'

// Keys a browser user expects, run against the strip the panel is watching (every tab). A detached
// panel window receives them as commands, so its own selection and URL are the ones acted on.
export function runBrowserShortcut(command: BrowserShortcut): void {
  if (command === 'new-tab') {
    void openUserBrowserTab()
    return
  }
  if (command === 'reopen-tab') {
    // Only a tab actually brought back takes the view from an earlier wait: with nothing on the
    // closed stack nothing happened, so a wait for a conversation's tab or one by id keeps its claim.
    void perform((rpc) => rpc.call('browser.reopenTab', {})).then((opened) => {
      if (opened) focusBrowserTab(opened.id)
    })
    return
  }
  const state = useBrowserTabs.getState()[ALL_TABS]
  const selected = state?.selectedId ?? null
  if (command === 'close-tab') {
    // The strip's own close buttons go through this same action, which ends any wait.
    if (selected) void closeBrowserTab(selected)
    return
  }
  if (command === 'reload') {
    // Reloading is an explicit choice to stay on the shown page, so it ends a wait for another tab.
    const tab = state?.tabs.find((each) => each.id === selected)
    if (tab && !isStartPageTab(tab)) void reloadBrowserTab(tab.id)
    return
  }
  if (!state || state.tabs.length < 2) return
  const index = state.tabs.findIndex((tab) => tab.id === selected)
  const step = command === 'next-tab' ? 1 : -1
  const next = state.tabs[(index + step + state.tabs.length) % state.tabs.length]
  if (next) selectBrowserTab(ALL_TABS, next.id)
}

// A file URL for an absolute path.
export function fileUrl(path: string): string {
  return `file://${urlPath(path)}`
}

// Opens a file the agent wrote as a tab of its conversation, with the panel up on it: the page then
// runs as a page of its own, full size, and the agent's browser tools see it too. A tab already
// showing it is reloaded instead, so a page opened again is the file as it stands now. Core lets a
// connection open tabs only while it watches them, which the panel does once it is up; asking here
// as well spares waiting for it, and answers with the tabs there are.
export async function openFileInBrowser(path: string, conversationId: string): Promise<void> {
  showBrowserPanel(null)
  const url = fileUrl(path)
  const tab = await perform(async (rpc) => {
    const open = (await rpc.call('browser.watchAll', {})).find((each) => each.conversationId === conversationId && each.url === url)
    return open
      ? rpc.call('browser.userNavigate', { tabId: open.id, to: { history: 'reload' } })
      : rpc.call('browser.newTab', { conversationId, url })
  })
  if (!tab) return
  if (useCore.getState().panelWindows.includes('browser')) {
    sendPanelCommand('browser', { type: 'focus-tab', tabId: tab.id })
    focusPanelWindow('browser')
  } else {
    focusBrowserTab(tab.id)
  }
}

// A web page the user asked for from outside the browser (a link in a plugin's page), in a tab of
// their own with the panel up on it, as a port is opened. Without a browser in core it goes to the
// system's, as a link in a reply does.
export async function openWebPage(url: string): Promise<void> {
  if (!useCore.getState().rpc?.features.includes('browser')) {
    window.open(url, '_blank', 'noreferrer')
    return
  }
  showBrowserPanel(null)
  const tab = await perform(async (rpc) => {
    await rpc.call('browser.watchAll', {})
    return rpc.call('browser.newTab', { url })
  })
  if (tab) showBrowserTab(tab.id)
}

// Follows every tab while the browser panel is up. `loaded` is false only while the tabs are
// unknown: this connection's watch has not answered and none are known from before.
export function useWatchAllBrowser(): BrowserTabs & { loaded: boolean } {
  const rpc = useCore((s) => s.rpc)
  const state = useBrowserTabs((s) => s[ALL_TABS]) ?? NO_TABS
  const watch = useBrowserWatch()
  useEffect(() => {
    if (!rpc?.features.includes('browser')) return
    return beginWatchAllBrowser(rpc)
  }, [rpc])
  return { ...state, loaded: browserTabsLoaded(watch, rpc, state.tabs) }
}

// The key of the first browser call under way, or null: the panel opens on it, once.
export function firstBrowserCall(items: readonly { kind: string; name?: string; status?: string; stageId: string; id: string }[]): string | null {
  const found = items.find((item) => item.kind === 'tool' && item.name !== undefined && isBrowserTool(item.name) && item.status === 'running')
  return found ? `${found.stageId}/${found.id}` : null
}

// Whether the panel should open on its own for that call, as the user prefers.
export function shouldOpenBrowser(): boolean {
  return usePreferences.getState().openBrowserOnTab
}

// Whose a tab or a visited page is, where everyone's show: a conversation by its title, the
// user's own by nothing.
// The agent of the conversation holding a tab, for its mark; null for a tab of the user's own.
export function useConversationAgents(): (conversationId: string | null) => AgentKind | null {
  const conversations = useCore((s) => s.conversations)
  const tasks = useCore((s) => s.tasks)
  return (conversationId) => {
    if (conversationId === null) return null
    return conversations[conversationId]?.agent ?? Object.values(tasks).find((each) => each.conversationId === conversationId)?.agent ?? null
  }
}

export function useConversationNames(): (conversationId: string | null) => string | null {
  const conversations = useCore((s) => s.conversations)
  const tasks = useCore((s) => s.tasks)
  return (conversationId) => {
    if (conversationId === null) return null
    const conversation = conversations[conversationId]
    if (conversation) return conversation.title
    const task = Object.values(tasks).find((each) => each.conversationId === conversationId)
    return task?.title ?? t('BrowserPanel.conversation')
  }
}
