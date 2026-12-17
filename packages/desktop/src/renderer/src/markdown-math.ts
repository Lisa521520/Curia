// Modified for Curia; see MODIFICATIONS.md.
// Agents write LaTeX with the standard `\[ … \]` display and `\( … \)` inline delimiters; remark-math
// only reads `$$ … $$` and `$ … $`. Convert the former before parsing, leaving code spans, fenced
// blocks and existing dollar math working. Also:
// - keeps Markdown's escaped literal brackets (`见文献\[1\]`) as text unless the brackets clearly
//   hold a display formula or stand alone as a block;
// - leaves currency alone (`$5，另一件 $10`) instead of letting remark-math read it as math;
// - wraps bare LaTeX environments (`\begin{aligned}…\end{aligned}`, `\begin{align*}…`) and bare
//   mhchem (`\ce{…}`, `\pu{…}`) so models that omit delimiters still get typeset;
// - keeps display formulas inside blockquotes and list items in their container.
import 'katex/contrib/mhchem'

const ENVIRONMENTS = new Set([
  'aligned', 'align', 'align*', 'alignat', 'alignat*', 'alignedat', 'gathered', 'gather', 'gather*',
  'equation', 'equation*', 'cases', 'dcases', 'dcases*', 'rcases', 'matrix', 'pmatrix', 'bmatrix',
  'Bmatrix', 'vmatrix', 'Vmatrix', 'smallmatrix', 'array', 'CD', 'split',
])
// Environments KaTeX only accepts in display mode; the rest may sit inline (in a table cell, a
// bullet, or a sentence) when the author did not give them their own line.
const DISPLAY_ENVIRONMENTS = new Set(['align', 'align*', 'alignat', 'alignat*', 'gather', 'gather*', 'equation', 'equation*', 'CD', 'split'])

