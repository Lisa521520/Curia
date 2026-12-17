import type { PDFPageProxy } from 'pdfjs-dist'

type PdfTextItems = Awaited<ReturnType<PDFPageProxy['getTextContent']>>['items']
type TextRun = { item: number; start: number; end: number }
type SearchLine = { text: string; runs: TextRun[] }
export type PdfMatch = { page: number; runs: TextRun[] }

export function pdfSearchLines(items: PdfTextItems): SearchLine[] {
  const lines: SearchLine[] = []
  let line: SearchLine = { text: '', runs: [] }
  let index = 0
  for (const item of items) {
    if (!('str' in item)) continue
    // PDF.js creates a text span for each text item, including empty items, but not markers.
    if (item.str) {
      const start = line.text.length
      line.text += item.str
      line.runs.push({ item: index, start, end: line.text.length })
    }
    index++
    if (item.hasEOL) {
      if (line.text) lines.push(line)
      line = { text: '', runs: [] }
    }
  }
  if (line.text) lines.push(line)
  return lines
}

export function findPdfMatches(lines: readonly SearchLine[], page: number, query: string): PdfMatch[] {
  const text = query.trim()
  if (!text) return []
  // Use indices into the original text. Lowercasing strings can change their length.
  const pattern = new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu')
  const results: PdfMatch[] = []
  for (const line of lines) {
    let firstRun = 0
    for (const match of line.text.matchAll(pattern)) {
      const from = match.index, to = from + match[0].length
      while (firstRun < line.runs.length && line.runs[firstRun]!.end <= from) firstRun++
      const runs: TextRun[] = []
      for (let index = firstRun; index < line.runs.length; index++) {
        const run = line.runs[index]!
        if (run.start >= to) break
        runs.push({ item: run.item, start: Math.max(0, from - run.start), end: Math.min(to, run.end) - run.start })
      }
      results.push({ page, runs })
    }
  }
  return results
}
