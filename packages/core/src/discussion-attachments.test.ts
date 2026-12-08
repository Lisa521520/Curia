import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, symlinkSync, realpathSync } from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { prepareDiscussionFiles, removeDiscussionAttachmentCopies } from './discussion-attachments'

describe('discussion attachments', () => {
  let root: string
  beforeEach(() => { root = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'antumi-discussion-attachments-'))) })
  afterEach(() => rmSync(root, { recursive: true, force: true }))
  const createOwner = (projects = false) => {
    const id = randomUUID(), discussionId = randomUUID()
    const workspacePath = path.join(root, projects ? 'project' : id, 'workspace')
    mkdirSync(workspacePath, { recursive: true })
    return { id, discussionId, workspacePath, projectPaths: projects ? [workspacePath] : [], managedWorkspace: !projects }
  }
  it('copies opaque files to uniquely named managed subdirectories, and clears only owned copies at deletion', async () => {
    const owner = createOwner()
    const sameName = 'document.pdf'
    const sources = ['a', 'b'].map((dir, index) => {
      const folder = path.join(root, dir); mkdirSync(folder)
      const file = path.join(folder, sameName); writeFileSync(file, Buffer.from([0, index, 255]))
      return file
    })
    const [a, b] = await prepareDiscussionFiles(root, owner, sources)
    expect(a?.copy).toBeTruthy(); expect(b?.copy).toBeTruthy()
    expect(a?.copy).not.toBe(b?.copy)
    expect(a?.text).toBeUndefined(); expect(b?.text).toBeUndefined()
    expect(path.basename(a!.copy!)).toBe(sameName)
    expect(readFileSync(a!.copy!)).toEqual(readFileSync(sources[0]!))
    expect(readFileSync(b!.copy!)).toEqual(readFileSync(sources[1]!))
    const own = path.join(owner.workspacePath, 'keep.txt'); writeFileSync(own, 'keep')
    await removeDiscussionAttachmentCopies(root, owner)
    expect(existsSync(a!.copy!)).toBe(false); expect(existsSync(b!.copy!)).toBe(false)
    expect(readFileSync(own, 'utf8')).toBe('keep')
  })
  it('provides full or bounded UTF-8 data without writing a project workspace or interpreting binary', async () => {
    const owner = createOwner(true)
    const short = path.join(root, 'short.txt'), long = path.join(root, 'long.txt'), binary = path.join(root, 'binary.txt')
    writeFileSync(short, 'FILE_CODE=RIVER-527\n中文')
    writeFileSync(long, '文'.repeat(10000))
    writeFileSync(binary, Buffer.from([0, 255, 10]))
    const [a, b, c] = await prepareDiscussionFiles(root, owner, [short, long, binary])
    expect(a).toMatchObject({ text: 'FILE_CODE=RIVER-527\n中文', truncated: false })
    expect(b?.truncated).toBe(true); expect(Buffer.byteLength(b?.text ?? '')).toBeLessThanOrEqual(8 * 1024)
    expect(b?.text).toMatch(/^文+$/)
    expect(c?.text).toBeUndefined()
    expect([a?.copy, b?.copy, c?.copy]).toEqual([undefined, undefined, undefined])
    expect(readdirSync(owner.workspacePath)).toEqual([])
  })
  it('does not write to an aliased managed workspace or follow replaced source links', async () => {
    const owner = createOwner()
    if (process.platform === 'win32') return // Windows symbolic link privilege is not guaranteed in CI.
    const outside = path.join(root, 'outside'); mkdirSync(outside)
    rmSync(owner.workspacePath, { recursive: true })
    symlinkSync(outside, owner.workspacePath, 'dir')
    const original = path.join(root, 'source.txt'); writeFileSync(original, 'text')
    const alias = path.join(root, 'replace.txt'); symlinkSync(original, alias)
    const [plain, link] = await prepareDiscussionFiles(root, owner, [original, alias])
    expect(plain).toMatchObject({ text: 'text' }); expect(plain?.copy).toBeUndefined()
    expect(link?.text).toBeUndefined(); expect(link?.copy).toBeUndefined()
    expect(readdirSync(outside)).toEqual([])
  })
})
