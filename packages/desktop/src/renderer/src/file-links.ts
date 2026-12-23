// Modified for Curia; see MODIFICATIONS.md.
// Which inline code in a reply names a file, and where that file may be.

// What agents write file names with; a name with another extension, or none, is likely not a file
// (module.exports, v1.2.3, origin/main).
const EXTENSIONS = new Set([
  'js', 'jsx', 'ts', 'tsx', 'mjs', 'cjs', 'json', 'jsonc', 'md', 'mdx', 'py', 'go', 'rs', 'java', 'kt', 'kts',
  'swift', 'c', 'h', 'cc', 'cpp', 'hpp', 'cs', 'rb', 'php', 'css', 'scss', 'less', 'html', 'vue', 'svelte',
  'yml', 'yaml', 'toml', 'ini', 'sh', 'bash', 'zsh', 'sql', 'xml', 'gradle', 'txt', 'lock', 'proto',
  'graphql', 'dart', 'lua', 'ex', 'exs', 'env', 'properties', 'conf', 'pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'csv', 'tsv'
])

export type FileReference = { path: string; line: number | null; heading?: string }

export function markdownHeading(fragment: string): string | undefined {
  if (!fragment.startsWith('#') || /^#L\d+(?:-L?\d+)?$/.test(fragment)) return
  try { return decodeURIComponent(fragment.slice(1)) || undefined } catch { return }
}

export function fileReference(text: string): FileReference | null {
  const match = /^((?:[a-zA-Z]:[\\/]|[\\/]{2}|(?:~|\.{1,2})?[\\/]?)?(?:[\p{L}\p{N}_.@+()[\] -]+[\\/])*[\p{L}\p{N}_.@+()[\] -]+)(?::(\d+)(?::\d+)?)?$/u.exec(text.trim())
  const path = match?.[1]
  if (!path) return null
  const extension = path.includes('.') ? path.split('.').at(-1)?.toLowerCase() : undefined
  // An absolute path names a file whatever it ends in.
  if (!(extension && EXTENSIONS.has(extension)) && !isAbsolutePath(path)) return null
  return { path, line: match[2] ? Number(match[2]) : null }
}

// A Windows path (C:\x, \\server\share), which core on Windows hands over; either separator goes.
const isWindowsPath = (path: string) => /^[a-zA-Z]:[\\/]/.test(path) || path.startsWith('\\\\')

export function isAbsolutePath(path: string): boolean {
  return path.startsWith('/') || isWindowsPath(path)
}

// Joins a relative path onto a folder, resolving . and .. as a shell would, in the folder's style.
function joined(root: string, relative: string): string {
  const windows = isWindowsPath(root)
  const separator = windows ? /[\\/]/ : '/'
  const parts = root.split(separator)
  for (const part of relative.split(separator)) {
    if (part === '..') parts.pop()
    else if (part !== '.' && part !== '') parts.push(part)
  }
  return parts.join(windows ? '\\' : '/') || '/'
}

// Where a named file may be: as written when absolute or under home, else under each of the
// conversation's folders, the primary one first.
export function fileCandidates(path: string, roots: readonly string[]): string[] {
  if (isAbsolutePath(path) || path === '~' || /^~[\\/]/.test(path)) return [path]
  return [...new Set(roots.map((root) => joined(root, path)))]
}

// The folder a file sits in, in the path's own style; null for a bare name.
export function parentFolder(path: string): string | null {
  const clean = path.replace(/[\\/]+$/, '')
  const end = Math.max(clean.lastIndexOf('/'), clean.lastIndexOf('\\'))
  if (end < 0) return null
  if (end === 0) return clean.slice(0, 1)
  const parent = clean.slice(0, end)
  return /^[A-Za-z]:$/.test(parent) ? `${parent}\\` : parent
}

// Whether a folder is `folder` itself or below it, in the platform's own idea of a path.
export function folderContains(root: string, folder: string): boolean {
  const strip = (value: string) => value.replace(/[\\/]+$/, '')
  let parent = strip(root)
  let child = strip(folder)
  if (!parent || !child) return false
  if (isWindowsPath(parent) || isWindowsPath(child)) {
    parent = parent.toLowerCase()
    child = child.toLowerCase()
  }
  return child === parent || (child.startsWith(parent) && /^[\\/]/.test(child.slice(parent.length)))
}

export type TextPath = { start: number; end: number; path: string }

// A local path in the user's own prose. Windows drive and UNC paths, and absolute Unix paths under
// a folder people keep work in; not paths inside a URL, Markdown code or a ratio.
const WINDOWS_TEXT_PATH = /(?<![`A-Za-z0-9_:/])(?:[A-Za-z]:[\\/]|\\\\[^\\/\s"'`<>|？。，；：、）】]+[\\/][^\\/\s"'`<>|？。，；：、）】]+)[^\s"'`<>|？。，；：、）】]*/g
const UNIX_TEXT_PATH = /(?<![`A-Za-z0-9_:/])\/(?:Users|home|private|tmp|var|opt|mnt|media|Volumes|root|etc|usr|srv|data|workspace)\/[^\s"'`<>|？。，；：、）】]*/g
// A quoted path may hold spaces; only the text inside its quotes is the path, and quotes stay prose.
const QUOTED_TEXT_PATH = /(["'“”‘’])([^"'“”‘’\r\n]+)\1/g
const ABSOLUTE_TEXT_START = /^(?:[A-Za-z]:[\\/]|\\\\[^\\/\s]+[\\/]|\/(?:Users|home|private|tmp|var|opt|mnt|media|Volumes|root|etc|usr|srv|data|workspace)\/)/

function trimPath(raw: string): string {
  let end = raw
  for (;;) {
    if (/[.,;:!?]$/.test(end)) { end = end.slice(0, -1); continue }
    const closing = end.at(-1) ?? ''
    const opening = closing === ')' ? '(' : closing === ']' ? '[' : closing === '}' ? '{' : ''
    if (opening && end.split(closing).length > end.split(opening).length) { end = end.slice(0, -1); continue }
    return end
  }
}

// The absolute local paths the user typed in prose, in order, trimmed of sentence punctuation, with
// their offsets so the surrounding text stays exactly as written.
export function absolutePaths(text: string): TextPath[] {
  const found: TextPath[] = []
  // Quoted candidates are handled first; any quoted span that starts like a path blocks the
  // unquoted matcher from turning "C:\\My Folder\\a.xlsx" into a link to "C:\\My".
  const quoted: Array<{ start: number; end: number }> = []
  for (const match of text.matchAll(QUOTED_TEXT_PATH)) {
    const inner = match[2] ?? ''
    const trimmed = inner.trim()
    if (!ABSOLUTE_TEXT_START.test(trimmed)) continue
    const start = (match.index ?? 0) + 1 + inner.length - inner.trimStart().length
    quoted.push({ start: match.index ?? 0, end: start + inner.length + 1 })
    // Words after a path in the same quote ("C:\\a.xlsx 已更新") are prose, not a path: only a
    // path that ends cleanly (an extension or a separator) may hold spaces here.
    if (/\s/.test(trimmed) && !/(?:\.[A-Za-z0-9]{1,8}|\/|\\)$/.test(trimmed)) continue
    if (/[。，；！？]/.test(trimmed)) continue
    const path = trimPath(trimmed)
    if (path.length < 4) continue
    found.push({ start, end: start + path.length, path })
  }
  for (const pattern of [WINDOWS_TEXT_PATH, UNIX_TEXT_PATH]) {
    for (const match of text.matchAll(pattern)) {
      const start = match.index ?? 0
      if (quoted.some((span) => start >= span.start && start < span.end)) continue
      const path = trimPath(match[0])
      if (path.length < 4) continue
      found.push({ start, end: start + path.length, path })
    }
  }
  return found.sort((a, b) => a.start - b.start || b.end - a.end)
    .filter((each, index, all) => index === 0 || each.start >= all[index - 1]!.end)
}

// Folders a reply names, in code or in plain prose, the folder itself and the one above it: a
// reply that read a file from a folder outside the project (a purchase folder on the desktop, say)
// lets that file be found beside the folder it just named, without searching the whole disk.
export function namedFolders(text: string): string[] {
  const folders: string[] = []
  const add = (raw: string) => {
    const target = linkTarget(raw.trim())
    if (target?.kind !== 'file' || !isAbsolutePath(target.path)) return
    const path = target.path.replace(/[\\/]+$/, '')
    if (!path) return
    folders.push(path)
    const end = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'))
    if (end > 0) folders.push(path.slice(0, end))
  }
  for (const match of text.matchAll(/`([^`\n]+)`/g)) add(match[1] ?? '')
  for (const match of text.matchAll(/\(file:\/\/[^)\s]+\)/g)) add(match[0].slice(1, -1))
  for (const { path } of absolutePaths(text)) add(path)
  return [...new Set(folders)]
}

// What a link in a reply leads to: a page for the browser, a file on this machine, or a note in
// Obsidian, the one app whose scheme a reply may open (the user's own knowledge base). Anything
// else (mailto:, an anchor, another app's scheme) is none of these.
export type LinkTarget = { kind: 'web'; href: string } | { kind: 'app'; href: string } | ({ kind: 'file' } & FileReference)

export function linkTarget(href: string): LinkTarget | null {
  if (/^https?:\/\//i.test(href)) return { kind: 'web', href }
  if (/^obsidian:/i.test(href)) return { kind: 'app', href }
  let path: string
  let fragment: string
  if (/^file:\/\//i.test(href)) {
    try {
      const url = new URL(href)
      path = url.host ? `//${url.host}${url.pathname}` : url.pathname
      fragment = url.hash
      if (/^\/[a-zA-Z]:\//.test(path)) path = path.slice(1)
    } catch {
      return null
    }
  } else if (href.startsWith('#') || (/^[a-z][a-z\d+.-]*:(?!\d+(?::\d+)?$)/i.test(href) && !/^[a-z]:[\\/]/i.test(href))) {
    // A scheme, unless it is a drive letter or the colon only starts a line number (a.ts:12).
    return null
  } else {
    const hash = href.indexOf('#')
    path = hash === -1 ? href : href.slice(0, hash)
    fragment = hash === -1 ? '' : href.slice(hash)
  }
  // Find positions before decoding escapes that belong to the filename.
  const lineFragment = /^#L(\d+)(?:-L?\d+)?$/.exec(fragment)?.[1]
  const lineSuffix = /:(\d+)(?::\d+)?$/.exec(path)
  if (lineSuffix) path = path.slice(0, lineSuffix.index)
  const line = lineFragment ?? lineSuffix?.[1]
  try {
    path = decodeURIComponent(path)
  } catch {
    // A stray % is part of the name.
  }
  const heading = !line && isMarkdownPath(path) ? markdownHeading(fragment) : undefined
  return path ? { kind: 'file', path, line: line ? Number(line) : null, ...(heading && { heading }) } : null
}

const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'avif', 'bmp', 'ico'])

export function isImagePath(path: string): boolean {
  return IMAGE_EXTENSIONS.has(path.split('.').at(-1)?.toLowerCase() ?? '')
}

export function isMarkdownPath(path: string): boolean {
  return /\.(?:md|markdown|mdown|mkd)$/i.test(path)
}

export const isDocumentPath = (path: string) => /\.(?:pdf|docx?|pptx?|xlsx?|csv|tsv)$/i.test(path)
export const isTableTextPath = (path: string) => /\.(?:csv|tsv)$/i.test(path)

// An absolute path as a URL's path, each part escaped so a # or a space stays part of the name.
// A Windows one goes as /C:/x, the drive left as it is.
export function urlPath(path: string): string {
  const forward = isWindowsPath(path) ? path.replaceAll('\\', '/') : path
  const rooted = /^[a-zA-Z]:\//.test(forward) ? `/${forward}` : forward
  return rooted.split('/').map((part, index) => (index === 1 && /^[a-zA-Z]:$/.test(part) ? part : encodeURIComponent(part))).join('/')
}

// main's antumi-preview protocol reads the file at the URL's path, but only within a directory the
// renderer has shown a file from: name it here so main allows it, and nothing else, to the frame.
export function previewUrl(path: string): string {
  if (typeof window !== 'undefined') window.antumi?.previewAllow?.(path)
  return `antumi-preview://file${urlPath(path)}`
}
