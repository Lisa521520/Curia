// Modified for Curia; see MODIFICATIONS.md.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import type { SessionContextBreakdown, SessionStats } from '@antumi/protocol'
import { readZstdLines } from '../../zstd-transcripts'
import { dshSessionsRoot } from './dsh-transcripts'

// DeepSeek Harness writes its own session log; DSH's stats projection folds it into whole-session
// figures (see @deepseek-ai/dsh-session-stats). Curia reads that same durable log with the same
// rules, so a DSH conversation shows the numbers DSH itself would: closed steps count turns/steps,
// model time is step/start → assistant/message, tool time pairs call → result, first token is the
// first non-empty output delta, decode time runs first token → assistant/message, and the token
// buckets are the billed prompt side plus the reply.
const MAX_SESSION_BYTES = 512 * 1024 * 1024
const SESSION_FILE = /^session(?:\.v([1-9]\d*))?\.jsonl(?:\.zstd)?$/

type Record_ = Record<string, unknown>
const recordOf = (value: unknown): Record_ | null => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record_ : null
const finite = (value: unknown): number | null => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null

interface StreamRun {
  type?: unknown
  time0?: unknown
  dt?: unknown
  texts?: unknown
  args?: unknown
  name?: unknown
}

function runFirstTokenTime(run: StreamRun): number | null {
  const time0 = finite(run.time0)
  if (time0 === null) return null
  const delta = Array.isArray(run.dt) ? run.dt : []
  if (run.type === 'tool-call-chunks' && run.name !== undefined) return time0
  const fragments = run.type === 'tool-call-chunks'
    ? (Array.isArray(run.args) ? run.args : [])
    : (Array.isArray(run.texts) ? run.texts : [])
  let time = time0
  for (let index = 0; index < fragments.length; index += 1) {
    if (index > 0) {
      const step = finite(delta[index - 1])
      if (step === null) return null
      time += step
    }
    if (typeof fragments[index] === 'string' && fragments[index] !== '') return time
  }
  return null
}

// DSH's assistantStreamFirstTokenTime: the first delta carrying a token, in a compact attempt stream.
function streamFirstTokenTime(stream: unknown): number | null {
  if (!Array.isArray(stream)) return null
  for (const raw of stream) {
    const entry = recordOf(raw)
    if (!entry) continue
    if (entry.type === 'chunk') {
      const chunk = recordOf(entry.chunk)
      const time = finite(entry.time)
      if (!chunk || time === null) continue
      if ((chunk.type === 'text-delta' || chunk.type === 'reasoning-delta') && typeof chunk.text === 'string' && chunk.text !== '') return time
      if (chunk.type === 'tool-call-delta' && (chunk.argumentsDelta !== '' || chunk.name !== undefined)) return time
      continue
    }
    if (entry.type === 'text-chunks' || entry.type === 'reasoning-chunks' || entry.type === 'tool-call-chunks') {
      const time = runFirstTokenTime(entry as StreamRun)
      if (time !== null) return time
    }
  }
  return null
}

const ZERO = {
  turns: 0, steps: 0, llmMs: 0, toolMs: 0, ttftMs: 0, ttftSteps: 0, decodeMs: 0, decodeTokens: 0,
  uncachedInputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0
} satisfies SessionStats

// DSH's contextBreakdown projection: a fixed-density heuristic (4 chars per token, 4-token block
// and role framing) over the current model-visible surface. Same formulas as
// @deepseek-ai/dsh-token-meter/estimate so the figures agree with DSH's own panel.
const SURFACE_EVENT_TYPES = new Set(['system/message', 'developer/message', 'user/message', 'assistant/message', 'tool/result'])

function estimateBlock(block: Record_): number {
  const type = block.type
  if (type === 'text' || type === 'reasoning') return Math.ceil(String(block.text ?? '').length / 4) + 4
  if (type === 'tool-call') return Math.ceil(String(block.name ?? '').length / 4) + Math.ceil(String(block.arguments ?? '').length / 4) + 4
  if (type === 'image') {
    const reference: Record_ = { ...block }
    delete reference.offloaded
    return 4 + Math.ceil((JSON.stringify(reference) ?? '').length / 4)
  }
  return 4 + Math.ceil((JSON.stringify(block) ?? '').length / 4)
}

