import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  ensure: vi.fn(),
  replace: vi.fn()
}))

vi.mock('./backend', () => ({ ensureBackend: state.ensure, replaceOldDaemon: state.replace }))
vi.mock('./backend-location', () => ({ readBackendLocation: async () => ({ kind: 'local' }), writeBackendLocation: async () => {} }))

import { AppBackend } from './app-backend'

describe('AppBackend', () => {
  beforeEach(() => {
    state.ensure.mockReset()
    state.replace.mockReset()
  })

  it('tries the local backend again after a launch it could not start', async () => {
    state.ensure.mockRejectedValueOnce(new Error('could not start daemon: spawn ENOENT')).mockResolvedValueOnce(undefined)
    const backend = new AppBackend({
      locationFile: '/tmp/backend-location.json',
      privateHostFile: '/tmp/browser-host.json',
      version: '0.0.0-test',
      packaged: false,
      platform: 'win32',
      resources: '/tmp/resources',
      nodeCache: '/tmp/node-cache'
    })
    await expect(backend.start()).rejects.toThrow('could not start daemon')
    await expect(backend.start()).resolves.toBeUndefined()
    expect(state.ensure).toHaveBeenCalledTimes(2)
  })
})
