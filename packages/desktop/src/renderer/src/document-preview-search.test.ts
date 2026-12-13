import { describe, expect, it } from 'vitest'
import { findPdfMatches, pdfSearchLines, scanPdfPages } from './document-preview-search'

const text = (str: string, hasEOL = false) => ({
  str, hasEOL, dir: 'ltr', fontName: 'font', width: 10, height: 10, transform: [1, 0, 0, 1, 0, 0]
})

describe('PDF preview search', () => {
  it('reveals the first hit before the last page and retains the complete page order', async () => {
    const scanned: number[] = []
    const early: number[][] = []
    const result = await scanPdfPages(4, 'word', async (p) => {
      scanned.push(p)
      return p === 1 ? null : pdfSearchLines([text(p === 2 ? 'word word' : 'word')])
    }, () => true, (first) => {
      expect(scanned).toEqual([1, 2])
      early.push(first.map((hit) => hit.page))
    })
    expect(early).toEqual([[2, 2]])
    expect(result?.map((hit) => hit.page)).toEqual([2, 2, 3, 4])
  })

  it('discards an old query even when its first page arrives after cancellation', async () => {
    let active = true
    const result = await scanPdfPages(100, 'word', async () => {
      active = false
      return pdfSearchLines([text('word')])
    }, () => active, () => { throw Error('stale hit') })
    expect(result).toBeNull()
  })

  it('keeps each occurrence on the page separate and excludes spurious matches across line breaks', () => {
    const lines = pdfSearchLines([text('sample one'), text('', true), text('sample two sample')])
    expect(findPdfMatches(lines, 2, 'SAMPLE')).toEqual([
      { page: 2, runs: [{ item: 0, start: 0, end: 6 }] },
      { page: 2, runs: [{ item: 2, start: 0, end: 6 }] },
      { page: 2, runs: [{ item: 2, start: 11, end: 17 }] }
    ])
    expect(findPdfMatches(lines, 2, 'onesample')).toEqual([])
  })

  it('maps a same-line match back to all its text spans without counting PDF structure markers', () => {
    const lines = pdfSearchLines([text('查找 文'), { type: 'beginMarkedContent', id: 'marker' }, text('档'), text('[+]')])
    expect(findPdfMatches(lines, 1, ' 文档 ')).toEqual([
      { page: 1, runs: [{ item: 0, start: 3, end: 4 }, { item: 1, start: 0, end: 1 }] }
    ])
    expect(findPdfMatches(lines, 1, '[+]')).toEqual([{ page: 1, runs: [{ item: 2, start: 0, end: 3 }] }])
  })

  it('does not shift coordinates when an earlier character expands on lowercasing', () => {
    const lines = pdfSearchLines([text('İ x😀FIND')])
    expect(findPdfMatches(lines, 1, 'find')).toEqual([{ page: 1, runs: [{ item: 0, start: 5, end: 9 }] }])
  })
})
