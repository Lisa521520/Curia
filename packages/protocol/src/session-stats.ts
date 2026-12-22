// Modified for Curia; see MODIFICATIONS.md.
import { z } from 'zod'

// Heuristic composition of the model-visible context right now, as DSH's own contextBreakdown
// projection estimates it: surviving system prompts, the latest request's tool schemas, and the
// rest of the surface (messages and tool results).
export const SessionContextBreakdown = z.object({
  systemTokens: z.number().int().nonnegative(),
  toolsTokens: z.number().int().nonnegative(),
  messageTokens: z.number().int().nonnegative()
})
export type SessionContextBreakdown = z.infer<typeof SessionContextBreakdown>

// Whole-session figures for the composer's statistics: turn and step counts, model / tool / first
// token wall time, decode speed, and the billed token buckets. Same fields and meanings as
// DeepSeek Harness' own `sessionStats` + `tokenUsage` projections, so DSH conversations show the
// numbers DSH itself would show. Older cores leave the RPC out.
export const SessionStats = z.object({
  turns: z.number().int().nonnegative(),
  steps: z.number().int().nonnegative(),
  // step/start → assistant/message, over steps that assembled a message
  llmMs: z.number().nonnegative(),
  // tool/call → tool/result pairs, by call id
  toolMs: z.number().nonnegative(),
  // step/start → first non-empty output token, over the steps that recorded one
  ttftMs: z.number().nonnegative(),
  ttftSteps: z.number().int().nonnegative(),
  // first token → assistant/message, over the steps that also reported output tokens
  decodeMs: z.number().nonnegative(),
  decodeTokens: z.number().nonnegative(),
  // Billed prompt-side buckets plus the reply: prompt = uncached + cache read + cache write.
  uncachedInputTokens: z.number().nonnegative(),
  cacheReadTokens: z.number().nonnegative(),
  cacheWriteTokens: z.number().nonnegative(),
  outputTokens: z.number().nonnegative(),
  // Optional: an older core may omit it. The latest session's composition; absent when unmeasured.
  contextBreakdown: SessionContextBreakdown.optional()
})
export type SessionStats = z.infer<typeof SessionStats>
