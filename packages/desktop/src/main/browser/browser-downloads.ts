import { randomUUID } from 'node:crypto'
import { closeSync, mkdirSync, openSync, renameSync, statSync } from 'node:fs'
import { rm, stat } from 'node:fs/promises'
import path from 'node:path'
import type { BrowserDownload } from '@antumi/protocol'
import { HostError } from './host-error'

// What of Electron's DownloadItem the list uses, so a test can stand in for one.
export type DownloadSource = {
  getFilename(): string; getURL(): string; getReceivedBytes(): number; getTotalBytes(): number; isPaused(): boolean
  setSavePath(path: string): void; cancel(): void
  on(event: 'updated', listener: (event: unknown, state: 'progressing' | 'interrupted') => void): unknown
  once(event: 'done', listener: (event: unknown, state: 'completed' | 'cancelled' | 'interrupted') => void): unknown
}

export function reserveDownloadPath(directory: string, filename: string): string {
  const cleaned = path.win32.basename(filename).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/, '')
  let name = ''
  for (const char of cleaned) { if (Buffer.byteLength(name + char) > 180) break; name += char }
  if (!name || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)) name = `download${name ? `-${name}` : ''}`
  mkdirSync(directory, { recursive: true })
  const extension = path.extname(name)
  const stem = name.slice(0, name.length - extension.length)
  for (let index = 0; index < 10_000; index++) {
    const file = path.join(directory, index ? `${stem} (${index})${extension}` : name)
    try { closeSync(openSync(file, 'wx', 0o600)); return file }
    catch (error) { if (!(error instanceof Error) || !('code' in error) || error.code !== 'EEXIST') throw error }
  }
  throw new Error('无法为下载文件分配名称')
}

// A finished download put where core runs, when that is a server: the path core names it by there,
// or null when it could not be put (docs/REMOTE.md 内置浏览器).
export type DownloadMirror = (local: string) => Promise<string | null>

// Moving a partial file out of its name, deleting it, and reporting a failure. Tests stand in to
// hold a removal open or make it fail, as a locked file does on Windows.
export type DownloadCleanup = {
  quarantine?: (from: string, to: string) => void
  remove?: (path: string) => Promise<void>
  warn?: (message: string, error: unknown) => void
}

type FileIdentity = { dev: number; ino: number; birthtimeMs: number }

function identityOf(file: string): FileIdentity | null {
  try {
    const info = statSync(file)
    return { dev: info.dev, ino: info.ino, birthtimeMs: info.birthtimeMs }
  } catch { return null }
}

function sameFile(one: FileIdentity, other: FileIdentity): boolean {
  return one.dev === other.dev && one.ino === other.ino && one.birthtimeMs === other.birthtimeMs
}

function missing(error: unknown): boolean {
  return error instanceof Error && 'code' in error && (error.code === 'ENOENT' || error.code === 'ENOTDIR')
}

// DownloadItems belong to the app's browser session, independently of a tab or panel's lifetime.
export class BrowserDownloads {
  private readonly records = new Map<string, BrowserDownload>()
  private readonly items = new Map<string, DownloadSource>()
  // Where each file is here, when the record names it as core reads it elsewhere.
  private readonly localPaths = new Map<string, string>()
  // Partial files already moved aside to their own trash name; their removal may still be running
  // or may have failed and be waiting for the next cancel, finish or download to try again.
  private readonly trash = new Map<string, { running: boolean; removal: Promise<void> | null }>()
  // Partial files Windows would not let go of under their final name. Their identity is kept so a
  // different file later put at that path is never moved aside by a retry.
  private readonly locked = new Map<string, FileIdentity>()
  private readonly quarantine: (from: string, to: string) => void
  private readonly remove: (path: string) => Promise<void>
  private readonly report: (message: string, error: unknown) => void
  private timer: NodeJS.Timeout | null = null

  constructor(private readonly directory: string, private readonly changed: (downloads: BrowserDownload[]) => void, private readonly mirror: DownloadMirror | null = null, cleanup: DownloadCleanup = {}) {
    this.quarantine = cleanup.quarantine ?? ((from, to) => renameSync(from, to))
    this.remove = cleanup.remove ?? ((file) => rm(file, { force: true }))
    this.report = cleanup.warn ?? ((message, error) => console.warn(`[downloads] ${message}`, error))
  }

