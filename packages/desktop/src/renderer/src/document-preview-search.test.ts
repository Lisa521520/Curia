import { describe, expect, it } from 'vitest'
import { findPdfMatches, pdfSearchLines } from './document-preview-search'

const text = (str: string, hasEOL = false) => ({
  str, hasEOL, dir: 'ltr', fontName: 'font', width: 10, height: 10, transform: [1, 0, 0, 1, 0, 0]
})

describe('PDF preview search', () => {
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
