// Modified for Curia; see MODIFICATIONS.md.
import { afterEach, describe, expect, it } from 'vitest'
import { mkdir, mkdtemp, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { zstdCompressSync } from 'node:zlib'
import { dshTranscripts, parseDshTranscript } from './dsh-transcripts'

// A session file as the DSH runtime writes it: a header, then the first user message.
function session(prompt: string): string {
  return [
    JSON.stringify({ type: 'session', id: 'session-1', cwd: 'C:\\work', version: 1, createdAt: '2026-01-01T00:00:00.000Z' }),
    JSON.stringify({ type: 'user/message', seq: 1, time: '2026-01-01T00:00:01.000Z', data: { source: { kind: 'user' }, content: [{ type: 'text', text: prompt }] } })
  ].join('\n') + '\n'
}

describe('DSH transcript generations', () => {
  const roots: string[] = []
  afterEach(async () => { await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true }))) })

  async function scan(homeName: string) {
    const root = await mkdtemp(path.join(tmpdir(), 'antumi-dsh-transcripts-'))
    roots.push(root)
    const home = path.join(root, homeName)
    const dir = path.join(home, 'sessions', 'session-1')
    await mkdir(dir, { recursive: true })
    await writeFile(path.join(dir, 'session.v1.jsonl'), session('OLD'))
    await writeFile(path.join(dir, 'session.v2.jsonl.zstd'), zstdCompressSync(Buffer.from(session('NEW'))))
    return dshTranscripts(() => path.join(home, 'sessions')).scan()
  }

  it('reads the latest generation from a plain session home', async () => {
    expect((await scan('home')).map((entry) => entry.title)).toEqual(['NEW'])
  })

  it('reads the latest generation when the home path contains a version-like segment', async () => {
    expect((await scan('home.v2.x')).map((entry) => entry.title)).toEqual(['NEW'])
  })

  it('merges roots and keeps only the newest copy of a session id', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'antumi-dsh-multiple-roots-'))
    roots.push(root)
    const oldFile = path.join(root, 'a', 'sessions', 'project', 'session-1', 'session.v1.jsonl')
    const newFile = path.join(root, 'b', 'sessions', 'project', 'session-1', 'session.v1.jsonl')
    await mkdir(path.dirname(oldFile), { recursive: true })
    await mkdir(path.dirname(newFile), { recursive: true })
    await writeFile(oldFile, session('OLD ROOT'))
    await writeFile(newFile, session('NEW ROOT'))
    await utimes(oldFile, new Date('2026-01-01T00:00:00Z'), new Date('2026-01-01T00:00:00Z'))
    await utimes(newFile, new Date('2026-02-01T00:00:00Z'), new Date('2026-02-01T00:00:00Z'))
    const scanned = await dshTranscripts(() => [path.join(root, 'a', 'sessions'), path.join(root, 'b', 'sessions')]).scan()
    expect(scanned).toHaveLength(1)
    expect(scanned[0]).toMatchObject({ title: 'NEW ROOT', file: newFile })
  })
})

// A v4 session with one user turn and the `turn/end` data under test.
function turnLines(data: Record<string, unknown>): string[] {
  return [
    JSON.stringify({ type: 'session', id: 'session-1', cwd: 'C:\\work', version: 4, createdAt: '2026-01-01T00:00:00.000Z' }),
    JSON.stringify({ type: 'user/message', seq: 1, time: '2026-01-01T00:00:01.000Z', data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'go' }] } }),
    JSON.stringify({ type: 'assistant/message', seq: 2, time: '2026-01-01T00:00:02.000Z', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'working' }] } } }),
    JSON.stringify({ type: 'turn/end', time: '2026-01-01T00:00:03.000Z', data })
  ]
}

describe('DSH turn endings', () => {
  async function turnOf(data: Record<string, unknown>) {
    const parsed = await parseDshTranscript(turnLines(data), 'session.v4.jsonl', 1)
    return parsed?.transcript.entries.find((entry) => entry.item.kind === 'turn')?.item
  }

  it('reads the v4 tagged reason object', async () => {
    expect(await turnOf({ reason: { kind: 'completed' } })).toMatchObject({ state: 'completed', error: null })
    expect(await turnOf({ reason: { kind: 'aborted', reason: { kind: 'user' } } })).toMatchObject({ state: 'interrupted', error: null })
    expect(await turnOf({ reason: { kind: 'interrupted' } })).toMatchObject({ state: 'interrupted', error: null })
    expect(await turnOf({ reason: { kind: 'error', error: { message: 'Codex error: overloaded', code: 'PI_AI_ERROR' } } }))
      .toMatchObject({ state: 'failed', error: 'Codex error: overloaded' })
    expect(await turnOf({ reason: { kind: 'error' } })).toMatchObject({ state: 'failed', error: null })
  })

  it('keeps the older bare-string and interrupted-flag endings', async () => {
    expect(await turnOf({ reason: 'completed' })).toMatchObject({ state: 'completed', error: null })
    expect(await turnOf({ reason: 'error' })).toMatchObject({ state: 'failed', error: null })
    expect(await turnOf({ reason: 'interrupted' })).toMatchObject({ state: 'interrupted', error: null })
    expect(await turnOf({ reason: 'completed', interrupted: true })).toMatchObject({ state: 'interrupted', error: null })
    expect(await turnOf({})).toMatchObject({ state: 'completed', error: null })
  })
})
