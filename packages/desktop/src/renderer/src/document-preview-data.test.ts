import { describe, expect, it } from 'vitest'
import { Workbook } from 'exceljs'
import { columnName, MAX_TABLE_ROWS, parseDelimited, workbookSheets } from './document-preview-data'
const bytes = (s: string) => new TextEncoder().encode(s)
describe('document preview table model', () => {
  it('keeps CSV and TSV literal values, quoted delimiters, multiline values and blank cells', () => {
    expect(parseDelimited(bytes('A,B,C\r\n"001","quoted,comma","line 1\nline 2"\r\n=1+2,,last\r\n'), ',')[0]?.rows.map(row => row.map(c => c.text))).toEqual([
      ['A', 'B', 'C'], ['001', 'quoted,comma', 'line 1\nline 2'], ['=1+2', '', 'last']])
    expect(parseDelimited(bytes('A\tB\n"001"\t"tab\tinside"'), '\t')[0]?.rows[1]).toEqual([{ text: '001' }, { text: 'tab\tinside' }])
  })
  it('reads Windows Chinese legacy CSV and BOM-marked UTF-16 tabular text', () => {
    const gb18030 = Uint8Array.from([0xd6, 0xd0, 0xce, 0xc4, 44, 48, 48, 49, 10])
    expect(parseDelimited(gb18030, ',')[0]?.rows[0]).toEqual([{ text: '中文' }, { text: '001' }])
    const text = '中文\t001\r\n'
    const le = Uint8Array.from([0xff, 0xfe, ...Array.from(text, c => [c.charCodeAt(0) & 255, c.charCodeAt(0) >> 8]).flat()])
    const be = Uint8Array.from([0xfe, 0xff, ...Array.from(text, c => [c.charCodeAt(0) >> 8, c.charCodeAt(0) & 255]).flat()])
    for (const content of [le, be]) expect(parseDelimited(content, '\t')[0]?.rows[0]).toEqual([{ text: '中文' }, { text: '001' }])
    expect(parseDelimited(Uint8Array.from([0xef, 0xbb, 0xbf, ...bytes('中文,001')]), ',')[0]?.rows[0]).toEqual([{ text: '中文' }, { text: '001' }])
    expect(() => parseDelimited(Uint8Array.from([0xef, 0xbb, 0xbf, 0xff]), ',')).toThrow()
  })
  it('retains empty sheets so users can navigate to and from other worksheets', async () => {
    const book = new Workbook()
    book.addWorksheet('Blank')
    book.addWorksheet('Data').addRow(['156'])
    book.addWorksheet('Also blank')
    const actual = new Workbook()
    await actual.xlsx.load(await book.xlsx.writeBuffer())
    expect(workbookSheets(actual).map(({ name, rows }) => ({ name, rows: rows.map(row => row.map(cell => cell.text)) }))).toEqual([
      { name: 'Blank', rows: [] }, { name: 'Data', rows: [['156']] }, { name: 'Also blank', rows: [] }
    ])
  })
  it('preserves the cached spreadsheet result, formula, sheet names, styles and merge layout', async () => {
    const book = new Workbook()
    const page = book.addWorksheet('采购')
    page.addRow(['标题', '', '结果'])
    page.mergeCells('A1:B1')
    page.getCell('A1').font = { bold: true, color: { argb: 'FFAA0000' } }
    page.getCell('C1').value = { formula: '10+20', result: 30 }
    book.addWorksheet('第二页').addRow(['保留'])
    book.addWorksheet('hidden', { state: 'hidden' }).addRow(['隐藏'])
    // Test genuine xlsx round-trip, not a mock workbook.
    const actual = new Workbook()
    await actual.xlsx.load(await book.xlsx.writeBuffer())
    const sheets = workbookSheets(actual)
    expect(sheets.map(s => s.name)).toEqual(['采购','第二页'])
    expect(sheets[0]?.rows[0]).toMatchObject([
      { text: '标题', colSpan: 2, rowSpan: 1, bold: true, color: '#AA0000' },
      { covered: { row: 0, col: 0 } },
      { text: '30', formula: '=10+20' }
    ])
  })
  it('preserves zero, false and error results stored in general-format formulas', async () => {
    const book = new Workbook()
    const sheet = book.addWorksheet('Formulas')
    sheet.addRow([
      { formula: '1-1', result: 0 },
      { formula: '1>2', result: false },
      { formula: '2>1', result: true },
      { formula: '1/0', result: { error: '#DIV/0!' } },
      { formula: '2+2' }
    ])
    const actual = new Workbook()
    await actual.xlsx.load(await book.xlsx.writeBuffer())
    expect(workbookSheets(actual)[0]?.rows[0]).toMatchObject([
      { text: '0', formula: '=1-1' },
      { text: 'FALSE', formula: '=1>2' },
      { text: 'TRUE', formula: '=2>1' },
      { text: '#DIV/0!', formula: '=1/0' },
      { text: '', formula: '=2+2' }
    ])
  })

  it('hides worksheet rows and columns, projecting merges onto visible original coordinates', async () => {
    const book = new Workbook()
    const sheet = book.addWorksheet('Hidden')
    sheet.getCell('A1').value = 'visible merge'
    sheet.mergeCells('A1:C3')
    sheet.getCell('D1').value = 'hidden merge anchor'
    sheet.mergeCells('D1:E3')
    sheet.getCell('F2').value = 'hidden row'
    sheet.getCell('B4').value = 'hidden column'
    sheet.getCell('F4').value = 'visible'
    sheet.getRow(2).hidden = true
    sheet.getColumn(2).hidden = true
    sheet.getColumn(4).hidden = true
    const actual = new Workbook()
    await actual.xlsx.load(await book.xlsx.writeBuffer())
    const preview = workbookSheets(actual)[0]!
    expect(preview.rowIndices).toEqual([0, 2, 3])
    expect(preview.columnIndices).toEqual([0, 2, 4, 5])
    expect(preview.rows.map((row) => row.map((cell) => cell.text))).toEqual([
      ['visible merge', '', '', ''], ['', '', '', ''], ['', '', '', 'visible']
    ])
    expect(preview.rows[0]?.[0]).toMatchObject({ rowSpan: 2, colSpan: 2 })
    expect(preview.rows[0]?.[2]).toMatchObject({ rowSpan: 2, colSpan: 1, text: '' })
    expect(preview.rows[1]?.[1]?.covered).toEqual({ row: 0, col: 0 })
    expect(preview.rows[1]?.[2]?.covered).toEqual({ row: 0, col: 2 })
  })

  it.each([false, true])('uses persisted Excel formats and raw formula-bar values (date1904=%s)', async (date1904) => {
    const book = new Workbook()
    book.properties.date1904 = date1904
    const sheet = book.addWorksheet('Formats')
    sheet.getCell('A1').value = 0.125
    sheet.getCell('A1').numFmt = '0.0%'
    sheet.getCell('A2').value = 12
    sheet.getCell('A2').numFmt = '000000'
    sheet.getCell('A3').value = 12.345678
    sheet.getCell('A3').numFmt = '0.00'
    sheet.getCell('A4').value = new Date('2026-12-08T23:36:54Z')
    sheet.getCell('A4').numFmt = 'yyyy-mm-dd hh:mm:ss'
    sheet.getCell('A5').value = { formula: '1/8', result: 0.125 }
    sheet.getCell('A5').numFmt = '0.0%'
    sheet.getCell('A6').value = '000012'
    const actual = new Workbook()
    await actual.xlsx.load(await book.xlsx.writeBuffer())
    expect(workbookSheets(actual)[0]?.rows.map(row => row[0])).toMatchObject([
      { text: '12.5%', raw: '0.125' },
      { text: '000012', raw: '12' },
      { text: '12.35', raw: '12.345678' },
      { text: '2026-12-08 23:36:54', sortNumber: Date.parse('2026-12-08T23:36:54Z') / 86_400_000 + 25569 - (date1904 ? 1462 : 0) },
      { text: '12.5%', raw: '0.125', formula: '=1/8' },
      { text: '000012' }
    ])
  })
  it('rejects genuinely truncated CSV instead of silently discarding later rows after a blank row', () => {
    const nonempty = Array(MAX_TABLE_ROWS).fill('A').join('\n')
    expect(parseDelimited(bytes(nonempty + '\n'), ',')[0]?.rows.length).toBe(MAX_TABLE_ROWS)
    expect(() => parseDelimited(bytes(nonempty + '\n\nEXTRA\n'), ',')).toThrow('table too large')
    expect(() => parseDelimited(bytes(nonempty + '\nEXTRA'), ',')).toThrow('table too large')
  })
  it('indexes columns and rejects oversize table', () => {
    expect([0,25,26,701,702].map(columnName)).toEqual(['A','Z','AA','ZZ','AAA'])
    expect(() => parseDelimited(bytes(Array(1025).fill('x').join(',')), ',')).toThrow('table too large')
  })
})
