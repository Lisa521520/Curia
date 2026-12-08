import ExcelJS from 'exceljs'
import { parseDelimited, workbookSheets } from './document-preview-data'

self.onmessage = async (event: MessageEvent<{ format: 'xlsx' | 'csv' | 'tsv'; bytes: ArrayBuffer }>) => {
  try {
    const { format, bytes } = event.data
    if (format === 'xlsx') {
      // ExcelJS never evaluates formulas or follows hyperlinks; use stored cell values.
      const workbook = new ExcelJS.Workbook()
      await workbook.xlsx.load(bytes)
      self.postMessage({ sheets: workbookSheets(workbook) })
    } else self.postMessage({ sheets: parseDelimited(new Uint8Array(bytes), format === 'tsv' ? '\t' : ',') })
  } catch {
    self.postMessage({ error: true })
  }
}
