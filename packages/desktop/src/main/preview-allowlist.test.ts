import { resolve as absolute } from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { allowPreviewDir, previewPathAllowed, resetPreviewAllowlist } from './preview-allowlist'

beforeEach(() => resetPreviewAllowlist())

describe('the preview path allowlist', () => {
  it('serves a file only within a directory the renderer has shown', () => {
    allowPreviewDir(absolute('/work/app/docs'))
    expect(previewPathAllowed(absolute('/work/app/docs/page.html'))).toBe(true)
    expect(previewPathAllowed(absolute('/work/app/docs/img/logo.png'))).toBe(true)
    expect(previewPathAllowed(absolute('/work/app/other/secret.txt'))).toBe(false)
    expect(previewPathAllowed(absolute('/etc/passwd'))).toBe(false)
  })

  it('refuses an arbitrary absolute path nothing was shown from', () => {
    expect(previewPathAllowed(absolute('/home/me/.antumi-lite/core.json'))).toBe(false)
    allowPreviewDir(absolute('/work/app'))
    expect(previewPathAllowed(absolute('/home/me/.antumi-lite/core.json'))).toBe(false)
  })

  it('never serves a config or key file even beside a shown one', () => {
    allowPreviewDir(absolute('/home/me/.antumi-lite'))
    expect(previewPathAllowed(absolute('/home/me/.antumi-lite/core.json'))).toBe(false)
    expect(previewPathAllowed(absolute('/home/me/.antumi-lite/credentials.json'))).toBe(false)
    expect(previewPathAllowed(absolute('/home/me/.antumi-lite/attachments/pic.png'))).toBe(true)
  })

  it('ignores a relative directory and bounds how many it keeps', () => {
    allowPreviewDir('relative/dir')
    expect(previewPathAllowed('relative/dir/file.txt')).toBe(false)
    for (let i = 0; i < 1100; i++) allowPreviewDir(absolute(`/work/p${i}`))
    expect(previewPathAllowed(absolute('/work/p0/file.txt'))).toBe(false)
    expect(previewPathAllowed(absolute('/work/p1099/file.txt'))).toBe(true)
  })
})
