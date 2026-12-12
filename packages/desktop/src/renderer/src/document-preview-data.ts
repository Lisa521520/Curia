import type { Cell, Workbook } from 'exceljs'
import Papa from 'papaparse'
import * as SSF from 'ssf'

export const MAX_TABLE_CELLS = 250_000
export const MAX_TABLE_ROWS = 20_000
export const MAX_TABLE_COLUMNS = 1_024

export type PreviewCell = { text: string; raw?: string; sortNumber?: number; formula?: string; bold?: boolean; italic?: boolean; color?: string; background?: string; align?: 'left' | 'center' | 'right'; rowSpan?: number; colSpan?: number; covered?: { row: number; col: number } }
export type PreviewSheet = { name: string; rows: PreviewCell[][]; rowIndices?: number[]; columnIndices?: number[] }
// Excel's Unicode Text format uses a UTF-16 BOM; legacy Chinese CSV files commonly
// use the system code page (GBK/GB18030). Prefer UTF-8 for files without a BOM.
function decodeDelimited(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le', { fatal: true }).decode(bytes)
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be', { fatal: true }).decode(bytes)
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes) }
  catch (error) {
    // A UTF-8 BOM is an explicit encoding hint; do not reinterpret corrupt UTF-8 as GB18030.
    if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) throw error
    return new TextDecoder('gb18030', { fatal: true }).decode(bytes)
  }
}
export function parseDelimited(bytes: Uint8Array, delimiter: ',' | '\t'): PreviewSheet[] {
  const input = decodeDelimited(bytes)
  const parsed = Papa.parse<string[]>(input, { delimiter, skipEmptyLines: false, dynamicTyping: false, preview: MAX_TABLE_ROWS + 1 })
  if (parsed.errors.some((error) => error.type === 'Quotes')) throw new Error('invalid table')
  // A preview may end at an actual blank row well before the end of the input.
  // Never mistake that truncated row for the parser's synthetic trailing record.
  if (parsed.meta.truncated) throw new Error('table too large')
  // Papa includes an extra blank record for the final newline, which is not a data row.
  const rows = parsed.data
  if (rows.length > 1 && /(?:\r\n|\n|\r)$/.test(input) && rows.at(-1)?.length === 1 && rows.at(-1)?.[0] === '') rows.pop()
  const columns = rows.reduce((max, row) => Math.max(max, row.length), 0)
  if (rows.length > MAX_TABLE_ROWS || columns > MAX_TABLE_COLUMNS || rows.length * columns > MAX_TABLE_CELLS) throw new Error('table too large')
  return [{ name: '', rows: rows.map((row) => row.map((text) => ({ text }))) }]
}
const cssColor = (color?: { argb?: string }): string | undefined => /^([0-9A-F]{8})$/i.test(color?.argb ?? '') ? '#' + color!.argb!.slice(2) : undefined

function spreadsheetText(cell: Cell, date1904: boolean): Pick<PreviewCell, 'text' | 'raw' | 'formula' | 'sortNumber'> {
  const formula = cell.formula ? '=' + cell.formula : undefined
  // ExcelJS's formula value copy omits false and zero, but its result getter retains them.
  const value = formula ? cell.result : cell.value
  let raw = cell.text
  if (typeof value === 'boolean') raw = value ? 'TRUE' : 'FALSE'
  else if (value && typeof value === 'object' && 'error' in value) raw = value.error
  else if (formula && typeof value === 'number') raw = String(value)
  let text = raw
  // Use the persisted value or formula result only. ExcelJS represents date serials as UTC
  // Dates, so reverse that conversion rather than passing local calendar dates to SSF.
  const numeric = value instanceof Date ? value.getTime() / 86_400_000 + 25569 - (date1904 ? 1462 : 0) : value
  if (typeof numeric === 'number' && Number.isFinite(numeric) && cell.numFmt && !/^General$/i.test(cell.numFmt)) {
    try { text = SSF.format(cell.numFmt, numeric, { date1904 }) }
    catch { /* Keep the saved value visible when a format is unsupported. */ }
  }
  const sortNumber = typeof numeric === 'number' && Number.isFinite(numeric) ? numeric : undefined
  return { text, ...(text !== raw ? { raw } : {}), ...(formula ? { formula } : {}), ...(sortNumber !== undefined ? { sortNumber } : {}) }
}

