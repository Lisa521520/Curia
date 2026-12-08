import { describe, expect, it, vi } from 'vitest'
import { browseWslFolder } from './wsl-folder-browser'

const target = String.raw`\\wsl.localhost\Ubuntu-24.04\home\dev`
const fixture = () => ({
  list: vi.fn(async () => ({ status: 'ok' as const, distros: [{ name: 'Ubuntu-24.04', isDefault: true, state: 'Running', version: 2 as const }] })),
  home: vi.fn(async () => '/home/dev'),
  read: vi.fn(async () => [
    { name: 'file.txt', isDirectory: () => false, isSymbolicLink: () => false },
    { name: '.hidden', isDirectory: () => true, isSymbolicLink: () => false },
    { name: 'Documents', isDirectory: () => true, isSymbolicLink: () => false },
    { name: 'link', isDirectory: () => false, isSymbolicLink: () => true },
    { name: 'missing-link', isDirectory: () => false, isSymbolicLink: () => true }
  ]),
  isDirectory: vi.fn(async (path: string) => path === target || path.endsWith('\\link'))
})
describe('DSH-style local WSL browser', () => {
  it('finds installed distros and their actual home, without opening any directories', async () => {
    const deps = fixture()
    expect(await browseWslFolder({ kind: 'distros' }, deps)).toEqual({ kind: 'distros', distros: [{ name: 'Ubuntu-24.04', isDefault: true }] })
    expect(await browseWslFolder({ kind: 'home', distro: 'Ubuntu-24.04' }, deps)).toEqual({ kind: 'home', home: '/home/dev' })
    expect(deps.home).toHaveBeenCalledExactlyOnceWith('Ubuntu-24.04')
    expect(deps.read).not.toHaveBeenCalled()
    expect(deps.isDirectory).not.toHaveBeenCalled()
  })
  it('returns only directories, preserving hidden markers, symlink folders and the WSL UNC path', async () => {
    const deps = fixture()
    expect(await browseWslFolder({ kind: 'list', distro: 'Ubuntu-24.04', path: '/home/dev/' }, deps)).toEqual({
      kind: 'list', distro: 'Ubuntu-24.04', path: '/home/dev', target, truncated: false,
      entries: [
        { name: '.hidden', path: '/home/dev/.hidden', hidden: true },
        { name: 'Documents', path: '/home/dev/Documents', hidden: false },
        { name: 'link', path: '/home/dev/link', hidden: false }
      ]
    })
    expect(deps.read).toHaveBeenCalledExactlyOnceWith(target)
    expect(deps.isDirectory).toHaveBeenCalledWith(target + '\\link')
  })
  it('validates a chosen directory and returns the exact UNC accepted by the local backend', async () => {
    const deps = fixture()
    expect(await browseWslFolder({ kind: 'pick', distro: 'Ubuntu-24.04', path: '/home/dev' }, deps)).toEqual({ kind: 'pick', target })
    expect(await browseWslFolder({ kind: 'pick', distro: 'Ubuntu-24.04', path: '/home/dev/file.txt' }, deps)).toEqual({ kind: 'error', code: 'not-found' })
    expect(deps.read).not.toHaveBeenCalled()
  })
  it.each([
    { kind: 'shell', distro: 'Ubuntu-24.04', path: '/' },
    { kind: 'home', distro: 'Ubuntu-24.04', command: 'anything' },
    { kind: 'home', distro: '..' },
    { kind: 'list', distro: 'bad/share', path: '/home' },
    { kind: 'list', distro: 'Ubuntu-24.04', path: '/home/../etc' },
    { kind: 'list', distro: 'Ubuntu-24.04', path: 'C:\\Users' },
    { kind: 'list', distro: 'Ubuntu-24.04', path: '/home/a\\b' },
    { kind: 'list', distro: 'Ubuntu-24.04', path: '/home/a\u0000b' }
  ])('rejects malformed or out-of-contract directory requests: %j', async (request) => {
    const deps = fixture()
    expect(await browseWslFolder(request, deps)).toEqual({ kind: 'error', code: 'invalid' })
    expect(deps.list).not.toHaveBeenCalled()
    expect(deps.read).not.toHaveBeenCalled()
    expect(deps.isDirectory).not.toHaveBeenCalled()
  })
  it('does not query a distro absent from the installed list', async () => {
    const deps = fixture()
    expect(await browseWslFolder({ kind: 'list', distro: 'Unknown', path: '/' }, deps)).toEqual({ kind: 'error', code: 'not-found' })
    expect(deps.read).not.toHaveBeenCalled()
  })
  it('reports access errors without returning uncontrolled host text', async () => {
    const deps = fixture()
    deps.read.mockRejectedValueOnce(Object.assign(new Error('host text'), { code: 'EPERM' }))
    expect(await browseWslFolder({ kind: 'list', distro: 'Ubuntu-24.04', path: '/home/dev' }, deps)).toEqual({ kind: 'error', code: 'denied' })
  })
})
