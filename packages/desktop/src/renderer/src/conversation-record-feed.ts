import type { RpcConnection } from '@antumi/protocol'
import { useCore } from './core-store'

export type RecordSnapshot<T> = { calls: readonly T[] | null; error: string | null }

export type ConversationRecordFeed<T extends { id: string }> = {
  getSnapshot(): RecordSnapshot<T>
  subscribe(listener: () => void): () => void
}

// What one core offers for a conversation's records; a connection without the feature has none.
export type ConversationRecordSource<T extends { id: string }> = {
  feature: string
  list(rpc: RpcConnection, id: string): Promise<T[]>
  watch(rpc: RpcConnection, id: string, receive: (record: T) => void): () => void
}

const EMPTY: RecordSnapshot<never> = { calls: null, error: null }

function createRecordFeed<T extends { id: string }>(id: string, source: ConversationRecordSource<T>): ConversationRecordFeed<T> {
  let snapshot: RecordSnapshot<T> = EMPTY
  const listeners = new Set<() => void>()
  let active = false
  let rpc: RpcConnection | null = null
  let stopCore = () => {}
  let stopWatch = () => {}
  // Numbers loads so an answer from a connection no longer followed, or from before release, is ignored.
  let request = 0
  let changes = new Map<string, T>()

  const publish = (next: RecordSnapshot<T>) => {
    if (next === snapshot) return
    snapshot = next
    for (const listener of listeners) listener()
  }

  const follow = (next: RpcConnection | null) => {
    if (next === rpc) return
    rpc = next
    request++
    stopWatch()
    stopWatch = () => {}
    changes = new Map<string, T>()
    // A disconnect keeps what was loaded until another connection's list answers.
    if (!next) return
    if (!next.features.includes(source.feature)) {
      // A core without this list cannot stand in for the records loaded from the one before it.
      publish(EMPTY)
      return
    }
    const current = request
    stopWatch = source.watch(next, id, (record) => {
      if (!active || request !== current) return
      changes.set(record.id, record)
      publish({ calls: [...(snapshot.calls ?? []).filter((item) => item.id !== record.id), record], error: null })
    })
    void source.list(next, id).then((records) => {
      if (!active || request !== current) return
      // The new connection's list replaces the old one; changes announced while it was out are newer.
      publish({ calls: [...new Map([...records, ...changes.values()].map((record) => [record.id, record])).values()], error: null })
    }, (reason: unknown) => {
      if (!active || request !== current) return
      publish({ ...snapshot, error: String(reason) })
    })
  }

  const start = () => {
    active = true
    stopCore = useCore.subscribe((state) => {
      if (active && state.rpc !== rpc) follow(state.rpc)
    })
    follow(useCore.getState().rpc)
  }

  const release = () => {
    active = false
    stopCore()
    stopCore = () => {}
    request++
    rpc = null
    stopWatch()
    stopWatch = () => {}
    changes = new Map<string, T>()
    snapshot = EMPTY
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener)
      if (listeners.size === 1 && !active) start()
      return () => {
        listeners.delete(listener)
        if (listeners.size === 0 && active) release()
      }
    }
  }
}

// One feed per conversation, following core rather than a socket: chat cards and the inspector share
// it, a reconnect keeps the loaded records until the new connection's list answers, and the last
// reader letting go (a view closed or switched) clears them.
export function conversationRecordFeed<T extends { id: string }>(source: ConversationRecordSource<T>) {
  const feeds = new Map<string, ConversationRecordFeed<T>>()
  return (id: string): ConversationRecordFeed<T> => {
    let feed = feeds.get(id)
    if (!feed) {
      feed = createRecordFeed(id, source)
      feeds.set(id, feed)
    }
    return feed
  }
}
