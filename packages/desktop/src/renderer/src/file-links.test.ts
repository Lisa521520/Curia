import { describe, expect, it } from 'vitest'
import { absolutePaths, fileCandidates, fileReference, folderContains, isImagePath, linkTarget, namedFolders, parentFolder, previewUrl } from './file-links'

describe('fileReference', () => {
  it('reads Windows paths and filenames containing spaces or Unicode', () => {
    expect(fileReference('C:\\repo\\文件 名.ts:12')).toEqual({ path: 'C:\\repo\\文件 名.ts', line: 12 })
    expect(fileReference('src/文件 名.java:8')).toEqual({ path: 'src/文件 名.java', line: 8 })
    expect(fileReference('\\\\host\\share\\a.ts')).toEqual({ path: '\\\\host\\share\\a.ts', line: null })
  })
  it('reads a file name, with its line, out of inline code', () => {
    expect(fileReference('src/app.ts:42')).toEqual({ path: 'src/app.ts', line: 42 })
    expect(fileReference('greet.js')).toEqual({ path: 'greet.js', line: null })
    expect(fileReference('../api/ping.js')).toEqual({ path: '../api/ping.js', line: null })
    expect(fileReference('/etc/hosts')).toEqual({ path: '/etc/hosts', line: null })
  })

  it('recognizes downloads and dynamic route filenames in inline code', () => {
    expect(fileReference('C:/project/name (1).pdf')).toEqual({ path: 'C:/project/name (1).pdf', line: null })
    expect(fileReference('src/pages/[id].tsx:20')).toEqual({ path: 'src/pages/[id].tsx', line: 20 })
    expect(fileReference('src/(group)/[id].tsx')).toEqual({ path: 'src/(group)/[id].tsx', line: null })
  })

  it('leaves code that only looks a little like a path alone', () => {
    for (const text of ['module.exports', 'v1.2.3', 'origin/main', 'hello()', 'git status', 'https://example.com/a.js']) {
      expect(fileReference(text)).toBeNull()
    }
  })
})

describe('fileCandidates', () => {
  it('looks for a relative path under each folder, the primary first', () => {
    expect(fileCandidates('../api/ping.js', ['/wt/web', '/wt/api'])).toEqual(['/wt/api/ping.js'])
    expect(fileCandidates('src/a.ts', ['/wt/web', '/wt/api'])).toEqual(['/wt/web/src/a.ts', '/wt/api/src/a.ts'])
    expect(fileCandidates('/abs/a.ts', ['/wt/web'])).toEqual(['/abs/a.ts'])
  })

  it('joins onto a Windows folder in its own style', () => {
    expect(fileCandidates('src/a.ts', ['C:\\wt\\web'])).toEqual(['C:\\wt\\web\\src\\a.ts'])
    expect(fileCandidates('..\\api\\ping.js', ['C:\\wt\\web'])).toEqual(['C:\\wt\\api\\ping.js'])
    expect(fileCandidates('D:\\abs\\a.ts', ['C:\\wt\\web'])).toEqual(['D:\\abs\\a.ts'])
  })
})