function estimateContent(blocks: unknown): number {
  if (!Array.isArray(blocks)) return 0
  let tokens = 0
  for (const raw of blocks) {
    const block = recordOf(raw)
    if (block) tokens += estimateBlock(block)
  }
  return tokens
}

function estimateSystemMessage(message: Record_): number {
  const blocks = Array.isArray(message.content) ? message.content : []
  let characters = 0
  for (const raw of blocks) {
    const block = recordOf(raw)
    const text = block?.type === 'text' ? String(block.text ?? '').trim() : (JSON.stringify(block ?? raw) ?? '')
    if (text.length === 0) continue
    if (characters > 0) characters += 2
    characters += text.length
  }
  return characters === 0 ? 0 : Math.ceil(characters / 4) + 4
}

function estimateMessage(message: Record_): number {
  return message.role === 'system' ? estimateSystemMessage(message) : estimateContent(message.content) + 4
}

function estimateToolsTokens(header: Record_ | null): number {
  const tools = header && Array.isArray(header.tools) ? header.tools : []
  if (tools.length === 0) return 0
  return Math.ceil((JSON.stringify(tools) ?? '').length / 4) + 4
}

function surfaceMessage(type: string, data: Record_): Record_ | null {
  if (type === 'user/message') return data
  if (type === 'tool/result') return recordOf(data.message)
  if (type === 'assistant/message' || type === 'system/message' || type === 'developer/message') {
    const message = recordOf(data.message)
    return message && Array.isArray(message.content) && message.content.length > 0 ? message : null
  }
  return null
}

interface UsageBuckets {
  uncachedInputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
}

interface UsageLast {
  turn: unknown
  step: unknown
  buckets: UsageBuckets
}

// DSH's lastAssistantStreamChunk(stream, 'usage'): the last raw usage sample in a compact attempt stream.
function lastStreamUsage(stream: unknown): unknown {
  if (!Array.isArray(stream)) return undefined
  for (let index = stream.length - 1; index >= 0; index -= 1) {
    const entry = recordOf(stream[index])
    if (!entry || entry.type !== 'chunk') continue
    const chunk = recordOf(entry.chunk)
    if (chunk?.type === 'usage') return chunk.usage
  }
  return undefined
}

function usageBuckets(sample: unknown): UsageBuckets | null {
  const usage = recordOf(sample)
  if (!usage) return null
  const uncached = finite(usage.inputTokens)
  const output = finite(usage.outputTokens)
  if (uncached === null || output === null) return null
  return {
    uncachedInputTokens: uncached,
    outputTokens: output,
    cacheReadTokens: finite(usage.cacheReadTokens) ?? 0,
    cacheWriteTokens: finite(usage.cacheWriteTokens) ?? 0
  }
}

function sameBuckets(left: UsageBuckets, right: UsageBuckets): boolean {
  return left.uncachedInputTokens === right.uncachedInputTokens
    && left.outputTokens === right.outputTokens
    && left.cacheReadTokens === right.cacheReadTokens
    && left.cacheWriteTokens === right.cacheWriteTokens
}

interface FoldState extends SessionStats {
  lastTurn: number | null
  openStep: { turn: number; step: number; startTime: number; firstTokenTime: number | null } | null
  pendingCalls: Record<string, number>
  usageLast: UsageLast | null
  ctxSystems: { seq: number; tokens: number }[]
  ctxSurfaceTokens: number
  ctxToolsTokens: number
  ctxClaim: { start: number; end: number; tokens: number; systemSeqs: number[] } | null
}

// DSH's tokenUsage fold: both settled messages and failed/retried attempts report usage. A later
// sample for the same turn and step replaces the previous one, unless llm/retry-started cleared
// that slot: then the retried attempt adds on top of the earlier one.
function recordUsage(state: FoldState, type: string, data: Record_): void {
  if (type === 'llm/retry-started') {
    if (state.usageLast !== null && state.usageLast.turn === data.turn && state.usageLast.step === data.step) state.usageLast = null
    return
  }
  const sample = type === 'assistant/message' && data.usage !== undefined ? data.usage : lastStreamUsage(data.stream)
  const buckets = usageBuckets(sample)
  if (buckets === null) return
  const previous = state.usageLast !== null && state.usageLast.turn === data.turn && state.usageLast.step === data.step ? state.usageLast.buckets : null
  if (previous !== null && sameBuckets(previous, buckets)) return
  state.uncachedInputTokens += buckets.uncachedInputTokens - (previous?.uncachedInputTokens ?? 0)
  state.outputTokens += buckets.outputTokens - (previous?.outputTokens ?? 0)
  state.cacheReadTokens += buckets.cacheReadTokens - (previous?.cacheReadTokens ?? 0)
  state.cacheWriteTokens += buckets.cacheWriteTokens - (previous?.cacheWriteTokens ?? 0)
  state.usageLast = { turn: data.turn, step: data.step, buckets }
}

