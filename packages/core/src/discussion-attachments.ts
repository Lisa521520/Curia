import { constants } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { lstat, mkdir, open, realpath, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { MAX_ATTACHMENT_BYTES, type Conversation } from '@antumi/protocol'

const MAX_TEXT_BYTES = 8 * 1024
const MAX_TOTAL_TEXT_BYTES = 24 * 1024
const MAX_TOTAL_COPY_BYTES = 30 * 1024 * 1024
const TEXT_EXTENSIONS = new Set(['.txt', '.md', '.markdown', '.csv', '.tsv', '.json', '.jsonl', '.xml', '.html', '.htm',
  '.yaml', '.yml', '.log', '.ini', '.cfg', '.toml', '.sql', '.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs',
  '.py', '.rb', '.go', '.rs', '.java', '.c', '.h', '.cpp', '.hpp', '.cs', '.css', '.sh', '.ps1', '.bat', '.rtf'])
const MARKER = '.owner'
const samePath = (left: string, right: string) => path.relative(left, right) === ''

type Owner = Pick<Conversation, 'id' | 'discussionId' | 'managedWorkspace' | 'projectPaths' | 'workspacePath'>
export type PreparedDiscussionFile = {
  path: string
  copy?: string
  text?: string
  inferredEncoding?: 'UTF-8' | 'UTF-16LE' | 'GB18030'
  truncated?: boolean
  copyLimited?: boolean
  copyFailed?: boolean
  textLimited?: boolean
}
const sameFile = (left: { dev: number; ino: number; size: number; mtimeMs: number }, right: typeof left) =>
  left.dev === right.dev && left.ino === right.ino && left.size === right.size && left.mtimeMs === right.mtimeMs

// Attachment copies go only into the exact core-managed (no projects) workspace created for the
// discussion member, never into a project or a symlink. Its dedicated root is reserved to core.
async function managedRoot(sessions: string, owner: Owner, create: boolean): Promise<string | null> {
  if (!owner.discussionId || !owner.managedWorkspace || owner.projectPaths.length ||
      !/^[0-9a-f-]{36}$/i.test(owner.id)) return null
  try {
    const anchor = await realpath(sessions)
    const session = path.join(anchor, owner.id)
    const workspace = path.join(session, 'workspace')
    for (const directory of [session, workspace]) {
      const info = await lstat(directory)
      if (!info.isDirectory() || info.isSymbolicLink() || !samePath(await realpath(directory), directory)) return null
    }
    if (!samePath(await realpath(owner.workspacePath), workspace)) return null
    const root = path.join(workspace, '.antumi-discussion-attachments-' + owner.id)
    if (create) {
      try {
        await mkdir(root, { mode: 0o700 })
        await writeFile(path.join(root, MARKER), owner.id, { flag: 'wx', mode: 0o600 })
      } catch (error) {
        if (!(error instanceof Error && 'code' in error && error.code === 'EEXIST')) throw error
      }
    }
    const info = await lstat(root)
    if (!info.isDirectory() || info.isSymbolicLink() || !samePath(await realpath(root), root)) return null
    const markerPath = path.join(root, MARKER)
    const markerInfo = await lstat(markerPath)
    if (!markerInfo.isFile() || markerInfo.isSymbolicLink()) return null
    const marker = await open(markerPath, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | constants.O_NONBLOCK)
    try {
      const state = await marker.stat()
      if (!state.isFile() || !sameFile(markerInfo, state) || state.size !== owner.id.length) return null
      const content = Buffer.alloc(owner.id.length)
      const { bytesRead } = await marker.read(content, 0, content.length, null)
      return bytesRead === content.length && content.toString('utf8') === owner.id ? root : null
    } finally { await marker.close() }
  } catch { return null }
}

// Removed with a deleted discussion member. The conversation's ordinary workspace is deliberately
// preserved by the existing service; only the core-owned attachment root is cleared.
export async function removeDiscussionAttachmentCopies(sessions: string, owner: Owner): Promise<void> {
  const root = await managedRoot(sessions, owner, false)
  if (root) await rm(root, { recursive: true, force: true }).catch(() => {})
}

async function selectedFile(file: string, max: number): Promise<{ bytes: Buffer; size: number } | null> {
  if (max <= 0) return null
  try {
    // The group service already normalized deliberately selected files. Recheck the identity and
    // regular-file type here too; an alias, replaced pipe or file changed while reading is no data.
    const before = await lstat(file)
    if (!before.isFile() || before.isSymbolicLink() || !samePath(await realpath(file), file)) return null
    const handle = await open(file, constants.O_RDONLY | constants.O_NONBLOCK | (constants.O_NOFOLLOW ?? 0))
    try {
      const opened = await handle.stat()
      if (!opened.isFile() || !sameFile(before, opened)) return null
      const bytes = Buffer.alloc(Math.min(max, opened.size))
      let offset = 0
      while (offset < bytes.length) {
        const { bytesRead } = await handle.read(bytes, offset, bytes.length - offset, null)
        if (!bytesRead) return null
        offset += bytesRead
      }
      if (!sameFile(opened, await handle.stat()) || !sameFile(opened, await lstat(file)) ||
          !samePath(await realpath(file), file)) return null
      return { bytes, size: opened.size }
    } finally { await handle.close() }
  } catch { return null }
}

// 控制字符按解码后的文本判断：UTF-16 的 0x00 与 GBK 的 0x7F 尾字节不是原文里的控制字符。
function controlText(text: string): boolean {
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0
    if ((code < 32 && ![9, 10, 12, 13].includes(code)) || code === 127) return true
  }
  return false
}

