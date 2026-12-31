import { useMemo, useSyncExternalStore } from 'react'
import type { SquadCall } from '@antumi/protocol'
import { conversationRecordFeed } from './conversation-record-feed'

const EMPTY: { calls: readonly SquadCall[] | null; error: string | null } = { calls: null, error: null }
const EMPTY_FEED = { getSnapshot: () => EMPTY, subscribe: (_listener: () => void) => () => {} }
const feeds = conversationRecordFeed<SquadCall>({
  feature: 'squad-calls',
  list: (rpc, id) => rpc.call('squadCalls.list', { id }),
  watch: (rpc, id, receive) => rpc.on('squadCalls.changed', ({ call }) => { if (call.parentId === id) receive(call) })
})
export function teamCallsFeed(id: string) {
  return feeds(id)
}
export function useTeamCalls(id: string | null) {
  const feed = useMemo(() => id ? teamCallsFeed(id) : EMPTY_FEED, [id])
  return useSyncExternalStore(feed.subscribe, feed.getSnapshot, EMPTY_FEED.getSnapshot)
}