export function foldDshSessionLines(lines: readonly string[]): SessionStats | null {
  let headerSeen = false
  let state: FoldState = { ...ZERO, lastTurn: null, openStep: null, pendingCalls: {}, usageLast: null, ctxSystems: [], ctxSurfaceTokens: 0, ctxToolsTokens: 0, ctxClaim: null }
  for (const line of lines) {
    if (!line.trim()) continue
    let raw: unknown
    try { raw = JSON.parse(line) } catch { continue }
    const event = recordOf(raw)
    if (!event) continue
    if (!headerSeen) {
      if (event.type !== 'session') return null
      const version = finite(event.version)
      if (version === null || version > 4) return null
      headerSeen = true
      continue
    }
    const data = recordOf(event.data)
    const type = typeof event.type === 'string' ? event.type : ''
    // tokenUsage needs no clock: count the sample even if this event's time is unusable.
    if (data && (type === 'llm/retry-started' || type === 'assistant/attempt' || type === 'assistant/message')) recordUsage(state, type, data)
    const time = finite(event.time)
    if (time === null || !data) continue
    const seq = finite(event.seq)
    if (event.type === 'compaction/summary' || event.type === 'compaction/prune') {
      // The shadow price armed here is spent by the replacement event right after it.
      const range = recordOf(data.shadowedRange)
      const start = range ? finite(range.start) : null
      const end = range ? finite(range.end) : null
      if (start !== null && end !== null) {
        const shadowed = new Set(Array.isArray(data.shadowedSeqs) ? data.shadowedSeqs.filter((value): value is number => typeof value === 'number') : [])
        state.ctxClaim = {
          start, end, tokens: finite(data.shadowedTokenCount) ?? 0,
          systemSeqs: state.ctxSystems.filter((system) => shadowed.has(system.seq)).map((system) => system.seq)
        }
      }
      continue
    }
    // A claim prices only the event immediately after its compaction event.
    const claim = state.ctxClaim
    state.ctxClaim = null
    if (event.type === 'request/header') {
      state.ctxToolsTokens = estimateToolsTokens(recordOf(data.header))
    } else if (event.surfaceOp !== undefined && SURFACE_EVENT_TYPES.has(String(event.type))) {
      const message = surfaceMessage(String(event.type), data)
      const tokens = message === null ? 0 : estimateMessage(message)
      const isSystem = event.type === 'system/message'
      if (event.surfaceOp === 'append') {
        if (isSystem && seq !== null) state.ctxSystems = [...state.ctxSystems, { seq, tokens }]
        state.ctxSurfaceTokens += tokens
      } else {
        const op = recordOf(event.surfaceOp)
        const startSeq = op ? finite(op.startSeq) : null
        const endSeq = op ? finite(op.endSeq) : null
        if (startSeq !== null && endSeq !== null) {
          if (claim && claim.start === startSeq && claim.end === endSeq) {
            const shadowed = new Set(claim.systemSeqs)
            state.ctxSystems = state.ctxSystems.filter((system) => !shadowed.has(system.seq))
            state.ctxSurfaceTokens += tokens - claim.tokens
          } else if (startSeq === endSeq) {
            const replaced = state.ctxSystems.find((system) => system.seq === startSeq)
            if (replaced) {
              state.ctxSystems = isSystem
                ? state.ctxSystems.map((system) => system.seq === startSeq ? { seq: seq ?? startSeq, tokens } : system)
                : state.ctxSystems.filter((system) => system.seq !== startSeq)
              state.ctxSurfaceTokens += tokens - replaced.tokens
            }
          }
        }
      }
    }
    switch (event.type) {
      case 'step/start': {
        const turn = finite(data.turn), step = finite(data.step)
        if (turn !== null && step !== null) state.openStep = { turn, step, startTime: time, firstTokenTime: null }
        break
      }
      case 'assistant/attempt': {
        const open = state.openStep
        if (!open || open.turn !== data.turn || open.step !== data.step || open.firstTokenTime !== null) break
        const first = streamFirstTokenTime(data.stream)
        if (first !== null) state.openStep = { ...open, firstTokenTime: first }
        break
      }
      case 'assistant/message': {
        const usage = recordOf(data.usage)
        const output = usage ? finite(usage.outputTokens) : null
        const open = state.openStep
        if (!open || open.turn !== data.turn || open.step !== data.step) break
        // One assembled message closes the step, so a duplicate cannot accrue twice.
        state.llmMs += Math.max(0, time - open.startTime)
        const first = open.firstTokenTime ?? streamFirstTokenTime(data.stream)
        if (first !== null) {
          state.ttftMs += Math.max(0, first - open.startTime)
          state.ttftSteps += 1
          if (output !== null) {
            state.decodeMs += Math.max(0, time - first)
            state.decodeTokens += output
          }
        }
        state.openStep = null
        break
      }
      case 'tool/call': {
        const callId = typeof data.callId === 'string' ? data.callId : null
        if (callId !== null) state.pendingCalls = { ...state.pendingCalls, [callId]: time }
        break
      }
      case 'tool/result': {
        const message = recordOf(data.message)
        const source = message ? recordOf(message.source) : null
        const callId = source && typeof source.callId === 'string' ? source.callId : null
        if (callId === null || !Object.hasOwn(state.pendingCalls, callId)) break
        const dispatched = state.pendingCalls[callId]
        if (dispatched === undefined) break
        state.toolMs += Math.max(0, time - dispatched)
        const pending = { ...state.pendingCalls }
        delete pending[callId]
        state.pendingCalls = pending
        break
      }
      case 'step/end': {
        const turn = finite(data.turn)
        if (state.lastTurn !== turn) {
          state.turns += 1
          state.lastTurn = turn
        }
        state.steps += 1
        state.openStep = null
        break
      }
      case 'turn/end':
        // A call whose result never landed belongs to a cancelled or failed turn.
        if (Object.keys(state.pendingCalls).length > 0) state.pendingCalls = {}
        break
    }
  }
  if (!headerSeen) return null
  const systemTokens = state.ctxSystems.reduce((sum, system) => sum + system.tokens, 0)
  const contextBreakdown: SessionContextBreakdown = {
    systemTokens,
    toolsTokens: state.ctxToolsTokens,
    messageTokens: Math.max(0, state.ctxSurfaceTokens - systemTokens)
  }
  return {
    turns: state.turns,
    steps: state.steps,
    llmMs: state.llmMs,
    toolMs: state.toolMs,
    ttftMs: state.ttftMs,
    ttftSteps: state.ttftSteps,
    decodeMs: state.decodeMs,
    decodeTokens: state.decodeTokens,
    uncachedInputTokens: state.uncachedInputTokens,
    cacheReadTokens: state.cacheReadTokens,
    cacheWriteTokens: state.cacheWriteTokens,
    outputTokens: state.outputTokens,
    contextBreakdown
  }
}