describe('folders a reply names', () => {
  it('keeps the folder a reply read from and the one above it, not the bare file name it names beside them', () => {
    const reply = '我查了 `C:\\Users\\Administrator\\Desktop\\采购` 里的全部采购申请单，其中最近一次是 `采购申请单20261217-超滤管等订购-刘京.xlsx`'
    const roots = namedFolders(reply)
    expect(roots).toContain('C:\\Users\\Administrator\\Desktop\\采购')
    expect(roots).toContain('C:\\Users\\Administrator\\Desktop')
    expect(roots).not.toContain('采购申请单20261217-超滤管等订购-刘京.xlsx')
  })

  it('takes the folder of a file named by its full path, and leaves relative names and code alone', () => {
    expect(namedFolders('改了 `C:\\repo\\采购\\单.xlsx` 和 `src/app.ts`')).toEqual(['C:\\repo\\采购\\单.xlsx', 'C:\\repo\\采购'])
    expect(namedFolders('`module.exports` 和 `采购申请单.xlsx`')).toEqual([])
    expect(namedFolders('[打开](file:///C:/repo/采购/)')).toEqual(['C:/repo/采购', 'C:/repo'])
  })

  it('also reads absolute folders named in plain prose, as a user pastes them', () => {
    const text = '"C:\\Users\\Administrator\\Desktop\\采购"  帮我找一下'
    expect(namedFolders(text)).toEqual(['C:\\Users\\Administrator\\Desktop\\采购', 'C:\\Users\\Administrator\\Desktop'])
  })

  it('names the folder a file sits in, in the path\'s own style', () => {
    expect(parentFolder('C:\\Users\\Administrator\\.antumi-lite\\sessions\\x.previews\\a.html')).toBe('C:\\Users\\Administrator\\.antumi-lite\\sessions\\x.previews')
    expect(parentFolder('C:\\file.xlsx')).toBe('C:\\')
    expect(parentFolder('/Users/me/docs/a.md')).toBe('/Users/me/docs')
    expect(parentFolder('/file')).toBe('/')
    expect(parentFolder('bare.txt')).toBeNull()
  })

  it('tells a folder inside a project from a neighbouring one', () => {
    expect(folderContains('C:\\Users\\Administrator\\Desktop\\Antumi', 'C:\\Users\\Administrator\\Desktop\\Antumi\\docs')).toBe(true)
    expect(folderContains('C:\\Users\\Administrator\\Desktop\\Antumi', 'C:\\Users\\Administrator\\Desktop\\采购')).toBe(false)
    expect(folderContains('c:\\users\\administrator\\desktop\\antumi', 'C:\\Users\\Administrator\\Desktop\\Antumi')).toBe(true)
    expect(folderContains('/wt/web', '/wt/website')).toBe(false)
    expect(folderContains('/wt/web/', '/wt/web/src')).toBe(true)
  })
})

describe('local paths in user prose', () => {
  it('picks a quoted Windows folder and leaves the quotes and the sentence around it', () => {
    const text = '"C:\\Users\\Administrator\\Desktop\\采购"  帮我找一下'
    expect(absolutePaths(text)).toEqual([{ start: 1, end: 34, path: 'C:\\Users\\Administrator\\Desktop\\采购' }])
  })

  it('reads a quoted path with spaces as one path, never a partial path before a space', () => {
    const file = '打开 "C:\\My Folder\\采购\\单.xlsx" 看看'
    const path = 'C:\\My Folder\\采购\\单.xlsx'
    expect(absolutePaths(file)).toEqual([{ start: 4, end: 4 + path.length, path }])
    expect(absolutePaths('打开 "C:\\My Folder\\采购" 看看')).toEqual([])
    expect(absolutePaths('他说 "C:\\repo\\a.xlsx 已更新" 了')).toEqual([])
  })

  it('takes Windows, UNC and Unix paths trimmed of sentence punctuation, and no URL paths or ratios', () => {
    const text = '看看 C:\\repo\\采购\\单.xlsx，还有 /home/me/docs/说明.md。网址 https://example.com/home/page 和 1/2'
    expect(absolutePaths(text).map((each) => each.path)).toEqual(['C:\\repo\\采购\\单.xlsx', '/home/me/docs/说明.md'])
    expect(absolutePaths('从 \\\\server\\share\\folder\\a.pdf 打开')[0]?.path).toBe('\\\\server\\share\\folder\\a.pdf')
    expect(absolutePaths('C:\\repo\\报告(2).pdf。')[0]?.path).toBe('C:\\repo\\报告(2).pdf')
    expect(absolutePaths('相对路径 采购/单.xlsx、/api/v1 和 `C:\\code\\a.ts`')).toEqual([])
  })
})