// A fenced code block beginning at `at` (which is a line start). Returns its inclusive end offset,
// or null when no fence opens here. An unclosed fence runs to the end of the text, as Markdown does.
function fencedEnd(source: string, at: number): number | null {
  const open = /^( {0,3})(`{3,}|~{3,})/.exec(source.slice(at))
  if (!open) return null
  const marker = open[2]!
  const char = marker[0]!
  const length = marker.length
  let pos = at + open[0].length
  while (pos < source.length && source[pos] !== '\n') pos++
  if (pos < source.length) pos++
  const close = new RegExp(`^ {0,3}${char === '`' ? '`' : '~'}{${length},}[ \\t]*\\r?$`)
  while (pos < source.length) {
    let end = pos
    while (end < source.length && source[end] !== '\n') end++
    if (close.test(source.slice(pos, end))) return end < source.length ? end + 1 : end
    pos = end < source.length ? end + 1 : end
  }
  return source.length
}

// The end (exclusive) of an inline code span starting at `at` (a run of backticks), or null when the
// run is unmatched and is just literal backticks.
function inlineCodeEnd(source: string, at: number): number | null {
  let length = 1
  while (at + length < source.length && source[at + length] === '`') length++
  let pos = at + length
  while (pos < source.length) {
    if (source[pos] !== '`') { pos++; continue }
    let run = 1
    while (pos + run < source.length && source[pos + run] === '`') run++
    if (run === length) return pos + run
    pos += run
  }
  return null
}

// The index of the backslash that closes a math span opened before `from`. A delimiter is an odd
// run of backslashes ending in the closing bracket; `\\]` (a LaTeX line break followed by `]`) is
// content, not a delimiter.
function closingDelimiter(source: string, from: number, bracket: string): number {
  for (let pos = from; pos < source.length; pos++) {
    if (source[pos] !== '\\') continue
    let run = 1
    while (pos + run < source.length && source[pos + run] === '\\') run++
    if (run % 2 === 1 && pos + run < source.length && source[pos + run] === bracket) return pos + run - 1
    pos += run - 1
  }
  return -1
}

// The end (exclusive) of a dollar math span starting at `at`, or null when none closes it.
function dollarEnd(source: string, at: number): number | null {
  const double = source[at + 1] === '$'
  const delimiter = double ? '$$' : '$'
  let pos = at + delimiter.length
  while (pos < source.length) {
    if (source[pos] === '\\') { pos += 2; continue }
    if (double) {
      if (source[pos] === '$' && source[pos + 1] === '$') return pos + 2
    } else if (source[pos] === '$') {
      return pos + 1
    } else if (source[pos] === '\n' && source[pos + 1] === '\n') {
      return null
    }
    pos++
  }
  return null
}

// The `}` matching the `{` at `open`, skipping escaped braces; -1 when it is not closed.
function matchingBrace(source: string, open: number): number {
  let depth = 0
  for (let pos = open; pos < source.length; pos++) {
    const char = source[pos]
    if (char === '\\') { pos++; continue }
    if (char === '{') depth++
    else if (char === '}' && --depth === 0) return pos
  }
  return -1
}

// `$…$` is math when it reads as an expression: a command, an operator with operands, a script,
// braces, or a plain identifier/number. Currency pairs (`$5，另一件 $10`, `$5-$10`) stay text.
function looksLikeInlineMath(content: string): boolean {
  const text = content.trim()
  if (!text) return false
  if (text.includes('\\')) return true
  if (/[\^_{}=<>]/.test(text)) return true
  if (/[\p{L}\p{N}]\s*[+\-*/]\s*[\p{L}\p{N}]/u.test(text)) return true
  if (/^[\p{L}][\p{L}\p{N}]*$/u.test(text)) return true
  return /^[0-9]+(?:\.[0-9]+)?$/.test(text)
}

// Inline `\[…\]` is only math when its content is unambiguous LaTeX (escaped brackets `\[注\]`,
// `\[0-9\]`, `\[1\]` in prose must keep their brackets).
function looksLikeInlineDisplayMath(content: string): boolean {
  const text = content.trim()
  if (!text) return false
  if (text.includes('\\')) return true
  return /[\^_{}=]/.test(text)
}

type PrefixInfo = { before: string; quote: string; indent: string; quoteDepth: number }

function linePrefixBefore(source: string, at: number): PrefixInfo | null {
  const start = source.lastIndexOf('\n', at - 1) + 1
  const before = source.slice(start, at)
  const match = /^((?: {0,3}> ?)*)([ \t]*)$/.exec(before)
  if (!match) return null
  const quote = match[1]!
  return { before, quote, indent: match[2]!, quoteDepth: (quote.match(/>/g) ?? []).length }
}

function lineSuffixAfter(source: string, end: number): string {
  let stop = source.indexOf('\n', end)
  if (stop < 0) stop = source.length
  return source.slice(end, stop)
}

// Strip the container's prefix from the lines of a display formula and trim blank edge lines.
function stripDisplayLines(raw: string, info: PrefixInfo): string[] {
  const quoteRe = info.quoteDepth > 0 ? new RegExp(`^(?: {0,3}> ?){${info.quoteDepth}}`) : null
  const lines = raw.split('\n').map((line) => {
    let out = line.replace(/\r$/, '')
    if (quoteRe) out = out.replace(quoteRe, '')
    else if (info.indent && out.startsWith(info.indent)) out = out.slice(info.indent.length)
    return out
  })
  if (lines.length > 0) lines[0] = lines[0]!.trimStart()
  if (lines.length > 0) lines[lines.length - 1] = lines[lines.length - 1]!.trimEnd()
  while (lines.length > 0 && lines[0]!.trim() === '') lines.shift()
  while (lines.length > 0 && lines[lines.length - 1]!.trim() === '') lines.pop()
  return lines
}

function fromDelimiters(source: string): string {
  let out = ''
  let pos = 0
  // Inline math is emitted as `$$…$$` on its own line text (remark-math reads that as inline math).
  // Single-dollar math breaks when its content holds an escaped `$` or another `$`; `$$` also lets
  // us space adjacent spans with a zero-width space without changing what is read. Newlines are
  // collapsed so a multi-line `\( … \)` stays inline instead of becoming a block.
  const addInlineMath = (body: string): void => {
    if (out.endsWith('$')) out += '\u200b'
    out += '$$' + body.trim().replace(/\s*\n\s*/g, ' ') + '$$'
  }
  const addMathVerbatim = (text: string): void => {
    if (out.endsWith('$')) out += '\u200b'
    out += text
  }
  const addDisplayBlock = (lines: string[], info: PrefixInfo): void => {
    const prefix = info.before
    out += '$$\n' + lines.map((line) => (line === '' ? prefix.replace(/[ \t]+$/, '') : prefix + line)).join('\n') + '\n' + prefix + '$$'
  }
  while (pos < source.length) {
    const atLineStart = pos === 0 || source[pos - 1] === '\n'
    if (atLineStart && (source[pos] === '`' || source[pos] === '~' || source[pos] === ' ')) {
      const end = fencedEnd(source, pos)
      if (end !== null) { out += source.slice(pos, end); pos = end; continue }
    }
    const char = source[pos]!
    if (char === '`') {
      const end = inlineCodeEnd(source, pos)
      if (end !== null) { out += source.slice(pos, end); pos = end; continue }
      let run = 1
      while (pos + run < source.length && source[pos + run] === '`') run++
      out += source.slice(pos, pos + run)
      pos += run
      continue
    }
    if (char === '$') {
      if (source[pos + 1] === '$') {
        const end = dollarEnd(source, pos)
        if (end !== null) { addMathVerbatim(source.slice(pos, end)); pos = end; continue }
        out += '$$'
        pos += 2
        continue
      }
      const end = dollarEnd(source, pos)
      if (end !== null) {
        const content = source.slice(pos + 1, end - 1)
        if (looksLikeInlineMath(content)) { addInlineMath(content); pos = end; continue }
      }
      // Not math (currency, a lone dollar, `$5，另一件 $10`): escape this `$` only and keep scanning,
      // so a later real `$x$` is still read as math instead of being swallowed by a currency pair.
      out += '\\$'
      pos += 1
      continue
    }
    if (char === '\\') {
      let run = 1
      while (pos + run < source.length && source[pos + run] === '\\') run++
      const odd = run % 2 === 1
      const next = source[pos + run]
      if (odd && (next === '[' || next === '(')) {
        const bracket = next === '[' ? ']' : ')'
        const close = closingDelimiter(source, pos + run + 1, bracket)
        if (close >= 0) {
          const raw = source.slice(pos + run + 1, close)
          const closeEnd = close + 2
          if (next === '(') {
            const body = raw.trim()
            if (body) { addInlineMath(body); pos = closeEnd; continue }
          } else {
            const info = linePrefixBefore(source, pos)
            const ownLine = info !== null && /^[ \t\r]*$/.test(lineSuffixAfter(source, closeEnd))
            if (ownLine && info) {
              const lines = stripDisplayLines(raw, info)
              if (lines.length > 0) { addDisplayBlock(lines, info); pos = closeEnd; continue }
            } else if (looksLikeInlineDisplayMath(raw)) {
              const body = raw.trim()
              if (body) { addInlineMath(body); pos = closeEnd; continue }
            }
          }
          // Escaped literal brackets, an empty pair, or an unclosed-by-line formula: keep the text.
          out += source.slice(pos, closeEnd)
          pos = closeEnd
          continue
        }
      }
      if (odd && source.startsWith('begin{', pos + run)) {
        const begin = /^begin\{([A-Za-z*]+)\}/.exec(source.slice(pos + run))
        const env = begin?.[1]
        if (begin && env && ENVIRONMENTS.has(env)) {
          const endMarker = `\\end{${env}}`
          const endAt = source.indexOf(endMarker, pos + run + begin[0].length)
          if (endAt >= 0) {
            const closeEnd = endAt + endMarker.length
            const rawEnv = source.slice(pos, closeEnd)
            const info = linePrefixBefore(source, pos)
            const ownLine = info !== null && /^[ \t\r]*$/.test(lineSuffixAfter(source, closeEnd))
            if (ownLine && info) {
              const lines = stripDisplayLines(rawEnv, info)
              if (lines.length > 0) { addDisplayBlock(lines, info); pos = closeEnd; continue }
            } else if (!DISPLAY_ENVIRONMENTS.has(env)) {
              addInlineMath(rawEnv)
              pos = closeEnd
              continue
            } else {
              const body = rawEnv.split('\n').map((line) => line.trim()).join('\n')
              out += '\n\n$$\n' + body + '\n$$\n\n'
              pos = closeEnd
              continue
            }
          }
        }
      }
      if (odd && (source.startsWith('ce{', pos + run) || source.startsWith('pu{', pos + run))) {
        const brace = pos + run + 2
        const closeBrace = matchingBrace(source, brace)
        if (closeBrace >= 0) {
          addInlineMath(source.slice(pos, closeBrace + 1))
          pos = closeBrace + 1
          continue
        }
      }
      // Copy the run with the following character (\text, \left, \$ …) so none of it is read as a
      // delimiter. A trailing lone backslash is copied as is.
      const take = Math.min(run + 1, source.length - pos)
      out += source.slice(pos, pos + take)
      pos += take
      continue
    }
    out += char
    pos++
  }
  return out
}

export function normalizeMarkdownMath(source: string): string {
  return fromDelimiters(source)
}
