// Modified for Curia; see MODIFICATIONS.md.
import { afterEach, describe, expect, it } from 'vitest'
import { mkdir, mkdtemp, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { zstdCompressSync } from 'node:zlib'
import { dshTranscripts } from './dsh-transcripts'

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