// Each boundary maps to the number of visible positions before it, including when the boundary
// itself is beside a hidden row or column. This projects merged ranges onto the visible grid.
function visibleAxis(size: number, hidden: (index: number) => boolean) {
  const indices: number[] = []
  const boundaries = [0]
  for (let index = 0; index < size; index++) {
    if (!hidden(index)) indices.push(index)
    boundaries.push(indices.length)
  }
  return { indices, boundaries }
}

export function workbookSheets(workbook: Workbook): PreviewSheet[] {
  let cells = 0
  const sheets: PreviewSheet[] = []
  for (const sheet of workbook.worksheets) {
    if (sheet.state !== 'visible') continue
    // Count the rectangle before creating any cell, including empty cells.
    const rows = sheet.rowCount
    const columns = sheet.columnCount
    cells += rows * columns
    if (rows > MAX_TABLE_ROWS || columns > MAX_TABLE_COLUMNS || cells > MAX_TABLE_CELLS) throw new Error('table too large')
    const rowAxis = visibleAxis(rows, (index) => sheet.getRow(index + 1).hidden)
    const colAxis = visibleAxis(columns, (index) => sheet.getColumn(index + 1).hidden)
    const result: PreviewCell[][] = rowAxis.indices.map((ri) => colAxis.indices.map((ci) => {
      const cell = sheet.getCell(ri + 1, ci + 1)
      if (cell.isMerged && cell.master.address !== cell.address) return { text: '' }
      const horizontal = cell.alignment?.horizontal
      const color = cssColor(cell.font?.color)
      const background = cell.fill?.type === 'pattern' && cell.fill.pattern === 'solid' ? cssColor(cell.fill.fgColor) : undefined
      return { ...spreadsheetText(cell, workbook.properties.date1904), bold: cell.font?.bold,
        italic: cell.font?.italic, color, background, align: horizontal === 'left' || horizontal === 'center' || horizontal === 'right' ? horizontal : undefined }
    }))
    // ExcelJS exposes merges as A1 ranges in the worksheet model.
    for (const range of sheet.model.merges ?? []) {
      const [from, to] = range.split(':')
      if (!from || !to) continue
      const a = sheet.getCell(from), b = sheet.getCell(to)
      const top = rowAxis.boundaries[Number(a.row) - 1]!, bottom = rowAxis.boundaries[Number(b.row)]!
      const left = colAxis.boundaries[Number(a.col) - 1]!, right = colAxis.boundaries[Number(b.col)]!
      if (top >= bottom || left >= right || (bottom - top === 1 && right - left === 1)) continue
      const first = result[top]?.[left]
      if (!first) continue
      first.rowSpan = bottom - top
      first.colSpan = right - left
      for (let row = top; row < bottom; row++) {
        for (let col = left; col < right; col++) {
          if (row !== top || col !== left) result[row]![col] = { text: '', covered: { row: top, col: left } }
        }
      }
    }
    sheets.push({
      name: sheet.name, rows: result,
      ...(rowAxis.indices.length < rows ? { rowIndices: rowAxis.indices } : {}),
      ...(colAxis.indices.length < columns ? { columnIndices: colAxis.indices } : {})
    })
  }
  return sheets
}

export function columnName(index: number): string {
  let name = ''
  for (let i = index + 1; i > 0; i = Math.floor((i - 1) / 26)) name = String.fromCharCode(65 + ((i - 1) % 26)) + name
  return name
}
