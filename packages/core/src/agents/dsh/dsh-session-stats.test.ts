// Modified for Curia; see MODIFICATIONS.md.
import { afterEach, describe, expect, it } from 'vitest'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { zstdCompressSync } from 'node:zlib'
import { dshSessionStats, foldDshSessionLines } from './dsh-session-stats'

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
})
