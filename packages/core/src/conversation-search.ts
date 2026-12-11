// Modified for Curia; see MODIFICATIONS.md.
import { maskedCredentialText } from '@antumi/protocol'

const BEFORE = 20
const AFTER = 60

// The match with a little context either side, on one line.
export function searchSnippet(text: string, query: string): string {
  // Detect on the complete original message, including multiline private keys. A clipped
  // fragment can contain credential characters but not their identifying prefix. Flatten the
  // display using the original whitespace runs so matches still use original query offsets.
  const masked = maskedCredentialText(text)
  const words: string[] = [], shown: string[] = []
  for (const match of text.matchAll(/\S+/g)) {
    words.push(match[0])
    shown.push(masked.slice(match.index, match.index + match[0].length))
  }
  const flat = words.join(' ')
  const display = shown.join(' ')
  const needle = query.replace(/\s+/g, ' ')
  const at = Math.max(0, flat.toLowerCase().indexOf(needle.toLowerCase()))
  const start = Math.max(0, at - BEFORE)
  const end = Math.min(flat.length, at + needle.length + AFTER)
  return `${start > 0 ? '…' : ''}${display.slice(start, end)}${end < flat.length ? '…' : ''}`
}