function inlineText(bytes: Buffer, truncated: boolean): Pick<PreparedDiscussionFile, 'text' | 'inferredEncoding'> {
  const decode = (encoding: string): string | undefined => {
    try {
      // With a truncated buffer, a trailing partial code point is withheld instead of corrupted.
      const text = new TextDecoder(encoding, { fatal: true }).decode(bytes, { stream: truncated })
      return controlText(text) ? undefined : text
    } catch { return undefined }
  }
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return { text: decode('utf-16le') }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return { text: decode('utf-16be') }
  const asUtf8 = decode('utf-8')
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return { text: asUtf8 }
  // Unmarked Chinese UTF-16LE can have no zero bytes at all. Some byte sequences even
  // spell valid ASCII, so retain UTF-8 priority and flag ambiguous readings for verification.
  const asUtf16 = decode('utf-16le')
  // GB18030's four-byte characters can also look like two Extension A ideographs (U+34xx).
  // Require a common unified ideograph before preferring unmarked UTF-16 over a valid fallback.
  const han = (text: string | undefined) => text !== undefined && /[\u4e00-\u9fff]/u.test(text) && /^[\p{Script=Han}\p{P}\s]+$/u.test(text)
  if (asUtf8 !== undefined) return han(asUtf16) ? { text: asUtf8, inferredEncoding: 'UTF-8' } : { text: asUtf8 }
  const asGb18030 = decode('gb18030')
  let zeros = 0
  for (let index = 1; index < bytes.length; index += 2) if (bytes[index] === 0) zeros++
  if (asUtf16 !== undefined) {
    const mixed = zeros > 0 && /\p{Script=Han}/u.test(asUtf16) && /^[\p{Script=Han}\p{P}\s\x20-\x7e]+$/u.test(asUtf16)
    if (zeros * 4 >= bytes.length || mixed || (han(asUtf16) && !han(asGb18030))) {
      return { text: asUtf16, inferredEncoding: 'UTF-16LE' }
    }
  }
  return { text: asGb18030, inferredEncoding: 'GB18030' }
}

async function makeCopy(root: string, source: string, bytes: Buffer): Promise<string | undefined> {
  let directory: string | undefined
  try {
    if (!samePath(await realpath(root), root)) return undefined
    // Windows mkdtemp rejects long prefixes even when mkdir and writeFile support them.
    const candidate = path.join(root, 'file-' + randomBytes(12).toString('hex'))
    await mkdir(candidate, { mode: 0o700 })
    directory = candidate
    if (!samePath(await realpath(directory), directory) || !samePath(path.dirname(directory), root)) return undefined
    const file = path.join(directory, path.basename(source))
    await writeFile(file, bytes, { flag: 'wx', mode: 0o600 })
    return file
  } catch {
    const created = directory
    if (created && samePath(path.dirname(created), root) && await realpath(created).then((actual) => samePath(actual, created), () => false)) {
      await rm(created, { recursive: true, force: true }).catch(() => {})
    }
    return undefined
  }
}

// A per-delivery budget keeps ordinary attachments and their textual data bounded. Binary files
// remain opaque and are only copied when this conversation owns a managed workspace. Project chats
// never receive a filesystem write. Even if copying fails, small text (UTF-8, GBK or UTF-16) can
// still be discussed.
export async function prepareDiscussionFiles(sessions: string, owner: Owner, files: readonly string[]): Promise<PreparedDiscussionFile[]> {
  if (!files.length) return []
  const root = await managedRoot(sessions, owner, true)
  let textLeft = MAX_TOTAL_TEXT_BYTES
  let copyLeft = MAX_TOTAL_COPY_BYTES
  const prepared: PreparedDiscussionFile[] = []
  for (const file of files) {
    const item: PreparedDiscussionFile = { path: file }
    const extension = path.extname(file).toLowerCase()
    const mayText = TEXT_EXTENSIONS.has(extension) || !extension
    const textLimit = mayText ? Math.min(MAX_TEXT_BYTES, textLeft) : 0
    const copyLimit = root ? Math.min(MAX_ATTACHMENT_BYTES, copyLeft) : 0
    const value = await selectedFile(file, Math.max(textLimit, copyLimit))
    if (value) {
      if (root && copyLimit && value.size <= copyLimit) {
        item.copy = await makeCopy(root, file, value.bytes)
        if (item.copy) copyLeft -= value.size
      } else if (root) item.copyLimited = true
      if (textLimit) {
        const bytes = value.bytes.subarray(0, textLimit)
        const preview = inlineText(bytes, value.size > bytes.length)
        if (preview.text !== undefined) {
          Object.assign(item, preview)
          item.truncated = value.size > bytes.length
          textLeft -= bytes.length
        }
      } else if (mayText) item.textLimited = true
    } else {
      if (root && !copyLimit) item.copyLimited = true
      if (mayText && !textLimit) item.textLimited = true
    }
    if (!item.copy && !item.copyLimited && owner.discussionId && owner.managedWorkspace && !owner.projectPaths.length) {
      item.copyFailed = true
    }
    prepared.push(item)
  }
  return prepared
}