  list(): BrowserDownload[] { return [...this.records.values()].reverse().map((record) => ({ ...record })) }

  start(item: DownloadSource, tab: { id: string; conversationId: string | null }): void {
    // A partial file that was locked a moment ago can usually be moved aside now.
    this.retryCleanup()
    const record: BrowserDownload = { id: randomUUID(), tabId: tab.id, conversationId: tab.conversationId, url: item.getURL(), filename: item.getFilename(), path: '', receivedBytes: 0, totalBytes: Math.max(0, item.getTotalBytes()), state: 'progressing', paused: false, startedAt: Date.now(), finishedAt: null }
    this.records.set(record.id, record)
    try {
      record.path = reserveDownloadPath(this.directory, record.filename)
      record.filename = path.basename(record.path)
      item.setSavePath(record.path)
    } catch {
      record.state = 'interrupted'; record.finishedAt = Date.now()
      item.cancel()
      this.publish()
      return
    }
    this.items.set(record.id, item)
    item.on('updated', (_event, state) => {
      if (record.finishedAt !== null) return
      record.receivedBytes = Math.max(0, item.getReceivedBytes())
      record.totalBytes = Math.max(0, item.getTotalBytes())
      record.paused = item.isPaused()
      record.state = state
      if (!this.timer) this.timer = setTimeout(() => this.publish(), 200)
    })
    item.once('done', (_event, state) => {
      // Already finished by dispose for a source whose cancel did not report done: a late event
      // must not touch a file a later download may have taken the name of, but it may have
      // released a partial file that could not be moved aside then.
      if (record.finishedAt !== null) { this.retryCleanup(); return }
      record.receivedBytes = Math.max(0, item.getReceivedBytes())
      record.totalBytes = Math.max(0, item.getTotalBytes())
      record.paused = false
      this.items.delete(record.id)
      this.retryCleanup()
      // Only a completed download keeps its file: a cancel or interruption moves its empty
      // reservation or partial file out of the final name at once, then deletes it in the background.
      if (state !== 'completed') this.discard(record.path)
      const finish = (final: BrowserDownload['state']) => {
        delete record.syncing
        record.state = final; record.finishedAt = Date.now()
        this.publish()
      }
      if (state !== 'completed' || !this.mirror) return finish(state)
      // Completed only once it is where core reads it: an agent told so reads it at once.
      const local = record.path
      // The bytes are here; the record says what the wait is for until the copy lands.
      record.syncing = true
      this.publish()
      void this.mirror(local).catch(() => null).then((there) => {
        if (there) {
          this.localPaths.set(record.id, local)
          record.path = there
        }
        finish(there ? 'completed' : 'interrupted')
      })
    })
    this.publish()
  }

  cancel(id: string): void {
    const record = this.get(id)
    const item = this.items.get(id)
    // The bytes are already here and the item is gone: while the copy runs there is nothing left
    // to cancel, so say what is happening rather than that the download has ended.
    if (record.syncing) throw new HostError('browser-download-syncing', '文件已下载完成，正在同步到电脑')
    if (record.finishedAt !== null || !item) throw new HostError('browser-download-finished', '下载已经结束')
    this.retryCleanup()
    item.cancel()
  }

  // The finished file as this machine opens it.
  async completedPath(id: string): Promise<string> {
    const record = this.get(id)
    if (record.state !== 'completed') throw new HostError('browser-download-incomplete', '文件尚未下载完成')
    const here = this.localPaths.get(id) ?? record.path
    const info = await stat(here).catch(() => null)
    if (!info?.isFile()) throw new HostError('browser-download-missing', '下载文件已移动或删除')
    return here
  }

