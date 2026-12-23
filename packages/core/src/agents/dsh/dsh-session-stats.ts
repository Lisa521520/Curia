// Modified for Curia; see MODIFICATIONS.md.
import { closeSync, existsSync, openSync, readSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import type { SessionContextBreakdown, SessionStats } from '@antumi/protocol'
import { readZstdFrames } from '../../zstd-transcripts'
import { dshSessionsRoot } from './dsh-transcripts'
import { knownDshHomes } from './dsh-home'

// DeepSeek Harness writes its own session log; DSH's stats projection folds it into whole-session
// figures (see @deepseek-ai/dsh-session-stats). Curia reads that same durable log with the same
// rules, so a DSH conversation shows the numbers DSH itself would: closed steps count turns/steps,
// model time is step/start → assistant/message, tool time pairs call → result, first token is the
// first non-empty output delta, decode time runs first token → assistant/message, and the token
// buckets are the billed prompt side plus the reply.
const MAX_SESSION_BYTES = 512 * 1024 * 1024
// Let the event loop run other RPCs between chunks instead of blocking on one large initial read.
const YIELD_BYTES = 1024 * 1024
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
  headerSeen: boolean
  invalid: boolean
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

function createFoldState(): FoldState {
  return { ...ZERO, headerSeen: false, invalid: false, lastTurn: null, openStep: null, pendingCalls: {}, usageLast: null, ctxSystems: [], ctxSurfaceTokens: 0, ctxToolsTokens: 0, ctxClaim: null }
}

export function foldDshSessionLines(lines: readonly string[]): SessionStats | null {
  const state = createFoldState()
  for (const line of lines) {
    foldDshSessionLine(state, line)
    if (state.invalid) return null
  }
  return statsFromFold(state)
}

// Folds one durable line into the carried state. Incremental readers keep this state across
// polls, so it stays plain data (arrays, records and numbers) with no closures or buffers.
function foldDshSessionLine(state: FoldState, line: string): void {
  if (state.invalid || !line.trim()) return
  let raw: unknown
  try { raw = JSON.parse(line) } catch { return }
  const event = recordOf(raw)
  if (!event) return
  if (!state.headerSeen) {
    if (event.type !== 'session') { state.invalid = true; return }
    const version = finite(event.version)
    if (version === null || version > 4) { state.invalid = true; return }
    state.headerSeen = true
    return
  }
  const data = recordOf(event.data)
  const type = typeof event.type === 'string' ? event.type : ''
  // tokenUsage needs no clock: count the sample even if this event's time is unusable.
  if (data && (type === 'llm/retry-started' || type === 'assistant/attempt' || type === 'assistant/message')) recordUsage(state, type, data)
  const time = finite(event.time)
  if (time === null || !data) return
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
    return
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

function statsFromFold(state: FoldState): SessionStats | null {
  if (!state.headerSeen || state.invalid) return null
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
  /** Fold state after the consumed prefix; null when the latest read failed fatally. */
  fold: FoldState | null
  /** Bytes consumed into `fold`: a Zstandard frame boundary, or just past a plain newline. */
  offset: number
  /** Decompressed bytes consumed, for the session-wide cap. */
  consumedBytes: number
}
const fileCache = new Map<string, CachedStats>()
const fileReads = new Map<string, Promise<SessionStats | null>>()

function readPlainTail(file: string, fromOffset: number): string {
  const fd = openSync(file, 'r')
  try {
    const chunks: Buffer[] = []
    const buffer = Buffer.allocUnsafe(64 * 1024)
    let position = fromOffset
    for (;;) {
      const read = readSync(fd, buffer, 0, buffer.length, position)
      if (read <= 0) break
      chunks.push(Buffer.from(buffer.subarray(0, read)))
      position += read
    }
    return Buffer.concat(chunks).toString('utf8')
  } finally { closeSync(fd) }
}

// Only newline-terminated text reaches here. The readers leave an un-terminated tail unconsumed,
// so a line split across two polls is folded once, when its newline arrives.
function foldCommittedText(state: FoldState, text: string): void {
  if (!text.endsWith('\n')) return
  for (const raw of text.slice(0, -1).split('\n')) {
    foldDshSessionLine(state, raw.endsWith('\r') ? raw.slice(0, -1) : raw)
    if (state.invalid) return
  }
}

export async function readDshSessionStats(file: string, maxBytes = MAX_SESSION_BYTES): Promise<SessionStats | null> {
  // An appended zstd frame is folded into the cached state asynchronously. Concurrent callers must
  // share that read rather than fold the same bytes into the same mutable state a second time.
  const key = `${file}\0${maxBytes}`
  const running = fileReads.get(key)
  if (running) return running
  const reading = readDshSessionStatsNow(file, maxBytes)
  fileReads.set(key, reading)
  try { return await reading } finally { fileReads.delete(key) }
}

async function readDshSessionStatsNow(file: string, maxBytes: number): Promise<SessionStats | null> {
  let info: { size: number; mtimeMs: number }
  try {
    const stat = statSync(file)
    info = { size: stat.size, mtimeMs: stat.mtimeMs }
  } catch { return null }
  const cached = fileCache.get(file)
  if (cached && cached.size === info.size && cached.mtimeMs === info.mtimeMs && cached.maxBytes === maxBytes) return cached.stats
  // Resume only an append to the same log under the same cap. A shrink or same-size rewrite starts
  // over: the prefix the cached state was folded from may have changed.
  const carried = cached !== undefined && cached.fold !== null && cached.maxBytes === maxBytes
    && info.size > cached.size && info.size >= cached.offset
    ? { fold: cached.fold, offset: cached.offset, consumedBytes: cached.consumedBytes } : null
  let state = carried !== null ? carried.fold : createFoldState()
  let offset = carried !== null ? carried.offset : 0
  let consumedBytes = carried !== null ? carried.consumedBytes : 0
  try {
    if (file.endsWith('.zstd')) {
      if (consumedBytes > maxBytes) throw new Error('DeepSeek Harness session log exceeds read limit')
      const baseBytes = consumedBytes
      let committedOffset = offset
      let committedProcessed = 0
      let processed = 0
      let sinceYield = 0
      let frameHasBytes = false
      let carry: Buffer = Buffer.alloc(0)
      // Fold code replaces its containers instead of mutating them, so a shallow copy restores
      // the last committed frame if later frames end mid-line and are left unconsumed.
      let snapshot: FoldState = { ...state }
      const onChunk = async (chunk: Buffer, frameEnd: number | null): Promise<void> => {
        if (chunk.length > 0) {
          processed += chunk.length
          if (baseBytes + processed > maxBytes) throw new Error('DeepSeek Harness session log exceeds read limit')
          sinceYield += chunk.length
          frameHasBytes = true
          carry = carry.length === 0 ? chunk : Buffer.concat([carry, chunk])
          let newline = carry.indexOf(0x0a)
          while (newline >= 0) {
            const raw = carry.subarray(0, newline).toString('utf8')
            carry = carry.subarray(newline + 1)
            foldDshSessionLine(state, raw.endsWith('\r') ? raw.slice(0, -1) : raw)
            newline = carry.indexOf(0x0a)
          }
        }
        if (sinceYield >= YIELD_BYTES) {
          sinceYield = 0
          await new Promise<void>((resolve) => setImmediate(resolve))
        }
        if (frameEnd !== null) {
          // A frame ending on a newline commits it and any earlier mid-line frames; a frame that
          // ends mid-line stays speculative until a later frame closes the line.
          if (frameHasBytes && carry.length === 0) {
            committedOffset = frameEnd
            committedProcessed = processed
            snapshot = { ...state }
          }
          frameHasBytes = false
        }
      }
      await readZstdFrames(file, offset, onChunk)
      // Nothing after the last newline-ending frame is committed; the next poll re-reads it.
      if (committedProcessed !== processed) {
        state = snapshot
        consumedBytes = baseBytes + committedProcessed
      } else {
        consumedBytes = baseBytes + processed
      }
      offset = committedOffset
    } else {
      // The plain path is bounded by its on-disk size before any bytes are read.
      if (info.size > maxBytes) throw new Error('DeepSeek Harness session log exceeds read limit')
      const text = readPlainTail(file, offset)
      const parts = text.split('\n')
      const tail = parts.pop() ?? ''
      if (parts.length > 0) {
        const committed = text.slice(0, text.length - tail.length)
        foldCommittedText(state, committed)
        offset += Buffer.byteLength(committed)
      }
    }
  } catch {
    // Over the cap or undecodable: never pass a partial total off as the session's figures, and
    // never keep the old state as if it covered this file. The next size change starts over.
    fileCache.set(file, { ...info, maxBytes, stats: null, fold: null, offset: 0, consumedBytes: 0 })
    return null
  }
  const stats = statsFromFold(state)
  fileCache.set(file, { ...info, maxBytes, stats, fold: state, offset, consumedBytes })
  return stats
}

// Sums one log per DSH session. Candidate roots put the active home first, so a duplicated id left
// by a launcher switch cannot contribute twice; an explicit string keeps the old single-root API.
export async function dshSessionStats(sessionIds: readonly string[], root?: string | readonly string[]): Promise<SessionStats | null> {
  const unique = [...new Set(sessionIds.filter((id): id is string => typeof id === 'string' && id.length > 0))]
  if (unique.length === 0) return null
  const candidates = root === undefined
    ? (await knownDshHomes()).map((home) => path.join(home, 'sessions'))
    : typeof root === 'string' ? [root] : root
  const roots = [...new Set(candidates)]
  let found = false
  let total: SessionStats = { ...ZERO }
  let breakdown: SessionContextBreakdown | undefined
  for (const id of unique) {
    let file: string | null = null
    for (const candidate of roots) {
      file = findDshSessionFile(id, candidate)
      if (file) break
    }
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