function sessionFileIn(dir: string): string | null {
  let names: string[]
  try { names = readdirSync(dir) } catch { return null }
  let best: { file: string; generation: number; plain: boolean } | null = null
  for (const name of names) {
    const match = SESSION_FILE.exec(name)
    if (!match) continue
    const generation = Number(match[1] ?? 0)
    const plain = name.endsWith('.jsonl')
    if (!best || generation > best.generation || (generation === best.generation && plain && !best.plain)) {
      best = { file: path.join(dir, name), generation, plain }
    }
  }
  return best?.file ?? null
}

// DSH groups sessions by the working directory it ran them in, then by session id:
// <root>/<encoded cwd>/<session id>/session.v4.jsonl.zstd. The id is unique enough to find the
// directory without knowing the encoding.
export function findDshSessionFile(sessionId: string, root = dshSessionsRoot()): string | null {
  const direct = sessionFileIn(path.join(root, sessionId))
  if (direct) return direct
  let tops: string[]
  try { tops = readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name) } catch { return null }
  for (const top of tops) {
    const dir = path.join(root, top, sessionId)
    if (!existsSync(dir)) continue
    const file = sessionFileIn(dir)
    if (file) return file
  }
  return null
}

interface CachedStats {
  size: number
  mtimeMs: number
  maxBytes: number
  stats: SessionStats | null
}
const fileCache = new Map<string, CachedStats>()

