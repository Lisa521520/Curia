// Modified for Curia; see MODIFICATIONS.md.
import { describe, expect, it } from 'vitest'
import { parsePhoneFrame } from './phone-frame'

describe('a phone’s JSON-RPC frame', () => {
  it.each(['null', 'true', 'false', '0', '1', '"text"', '[]', '[{"jsonrpc":"2.0","id":1,"method":"x"}]'])('refuses the non-object JSON %s without throwing', (text) => {
    expect(parsePhoneFrame(text)).toBeNull()
  })

  it.each(['', '{', '{"id":1', 'not json'])('refuses the malformed JSON %s without throwing', (text) => {
    expect(parsePhoneFrame(text)).toBeNull()
  })

  it('keeps a JSON-RPC request whole and tracks its id', () => {
    const text = JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'conversations.list', params: { limit: 20 } })
    expect(parsePhoneFrame(text)).toEqual({ frame: JSON.parse(text), id: 7 })
  })

  it('tracks string ids and forwards notifications and responses untracked', () => {
    expect(parsePhoneFrame('{"jsonrpc":"2.0","id":"abc","method":"conversations.list"}')).toMatchObject({ id: 'abc' })
    expect(parsePhoneFrame('{"jsonrpc":"2.0","method":"conversations.changed","params":{}}')).toMatchObject({ id: null })
    expect(parsePhoneFrame('{"jsonrpc":"2.0","id":3,"result":{}}')).toMatchObject({ id: 3 })
    expect(parsePhoneFrame('{"jsonrpc":"2.0","id":null,"error":{"code":-32600,"message":"bad"}}')).toMatchObject({ id: null })
  })

  it.each([
    '{"jsonrpc":"2.0","id":{},"method":"x"}',
    '{"jsonrpc":"2.0","id":[],"method":"x"}',
    '{"jsonrpc":"2.0","id":true,"method":"x"}',
    '{"jsonrpc":"2.0","id":1,"method":42}',
    '{"jsonrpc":"2.0","id":1,"method":null}',
    '{"jsonrpc":"1.0","id":1,"method":"x"}',
    '{"jsonrpc":2,"id":1,"method":"x"}'
  ])('refuses an ill-typed protocol field: %s', (text) => {
    expect(parsePhoneFrame(text)).toBeNull()
  })

  it('never throws on arbitrary input', () => {
    for (const text of ['undefined', 'NaN', '{"__proto__":{"id":1}}', '{"id":1}', '{}', '{"jsonrpc":"2.0","id":1,"method":"x","params":null}']) {
      expect(() => parsePhoneFrame(text)).not.toThrow()
    }
  })
})
