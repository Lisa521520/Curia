import { EventEmitter } from 'node:events'
import { existsSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BrowserDownload } from '@antumi/protocol'
import { BrowserDownloads, reserveDownloadPath } from './browser-downloads'

class Download extends EventEmitter {
  savePath = ''
  received = 0
  total = 100
  cancelled = false
  emitOnCancel = true
  getFilename() { return 'report.csv' }
  getURL() { return 'https://example.test/report' }
  getReceivedBytes() { return this.received }
  getTotalBytes() { return this.total }
  isPaused() { return false }
  setSavePath(file: string) { this.savePath = file }
  cancel() { this.cancelled = true; if (this.emitOnCancel) this.emit('done', {}, 'cancelled') }
}

describe('browser downloads', () => {
  let directory: string
  let downloads: BrowserDownloads
  let events: BrowserDownload[][]
  let extras: BrowserDownloads[]
  const tab = { id: '8a0b5f7c-5b0e-4e8d-9d1e-0c1c2b3a4d5e', conversationId: null }
  beforeEach(() => {
    directory = mkdtempSync(path.join(tmpdir(), 'antumi-downloads-'))
    events = []
    extras = []
    downloads = new BrowserDownloads(directory, (records) => events.push(records))
  })
  afterEach(async () => {
    await Promise.all([...extras.map((extra) => extra.dispose()), downloads.dispose()])
    rmSync(directory, { recursive: true, force: true })
  })

  it('reserves safe unique names without overwriting existing files', () => {
    writeFileSync(path.join(directory, 'report.csv'), 'existing')
    expect(reserveDownloadPath(directory, '../report.csv')).toBe(path.join(directory, 'report (1).csv'))
    expect(reserveDownloadPath(directory, '..\\report.csv')).toBe(path.join(directory, 'report (2).csv'))
    expect(readFileSync(path.join(directory, 'report.csv'), 'utf8')).toBe('existing')
    expect(path.basename(reserveDownloadPath(directory, 'CON.txt'))).toBe('download-CON.txt')
    expect(Buffer.byteLength(path.basename(reserveDownloadPath(directory, '报告'.repeat(150))))).toBeLessThanOrEqual(180)
  })

  it('tracks progress and completion, and checks that completed files still exist', async () => {
    const item = new Download()
    downloads.start(item, tab)
    const id = downloads.list()[0]!.id
    item.received = 40; item.emit('updated', {}, 'progressing')
    expect(downloads.list()[0]).toMatchObject({ receivedBytes: 40, totalBytes: 100, state: 'progressing', finishedAt: null })
    expect(downloads.list()[0]?.syncing).toBeUndefined()
    await expect(downloads.completedPath(id)).rejects.toMatchObject({ reason: 'browser-download-incomplete' })
    item.received = 100; writeFileSync(item.savePath, 'downloaded'); item.emit('done', {}, 'completed')
    expect(events.at(-1)?.[0]).toMatchObject({ state: 'completed', receivedBytes: 100 })
    // No mirror: a completed download is finished at once, with nothing to sync.
    expect(downloads.list()[0]?.syncing).toBeUndefined()
    expect(existsSync(item.savePath)).toBe(true)
    expect(await downloads.completedPath(id)).toBe(item.savePath)
    rmSync(item.savePath)
    await expect(downloads.completedPath(id)).rejects.toMatchObject({ reason: 'browser-download-missing' })
    expect(() => downloads.cancel(id)).toThrow('下载已经结束')
  })

  it('on a server, completes once the file is there and names it by its path there', async () => {
    const mirrored: string[] = []
    let release: (path: string | null) => void = () => {}
    const remote = new BrowserDownloads(directory, (records) => events.push(records), (local) => {
      mirrored.push(local)
      return new Promise((resolve) => { release = resolve })
    })
    const item = new Download()
    remote.start(item, tab)
    const id = remote.list()[0]!.id
    item.received = 100; writeFileSync(item.savePath, 'downloaded'); item.emit('done', {}, 'completed')
    expect(mirrored).toEqual([item.savePath])
    expect(remote.list()[0]).toMatchObject({ state: 'progressing', finishedAt: null, syncing: true })
    expect(events.at(-1)?.[0]).toMatchObject({ state: 'progressing', finishedAt: null, syncing: true })
    // Nothing is left to cancel while the copy runs, and the file is not openable until it lands.
    const refusal = (() => { try { remote.cancel(id); return null } catch (error) { return error } })()
    expect(refusal).toMatchObject({ name: 'HostError', reason: 'browser-download-syncing', message: '文件已下载完成，正在同步到电脑' })
    await expect(remote.completedPath(id)).rejects.toMatchObject({ reason: 'browser-download-incomplete' })
    release('/home/dev/.antumi/downloads/x/report.csv')
    await vi.waitFor(() => expect(remote.list()[0]).toMatchObject({ state: 'completed', path: '/home/dev/.antumi/downloads/x/report.csv' }))
    expect(remote.list()[0]?.syncing).toBeUndefined()
    expect(() => remote.cancel(id)).toThrow('下载已经结束')
    // Opened here from the copy here.
    expect(await remote.completedPath(id)).toBe(item.savePath)

    const failed = new Download()
    remote.start(failed, tab)
    failed.received = 100; writeFileSync(failed.savePath, 'x'); failed.emit('done', {}, 'completed')
    expect(remote.list()[0]).toMatchObject({ state: 'progressing', finishedAt: null, syncing: true })
    release(null)
    await vi.waitFor(() => expect(remote.list()[0]).toMatchObject({ state: 'interrupted' }))
    expect(remote.list()[0]?.syncing).toBeUndefined()
    expect(remote.list()[0]?.finishedAt).not.toBeNull()
    // The complete file stays here even though it could not be put where core reads it.
    expect(existsSync(failed.savePath)).toBe(true)
    expect(readFileSync(failed.savePath, 'utf8')).toBe('x')
    await remote.dispose()
  })

  it('clears syncing and interrupts when the copy to the server fails', async () => {
    const remote = new BrowserDownloads(directory, (records) => events.push(records), () => Promise.reject(new Error('offline')))
    const item = new Download()
    remote.start(item, tab)
    item.received = 100; writeFileSync(item.savePath, 'downloaded'); item.emit('done', {}, 'completed')
    expect(remote.list()[0]).toMatchObject({ state: 'progressing', finishedAt: null, syncing: true })
    await vi.waitFor(() => expect(remote.list()[0]).toMatchObject({ state: 'interrupted' }))
    expect(remote.list()[0]?.syncing).toBeUndefined()
    expect(remote.list()[0]?.finishedAt).not.toBeNull()
    // The complete file stays here even though it could not be put where core reads it.
    expect(existsSync(item.savePath)).toBe(true)
    await remote.dispose()
  })

  it('cancels active downloads and retains their records', () => {
    const item = new Download()
    downloads.start(item, tab)
    const id = downloads.list()[0]!.id
    downloads.cancel(id)
    expect(downloads.list()[0]).toMatchObject({ state: 'cancelled', tabId: tab.id })
    expect(downloads.list()[0]?.finishedAt).not.toBeNull()
    expect(() => downloads.cancel('missing')).toThrow('找不到此下载记录')
  })

  it('removes partial bytes when a download is cancelled, freeing its name for the next one', async () => {
    const item = new Download()
    downloads.start(item, tab)
    const id = downloads.list()[0]!.id
    writeFileSync(item.savePath, 'half a report')
    item.received = 40
    downloads.cancel(id)
    expect(downloads.list()[0]).toMatchObject({ state: 'cancelled', receivedBytes: 40 })
    expect(downloads.list()[0]?.finishedAt).not.toBeNull()
    await vi.waitFor(() => expect(existsSync(item.savePath)).toBe(false))
    await expect(downloads.completedPath(id)).rejects.toMatchObject({ reason: 'browser-download-incomplete' })
    const next = new Download()
    downloads.start(next, tab)
    expect(next.savePath).toBe(item.savePath)
  })

  it('removes partial bytes when a download is interrupted', async () => {
    const item = new Download()
    downloads.start(item, tab)
    const id = downloads.list()[0]!.id
    writeFileSync(item.savePath, 'half a report')
    item.received = 40
    item.emit('done', {}, 'interrupted')
    expect(downloads.list()[0]).toMatchObject({ state: 'interrupted', receivedBytes: 40 })
    expect(downloads.list()[0]?.finishedAt).not.toBeNull()
    await vi.waitFor(() => expect(existsSync(item.savePath)).toBe(false))
    await expect(downloads.completedPath(id)).rejects.toMatchObject({ reason: 'browser-download-incomplete' })
  })

  it('saves two downloads of the same name side by side', () => {
    const first = new Download()
    const second = new Download()
    downloads.start(first, tab)
    downloads.start(second, tab)
    expect([path.basename(first.savePath), path.basename(second.savePath)]).toEqual(['report.csv', 'report (1).csv'])
    expect(downloads.list().map((record) => record.filename)).toEqual(['report (1).csv', 'report.csv'])
  })

  it('removes the empty file reserved for a download that never came', async () => {
    const item = new Download()
    downloads.start(item, tab)
    expect(existsSync(item.savePath)).toBe(true)
    downloads.cancel(downloads.list()[0]!.id)
    await vi.waitFor(() => expect(existsSync(item.savePath)).toBe(false))
  })

  it('frees a cancelled name at once while the partial file is still being removed', async () => {
    let release: (() => void) | null = null
    const removed: string[] = []
    const custom = new BrowserDownloads(directory, (records) => events.push(records), null, {
      remove: (file) => {
        removed.push(file)
        return new Promise((resolve) => { release = () => { rmSync(file, { force: true }); resolve() } })
      },
    })
    extras.push(custom)
    const item = new Download()
    custom.start(item, tab)
    writeFileSync(item.savePath, 'half a report')
    item.received = 40
    custom.cancel(custom.list()[0]!.id)
    expect(custom.list()[0]).toMatchObject({ state: 'cancelled', receivedBytes: 40 })
    // The bytes have left the final name, though their removal has not finished.
    expect(existsSync(item.savePath)).toBe(false)
    await vi.waitFor(() => expect(release).not.toBeNull())
    expect(removed).toHaveLength(1)
    expect(existsSync(removed[0]!)).toBe(true)

    // The next download of the same name takes the original name, not "(1)".
    const next = new Download()
    custom.start(next, tab)
    expect(next.savePath).toBe(item.savePath)
    expect(path.basename(next.savePath)).toBe('report.csv')
    writeFileSync(next.savePath, 'the whole report')
    release!()
    await vi.waitFor(() => expect(existsSync(removed[0]!)).toBe(false))
    // The old removal cannot touch the new download's file.
    expect(readFileSync(next.savePath, 'utf8')).toBe('the whole report')
    // Finish it so teardown does not start another removal the held fake never releases.
    next.received = 100
    next.emit('done', {}, 'completed')
  })

  it('reports a partial file it could not remove and retries on the next download', async () => {
    const warns: Array<{ message: string; error: unknown }> = []
    const removed: string[] = []
    let failures = 1
    const custom = new BrowserDownloads(directory, (records) => events.push(records), null, {
      remove: async (file) => {
        removed.push(file)
        if (failures-- > 0) throw new Error('file is busy')
        rmSync(file, { force: true })
      },
      warn: (message, error) => warns.push({ message, error }),
    })
    extras.push(custom)
    const item = new Download()
    custom.start(item, tab)
    writeFileSync(item.savePath, 'half a report')
    custom.cancel(custom.list()[0]!.id)
    await vi.waitFor(() => expect(warns).toHaveLength(1))
    expect(warns[0]!.message).toContain('could not remove an unfinished download')
    expect(warns[0]!.error).toMatchObject({ message: 'file is busy' })
    // The failed removal stays aside under its trash name, not under the name a new download takes.
    expect(existsSync(removed[0]!)).toBe(true)
    expect(existsSync(item.savePath)).toBe(false)
    expect(custom.list()[0]).toMatchObject({ state: 'cancelled' })

    const next = new Download()
    custom.start(next, tab)
    expect(next.savePath).toBe(item.savePath)
    await vi.waitFor(() => expect(existsSync(removed[0]!)).toBe(false))
    expect(removed).toHaveLength(2)
    writeFileSync(next.savePath, 'fresh')
    next.emit('done', {}, 'completed')
    expect(custom.list()[0]).toMatchObject({ state: 'completed', finishedAt: expect.any(Number) })
    expect(readFileSync(next.savePath, 'utf8')).toBe('fresh')
  })

  it('keeps a partial file the OS would not release and moves it aside before the next download', async () => {
    const warns: Array<{ message: string; error: unknown }> = []
    const removed: string[] = []
    let locked = true
    const custom = new BrowserDownloads(directory, (records) => events.push(records), null, {
      quarantine: (from, to) => {
        if (locked) throw Object.assign(new Error('file is busy'), { code: 'EBUSY' })
        renameSync(from, to)
      },
      remove: async (file) => { removed.push(file); rmSync(file, { force: true }) },
      warn: (message, error) => warns.push({ message, error }),
    })
    extras.push(custom)
    const item = new Download()
    custom.start(item, tab)
    writeFileSync(item.savePath, 'half a report')
    custom.cancel(custom.list()[0]!.id)
    await vi.waitFor(() => expect(warns).toHaveLength(1))
    expect(warns[0]!.message).toContain('could not move an unfinished download aside')
    expect(custom.list()[0]).toMatchObject({ state: 'cancelled' })
    // Nothing was deleted while the OS still held the partial file.
    expect(readFileSync(item.savePath, 'utf8')).toBe('half a report')

    // A later download of the same name first retries moving the old partial aside.
    locked = false
    const next = new Download()
    custom.start(next, tab)
    expect(next.savePath).toBe(item.savePath)
    expect(readFileSync(next.savePath, 'utf8')).toBe('')
    await vi.waitFor(() => expect(removed).toHaveLength(1))
    expect(existsSync(removed[0]!)).toBe(false)
  })

  it('never moves aside a different file that took a locked partial file name', async () => {
    let locked = true
    const custom = new BrowserDownloads(directory, (records) => events.push(records), null, {
      quarantine: (from, to) => {
        if (locked) throw Object.assign(new Error('file is busy'), { code: 'EBUSY' })
        renameSync(from, to)
      },
      warn: () => {},
    })
    extras.push(custom)
    const item = new Download()
    custom.start(item, tab)
    writeFileSync(item.savePath, 'half a report')
    custom.cancel(custom.list()[0]!.id)
    // The user removed the stuck partial and put their own file under that name.
    const replacement = path.join(directory, 'user-download.tmp')
    writeFileSync(replacement, 'user file')
    rmSync(item.savePath)
    renameSync(replacement, item.savePath)
    locked = false
    const next = new Download()
    custom.start(next, tab)
    expect(next.savePath).toBe(path.join(directory, 'report (1).csv'))
    expect(readFileSync(item.savePath, 'utf8')).toBe('user file')
  })

  it('keeps active entries when trimming finished history', () => {
    downloads.start(new Download(), tab)
    for (let index = 0; index < 105; index++) { const item = new Download(); downloads.start(item, tab); item.emit('done', {}, 'interrupted') }
    expect(downloads.list()).toHaveLength(101)
    expect(downloads.list().filter((record) => record.finishedAt === null)).toHaveLength(1)
  })

  it('cancels and removes an unfinished download when the app quits', async () => {
    const item = new Download()
    downloads.start(item, tab)
    const id = downloads.list()[0]!.id
    writeFileSync(item.savePath, 'half a report')
    item.received = 40
    await downloads.dispose()
    expect(item.cancelled).toBe(true)
    expect(existsSync(item.savePath)).toBe(false)
    expect(readdirSync(directory)).toEqual([])
    expect(downloads.list().filter((record) => record.finishedAt === null)).toHaveLength(0)
    expect(downloads.list()[0]).toMatchObject({ id, state: 'cancelled' })
    // The name is free again for the next download.
    const next = new Download()
    downloads.start(next, tab)
    expect(next.savePath).toBe(item.savePath)
  })

  it('cleans up even when cancelling the source does not report done', async () => {
    const item = new Download()
    item.emitOnCancel = false
    downloads.start(item, tab)
    writeFileSync(item.savePath, 'half a report')
    await downloads.dispose()
    expect(item.cancelled).toBe(true)
    expect(existsSync(item.savePath)).toBe(false)
    expect(readdirSync(directory)).toEqual([])
    expect(downloads.list()[0]).toMatchObject({ state: 'cancelled', finishedAt: expect.any(Number) })
    // A late done after quit must not remove a new download's file that took the same name.
    const next = new Download()
    downloads.start(next, tab)
    expect(next.savePath).toBe(item.savePath)
    writeFileSync(next.savePath, 'fresh')
    item.emit('done', {}, 'cancelled')
    expect(readFileSync(next.savePath, 'utf8')).toBe('fresh')
  })

  it('waits for a partial file removal already running when disposed', async () => {
    let release: (() => void) | null = null
    const removed: string[] = []
    const custom = new BrowserDownloads(directory, (records) => events.push(records), null, {
      remove: (file) => {
        removed.push(file)
        return new Promise((resolve) => { release = () => { rmSync(file, { force: true }); resolve() } })
      },
    })
    extras.push(custom)
    const item = new Download()
    custom.start(item, tab)
    writeFileSync(item.savePath, 'half a report')
    custom.cancel(custom.list()[0]!.id)
    let disposed = false
    const disposing = custom.dispose().then(() => { disposed = true })
    await vi.waitFor(() => expect(release).not.toBeNull())
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(disposed).toBe(false)
    expect(existsSync(removed[0]!)).toBe(true)
    release!()
    await disposing
    expect(disposed).toBe(true)
    expect(existsSync(removed[0]!)).toBe(false)
    expect(readdirSync(directory)).toEqual([])
  })

  it('retries a quarantined partial file on dispose', async () => {
    const warns: Array<{ message: string; error: unknown }> = []
    const removed: string[] = []
    let failures = 1
    const custom = new BrowserDownloads(directory, (records) => events.push(records), null, {
      remove: async (file) => {
        removed.push(file)
        if (failures-- > 0) throw new Error('file is busy')
        rmSync(file, { force: true })
      },
      warn: (message, error) => warns.push({ message, error }),
    })
    extras.push(custom)
    const item = new Download()
    custom.start(item, tab)
    writeFileSync(item.savePath, 'half a report')
    custom.cancel(custom.list()[0]!.id)
    await vi.waitFor(() => expect(warns).toHaveLength(1))
    const trash = removed[0]!
    expect(path.basename(trash)).toMatch(/^\.curia-deleting-/)
    expect(existsSync(trash)).toBe(true)
    await custom.dispose()
    expect(existsSync(trash)).toBe(false)
    expect(removed).toHaveLength(2)
    expect(readdirSync(directory)).toEqual([])
  })

  it('retries moving a partial file aside when the source reports cancellation late', async () => {
    let locked = true
    const removed: string[] = []
    const custom = new BrowserDownloads(directory, (records) => events.push(records), null, {
      quarantine: (from, to) => {
        if (locked) throw Object.assign(new Error('file is busy'), { code: 'EBUSY' })
        renameSync(from, to)
      },
      remove: async (file) => { removed.push(file); rmSync(file, { force: true }) },
      warn: () => {},
    })
    extras.push(custom)
    const item = new Download()
    item.emitOnCancel = false
    custom.start(item, tab)
    writeFileSync(item.savePath, 'half a report')
    await custom.dispose()
    // The OS still held the file while quitting, so it stayed under its name for now.
    expect(existsSync(item.savePath)).toBe(true)
    expect(custom.list()[0]).toMatchObject({ state: 'cancelled' })
    locked = false
    item.emit('done', {}, 'cancelled')
    await vi.waitFor(() => expect(existsSync(item.savePath)).toBe(false))
    await vi.waitFor(() => expect(removed).toHaveLength(1))
    await vi.waitFor(() => expect(existsSync(removed[0]!)).toBe(false))
  })

  it('keeps a completed file while removing an unfinished download on dispose', async () => {
    const finished = new Download()
    downloads.start(finished, tab)
    writeFileSync(finished.savePath, 'downloaded')
    finished.received = 100
    finished.emit('done', {}, 'completed')
    const active = new Download()
    downloads.start(active, tab)
    writeFileSync(active.savePath, 'half a report')
    expect(active.savePath).not.toBe(finished.savePath)
    await downloads.dispose()
    expect(readFileSync(finished.savePath, 'utf8')).toBe('downloaded')
    expect(existsSync(active.savePath)).toBe(false)
    expect(readdirSync(directory)).toEqual(['report.csv'])
    expect(downloads.list().map((record) => record.state)).toEqual(['cancelled', 'completed'])
  })
})
