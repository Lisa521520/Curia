import { describe, expect, it } from 'vitest'
import { relativePath } from './labels'

describe('project paths in phone chat', () => {
  it('leaves URLs, unrelated paths and similar project names alone', () => {
    const text = 'https://demo.test/repo/example.ts /other/repo/example.ts /repository/file file:///repo/a /repo/'
    expect(relativePath(text, ['/repo'])).toBe(text)
  })

  it('shortens each quoted or standalone path with the most specific project', () => {
    expect(relativePath('read "/repo/src/My file" and /repo/README', ['/repo/', '/repo/src'])).toBe('read "My file" and README')
    expect(relativePath('(/private/tmp/app/a) and /private/var/work/b', ['/tmp/app', '/var/work'])).toBe('(a) and b')
  })

  it('matches Windows project drives and shares without changing the remainder', () => {
    const roots = ['C:\\My Repo\\', '\\\\host\\share']
    expect(relativePath('read "c:/my repo/Src\\File.ts" or \\\\HOST\\Share\\file', roots)).toBe('read "Src\\File.ts" or file')
    expect(relativePath('D:\\My Repo\\x C:\\My Repo2\\x', roots)).toBe('D:\\My Repo\\x C:\\My Repo2\\x')
  })
})
