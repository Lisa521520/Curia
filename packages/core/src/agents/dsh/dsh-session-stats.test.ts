// Modified for Curia; see MODIFICATIONS.md.
import { afterEach, describe, expect, it } from 'vitest'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { zstdCompressSync } from 'node:zlib'
import { dshSessionStats, foldDshSessionLines, readDshSessionStats } from './dsh-session-stats'

const event = (type: string, time: number, data: Record<string, unknown> = {}): string => JSON.stringify({ type, time, data })
const header = (id: string, cwd = 'C:\\work'): string => JSON.stringify({ type: 'session', version: 4, id, cwd, createdAt: 1 })
const usage = (inputTokens: number, outputTokens: number, cacheReadTokens = 0, cacheWriteTokens = 0) => ({ inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens })

// One completed turn with both kinds of first token (a packed reasoning run, then a raw delta), a
// matched tool pair and a second step that records its first token on the attempt.
function sessionLines(): string[] {
  return [
    header('session-1'),
    event('turn/start', 1000, { turn: 1 }),
    event('step/start', 1100, { turn: 1, step: 1 }),
    event('assistant/message', 1500, {
      turn: 1, step: 1, usage: usage(100, 20, 300, 10),
      stream: [
        { type: 'chunk', time: 1150, chunk: { type: 'block-start', index: 0, blockType: 'reasoning' } },
        { type: 'reasoning-chunks', time0: 1200, index: 0, dt: [50, 0], texts: ['', '', 'think'] }
      ]
    }),
    event('tool/call', 1550, { turn: 1, step: 1, callId: 'c1', name: 'pwsh' }),
    event('tool/result', 1850, { turn: 1, step: 1, message: { role: 'tool', source: { kind: 'tool', callId: 'c1' } } }),
    event('tool/result', 1860, { turn: 1, step: 1, message: { role: 'tool', source: { kind: 'tool', callId: 'gone' } } }),
    event('step/end', 1900, { turn: 1, step: 1 }),
    event('step/start', 2000, { turn: 1, step: 2 }),
    event('assistant/attempt', 2050, {
      turn: 1, step: 2,
      stream: [
        { type: 'chunk', time: 2010, chunk: { type: 'text-delta', index: 0, text: '' } },
        { type: 'chunk', time: 2030, chunk: { type: 'text-delta', index: 0, text: 'Hi' } }
      ]
    }),
    event('assistant/message', 2600, { turn: 1, step: 2, usage: usage(10, 30) }),
    event('step/end', 2650, { turn: 1, step: 2 }),
    event('turn/end', 2700, { turn: 1 })
  ]
}

