import { afterEach, describe, expect, it } from 'vitest'
import { mkdtemp, rm, writeFile, truncate } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { boundedDocumentRead, createOfficeConversionQueue, DOCUMENT_MAX_BYTES, documentFormat, previewDocument } from './document-preview'
const dirs: string[] = []
afterEach(async () => { await Promise.all(dirs.splice(0).map(dir => rm(dir, { recursive: true, force: true }))) })
describe('document preview', () => {
  it('only allows supported types and does not pass macro files to conversion', () => {
    expect(['sample.PDF', 'sample.xlsx','sample.docx','sample.ppt', 'file.csv','file.tsv'].map(documentFormat)).toEqual(['pdf','xlsx','docx','ppt','csv','tsv'])
    expect(['sample.docm','evil.exe','file.docx.exe','file.html'].map(documentFormat)).toEqual([null,null,null,null])
  })
  it('bounds reads and returns exact bytes without rewriting source', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'docs-test-')); dirs.push(dir)
    const file = join(dir, 'sample.csv')
    await writeFile(file, 'a,b\n1,2')
    const result = await boundedDocumentRead(file)
    expect(result?.toString()).toBe('a,b\n1,2')
    const first = await previewDocument('csv', result!, undefined)
    expect(first).toMatchObject({ kind: 'ready', format: 'csv', bytes: result! })
    if (first.kind !== 'ready') throw new Error('expected preview')
    expect(first.revision).toMatch(/^[0-9a-f]{64}$/)
    expect(await previewDocument('csv', result!, undefined, first.revision)).toEqual({ kind: 'unchanged', revision: first.revision })
    expect(await previewDocument('csv', new TextEncoder().encode('changed'), undefined, first.revision)).toMatchObject({ kind: 'ready', format: 'csv' })
    await truncate(file, DOCUMENT_MAX_BYTES + 1)
    expect(await boundedDocumentRead(file)).toBeNull()
    expect(await previewDocument('docx', new Uint8Array(), undefined)).toEqual({ kind: 'error', reason: 'conversion-unavailable' })
  })
  it('queues rapid preview switches, coalesces duplicates, and keeps the newest two waiting conversions', async () => {
    const started: number[] = []
    const finishes = new Map<number, () => void>()
    const queue = createOfficeConversionQueue(async (_format, bytes) => {
      const id = bytes[0]!
      started.push(id)
      await new Promise<void>(resolve => { finishes.set(id, resolve) })
      return { kind: 'ready', format: 'pdf', bytes }
    })
    const paths = { node: 'node', cli: 'cli' }
    const request = (id: number) => queue('docx', Uint8Array.of(id), paths)
    const first = request(1), second = request(2), third = request(3)
    expect(request(1)).toBe(first)
    expect(request(3)).toBe(third)
    expect(started).toEqual([1, 2])
    const fourth = request(4), fifth = request(5)
    expect(await third).toEqual({ kind: 'error', reason: 'conversion-failed' })
    finishes.get(1)!()
    expect(await first).toMatchObject({ kind: 'ready' })
    expect(started).toEqual([1, 2, 4])
    finishes.get(2)!()
    expect(await second).toMatchObject({ kind: 'ready' })
    expect(started).toEqual([1, 2, 4, 5])
    finishes.get(4)!()
    finishes.get(5)!()
    expect(await fourth).toMatchObject({ kind: 'ready' })
    expect(await fifth).toEqual({ kind: 'ready', format: 'pdf', bytes: Uint8Array.of(5) })
  })
})
