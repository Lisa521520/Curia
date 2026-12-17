import { describe, expect, it } from 'vitest'
import { projectPlace, wslDistroOfPath } from './project-remote'

const local = { running: 'local' as const, chosen: { kind: 'local' as const } }
const wslBackend = { running: 'wsl' as const, chosen: { kind: 'wsl' as const, distro: 'Ubuntu-24.04' } }
const sshBackend = { running: 'ssh' as const, chosen: { kind: 'ssh' as const, host: 'dev@box' } }

describe('project places', () => {
  it('reads the distro from a WSL share, and only from one', () => {
    expect(wslDistroOfPath('\\\\wsl.localhost\\Ubuntu-24.04\\home\\ann\\proj')).toBe('Ubuntu-24.04')
    expect(wslDistroOfPath('\\\\wsl$\\Ubuntu\\home\\ann\\proj')).toBe('Ubuntu')
    expect(wslDistroOfPath('C:\\Users\\ann\\proj')).toBeNull()
    expect(wslDistroOfPath('/home/ann/proj')).toBeNull()
  })

  it('names the backend place for every project when it runs there', () => {
    expect(projectPlace('/home/ann/proj', wslBackend)).toEqual({ kind: 'wsl', distro: 'Ubuntu-24.04' })
    expect(projectPlace('/home/ann/proj', sshBackend)).toEqual({ kind: 'ssh', host: 'dev@box' })
  })

  it('names a WSL folder opened from a local backend, and leaves local folders unnamed', () => {
    expect(projectPlace('\\\\wsl.localhost\\Ubuntu-24.04\\home\\ann\\proj', local)).toEqual({ kind: 'wsl', distro: 'Ubuntu-24.04' })
    expect(projectPlace('C:\\Users\\ann\\proj', local)).toBeNull()
    expect(projectPlace('C:\\Users\\ann\\proj', null)).toBeNull()
  })
})
