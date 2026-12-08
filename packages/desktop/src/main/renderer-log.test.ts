import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { appendWithRotation } from './renderer-log'

const dirs: string[] = []
const tempFile = () => {
  const dir = mkdtempSync(join(tmpdir(), 'antumi-renderer-log-'))
  dirs.push(dir)
  return join(dir, 'renderer.log')
}
afterEach(() => { for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true }) })

describe('renderer log rotation', () => {
  it('appends a line, creating the file and its directory', () => {
    const file = tempFile()
    appendWithRotation(file, 'first\n')
    appendWithRotation(file, 'second\n')
    expect(readFileSync(file, 'utf8')).toBe('first\nsecond\n')
  })

  it('rolls over to one previous file once past the cap', () => {
    const file = tempFile()
    writeFileSync(file, 'x'.repeat(100))
    appendWithRotation(file, 'new\n', 50)
    expect(readFileSync(file, 'utf8')).toBe('new\n')
    expect(readFileSync(`${file}.1`, 'utf8')).toBe('x'.repeat(100))
  })

  it('keeps appending without rolling while under the cap', () => {
    const file = tempFile()
    appendWithRotation(file, 'a\n', 50)
    appendWithRotation(file, 'b\n', 50)
    expect(readFileSync(file, 'utf8')).toBe('a\nb\n')
  })
})