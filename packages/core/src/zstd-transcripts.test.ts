import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { constants, zstdCompressSync } from 'node:zlib'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { readZstdLines, readZstdTail } from './zstd-transcripts'

let dir: string
let file: string
beforeEach(() => { dir = mkdtempSync(path.join(os.tmpdir(), 'antumi-frames-')); file = path.join(dir, 'session.zstd') })
afterEach(() => rmSync(dir, { recursive: true, force: true }))
it('reads concatenated checksummed frames and UTF-8 split across frames', async () => {
  const bytes = Buffer.from('第一条\n第二条\n')
  const compressed = (part: Uint8Array) => zstdCompressSync(part, { params: { [constants.ZSTD_c_checksumFlag]: 1 } })
  writeFileSync(file, Buffer.concat([compressed(bytes.subarray(0, 2)), compressed(bytes.subarray(2, 12)), compressed(bytes.subarray(12))]))
  const lines: string[] = []
  await readZstdLines(file, (line) => { lines.push(line); return true }, Infinity)
  expect(lines).toEqual(['第一条', '第二条'])
})
it('handles multiple blocks and stops at the summary byte limit', async () => {
  const long = Array.from({ length: 100_000 }, (_, index) => `row ${index}`).join('\n') + '\n'
  writeFileSync(file, zstdCompressSync(long))
  const lines: string[] = []
  await readZstdLines(file, (line) => { lines.push(line); return true }, Infinity)
  expect(lines).toHaveLength(100_000)
  const first: string[] = []
  await readZstdLines(file, (line) => { first.push(line); return true }, 6)
  expect(first).toEqual(['row 0'])
})
it('rejects a torn frame instead of silently dropping committed history', async () => {
  const frame = zstdCompressSync('one\ntwo\n')
  writeFileSync(file, frame.subarray(0, frame.length - 1))
  await expect(readZstdLines(file, () => true, Infinity)).rejects.toThrow('truncated')
})

it('reads a tail from a committed frame offset and holds back a mid-line frame', async () => {
  const first = zstdCompressSync(Buffer.from('a\nb\n'))
  const second = zstdCompressSync(Buffer.from('c\n'))
  const partial = zstdCompressSync(Buffer.from('par'))
  const rest = zstdCompressSync(Buffer.from('tial\n'))
  writeFileSync(file, Buffer.concat([first, second, partial]))
  const tail = await readZstdTail(file, first.length)
  expect(tail).toEqual({ offset: first.length + second.length, text: 'c\n', torn: false })
  writeFileSync(file, Buffer.concat([first, second, partial, rest]))
  await expect(readZstdTail(file, tail.offset)).resolves.toEqual({
    offset: first.length + second.length + partial.length + rest.length,
    text: 'partial\n',
    torn: false
  })
})

it('keeps a character split across frames when reading a tail', async () => {
  const bytes = Buffer.from('第一条\n第二条\n')
  const first = zstdCompressSync(bytes.subarray(0, 5))
  const second = zstdCompressSync(bytes.subarray(5))
  writeFileSync(file, Buffer.concat([first, second]))
  await expect(readZstdTail(file, 0)).resolves.toEqual({ offset: first.length + second.length, text: '第一条\n第二条\n', torn: false })
})

it('leaves a torn tail unconsumed and resumes from the committed frame', async () => {
  const first = zstdCompressSync(Buffer.from('a\n'))
  const next = zstdCompressSync(Buffer.from('b\n'))
  writeFileSync(file, Buffer.concat([first, next.subarray(0, next.length - 1)]))
  const torn = await readZstdTail(file, 0)
  expect(torn).toEqual({ offset: first.length, text: 'a\n', torn: true })
  writeFileSync(file, Buffer.concat([first, next]))
  await expect(readZstdTail(file, torn.offset)).resolves.toEqual({ offset: first.length + next.length, text: 'b\n', torn: false })
})

it('rejects a tail larger than the budget instead of truncating it', async () => {
  writeFileSync(file, zstdCompressSync(Buffer.from('a\nb\n')))
  await expect(readZstdTail(file, 0, 3)).rejects.toThrow('exceeds read limit')
})
