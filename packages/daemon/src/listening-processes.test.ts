import { describe, expect, it } from 'vitest'
import { stopListeningProcess, type ProcessIdentity } from './listening-processes'

const identity: ProcessIdentity = { pid: 120, parentPid: 1, startedAt: 'Mon Oct  5 10:15:30 2026', command: 'node' }

describe('stopping a listening process', () => {
  it('signals the process whose start time still matches', async () => {
    const signalled: number[] = []
    await stopListeningProcess(identity, {
      platform: 'linux',
      processes: async () => [identity],
      signal: (pid) => { signalled.push(pid) }
    })
    expect(signalled).toEqual([120])
  })

  it('refuses a pid that has been reused or is gone, and signals nothing', async () => {
    const signalled: number[] = []
    const options = { platform: 'linux' as const, signal: (pid: number) => { signalled.push(pid) } }
    await expect(stopListeningProcess(identity, { ...options, processes: async () => [{ ...identity, startedAt: 'Mon Oct  5 10:16:00 2026' }] }))
      .rejects.toThrow('port-process-changed')
    await expect(stopListeningProcess(identity, { ...options, processes: async () => [] }))
      .rejects.toThrow('port-process-changed')
    expect(signalled).toEqual([])
  })
})
