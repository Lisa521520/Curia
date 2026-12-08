import { describe, expect, it } from 'vitest'
import { credentialParts, maskedCredentialText, maskedCredentialTitle } from './credential-display'

describe('display-only credential masking', () => {
  it('masks documented key formats, preserving the visible prefix, and preserves source text', () => {
    const value = 'sk-faketoken01234567890123456'
    const second = 'ghp_fakecredential0123456789'
    const message = `example ${value} and ${second}`
    const parts = credentialParts(message)
    expect(parts.map((part) => part.text).join('')).toBe(message)
    const masked = maskedCredentialText(message)
    expect(masked).toContain('sk-faket')
    expect(masked).not.toContain(value)
    expect(masked).not.toContain(second)
    expect(masked.length).toBe(message.length)
    expect(maskedCredentialText('normal https://example.org/path')).toBe('normal https://example.org/path')
  })
  it('masks a key truncated at the forty-character title limit', () => {
    const title = 'x'.repeat(28) + ' sk-fake1234'
    expect(title.length).toBe(40)
    expect(maskedCredentialTitle(title)).toContain('sk-fake1***')
    expect(maskedCredentialTitle(title)).not.toContain('234')
  })
  it('masks a truncated address password but leaves a standard port unchanged', () => {
    const cropped = 'x'.repeat(12) + ' postgres://user:fakepass123'
    expect(cropped.length).toBe(40)
    expect(maskedCredentialTitle(cropped)).toBe('x'.repeat(12) + ' postgres://user:***********')
    const host = 'x'.repeat(16) + ' http://example.com:8080'
    expect(host.length).toBe(40)
    expect(maskedCredentialTitle(host)).toBe(host)
  })
  it('does not expose address passwords or private key bodies', () => {
    const text = 'postgres://user:fakepass123@localhost/demo\n-----BEGIN PRIVATE KEY-----\nexample-private-body\n-----END PRIVATE KEY-----'
    const masked = maskedCredentialText(text)
    expect(masked).toContain('postgres://user:***********@localhost/demo')
    expect(masked).toContain('-----BEGIN PRIVATE KEY-----')
    expect(masked).toContain('-----END PRIVATE KEY-----')
    expect(masked).not.toContain('example-private-body')
  })
})
