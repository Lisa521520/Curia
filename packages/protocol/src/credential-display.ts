// Display-only detection of recognizable credential formats. The stored message and send/copy
// paths are untouched. Unknown formats are not guessed; never treat masking as data sanitization.
export type CredentialPart = { kind: 'text'; text: string } | { kind: 'credential'; text: string; masked: string }
type Match = { start: number; text: string; masked: string }
const mask = (value: string, keep = 0): string => value.slice(0, keep) + value.slice(keep).replace(/[^\r\n]/g, '*')

export function credentialParts(text: string): CredentialPart[] {
  const matches: Match[] = []
  const add = (start: number, value: string, masked: string) => matches.push({ start, text: value, masked })
  // Keep the entire address non-clickable while a password is hidden, so an href cannot leak it.
  for (const found of text.matchAll(/\b[a-z][a-z\d+.-]{0,15}:\/\/([^\s:/@]+):([^\s@]+)@[^\s<>"']+/gi)) {
    const prefix = found[0].indexOf('://') + 3 + found[1]!.length + 1
    const password = found[2]!
    add(found.index!, found[0], found[0].slice(0, prefix) + mask(password) + found[0].slice(prefix + password.length))
  }
  // A paired private-key boundary. Scan markers once, without searching the text repeatedly.
  let begin: { index: number; end: number; name: string } | null = null
  for (const found of text.matchAll(/^-----(BEGIN|END) ([A-Z ]*PRIVATE KEY)-----[ \t]*\r?$/gm)) {
    if (found[1] === 'BEGIN') begin = { index: found.index!, end: found.index! + found[0].length, name: found[2]! }
    else if (begin && begin.name === found[2]) {
      const stop = found.index! + found[0].length
      add(begin.index, text.slice(begin.index, stop), text.slice(begin.index, begin.end) + mask(text.slice(begin.end, found.index)) + found[0])
      begin = null
    }
  }
  const tokens = /\b(?:sk-(?:[A-Za-z0-9_-]{16,})|AIza[A-Za-z0-9_-]{30,}|(?:gh[pousr]_|github_pat_|glpat-|npm_|hf_|xox[baprs]-|sk_live_|sk_test_|rk_live_|rk_test_|whsec_)[A-Za-z0-9_-]{12,}|(?:AKIA|ASIA|LTAI|AKID)[A-Z0-9]{16,}|eyJ[A-Za-z0-9_-]{4,}\.eyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{8,})/g
  for (const found of text.matchAll(tokens)) {
    // "sk-" is also a common non-secret prefix. Match the DSH convention requiring a digit.
    if (found[0].startsWith('sk-') && !/\d/.test(found[0])) continue
    add(found.index!, found[0], mask(found[0], 8))
  }
  matches.sort((a, b) => a.start - b.start || b.text.length - a.text.length)
  const parts: CredentialPart[] = []
  let offset = 0
  for (const match of matches) {
    if (match.start < offset) continue
    if (match.start > offset) parts.push({ kind: 'text', text: text.slice(offset, match.start) })
    parts.push({ kind: 'credential', text: match.text, masked: match.masked })
    offset = match.start + match.text.length
  }
  if (offset < text.length) parts.push({ kind: 'text', text: text.slice(offset) })
  return parts
}

export function maskedCredentialText(text: string): string {
  return credentialParts(text).map((part) => part.kind === 'credential' ? part.masked : part.text).join('')
}

// Conversation titles are generated from the first forty characters of a prompt, so a token
// at the very end may be truncated short of the normal format's minimum length.
export function maskedCredentialTitle(title: string): string {
  const text = maskedCredentialText(title)
  if ([...title].length !== 40) return text
  const tokensMasked = text.replace(/\b(?:sk-|AIza|gh[pousr]_|github_pat_|glpat-|npm_|hf_|xox[baprs]-|sk_live_|sk_test_|rk_live_|rk_test_|whsec_|AKIA|ASIA|LTAI|AKID)[A-Za-z0-9_-]+$/, (value) => value.length > 8 ? mask(value, 8) : value)
  // A generated title can end before the @ and host of a credential address. Avoid masking
  // an ordinary host:port or full URL by only checking a truncated authority at the title end.
  return tokensMasked.replace(/\b([a-z][a-z\d+.-]{0,15}:\/\/[^\s:/@]+:)([^\s@/]+)(@?)$/gi, (value, prefix: string, password: string, at: string) =>
    !at && /^\d{1,5}$/.test(password) ? value : prefix + mask(password) + at)
}
