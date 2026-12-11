import { describe, expect, it } from 'vitest'
import { appendUploadedFiles, textWithoutUploadedFiles, uploadedFiles } from './uploaded-files'

describe('phone file attachments', () => {
  const file = { path: '/tmp/curia uploads/notes.csv', name: 'notes.csv', size: 42 }
  it('writes a machine path for the selected agent, retaining name and size as a file reference', () => {
    const composed = appendUploadedFiles('Review this export', [file], 'claude')
    expect(composed.text).toBe('Review this export\n\n@"/tmp/curia uploads/notes.csv"')
    expect(composed.references).toEqual([{
      start: 20, end: composed.text.length, target: { kind: 'file', path: file.path, relative: null, uploaded: { name: file.name, size: file.size } }
    }])
    expect(uploadedFiles(composed.references)).toEqual([file])
    expect(textWithoutUploadedFiles(composed.text, composed.references)).toBe('Review this export')
  })
  it('allows a file-only message and retains the path without an @ marker for Codex', () => {
    const composed = appendUploadedFiles('', [file], 'codex')
    expect(composed.text).toBe('`/tmp/curia uploads/notes.csv`')
    expect(textWithoutUploadedFiles(composed.text, composed.references)).toBe('')
  })
})
