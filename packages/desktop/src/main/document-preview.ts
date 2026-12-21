import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { constants } from 'node:fs'
import { access, mkdtemp, open, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)
export const DOCUMENT_MAX_BYTES = 32 * 1024 * 1024
export type DocumentFormat = 'pdf' | 'xlsx' | 'csv' | 'tsv' | 'xls' | 'doc' | 'docx' | 'ppt' | 'pptx'
export type PreviewDocumentResult =
  | { kind: 'ready'; format: 'pdf' | 'xlsx' | 'csv' | 'tsv'; bytes: Uint8Array; revision?: string }
  | { kind: 'unchanged'; revision: string }
  | { kind: 'error'; reason: 'unavailable' | 'too-large' | 'conversion-unavailable' | 'conversion-failed' }

export function documentFormat(file: string): DocumentFormat | null {
  const ext = /\.(pdf|xlsx|csv|tsv|xls|doc|docx|ppt|pptx)$/i.exec(file)?.[1]?.toLowerCase()
  return ext as DocumentFormat | undefined ?? null
}

export async function boundedDocumentRead(file: string): Promise<Buffer | null> {
  const handle = await open(file, constants.O_RDONLY | constants.O_NONBLOCK)
  try {
    const info = await handle.stat()
    if (!info.isFile()) throw new Error('Not a regular file')
    if (info.size > DOCUMENT_MAX_BYTES) return null
    // Do not trust the size from stat if the writer grows the file concurrently.
    const bytes = Buffer.alloc(Math.min(info.size + 1, DOCUMENT_MAX_BYTES + 1))
    let length = 0
    while (length < bytes.length) {
      const { bytesRead } = await handle.read(bytes, length, bytes.length - length, null)
      if (!bytesRead) break
      length += bytesRead
    }
    if (length > info.size) return null
    return bytes.subarray(0, length)
  } finally { await handle.close() }
}

// Use DSH's own independently installed LibreOffice kit, not the DSH UI or server.
// Its own private profile disables macros and external link updates while opening documents.
// Only the fixed, known installation's executable/CLI is called; filenames are never shell code.
export function officeKitPaths(localAppData: string) {
  const resources = join(localAppData, 'Programs', 'DeepSeek Harness', 'resources')
  return {
    node: join(resources, 'runtime', 'primary-runtime', 'dependencies', 'node', 'bin', 'node.exe'),
    cli: join(resources, 'app.asar.unpacked', 'dsh', 'node_modules', '@deepseek-ai', 'libreoffice-kit', 'lib', 'cli.js')
  }
}

type OfficeFormat = 'xls' | 'doc' | 'docx' | 'ppt' | 'pptx'
type OfficePaths = ReturnType<typeof officeKitPaths>
type Converter = (format: OfficeFormat, bytes: Uint8Array, paths: OfficePaths) => Promise<PreviewDocumentResult>
type ConversionJob = { key: string; run: () => Promise<PreviewDocumentResult>; resolve: (result: PreviewDocumentResult) => void }
const failedConversion = (): PreviewDocumentResult => ({ kind: 'error', reason: 'conversion-failed' })

// A rapid document switch still has a chance to render the most recent file:
// keep at most two running and two waiting conversions, with identical requests
// sharing one conversion. Superseded waiting requests can safely be dropped.
export function createOfficeConversionQueue(convert: Converter): Converter {
  let active = 0
  const pending: ConversionJob[] = []
  const running = new Map<string, Promise<PreviewDocumentResult>>()
  const drain = () => {
    while (active < 2 && pending.length) {
      const job = pending.shift()!
      active++
      void (async () => {
        try { job.resolve(await job.run()) }
        catch { job.resolve(failedConversion()) }
        finally { running.delete(job.key); active--; drain() }
      })()
    }
  }
  return (format, bytes, paths) => {
    const key = JSON.stringify([format, paths.node, paths.cli, createHash('sha256').update(bytes).digest('hex')])
    const existing = running.get(key)
    if (existing) return existing
    let resolve!: ConversionJob['resolve']
    const result = new Promise<PreviewDocumentResult>(done => { resolve = done })
    running.set(key, result)
    if (pending.length >= 2) {
      const stale = pending.shift()!
      if (stale.key === key) {
        // Same content re-requested while queued: hand its waiters to the new job, don't fail them.
        void result.then(stale.resolve)
      } else {
        // Only drop the map entry if it still belongs to the stale job, not a newer same-key one.
        if (running.get(stale.key) !== result) running.delete(stale.key)
        stale.resolve(failedConversion())
      }
    }
    pending.push({ key, run: () => convert(format, bytes, paths), resolve })
    drain()
    return result
  }
}
const enqueueConversion = createOfficeConversionQueue(convertOffice)

export async function previewDocument(format: DocumentFormat, bytes: Uint8Array, localAppData: string | undefined, knownRevision?: string): Promise<PreviewDocumentResult> {
  if (bytes.byteLength > DOCUMENT_MAX_BYTES) return { kind: 'error', reason: 'too-large' }
  // Fingerprint the source, not a generated PDF whose metadata may change between conversions.
  // The caller still reads the file on every request before reaching this check.
  const revision = createHash('sha256').update(format).update('\0').update(bytes).digest('hex')
  if (knownRevision === revision) return { kind: 'unchanged', revision }
  if (format === 'pdf' || format === 'xlsx' || format === 'csv' || format === 'tsv') return { kind: 'ready', format, bytes, revision }
  if (!localAppData || process.platform !== 'win32') return { kind: 'error', reason: 'conversion-unavailable' }
  const paths = officeKitPaths(localAppData)
  try { await Promise.all([access(paths.node), access(paths.cli)]) } catch { return { kind: 'error', reason: 'conversion-unavailable' } }
  const result = await enqueueConversion(format, bytes, paths)
  return result.kind === 'ready' ? { ...result, revision } : result
}

async function convertOffice(format: OfficeFormat, bytes: Uint8Array, paths: OfficePaths): Promise<PreviewDocumentResult> {
  const outputFormat = format === 'xls' ? 'xlsx' : 'pdf'
  const dir = await mkdtemp(join(tmpdir(), 'antumi-office-'))
  try {
    const input = join(dir, `input.${format}`)
    const output = join(dir, `preview.${outputFormat}`)
    await writeFile(input, bytes, { flag: 'wx', mode: 0o600 })
    await run(paths.node, [paths.cli, 'convert', '--input', input, '--output', output,
      '--timeout-ms', '60000', '--max-input-bytes', String(DOCUMENT_MAX_BYTES), '--max-output-bytes', String(DOCUMENT_MAX_BYTES)],
    { windowsHide: true, timeout: 75_000, maxBuffer: 256 * 1024 })
    const result = await boundedDocumentRead(output)
    return result ? { kind: 'ready', format: outputFormat, bytes: new Uint8Array(result) } : { kind: 'error', reason: 'too-large' }
  } finally { await rm(dir, { recursive: true, force: true }).catch(() => {}) }
}
