import { readdir, stat } from 'node:fs/promises'
import { posix, win32 } from 'node:path'
import { WslFolderRequest, type WslFolderResponse } from '../../shared/wsl-folder-browser'
import { listDistros, type WslAnswer, type WslDistro } from './wsl-distros'
import { runInDistro } from './wsl-command'
import { wslUncPath } from './wsl-paths'

const MAX_ENTRIES = 1200

type DirectoryEntry = { name: string; isDirectory(): boolean; isSymbolicLink(): boolean }
type BrowseDeps = {
  list(): Promise<WslAnswer<{ distros: WslDistro[] }>>
  home(distro: string): Promise<string | null>
  read(target: string): Promise<DirectoryEntry[]>
  isDirectory(target: string): Promise<boolean>
}
const defaults: BrowseDeps = {
  list: () => listDistros(),
  async home(distro) {
    const result = await runInDistro(distro, ['/usr/bin/printenv', 'HOME'], { timeoutMs: 10_000 })
    return result.code === 0 ? result.stdout.trim() : null
  },
  read: (target) => readdir(target, { withFileTypes: true }),
  isDirectory: async (target) => (await stat(target)).isDirectory()
}

function error(code: Extract<WslFolderResponse, { kind: 'error' }>['code']): WslFolderResponse {
  return { kind: 'error', code }
}

function readError(cause: unknown): WslFolderResponse {
  const code = (cause as NodeJS.ErrnoException)?.code
  return error(code === 'ENOENT' || code === 'ENOTDIR' ? 'not-found' : code === 'EACCES' || code === 'EPERM' ? 'denied' : 'unreadable')
}

const clean = (path: string) => posix.normalize(path).replace(/\/+$/, '') || '/'

export async function browseWslFolder(raw: unknown, deps: BrowseDeps = defaults): Promise<WslFolderResponse> {
  const parsed = WslFolderRequest.safeParse(raw)
  if (!parsed.success) return error('invalid')
  const request = parsed.data
  try {
    const found = await deps.list()
    if (found.status !== 'ok') return error('unavailable')
    const distros = found.distros.filter((each) => WslFolderRequest.safeParse({ kind: 'home', distro: each.name }).success)
    if (request.kind === 'distros') return { kind: 'distros', distros: distros.map(({ name, isDefault }) => ({ name, isDefault })) }
    const distro = distros.find((each) => each.name === request.distro)
    if (!distro) return error('not-found')
    if (request.kind === 'home') {
      const home = await deps.home(distro.name)
      return { kind: 'home', home: home && WslFolderRequest.safeParse({ kind: 'list', distro: distro.name, path: home }).success ? clean(home) : '/' }
    }
    const path = clean(request.path)
    // The local Windows backend consumes UNC directly. Keep WSL origin even for mounted drives.
    const target = wslUncPath(distro.name, path)
    if (!target) return error('invalid')
    if (request.kind === 'pick') {
      return await deps.isDirectory(target) ? { kind: 'pick', target } : error('not-found')
    }
    const children = await deps.read(target)
    const names: string[] = []
    for (const entry of children) {
      if (!entry.name || entry.name.includes('/') || !WslFolderRequest.safeParse({ kind: 'list', distro: distro.name, path: posix.join(path, entry.name) }).success || entry.name === '.' || entry.name === '..') continue
      if (entry.isDirectory() || (entry.isSymbolicLink() && await deps.isDirectory(win32.join(target, entry.name)).catch(() => false))) names.push(entry.name)
    }
    names.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true }))
    return { kind: 'list', distro: distro.name, path, target, truncated: names.length > MAX_ENTRIES,
      entries: names.slice(0, MAX_ENTRIES).map((name) => ({ name, path: posix.join(path, name), hidden: name.startsWith('.') })) }
  } catch (cause) {
    return readError(cause)
  }
}
