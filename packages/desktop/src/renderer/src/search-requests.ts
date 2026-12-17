// Modified for Curia; see MODIFICATIONS.md.
import { useEffect, useMemo, useState } from 'react'
import { maskedCredentialText } from './credential-display'
import { useCore } from './core-store'
import { scheduleSearch, searchResult, type SearchReply } from './search-palette'

export function useSearchResult<T>(request: (() => Promise<T>) | null, delay: number) {
  const [reply, setReply] = useState<SearchReply<T> | null>(null)
  const result = searchResult(request, reply)
  useEffect(() => {
    if (request && result.pending) return scheduleSearch(request, delay, setReply)
  }, [request, delay, result.pending])
  return { ...result, retry: () => setReply(null) }
}

const MESSAGE_DELAY_MS = 200

export function useMessageSearch(query: string, includeTasks: boolean) {
  const rpc = useCore((s) => s.rpc)
  const request = useMemo(() => rpc && query ? async () => {
    const hits = await rpc.call('conversations.search', { query: query.slice(0, 200), ...(includeTasks ? { includeTasks } : {}) })
    return new Map(hits.map((hit) => [hit.conversationId, maskedCredentialText(hit.snippet)]))
  } : null, [rpc, query, includeTasks])
  const messages = useSearchResult(request, MESSAGE_DELAY_MS)
  return {
    value: messages.value,
    pending: messages.pending,
    failed: messages.failed,
    retry: messages.retry,
    disconnected: query !== '' && !rpc
  }
}