  // Cancels every active download and removes its partial file, waiting for pending and retried
  // removals, so quitting does not leave a truncated file under a download's name or a
  // .curia-deleting-* file behind. Best effort: a file the OS still holds is reported, not thrown.
  async dispose(): Promise<void> {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    for (const [id, item] of [...this.items]) {
      const record = this.records.get(id)
      try { item.cancel() }
      catch (error) { this.report(`could not cancel an unfinished download: ${record?.path ?? id}`, error) }
      // cancel() may have reported done at once (handled above); if not, finish here ourselves.
      if (!record || record.finishedAt !== null || record.syncing) { this.items.delete(id); continue }
      this.items.delete(id)
      if (record.path) this.discard(record.path)
      record.state = 'cancelled'
      record.finishedAt = Date.now()
    }
    // Unfinished records whose item is already gone, such as a reservation whose download never
    // started. Syncing records keep their completed file: only the copy elsewhere is still running.
    for (const [id, record] of [...this.records]) {
      if (record.finishedAt !== null || record.syncing || this.items.has(id)) continue
      if (record.path) this.discard(record.path)
      record.state = 'cancelled'
      record.finishedAt = Date.now()
    }
    await this.drainCleanup()
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
  }

  // A file that was busy during cancel is often free a moment later, and after quit no next
  // download comes to retry it. A few spaced attempts, while the host's shutdown deadline still
  // bounds a removal that never settles.
  private async drainCleanup(rounds = 3): Promise<void> {
    for (let round = 0; round < rounds; round++) {
      this.retryCleanup()
      const removals = [...this.trash.values()].flatMap((entry) => entry.removal ? [entry.removal] : [])
      if (removals.length) await Promise.all(removals)
      if (this.trash.size === 0 && this.locked.size === 0) return
      if (round + 1 < rounds) await new Promise<void>((resolve) => setTimeout(resolve, 25))
    }
  }

  // A cancelled or interrupted download must not keep its name: move the partial file aside
  // synchronously, so a download of the same name started at once takes the original name even
  // while the old file's deletion is still pending or stuck, then remove the trash in the background.
  private discard(origin: string): void {
    this.quarantinePartial(origin)
  }

  private quarantinePartial(origin: string, expected?: FileIdentity): boolean {
    const identity = identityOf(origin)
    // Gone, or replaced by a file that is not the partial set aside earlier: leave it alone.
    if (expected && (!identity || !sameFile(expected, identity))) { this.locked.delete(origin); return false }
    const trash = path.join(this.directory, `.curia-deleting-${randomUUID()}`)
    try { this.quarantine(origin, trash) }
    catch (error) {
      if (missing(error)) { this.locked.delete(origin); return false }
      // Windows may still hold the file; keep the name marked and try again before the next download.
      if (identity) this.locked.set(origin, identity)
      else this.locked.delete(origin)
      this.report(`could not move an unfinished download aside: ${origin}`, error)
      return false
    }
    this.locked.delete(origin)
    this.trash.set(trash, { running: false, removal: null })
    this.removeTrash(trash)
    return true
  }

  private removeTrash(trash: string): Promise<void> {
    const pending = this.trash.get(trash)
    if (!pending) return Promise.resolve()
    if (pending.removal) return pending.removal
    pending.running = true
    pending.removal = Promise.resolve().then(() => this.remove(trash)).then(
      () => { this.trash.delete(trash) },
      (error: unknown) => {
        pending.running = false
        pending.removal = null
        this.report(`could not remove an unfinished download: ${trash}`, error)
      },
    )
    return pending.removal
  }

  // Retried when a download is cancelled, ends, or the next one starts: an unfinished file that
  // was busy a moment ago can usually be moved aside or removed by then.
  private retryCleanup(): void {
    for (const [origin, locked] of [...this.locked]) this.quarantinePartial(origin, locked)
    for (const trash of [...this.trash.keys()]) this.removeTrash(trash)
  }

  private get(id: string): BrowserDownload {
    const record = this.records.get(id)
    if (!record) throw new HostError('browser-download-not-found', '找不到此下载记录')
    return record
  }

  private publish(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    const finished = [...this.records.values()].filter((record) => record.finishedAt !== null)
    for (const record of finished.slice(0, Math.max(0, finished.length - 100))) {
      this.records.delete(record.id)
      this.localPaths.delete(record.id)
    }
    this.changed(this.list())
  }
}
