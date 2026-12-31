import { t } from './i18n'
import { useEffect } from 'react'
import { create } from 'zustand'
import type { Conversation, ListeningPort, PortList, RpcConnection, Task, Terminal } from '@antumi/protocol'
import { perform, showBrowserTab, useCore } from './core-store'

export const usePorts = create<{ list: PortList; loading: boolean }>()(() => ({ list: { ports: [], problem: null }, loading: true }))

/**
 * A failed scan keeps the ports found by earlier scans on screen; one transient error should not
 * make listening services look as if they had been stopped. The problem is still reported beside
 * them and the next scan or Retry clears it.
 */
export function portScanFailure(previous: PortList, error: unknown): PortList {
  return { ports: previous.ports, problem: error instanceof Error ? error.message : String(error) }
}

const POLL_INTERVAL_MS = 2000

// Polls and on-demand refreshes share one generation. A reply from an older scan (for example a
// poll still running when Stop or Retry starts a new scan) must not put back ports that were just
// stopped or a problem that was just cleared. Only the newest scan writes the list, ends loading
// and arms the next poll; a refresh that overtakes an in-flight poll therefore takes over polling.
let latestScan = 0
let armNextPoll: (() => void) | null = null

// Poll only while the panel is visible, without overlapping OS scans or applying a disconnected reply.
export function usePortPolling(): void {
  const rpc = useCore((s) => s.rpc)
  const open = useCore((s) => s.portsPanelOpen)
  useEffect(() => {
    // Without a connection (or an older core without ports) there is nothing to poll: end the
    // loading state so the panel can say why instead of spinning forever.
    if (!rpc || !rpc.features.includes('ports')) {
      usePorts.setState({ list: { ports: [], problem: null }, loading: false })
      return
    }
    if (!open) return
    return startPortPolling(rpc)
  }, [rpc, open])
}

/** Starts scanning now and every interval until the returned stop is called. */
export function startPortPolling(rpc: RpcConnection): () => void {
  let live = true
  let timer: ReturnType<typeof setTimeout> | undefined
  const arm = () => {
    if (!live || timer !== undefined) return
    timer = setTimeout(() => { timer = undefined; void poll() }, POLL_INTERVAL_MS)
  }
  const poll = async () => {
    const id = ++latestScan
    try {
      const list = await rpc.call('ports.list', {})
      if (!live || id !== latestScan || useCore.getState().rpc !== rpc) return
      usePorts.setState({ list, loading: false })
    } catch (error) {
      if (!live || id !== latestScan || useCore.getState().rpc !== rpc) return
      usePorts.setState((state) => ({ list: portScanFailure(state.list, error), loading: false }))
    }
    // A scan superseded by a newer one leaves the loop to that scan, so two poll chains never run.
    arm()
  }
  armNextPoll = arm
  usePorts.setState({ loading: true })
  void poll()
  return () => {
    live = false
    if (armNextPoll === arm) armNextPoll = null
    clearTimeout(timer)
    timer = undefined
  }
}

export function portKey(port: Pick<ListeningPort, 'sessionId' | 'pid' | 'startedAt' | 'port' | 'address'>): string {
  return JSON.stringify([port.sessionId, port.pid, port.startedAt, port.port, port.address])
}

export function portUrl(port: Pick<ListeningPort, 'address' | 'port'>): string {
  const address = port.address === '::' ? '::1' : ['*', '0.0.0.0'].includes(port.address) ? '127.0.0.1' : port.address
  const host = address.includes(':') ? `[${address}]` : address
  return `http://${host}:${port.port}/`
}

function loopback(host: string): boolean {
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1'
}

// Whether an open browser tab already shows this port's page: the same scheme and port, on any
// spelling of loopback (localhost / 127.0.0.1 / [::1]), whatever path it has navigated to since.
export function samePortTab(url: string, port: Pick<ListeningPort, 'address' | 'port'>): boolean {
  try {
    const tab = new URL(url)
    const target = new URL(portUrl(port))
    return tab.protocol === target.protocol && tab.port === target.port && (tab.hostname === target.hostname || (loopback(tab.hostname) && loopback(target.hostname)))
  } catch {
    return false
  }
}

export function portGroups(ports: readonly ListeningPort[], tasks: Record<string, Task>, conversations: Record<string, Conversation>, terminals: readonly Terminal[]): Array<{ id: string; title: string; conversation: Conversation | undefined; ports: ListeningPort[] }> {
  const groups = new Map<string, { id: string; title: string; conversation: Conversation | undefined; ports: ListeningPort[] }>()
  for (const port of ports) {
    const task = port.taskId ? tasks[port.taskId] : undefined
    const conversation = port.conversationId ? conversations[port.conversationId] : undefined
    const terminal = terminals.find((each) => each.id === port.terminalId)
    const id = port.taskId ?? port.conversationId ?? port.terminalId ?? port.sessionId
    const group = groups.get(id) ?? { id, title: task?.title ?? conversation?.title ?? terminal?.title ?? t('SettingsPage.terminal'), conversation, ports: [] }
    group.ports.push(port)
    groups.set(id, group)
  }
  return [...groups.values()]
}

const openingPorts = new Map<string, Promise<void>>()

// Two quick clicks on Open Page must make one tab: both would see the same old tab list before
// either newTab lands, so the second call reuses the first call's pending open.
export function openPort(port: ListeningPort): Promise<void> {
  const key = portKey(port)
  const pending = openingPorts.get(key)
  if (pending) return pending
  const opening = openPortOnce(port).finally(() => { openingPorts.delete(key) })
  openingPorts.set(key, opening)
  return opening
}

async function openPortOnce(port: ListeningPort): Promise<void> {
  // Open the browser only once the tab exists, so a failed call leaves the ports panel as it was.
  const tab = await perform(async (rpc) => {
    const tabs = await rpc.call('browser.watchAll', {})
    const existing = tabs.find((each) => samePortTab(each.url, port) && each.conversationId === port.conversationId)
    return existing
      ? rpc.call('browser.userNavigate', { tabId: existing.id, to: { history: 'reload' } })
      : rpc.call('browser.newTab', { ...(port.conversationId ? { conversationId: port.conversationId } : {}), url: portUrl(port) })
  })
  if (tab) showBrowserTab(tab.id)
}

export async function stopPort(port: ListeningPort): Promise<boolean> {
  const stopped = await perform((rpc) => rpc.call('ports.stop', { sessionId: port.sessionId, pid: port.pid, startedAt: port.startedAt, port: port.port, address: port.address }))
  if (!stopped) return false
  // A process may take a moment to close its sockets; the next scan will show it until it does.
  await refreshPortsNow()
  return true
}

/** Scan now instead of waiting for the next poll; used after stopping a service and by Retry. */
export async function refreshPortsNow(): Promise<void> {
  const rpc = useCore.getState().rpc
  if (!rpc || !rpc.features.includes('ports')) return
  const id = ++latestScan
  usePorts.setState({ loading: true })
  try {
    const list = await rpc.call('ports.list', {})
    if (id !== latestScan || useCore.getState().rpc !== rpc) return
    usePorts.setState({ list, loading: false })
  } catch (error) {
    if (id !== latestScan || useCore.getState().rpc !== rpc) return
    usePorts.setState((state) => ({ list: portScanFailure(state.list, error), loading: false }))
  }
  // The newest scan also owns the next poll, including when a refresh superseded an in-flight poll.
  armNextPoll?.()
}
