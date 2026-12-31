import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { BackendFileRead } from './linux-backend/backend-elsewhere'
import { localCopyName, openServerFileCopy, type ServerCopyActions } from './server-file-copy'

const TARGET = join(tmpdir(), 'antumi-chosen', 'report.pdf')

const serverFile = (real: string, bytes: Buffer): BackendFileRead => ({ kind: 'file', real, bytes })

function setup(options: { target?: string | null; writeError?: Error; openError?: string | Error } = {}) {
  const suggested: string[] = []
  const writes: { path: string; bytes: Buffer }[] = []
  const opened: string[] = []
  const actions: ServerCopyActions = {
    chooseTarget: async (suggestedName) => {
      suggested.push(suggestedName)
      return options.target === undefined ? TARGET : options.target
    },
    write: async (path, bytes) => {
      if (options.writeError) throw options.writeError
      writes.push({ path, bytes })
    },
    open: async (path) => {
      if (options.openError instanceof Error) throw options.openError
      opened.push(path)
      return typeof options.openError === 'string' ? options.openError : ''
    }
  }
  return { actions, suggested, writes, opened }
}

describe('localCopyName', () => {
  it('keeps the server file name where this machine allows it', () => {
    expect(localCopyName('/srv/reports/q3 summary.pdf', 'linux')).toBe('q3 summary.pdf')
    expect(localCopyName('/srv/reports/a:b?.txt', 'darwin')).toBe('a:b?.txt')
  })

  it('makes the name one Windows can save', () => {
    expect(localCopyName('/srv/reports/q3:summary?.pdf', 'win32')).toBe('q3_summary_.pdf')
    expect(localCopyName('/srv/reports/notes. ', 'win32')).toBe('notes')
    expect(localCopyName('/srv/reports/CON.txt', 'win32')).toBe('_CON.txt')
    expect(localCopyName('/srv/reports/nul', 'win32')).toBe('_nul')
  })

  it('falls back to a name when the server path has none usable', () => {
    expect(localCopyName('/', 'linux')).toBe('server-file')
    expect(localCopyName('/srv/..', 'linux')).toBe('server-file')
    expect(localCopyName('/srv/...', 'win32')).toBe('server-file')
  })
})

describe('openServerFileCopy', () => {
  it('saves the server bytes where the user chooses and opens only that copy', async () => {
    const bytes = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x00, 0xff])
    const { actions, suggested, writes, opened } = setup()
    const outcome = await openServerFileCopy(Promise.resolve(serverFile('/srv/data/real name.pdf', bytes)), actions, 'linux')
    expect(outcome).toEqual({ kind: 'opened', path: TARGET })
    expect(suggested).toEqual(['real name.pdf'])
    expect(writes).toHaveLength(1)
    expect(writes[0]?.path).toBe(TARGET)
    expect(writes[0]?.bytes.equals(bytes)).toBe(true)
    expect(opened).toEqual([TARGET])
  })

  it('asks for a target on every open instead of reusing an earlier copy', async () => {
    const first = join(tmpdir(), 'antumi-chosen', 'first.pdf')
    const second = join(tmpdir(), 'antumi-chosen', 'second.pdf')
    const targets = [first, second]
    const writes: string[] = []
    const actions: ServerCopyActions = {
      chooseTarget: async () => targets.shift() ?? null,
      write: async (path) => { writes.push(path) },
      open: async () => ''
    }
    const read = () => Promise.resolve(serverFile('/srv/report.pdf', Buffer.from('x')))
    await openServerFileCopy(read(), actions)
    await openServerFileCopy(read(), actions)
    expect(writes).toEqual([first, second])
  })

  it('does not ask where to save when the server file cannot be opened', async () => {
    const cases: readonly [BackendFileRead, string][] = [
      [{ kind: 'not-a-file' }, 'not-a-file'],
      [{ kind: 'too-large' }, 'too-large'],
      [{ kind: 'missing' }, 'unavailable'],
      [{ kind: 'unreachable', detail: 'ssh failed' }, 'unavailable']
    ]
    for (const [found, kind] of cases) {
      const { actions, suggested, writes, opened } = setup()
      expect(await openServerFileCopy(Promise.resolve(found), actions)).toEqual({ kind })
      expect(suggested).toEqual([])
      expect(writes).toEqual([])
      expect(opened).toEqual([])
    }
  })

  it('writes nothing when the user cancels the save dialog', async () => {
    const { actions, suggested, writes, opened } = setup({ target: null })
    expect(await openServerFileCopy(Promise.resolve(serverFile('/srv/report.pdf', Buffer.from('x'))), actions)).toEqual({ kind: 'canceled' })
    expect(suggested).toEqual(['report.pdf'])
    expect(writes).toEqual([])
    expect(opened).toEqual([])
  })

  it('does not write to a target that is not an absolute path', async () => {
    const { actions, writes, opened } = setup({ target: 'relative/report.pdf' })
    expect(await openServerFileCopy(Promise.resolve(serverFile('/srv/report.pdf', Buffer.from('x'))), actions)).toEqual({ kind: 'invalid-target' })
    expect(writes).toEqual([])
    expect(opened).toEqual([])
  })

  it('reports a failed write and does not open anything', async () => {
    const { actions, opened } = setup({ writeError: new Error('EACCES: permission denied') })
    expect(await openServerFileCopy(Promise.resolve(serverFile('/srv/report.pdf', Buffer.from('x'))), actions)).toEqual({
      kind: 'write-failed',
      path: TARGET,
      detail: 'EACCES: permission denied'
    })
    expect(opened).toEqual([])
  })

  it('keeps the saved path when the default app cannot open the copy', async () => {
    const failed = setup({ openError: 'No application is associated with the file' })
    expect(await openServerFileCopy(Promise.resolve(serverFile('/srv/report.pdf', Buffer.from('x'))), failed.actions)).toEqual({
      kind: 'open-failed',
      path: TARGET,
      detail: 'No application is associated with the file'
    })
    expect(failed.writes).toHaveLength(1)

    const thrown = setup({ openError: new Error('spawn failed') })
    expect(await openServerFileCopy(Promise.resolve(serverFile('/srv/report.pdf', Buffer.from('x'))), thrown.actions)).toEqual({
      kind: 'open-failed',
      path: TARGET,
      detail: 'spawn failed'
    })
  })

  it('writes the copy to the chosen path on disk', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'antumi-server-copy-'))
    try {
      const destination = join(folder, 'report.pdf')
      const bytes = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x00, 0xff])
      const opened: string[] = []
      const outcome = await openServerFileCopy(Promise.resolve(serverFile('/srv/report.pdf', bytes)), {
        chooseTarget: async () => destination,
        write: (path, data) => writeFile(path, data),
        open: async (path) => { opened.push(path); return '' }
      }, 'linux')
      expect(outcome).toEqual({ kind: 'opened', path: destination })
      expect(await readFile(destination)).toEqual(bytes)
      expect(opened).toEqual([destination])
    } finally {
      await rm(folder, { recursive: true, force: true })
    }
  })
})
