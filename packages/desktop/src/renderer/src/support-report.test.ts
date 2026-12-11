// Modified for Curia; see MODIFICATIONS.md.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { closeContactAuthor, contactAuthor, useContactAuthor } from './contact-author'
import { githubIssueUrl, supportError, supportReport } from './support-report'
import { ContactReportDialog, SupportActions } from './components/ContactAuthor'

afterEach(() => { closeContactAuthor(); vi.unstubAllGlobals() })

describe('problem details shared with the author', () => {
  it.each([
    'Authorization: Bearer sensitive-value\nRequest failed',
    'Cookie: session=sensitive-value; other=private\nRequest failed',
    '{"api_key": "sensitive-value with spaces", "error": "failed"}',
    'API_KEY=sensitive-value request failed',
    'https://example.test/api?access_token=sensitive-value&retry=1',
    'https://username:sensitive-value@example.test/api',
    'password: "sensitive-value"',
    'Bearer sensitive-value',
    '-----BEGIN PRIVATE KEY-----\nsensitive-value\n-----END PRIVATE KEY-----',
    '-----BEGIN RSA PRIVATE KEY-----\nsensitive-value',
  ])('hides credentials in %s', (error) => {
    const report = supportReport(error, '0.22.0', 'darwin', 'zh-CN')
    expect(report).not.toContain('sensitive-value')
    expect(report).toContain('[redacted]')
  })
  it('hides standalone provider keys and tokens', () => {
    const secrets = ['sk-proj-abcdefghijklmnopqrstuvwxyz', 'ghp_abcdefghijklmnopqrstuvwxyz', 'xoxb-123456789012345', 'AKIAABCDEFGHIJKLMNOP', 'eyJabcdefghijk.eyJabcdefghijk.abcdefghijk']
    for (const secret of secrets) expect(supportError(`Connection failed: ${secret}`)).toBe('Connection failed: [redacted]')
  })
  it.each([
    "ENOENT: cannot open '/home/example-user/Work Folder/private-example.txt'",
    String.raw`EACCES: C:\Users\example-user\Work Folder\private-example.txt`,
    String.raw`ENOENT: "\\wsl.localhost\Ubuntu\home\example-user\private-example.txt"`,
    'Error: //server/share/example-user/private-example.txt',
    'Error reading file:///Users/example-user/private-example.txt',
    'Error opening path=%2Fhome%2Fexample-user%2Fprivate-example.txt',
    'Error opening path=C%3A%5CUsers%5Cexample-user%5Cprivate-example.txt',
    'Error reading file%3A%2F%2F%2FUsers%2Fexample-user%2Fprivate-example.txt',
    '无法读取目录：/home/example-user/private-example.txt',
    String.raw`无法读取C:\Users\example-user\private-example.txt`,
    String.raw`{"file":"\/home\/example-user\/private-example.txt"}`,
    'Error reading ~/example-user/private-example.txt',
    '{"error":"ENOENT","file":"/Users/example-user/private-example.txt"}',
  ])('redacts local file and workspace paths without leaking the filename', (error) => {
    const report = supportReport(error, '0.22.3-lite.79', 'win32', 'en')
    const issue = new URL(githubIssueUrl(report, error, 'en'))
    for (const text of [report, issue.searchParams.get('environment'), issue.searchParams.get('title')]) {
      expect(text).not.toContain('example-user')
      expect(text).not.toContain('private-example')
      expect(text).toContain('[redacted-path]')
    }
  })
  it('preserves error categories, quoted-path context, and ordinary web addresses', () => {
    expect(supportError("ENOENT: open '/tmp/private-example' failed")).toBe("ENOENT: open '[redacted-path]' failed")
    expect(supportError('Cannot read /opt/private-example EACCES')).toBe('Cannot read [redacted-path] (EACCES)')
    expect(supportError('Request failed at https://example.test/api/v1')).toBe('Request failed at https://example.test/api/v1')
  })
  it('preserves useful error details and includes only the selected error and basic environment', () => {
    expect(supportReport('Connection refused at 127.0.0.1:8787', '0.22.0', 'linux', 'en')).toBe('Curia: 0.22.0\nOS: linux\nLanguage: en\n\nConnection refused at 127.0.0.1:8787')
    expect(supportReport('', null, 'linux', 'en')).toBe('Curia: unknown\nOS: linux\nLanguage: en')
    expect(supportError('x'.repeat(100_000))).toHaveLength(8_000)
  })
  it('keeps an independent redacted copy after a transient error disappears', () => {
    contactAuthor('request failed: api_key=sensitive-value')
    expect(useContactAuthor.getState().request?.error).toBe('request failed: api_key=[redacted]')
    contactAuthor()
    expect(useContactAuthor.getState().request).toEqual({ error: '' })
    closeContactAuthor()
    expect(useContactAuthor.getState().request).toBeNull()
  })
  it('prefills a GitHub issue with environment details and a redacted error, leaving reproduction steps to the user', () => {
    const error = '请求失败 & timeout #1\napi_key=sensitive-value'
    const report = supportReport(error, '0.22.0', 'darwin', 'zh-CN')
    const url = new URL(githubIssueUrl(report, error, 'zh-CN'))
    expect(url.origin + url.pathname).toBe('https://github.com/Lisa521520/Curia/issues/new')
    expect(url.searchParams.get('template')).toBe('bug_report.yml')
    expect(url.searchParams.get('title')).toBe('请求失败 & timeout #1')
    expect(url.searchParams.get('environment')).toContain('Curia: 0.22.0\nOS: darwin')
    expect(url.searchParams.has('body')).toBe(false)
    expect(url.searchParams.has('reproduction')).toBe(false)
    expect(url.searchParams.get('environment')).toContain('api_key=[redacted]')
    expect(url.href).not.toContain('sensitive-value')
  })
  it('redacts the title and sends Markdown-looking errors to the plain text environment field', () => {
    const error = 'token=private-value\n```\n# malicious heading'
    const url = new URL(githubIssueUrl(error, error, 'en'))
    expect(url.searchParams.get('title')).toBe('token=[redacted]')
    expect(url.searchParams.get('environment')).toContain('\n```\n# malicious heading')
    expect(url.href).not.toContain('private-value')
  })
  it('bounds the encoded URL for long Chinese and emoji errors and indicates truncation', () => {
    const error = '连接失败😀'.repeat(2_000)
    const url = githubIssueUrl(supportReport(error, '0.22.0', 'win32', 'zh-CN'), error, 'zh-CN')
    expect(url.length).toBeLessThanOrEqual(7_500)
    const body = new URL(url).searchParams.get('environment')
    expect(body).toContain('OS: win32')
    expect(body).toContain('错误信息已截短')
    expect(body).not.toContain('\uFFFD')
  })
  it('opens the template chooser with environment details and no invented error for permanent entries', () => {
    const url = new URL(githubIssueUrl(supportReport('', null, 'linux', 'en'), '', 'en'))
    expect(url.pathname).toBe('/Lisa521520/Curia/issues/new/choose')
    expect(url.searchParams.has('title')).toBe(false)
    expect(url.searchParams.has('template')).toBe(false)
    expect(url.searchParams.get('environment')).toBe('Curia: unknown\nOS: linux\nLanguage: en')
  })
  it('opens a local preview before offering an external issue link', () => {
    const error = 'ENOENT: /home/example-user/private-example.txt'
    const inline = renderToStaticMarkup(createElement(SupportActions, { error }))
    expect(inline).toContain('<button')
    expect(inline).not.toContain('href=')
    vi.stubGlobal('window', { antumi: { platform: 'linux' } })
    contactAuthor(error)
    const preview = renderToStaticMarkup(createElement(ContactReportDialog, { error: useContactAuthor.getState().request!.error }))
    expect(preview).toContain('<details class="contact-author-report" open=""')
    expect(preview).toContain('[redacted-path]')
    expect(preview).toContain('https://github.com/Lisa521520/Curia/issues/new?')
    expect(preview).not.toContain('private-example.txt')
    expect(preview).not.toContain('<img')
  })
})
