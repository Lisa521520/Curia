import { expect, it, vi } from 'vitest'
import { RpcError } from '@antumi/protocol'
vi.hoisted(() => {
  vi.stubGlobal('window', { antumi: undefined, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) })
  vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel' })
})
const { gitPanelFailure } = await import('./GitPanel')

it('does not suggest filing a product issue for a non-Git directory', () => {
  expect(gitPanelFailure(new RpcError('这个目录不是 Git 工作区。', -32000, 'repo-not-git'))).toEqual({
    message: '这个目录不是 Git 工作区。', reportable: false
  })
  expect(gitPanelFailure(new Error('unexpected'))).toEqual({ message: 'unexpected', reportable: true })
})
