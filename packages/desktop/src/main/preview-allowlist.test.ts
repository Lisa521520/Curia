import { beforeEach, describe, expect, it } from 'vitest'
import { allowPreviewDir, previewPathAllowed, resetPreviewAllowlist } from './preview-allowlist'

beforeEach(() => resetPreviewAllowlist())

describe('the preview path allowlist', () => {
  it('serves a file only within a directory the renderer has shown', () => {
    allowPreviewDir('/work/app/docs')
    expect(previewPathAllowed('/work/app/docs/page.html')).toBe(true)
    expect(previewPathAllowed('/work/app/docs/img/logo.png')).toBe(true)
    expect(previewPathAllowed('/work/app/other/secret.txt')).toBe(false)
    expect(previewPathAllowed('/etc/passwd')).toBe(false)
  })

  it('refuses an arbitrary absolute path nothing was shown from', () => {
    expect(previewPathAllowed('/home/me/.antumi-lite/core.json')).toBe(false)
    allowPreviewDir('/work/app')
    expect(previewPathAllowed('/home/me/.antumi-lite/core.json')).toBe(false)
  })

  it('never serves a config or key file even beside a shown one', () => {
    allowPreviewDir('/home/me/.antumi-lite')
    expect(previewPathAllowed('/home/me/.antumi-lite/core.json')).toBe(false)
    expect(previewPathAllowed('/home/me/.antumi-lite/credentials.json')).toBe(false)
    expect(previewPathAllowed('/home/me/.antumi-lite/attachments/pic.png')).toBe(true)
  })

  it('ignores a relative directory and bounds how many it keeps', () => {
    allowPreviewDir('relative/dir')
    expect(previewPathAllowed('relative/dir/file.txt')).toBe(false)
    for (let i = 0; i < 1100; i++) allowPreviewDir(`/work/p${i}`)
    expect(previewPathAllowed('/work/p0/file.txt')).toBe(false)
    expect(previewPathAllowed('/work/p1099/file.txt')).toBe(true)
  })
})