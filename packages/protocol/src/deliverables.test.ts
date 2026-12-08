import { describe, expect, it } from 'vitest'
import { isPresentTool, PresentInput, presentedFiles } from './deliverables'

const tool = {
  name: 'antumi.present',
  status: 'done',
  input: JSON.stringify({ files: [{ path: 'report.docx', description: 'Final report' }, { path: 'table.xlsx' }] }),
  output: 'Presented /work/report.docx\nPresented /work/table.xlsx'
}

describe('presented files', () => {
  it('uses verified result paths in declared order, retaining descriptions only from input', () => {
    expect(presentedFiles(tool)).toEqual([{ path: '/work/report.docx', description: 'Final report' }, { path: '/work/table.xlsx' }])
    expect(presentedFiles({ ...tool, name: 'present', output: 'Presented C:\\Work\\report.docx\r\nPresented \\\\wsl.localhost\\Ubuntu\\work\\table.xlsx\r\n' }))
      .toEqual([{ path: 'C:\\Work\\report.docx', description: 'Final report' }, { path: '\\\\wsl.localhost\\Ubuntu\\work\\table.xlsx' }])
  })
  it('supports the exact MCP and ACP text content wrappers', () => {
    expect(presentedFiles({ ...tool, name: 'mcp__antumi__present', output: JSON.stringify({ content: [{ type: 'text', text: tool.output }], isError: false }) })).toEqual(presentedFiles(tool))
    expect(presentedFiles({ ...tool, output: JSON.stringify([{ type: 'content', content: { type: 'text', text: tool.output } }]) })).toEqual(presentedFiles(tool))
    expect(presentedFiles({ ...tool, output: JSON.stringify({ type: 'text', text: tool.output }) })).toEqual(presentedFiles(tool))
  })
  it('ignores any other tool, unsuccessful call, malformed input or ambiguous result', () => {
    for (const name of ['assistant', 'show_preview', 'untrusted.present', 'mcp__server__present', 'present_file']) {
      expect(isPresentTool(name)).toBe(false)
      expect(presentedFiles({ ...tool, name })).toEqual([])
    }
    for (const status of ['failed', 'running', 'denied', 'interrupted']) {
      expect(presentedFiles({ ...tool, status })).toEqual([])
    }
    for (const input of [null, '{"files":[{"path":"a', '{"files":[{"path":"a"}]}', '{"files":[{"path":"a"},{"path":"b","extra":true}]}']) {
      expect(presentedFiles({ ...tool, input })).toEqual([])
    }
    for (const output of [
      null, 'Presented /work/report.docx', 'Presented /work/report.docx\nPresented /work/table.xlsx\nextra prose',
      'Presented relative.txt\nPresented /work/table.xlsx', 'Presented C:foo\nPresented /work/table.xlsx',
      'Presented /work/../report.docx\nPresented /work/table.xlsx', 'Presented /work/report.docx\u0000\nPresented /work/table.xlsx',
      'Presented /work/report.docx\u2028\nPresented /work/table.xlsx', 'Presented https://example.invalid/file\nPresented /work/table.xlsx',
      'Presented \\\\?\\C:\\work\\report.docx\nPresented /work/table.xlsx',
      JSON.stringify({ content: [{ type: 'text', text: tool.output }], isError: true }),
      JSON.stringify({ note: tool.output })
    ]) {
      expect(presentedFiles({ ...tool, output })).toEqual([])
    }
  })
  it('bounds the declaration and rejects line-breaking paths', () => {
    expect(PresentInput.safeParse({ files: [{ path: 'a.docx' }] }).success).toBe(true)
    for (const files of [[], Array.from({ length: 5 }, () => ({ path: 'a' })), [{ path: '/work/a\nb' }], [{ path: '/work/' + 'x'.repeat(4000) }]]) {
      expect(PresentInput.safeParse({ files }).success).toBe(false)
    }
  })
})
