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
  it('copies through deep session paths and distinguishes a missing source from a size limit', async () => {
    const sessions = path.join(root, 'a'.repeat(130))
    const id = randomUUID(), workspacePath = path.join(sessions, id, 'workspace')
    mkdirSync(workspacePath, { recursive: true })
    const owner = { id, discussionId: randomUUID(), workspacePath, managedWorkspace: true, projectPaths: [] }
    const source = path.join(root, '文档.pdf')
    writeFileSync(source, Buffer.from([0, 255, 17]))
    const [ok, missing] = await prepareDiscussionFiles(sessions, owner, [source, source + '.missing'])
    expect(readFileSync(ok!.copy!)).toEqual(readFileSync(source))
    expect(ok?.copyFailed).toBeUndefined()
    expect(missing?.copyFailed).toBe(true)
    expect(missing?.copyLimited).toBeUndefined()
    await removeDiscussionAttachmentCopies(sessions, owner)
    expect(existsSync(ok!.copy!)).toBe(false)
    expect(existsSync(source)).toBe(true)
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
  it('inlines GBK and UTF-16 text with or without a BOM, keeping the original bytes in the copy', async () => {
    const owner = createOwner()
    const gbk = path.join(root, 'gbk.txt')
    writeFileSync(gbk, Buffer.from([0xd6, 0xd0, 0xce, 0xc4]))
    const le = path.join(root, 'le.txt')
    writeFileSync(le, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('中文', 'utf16le')]))
    const bare = path.join(root, 'bare.txt')
    writeFileSync(bare, Buffer.from('ABC', 'utf16le'))
    const be = path.join(root, 'be.txt')
    const beBytes = Buffer.from('中文', 'utf16le'); beBytes.swap16()
    writeFileSync(be, Buffer.concat([Buffer.from([0xfe, 0xff]), beBytes]))
    const [a, b, c, d] = await prepareDiscussionFiles(root, owner, [gbk, le, bare, be])
    expect(a).toMatchObject({ text: '中文' })
    expect(b).toMatchObject({ text: '中文' })
    expect(c).toMatchObject({ text: 'ABC' })
    expect(d).toMatchObject({ text: '中文' })
    // 复制件保留原文字节，供 agent 自行读取。
    expect(readFileSync(a!.copy!)).toEqual(readFileSync(gbk))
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

  it('recognizes unmarked Chinese UTF-16LE text and mixed ASCII, preserving ordinary UTF-8 and GB18030', async () => {
    const owner = createOwner(true)
    const cases = [
      { bytes: Buffer.from('测试文档', 'utf16le'), text: '测试文档' },
      { bytes: Buffer.from('中文测试ABC', 'utf16le'), text: '中文测试ABC' },
      { bytes: Buffer.from('普通 UTF-8'), text: '普通 UTF-8' },
      { bytes: Buffer.from('abcd'), text: 'abcd' },
      { bytes: Buffer.alloc(0), text: '' },
      { bytes: Buffer.from([0xd6, 0xd0, 0xce, 0xc4]), text: '中文' },
      { bytes: Buffer.from([0x94, 0x39, 0xfc, 0x36]), text: '😀' }
    ]
    const files = cases.map(({ bytes }, index) => {
      const file = path.join(root, `${index}.txt`)
      writeFileSync(file, bytes)
      return file
    })
    const prepared = await prepareDiscussionFiles(root, owner, files)
    expect(prepared.map((file) => file.text)).toEqual(cases.map(({ text }) => text))
    expect(prepared[0]?.inferredEncoding).toBe('UTF-16LE')
    expect(prepared[3]?.inferredEncoding).toBe('UTF-8') // 'abcd' also decodes as two Han characters.
    expect(prepared[5]?.inferredEncoding).toBe('GB18030')
  })
})
