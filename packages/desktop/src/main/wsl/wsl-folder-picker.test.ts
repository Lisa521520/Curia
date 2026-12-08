import { describe, expect, it, vi } from 'vitest'
import { localWindowsFolderStart } from './wsl-folder-picker'

const windowsHome = 'C:\\Users\\me'
const ubuntuHome = '\\\\wsl.localhost\\Ubuntu-24.04\\home\\dev'
const distro = (name: string, isDefault: boolean) => ({ name, isDefault, state: 'Running', version: 2 as const })

describe('local Windows folder picker', () => {
  it('uses the installed default distro and actual Linux home', async () => {
    const home = vi.fn(async () => '/home/dev')
    const list = async () => ({ status: 'ok' as const, distros: [distro('Debian', false), distro('Ubuntu-24.04', true)] })
    expect(await localWindowsFolderStart('wsl', windowsHome, windowsHome, { list, home })).toBe(ubuntuHome)
    expect(home).toHaveBeenCalledWith('Ubuntu-24.04')
  })

  it('reopens a recent WSL path when that distro is still installed', async () => {
    const home = vi.fn(async () => '/home/dev')
    const list = async () => ({ status: 'ok' as const, distros: [distro('Ubuntu-24.04', true)] })
    expect(await localWindowsFolderStart('wsl', ubuntuHome + '\\projects', windowsHome, { list, home })).toBe(ubuntuHome + '\\projects')
    expect(home).not.toHaveBeenCalled()
  })

  it('does not query or reopen WSL when choosing a Windows folder', async () => {
    const list = vi.fn(async () => ({ status: 'unavailable' as const }))
    const home = vi.fn(async () => null)
    expect(await localWindowsFolderStart('windows', ubuntuHome, windowsHome, { list, home })).toBe(windowsHome)
    expect(await localWindowsFolderStart('windows', 'D:\\work', windowsHome, { list, home })).toBe('D:\\work')
    expect(list).not.toHaveBeenCalled()
    expect(home).not.toHaveBeenCalled()
  })

  it('does not invent a distro; opens its root if obtaining its home fails', async () => {
    const home = async () => null
    expect(await localWindowsFolderStart('wsl', null, windowsHome, { list: async () => ({ status: 'unavailable' }), home })).toBeNull()
    expect(await localWindowsFolderStart('wsl', ubuntuHome, windowsHome, { list: async () => ({ status: 'ok', distros: [distro('Debian', true)] }), home })).toBe('\\\\wsl.localhost\\Debian\\')
  })
})