type ReadSessionLog = { lines: string[]; fatal: false } | { lines: null; fatal: boolean }

async function readSessionFile(file: string, maxBytes: number): Promise<ReadSessionLog> {
  if (!file.endsWith('.zstd')) {
    try {
      if (statSync(file).size > maxBytes) return { lines: null, fatal: true }
      return { lines: readFileSync(file, 'utf8').split(/\r?\n/), fatal: false }
    } catch {
      return { lines: null, fatal: true }
    }
  }
  const lines: string[] = []
  let bytes = 0
  let overLimit = false
  try {
    // Count decompressed bytes here so a log past the cap is reported. readZstdLines' own limit
    // just stops without telling the caller, which is indistinguishable from a complete log.
    await readZstdLines(file, (line) => {
      bytes += Buffer.byteLength(line) + 1
      if (bytes > maxBytes) { overLimit = true; return false }
      lines.push(line)
      return true
    }, Number.POSITIVE_INFINITY)
  } catch (error) {
    // DSH appends one frame at a time, so a torn tail is temporary; anything else is not.
    return { lines: null, fatal: !(error instanceof Error && error.message === 'truncated Zstandard frame') }
  }
  return overLimit ? { lines: null, fatal: true } : { lines, fatal: false }
}

export async function readDshSessionStats(file: string, maxBytes = MAX_SESSION_BYTES): Promise<SessionStats | null> {
  let info: { size: number; mtimeMs: number }
  try {
    const stat = statSync(file)
    info = { size: stat.size, mtimeMs: stat.mtimeMs }
  } catch { return null }
  const cached = fileCache.get(file)
  if (cached && cached.size === info.size && cached.mtimeMs === info.mtimeMs && cached.maxBytes === maxBytes) return cached.stats
  const read = await readSessionFile(file, maxBytes)
  if (read.lines === null) {
    // Never mark an over-limit or undecodable log off as a partial total; remember that failure
    // for this size so polling does not retry it. A torn tail instead keeps the last good figures.
    if (read.fatal) {
      fileCache.set(file, { ...info, maxBytes, stats: null })
      return null
    }
    return cached?.stats ?? null
  }
  const stats = foldDshSessionLines(read.lines)
  fileCache.set(file, { ...info, maxBytes, stats })
  return stats
}

// Sums the sessions a conversation has run on DeepSeek Harness (one per DSH session it started),
// in stage order. A session whose log is gone contributes nothing.
export async function dshSessionStats(sessionIds: readonly string[], root = dshSessionsRoot()): Promise<SessionStats | null> {
  const unique = [...new Set(sessionIds.filter((id): id is string => typeof id === 'string' && id.length > 0))]
  if (unique.length === 0) return null
  let found = false
  let total: SessionStats = { ...ZERO }
  let breakdown: SessionContextBreakdown | undefined
  for (const id of unique) {
    const file = findDshSessionFile(id, root)
    if (!file) continue
    const stats = await readDshSessionStats(file)
    if (!stats) continue
    found = true
    if (stats.contextBreakdown) breakdown = stats.contextBreakdown
    total = {
      turns: total.turns + stats.turns,
      steps: total.steps + stats.steps,
      llmMs: total.llmMs + stats.llmMs,
      toolMs: total.toolMs + stats.toolMs,
      ttftMs: total.ttftMs + stats.ttftMs,
      ttftSteps: total.ttftSteps + stats.ttftSteps,
      decodeMs: total.decodeMs + stats.decodeMs,
      decodeTokens: total.decodeTokens + stats.decodeTokens,
      uncachedInputTokens: total.uncachedInputTokens + stats.uncachedInputTokens,
      cacheReadTokens: total.cacheReadTokens + stats.cacheReadTokens,
      cacheWriteTokens: total.cacheWriteTokens + stats.cacheWriteTokens,
      outputTokens: total.outputTokens + stats.outputTokens
    }
  }
  return found ? { ...total, ...(breakdown ? { contextBreakdown: breakdown } : {}) } : null
}
