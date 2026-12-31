import { useSyncExternalStore } from 'react'

// Which conversations have a pinned command's direct send in flight. The composer's own ref drops
// a repeated trigger; its buttons wait for the send instead of offering a click with no effect.
const sending = new Map<string, number>()
const listeners = new Set<() => void>()

function publish(): void {
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function beginPinnedCommandSend(conversationId: string): () => void {
  sending.set(conversationId, (sending.get(conversationId) ?? 0) + 1)
  publish()
  let done = false
  return () => {
    if (done) return
    done = true
    const left = (sending.get(conversationId) ?? 1) - 1
    if (left > 0) sending.set(conversationId, left)
    else sending.delete(conversationId)
    publish()
  }
}

export function pinnedCommandSending(conversationId: string): boolean {
  return (sending.get(conversationId) ?? 0) > 0
}

export function usePinnedCommandSending(conversationId: string): boolean {
  return useSyncExternalStore(subscribe, () => pinnedCommandSending(conversationId), () => pinnedCommandSending(conversationId))
}
