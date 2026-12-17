// Modified for Curia; see MODIFICATIONS.md.
import { z } from 'zod'
import { AgentKind } from './agent'

export const HistoryAccess = z.enum(['off', 'ask', 'all'])
export type HistoryAccess = z.infer<typeof HistoryAccess>

const Range = z.object({
  from: z.number().int().min(-8_640_000_000_000_000).max(8_640_000_000_000_000),
  to: z.number().int().min(-8_640_000_000_000_000).max(8_640_000_000_000_000)
})
const List = Range.extend({ kind: z.literal('list'), limit: z.number().int().min(1).max(300) })
const Read = Range.extend({ kind: z.literal('read'), maxChars: z.number().int().min(1000).max(100_000) })

export const HistoryQuery = z.discriminatedUnion('kind', [
  List.extend({ query: z.string().trim().min(1).max(200).optional() }),
  Read.extend({ id: z.string().trim().min(4).max(100) })
])
export type HistoryQuery = z.infer<typeof HistoryQuery>

export const HistoryRecord = z.object({
  recordId: z.string(),
  recordTitle: z.string(),
  recordKind: z.enum(['conversation', 'task', 'discussion'])
})
export type HistoryRecord = z.infer<typeof HistoryRecord>

export const HistoryAccessRequest = z.object({
  requestId: z.string().uuid(),
  conversationId: z.string().uuid(),
  conversationTitle: z.string(),
  agent: AgentKind,
  providerName: z.string().nullable(),
  model: z.string().nullable(),
  expiresAt: z.number().int(),
  scope: z.discriminatedUnion('kind', [
    List.extend({ searching: z.boolean() }),
    Read.extend({ ...HistoryRecord.shape, unresolved: z.literal(true).optional() })
  ])
})
export type HistoryAccessRequest = z.infer<typeof HistoryAccessRequest>