describe('linkTarget', () => {
  it('normalizes Windows and UNC file URLs without dropping their authority', () => {
    expect(linkTarget('file:///C:/repo/a.ts#L8')).toEqual({ kind: 'file', path: 'C:/repo/a.ts', line: 8 })
    expect(linkTarget('file://host/share/a.ts')).toEqual({ kind: 'file', path: '//host/share/a.ts', line: null })
  })
  it('sends http and https links to the browser', () => {
    expect(linkTarget('https://example.com/a')).toEqual({ kind: 'web', href: 'https://example.com/a' })
    expect(linkTarget('http://localhost:5173/')).toEqual({ kind: 'web', href: 'http://localhost:5173/' })
  })

  it('reads a path, a file URL or a relative name as a file, with the line it points at', () => {
    expect(linkTarget('/private/tmp/antumi-awake-preview-narrow.png')).toEqual({ kind: 'file', path: '/private/tmp/antumi-awake-preview-narrow.png', line: null })
    expect(linkTarget('file:///Users/me/My%20Shots/a.png')).toEqual({ kind: 'file', path: '/Users/me/My Shots/a.png', line: null })
    expect(linkTarget('src/app.ts:42')).toEqual({ kind: 'file', path: 'src/app.ts', line: 42 })
    expect(linkTarget('app.ts:42:7')).toEqual({ kind: 'file', path: 'app.ts', line: 42 })
    expect(linkTarget('/repo/src/app.ts#L10-L20')).toEqual({ kind: 'file', path: '/repo/src/app.ts', line: 10 })
    expect(linkTarget('C:/repo/a.ts')).toEqual({ kind: 'file', path: 'C:/repo/a.ts', line: null })
  })

  it('keeps escaped fragments in filenames and treats literal fragments as positions', () => {
    expect(linkTarget('guide.md#install')).toEqual({ kind: 'file', path: 'guide.md', line: null, heading: 'install' })
    expect(linkTarget('file:///C:/repo/guide.md#install')).toEqual({ kind: 'file', path: 'C:/repo/guide.md', line: null, heading: 'install' })
    expect(linkTarget('report%23L12')).toEqual({ kind: 'file', path: 'report#L12', line: null })
    expect(linkTarget('file://host/share/a%23L12#L7')).toEqual({ kind: 'file', path: '//host/share/a#L12', line: 7 })
    expect(linkTarget('/repo/note%3A4')).toEqual({ kind: 'file', path: '/repo/note:4', line: null })
  })

  it('leaves anchors and other schemes alone, but opens a note in Obsidian', () => {
    for (const href of ['#usage', 'mailto:me@example.com', 'vscode://file/a.ts', 'javascript:alert(1)']) {
      expect(linkTarget(href)).toBeNull()
    }
    expect(linkTarget('obsidian://open?vault=notes&file=Daily%2F2026-10-13')).toEqual({ kind: 'app', href: 'obsidian://open?vault=notes&file=Daily%2F2026-10-13' })
  })
})

describe('images', () => {
  it('knows an image by its extension', () => {
    expect(isImagePath('/tmp/shot.PNG')).toBe(true)
    expect(isImagePath('docs/diagram.svg')).toBe(true)
    for (const extension of ['jpeg', 'gif', 'webp', 'avif', 'bmp', 'ico']) expect(isImagePath(`/tmp/photo.${extension}`)).toBe(true)
    expect(isImagePath('/tmp/notes.md')).toBe(false)
  })

  it('escapes each part of the path for the preview protocol', () => {
    expect(previewUrl('/Users/me/My Shots/#1.png')).toBe('antumi-preview://file/Users/me/My%20Shots/%231.png')
    expect(previewUrl('C:\\Users\\me\\My Shots\\#1.png')).toBe('antumi-preview://file/C:/Users/me/My%20Shots/%231.png')
  })
})
