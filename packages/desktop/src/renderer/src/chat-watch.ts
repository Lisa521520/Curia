import { useEffect } from 'react'
import type { ChatItem, RpcConnection } from '@antumi/protocol'
import { dropChat, receiveChatItems, setChatPage, useChat } from './chat-state'
import { useCore } from './core-store'

const NO_ITEMS: readonly ChatItem[] = []

type Connection = Pick<RpcConnection, 'call'>

// A chat held while any view shows it. The hold follows core rather than one connection: a
// reconnect watches the chat again on the new connection, keeping the loaded page until the new
// watch answers, while the last holder letting go (view closed or switched) still drops it.
type Held = {
  holders: number
  rpc: Connection | null
  // Numbers watch requests, so an answer from a connection no longer followed is ignored.
  request: number
  stop: () => void
}
const held = new Map<string, Held>()

function followCore(id: string, entry: Held): void {
  const rpc = useCore.getState().rpc
  if (rpc === entry.rpc) return
  const previous = entry.rpc
  entry.rpc = rpc
  entry.request++
  if (previous) void previous.call('conversations.unwatchChat', { id }).catch(() => {})
  if (rpc) startWatch(id, entry, rpc)
}

function startWatch(id: string, entry: Held, rpc: Connection): void {
  const request = ++entry.request
  void rpc.call('conversations.watchChat', { id }).then(
    (result) => {
      // A newer connection, or the last holder letting go, may have overtaken this answer.
      if (entry.request !== request || held.get(id) !== entry) return
      // A reconnect keeps what was loaded: known items update in place, new ones follow, and the
      // pages earlier fetched stay in front of the fresh latest page.
      if (useChat.getState()[id]?.items.length) receiveChatItems(id, result.items)
      else setChatPage(id, result)
    },
    () => {}
  )
}

function createHeld(id: string): Held {
  const entry: Held = { holders: 0, rpc: null, request: 0, stop: () => {} }
  entry.stop = useCore.subscribe((state) => {
    if (state.rpc !== entry.rpc) followCore(id, entry)
  })
  return entry
}

// How many on this page hold each chat: the chat view, and panels answering what it waits on (a
// group chat member's, a delegation's) may show the same one at once. The first watches it and
// fetches its latest page; the last to let go drops it, so none pulls it from under another, and a
// second holder leaves the earlier pages the chat view loaded alone.
export function holdChat(id: string): () => void {
  let found = held.get(id)
  if (!found) {
    found = createHeld(id)
    held.set(id, found)
    followCore(id, found)
  }
  const entry = found
  entry.holders++
  let released = false
  return () => {
    if (released) return
    released = true
    if (held.get(id) !== entry) return
    entry.holders--
    if (entry.holders > 0) return
    held.delete(id)
    entry.stop()
    entry.request++
    const rpc = entry.rpc
    entry.rpc = null
    dropChat(id)
    if (rpc) void rpc.call('conversations.unwatchChat', { id }).catch(() => {})
  }
}

// A chat's items while something shows a part of it (the island's card, a request panel), kept
// current as the chat view keeps its own.
export function useWatchedChat(conversationId: string | null): readonly ChatItem[] {
  useEffect(() => {
    if (!conversationId) return
    return holdChat(conversationId)
  }, [conversationId])
  return useChat((s) => (conversationId ? s[conversationId]?.items : undefined)) ?? NO_ITEMS
}
