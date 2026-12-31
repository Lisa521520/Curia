import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ResolvedFile } from '@antumi/protocol'
import { backendAccess } from '../desktop-bridge'
import { OpenWithButton } from './OpenWithButton'

vi.hoisted(() => {
  vi.stubGlobal('window', { antumi: undefined, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) })
  vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel' })
})

const remoteFile: ResolvedFile = { path: '/srv/repo/README.md', relative: 'README.md', root: '/srv/repo', kind: 'file' }

async function useRemote(remote: boolean): Promise<void> {
  Reflect.set(window, 'antumi', remote ? { backendAccess: async () => ({ where: null, filesHere: false }), openFile: async () => '' } : undefined)
  await backendAccess()
}

afterEach(() => useRemote(false))

describe('OpenWithButton on a remote backend', () => {
  it('offers to save a local copy and hides the empty app menu', async () => {
    await useRemote(true)
    const html = renderToStaticMarkup(createElement(OpenWithButton, { file: remoteFile }))
    expect(html).toContain('保存副本并打开')
    expect(html).not.toContain('用默认应用打开')
    expect(html).not.toContain('open-with-more')
  })

  it('keeps the default-app wording for files this machine can reach', async () => {
    await useRemote(false)
    const html = renderToStaticMarkup(createElement(OpenWithButton, { file: remoteFile }))
    expect(html).toContain('用默认应用打开')
    expect(html).not.toContain('保存副本并打开')
  })
})