describe('DSH session statistics', () => {
  const roots: string[] = []
  afterEach(async () => { await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true }))) })

  it('folds turns, steps, model/tool/first-token/decode time and token buckets like DSH', () => {
    const folded = foldDshSessionLines(sessionLines())
    expect(folded).toMatchObject({
      turns: 1,
      steps: 2,
      llmMs: 1000,
      toolMs: 300,
      ttftMs: 180,
      ttftSteps: 2,
      decodeMs: 820,
      decodeTokens: 50,
      uncachedInputTokens: 110,
      cacheReadTokens: 300,
      cacheWriteTokens: 10,
      outputTokens: 50
    })
    expect(folded?.contextBreakdown).toEqual({ systemTokens: 0, toolsTokens: 0, messageTokens: 0 })
  })

  it('estimates the context composition like DSH, including compaction replacements', () => {
    const surface = (type: string, seq: number, data: Record<string, unknown>, surfaceOp: unknown = 'append'): string =>
      JSON.stringify({ type, seq, time: seq * 10, data, surfaceOp })
    const stats = foldDshSessionLines([
      header('s'),
      JSON.stringify({ type: 'request/header', time: 5, data: { header: { tools: [{ name: 'a' }] } } }),
      surface('system/message', 1, { message: { role: 'system', content: [{ type: 'text', text: 'abcd' }] } }),
      surface('user/message', 2, { role: 'user', content: [{ type: 'text', text: 'abcdefgh' }] }),
      surface('assistant/message', 3, { message: { role: 'assistant', content: [{ type: 'text', text: '1234' }] } }),
      surface('tool/result', 4, { message: { role: 'tool', content: [{ type: 'text', text: '12345678' }] } }),
      JSON.stringify({ type: 'compaction/prune', seq: 5, time: 50, data: { shadowedRange: { start: 2, end: 2 }, shadowedSeqs: [2], shadowedTokenCount: 6 } }),
      surface('tool/result', 6, { message: { role: 'tool', content: [{ type: 'text', text: 'x' }] } }, { op: 'replace', startSeq: 2, endSeq: 2 })
    ])
    expect(stats?.contextBreakdown).toEqual({ systemTokens: 5, toolsTokens: 8, messageTokens: 32 })
  })

  it('counts a turn once however many closed steps it has, and drops unmatched results', () => {
    const stats = foldDshSessionLines([
      header('s'),
      event('step/start', 100, { turn: 1, step: 1 }),
      event('step/end', 200, { turn: 1, step: 1 }),
      event('step/start', 300, { turn: 1, step: 2 }),
      event('step/end', 400, { turn: 1, step: 2 }),
      event('step/start', 500, { turn: 2, step: 1 }),
      event('step/end', 600, { turn: 2, step: 1 }),
      event('tool/result', 700, { message: { source: { callId: 'toString' } } }),
      event('turn/end', 800, { turn: 2 })
    ])
    expect(stats).toMatchObject({ turns: 2, steps: 3, toolMs: 0, llmMs: 0, ttftSteps: 0 })
  })

  it('reads the newest generation of a multi-frame session and sums sessions across stages', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'antumi-dsh-stats-'))
    roots.push(root)
    const dir = path.join(root, '--C-work--', 'session-a')
    await mkdir(dir, { recursive: true })
    const text = sessionLines().join('\n') + '\n'
    // DSH appends an independent Zstandard frame per batch, not one stream.
    const cut = text.indexOf('"step/start","time":2000')
    const frames = Buffer.concat([
      zstdCompressSync(Buffer.from(text.slice(0, text.lastIndexOf('\n', cut) + 1))),
      zstdCompressSync(Buffer.from(text.slice(text.lastIndexOf('\n', cut) + 1)))
    ])
    await writeFile(path.join(dir, 'session.v4.jsonl.zstd'), frames)
    const other = path.join(root, '--D-other--', 'session-b')
    await mkdir(other, { recursive: true })
    await writeFile(path.join(other, 'session.v5.jsonl'), [
      header('session-b', 'D:\\other'),
      event('turn/start', 10, { turn: 1 }),
      event('step/start', 20, { turn: 1, step: 1 }),
      event('assistant/message', 70, { turn: 1, step: 1, usage: usage(5, 7, 8) }),
      event('step/end', 80, { turn: 1, step: 1 }),
      event('turn/end', 90, { turn: 1 })
    ].join('\n') + '\n')

    const single = await dshSessionStats(['session-a', 'session-a'], root)
    expect(single).toMatchObject({ turns: 1, steps: 2, llmMs: 1000, toolMs: 300, ttftMs: 180, decodeMs: 820, decodeTokens: 50, uncachedInputTokens: 110, cacheReadTokens: 300, cacheWriteTokens: 10, outputTokens: 50 })

    const both = await dshSessionStats(['session-a', 'session-b'], root)
    expect(both).toMatchObject({ turns: 2, steps: 3, llmMs: 1050, uncachedInputTokens: 115, cacheReadTokens: 308, outputTokens: 57 })
    expect(await dshSessionStats(['missing'], root)).toBeNull()
  })

  it('picks up appended frames on the next read', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'antumi-dsh-stats-'))
    roots.push(root)
    const dir = path.join(root, '--C-work--', 'session-live')
    await mkdir(dir, { recursive: true })
    const file = path.join(dir, 'session.v4.jsonl.zstd')
    const first = [header('session-live'), event('step/start', 10, { turn: 1, step: 1 }), event('step/end', 20, { turn: 1, step: 1 })].join('\n') + '\n'
    await writeFile(file, zstdCompressSync(Buffer.from(first)))
    expect(await dshSessionStats(['session-live'], root)).toMatchObject({ turns: 1, steps: 1 })
    const second = [
      event('step/start', 30, { turn: 1, step: 2 }),
      event('assistant/message', 80, { turn: 1, step: 2, usage: usage(1, 2, 3) }),
      event('step/end', 90, { turn: 1, step: 2 }),
      event('turn/end', 100, { turn: 1 })
    ].join('\n') + '\n'
    await writeFile(file, Buffer.concat([zstdCompressSync(Buffer.from(first)), zstdCompressSync(Buffer.from(second))]))
    expect(await dshSessionStats(['session-live'], root)).toMatchObject({ turns: 1, steps: 2, llmMs: 50, uncachedInputTokens: 1, cacheReadTokens: 3, outputTokens: 2 })
  })

  it('counts usage reported on a failed attempt that never assembled a message', () => {
    const stats = foldDshSessionLines([
      header('failed'),
      event('step/start', 1000, { turn: 1, step: 1 }),
      event('assistant/attempt', 1500, {
        turn: 1, step: 1,
        stream: [{ type: 'chunk', chunk: { type: 'usage', usage: usage(100, 20, 50, 5) } }]
      }),
      event('step/end', 1600, { turn: 1, step: 1 }),
      event('turn/end', 1700, { turn: 1, reason: { kind: 'error' } })
    ])
    expect(stats).toMatchObject({ steps: 1, uncachedInputTokens: 100, cacheReadTokens: 50, cacheWriteTokens: 5, outputTokens: 20 })
  })

  it('adds retried attempt usage on top of the settled message, as DSH tokenUsage does', () => {
    const streamUsage = (sample: Record<string, number>) => ({ type: 'chunk', chunk: { type: 'usage', usage: sample } })
    const stats = foldDshSessionLines([
      header('retry'),
      event('step/start', 1000, { turn: 1, step: 1 }),
      event('assistant/attempt', 1100, { turn: 1, step: 1, stream: [streamUsage(usage(10, 2, 3, 1))] }),
      event('llm/retry-started', 1110, { turn: 1, step: 1, retry: 1 }),
      event('assistant/attempt', 1200, { turn: 1, step: 1, stream: [streamUsage(usage(20, 4, 5, 2))] }),
      event('llm/retry-started', 1210, { turn: 1, step: 1, retry: 2 }),
      event('assistant/message', 1500, { turn: 1, step: 1, usage: usage(30, 6, 7, 3) }),
      event('step/end', 1600, { turn: 1, step: 1 })
    ])
    expect(stats).toMatchObject({ uncachedInputTokens: 60, cacheReadTokens: 15, cacheWriteTokens: 6, outputTokens: 12 })
  })

  it('replaces an attempt sample with its step message and falls back to the stream usage', () => {
    const stats = foldDshSessionLines([
      header('replace'),
      event('step/start', 1000, { turn: 1, step: 1 }),
      event('assistant/attempt', 1100, {
        turn: 1, step: 1,
        stream: [{ type: 'chunk', chunk: { type: 'usage', usage: usage(100, 10, 50, 5) } }]
      }),
      // A retry for another step must not drop the sample this step will replace.
      event('llm/retry-started', 1120, { turn: 2, step: 1, retry: 1 }),
      event('assistant/message', 1500, {
        turn: 1, step: 1,
        stream: [
          { type: 'chunk', time: 1200, chunk: { type: 'text-delta', index: 0, text: 'Hi' } },
          { type: 'chunk', time: 1300, chunk: { type: 'usage', usage: usage(120, 12, 60, 6) } }
        ]
      }),
      event('step/end', 1600, { turn: 1, step: 1 })
    ])
    expect(stats).toMatchObject({
      uncachedInputTokens: 120, cacheReadTokens: 60, cacheWriteTokens: 6, outputTokens: 12,
      ttftMs: 200, ttftSteps: 1, decodeMs: 0, decodeTokens: 0
    })
  })

  it('returns null for an over-limit log instead of a partial total, without poisoning the full read', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'antumi-dsh-stats-'))
    roots.push(root)
    const dir = path.join(root, '--C-work--', 'session-cap')
    await mkdir(dir, { recursive: true })
    const file = path.join(dir, 'session.v4.jsonl.zstd')
    const lines = [header('session-cap'), ...Array.from({ length: 20 }, (_, index) => event('step/end', 10 + index, { turn: 1, step: 1 }))]
    await writeFile(file, zstdCompressSync(Buffer.from(lines.join('\n') + '\n')))
    expect(await dshSessionStats(['session-cap'], root)).toMatchObject({ steps: 20 })
    expect(await readDshSessionStats(file, 200)).toBeNull()
    expect(await dshSessionStats(['session-cap'], root)).toMatchObject({ steps: 20 })
  })

  it('stops serving cached figures once the log can no longer be decoded', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'antumi-dsh-stats-'))
    roots.push(root)
    const dir = path.join(root, '--C-work--', 'session-broken')
    await mkdir(dir, { recursive: true })
    const file = path.join(dir, 'session.v4.jsonl.zstd')
    const text = [header('session-broken'), event('step/end', 10, { turn: 1, step: 1 })].join('\n') + '\n'
    await writeFile(file, zstdCompressSync(Buffer.from(text)))
    expect(await dshSessionStats(['session-broken'], root)).toMatchObject({ steps: 1 })
    await writeFile(file, Buffer.from('this is not a zstandard frame'))
    expect(await dshSessionStats(['session-broken'], root)).toBeNull()
    expect(await dshSessionStats(['session-broken'], root)).toBeNull()
  })

  it('keeps the last good figures while a torn tail frame is still being written', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'antumi-dsh-stats-'))
    roots.push(root)
    const dir = path.join(root, '--C-work--', 'session-torn')
    await mkdir(dir, { recursive: true })
    const file = path.join(dir, 'session.v4.jsonl.zstd')
    const first = zstdCompressSync(Buffer.from([header('session-torn'), event('step/end', 10, { turn: 1, step: 1 })].join('\n') + '\n'))
    const tail = zstdCompressSync(Buffer.from(event('step/end', 20, { turn: 1, step: 2 }) + '\n'))
    await writeFile(file, first)
    expect(await dshSessionStats(['session-torn'], root)).toMatchObject({ steps: 1 })
    await writeFile(file, Buffer.concat([first, tail.subarray(0, tail.length - 1)]))
    expect(await dshSessionStats(['session-torn'], root)).toMatchObject({ steps: 1 })
    await writeFile(file, Buffer.concat([first, tail]))
    expect(await dshSessionStats(['session-torn'], root)).toMatchObject({ steps: 2 })
  })
})
