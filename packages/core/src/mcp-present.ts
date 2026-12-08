import { lstat, realpath, stat } from 'node:fs/promises'
import path from 'node:path'
import { PRESENT_FILES_MAX, PRESENT_TOOL, PresentInput, type PresentedFile, type Conversation } from '@antumi/protocol'

const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u

export const PRESENT_TOOL_SPEC = {
  name: PRESENT_TOOL,
  title: '交付文件',
  description: '声明用户需要的最终交付文件（文档、表格、幻灯片等），在最终回复前调用；回复文本足够时不调用。文件须已存在于当前会话工作目录、项目或产物目录。只声明最终文件，不包括读取过的文件和临时文件。用户打开实际文件，工具不复制内容。通常选择最重要的 1–2 个文件。',
  inputSchema: {
    type: 'object',
    properties: {
      files: {
        type: 'array', minItems: 1, maxItems: PRESENT_FILES_MAX,
        items: {
          type: 'object',
          properties: {
            path: { type: 'string', description: '当前会话的相对路径或文件绝对路径' },
            description: { type: 'string', description: '简短说明，可选' }
          },
          required: ['path'],
          additionalProperties: false
        }
      }
    },
    required: ['files'],
    additionalProperties: false
  },
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
} as const

export const PRESENT_INSTRUCTIONS = '用户需要独立的最终文件时，完成文件后、最终回复前用 present 声明；不声明读取过的文件或临时文件。'

function inside(root: string, file: string): boolean {
  const relative = path.relative(root, file)
  return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative)
}

function safePath(value: string): boolean {
  if (!value || CONTROL.test(value)) return false
  if (process.platform !== 'win32') return !/^[a-zA-Z]:/.test(value) && !value.startsWith('\\\\')
  // Windows device paths and alternate data streams do not designate a regular source file.
  return !/^[\\/]{2}[.?][\\/]/.test(value) && !value.replace(/^[a-zA-Z]:[\\/]/, '').includes(':')
}

export type PresentRoot = { path: string; anchor?: string }

export function conversationPresentRoots(conversation: Pick<Conversation, 'id' | 'workspacePath' | 'managedWorkspace' | 'projectPaths'>, sessions: string, output?: string): PresentRoot[] {
  const scopedRoot = (folder: string): PresentRoot => ({
    path: folder, ...(path.isAbsolute(folder) && inside(sessions, path.resolve(folder)) ? { anchor: sessions } : {})
  })
  const roots: PresentRoot[] = [
    conversation.managedWorkspace ? { path: conversation.workspacePath, anchor: sessions } : scopedRoot(conversation.workspacePath),
    ...conversation.projectPaths.map(scopedRoot)
  ]
  // The extra directory belongs to this conversation, not an arbitrary directory under sessions.
  if (output && path.isAbsolute(output) && path.relative(path.join(sessions, `${conversation.id}.previews`), output) === '') {
    roots.push({ path: output, anchor: sessions })
  }
  return roots
}


// A managed workspace or output directory cannot become a new grant by being replaced
// with a symlink. Resolve the trusted anchor and check every directory beneath it, as
// previewFile does for the existing output directory.
async function canonicalRoot(root: PresentRoot): Promise<{ named: string; canonical: string } | null> {
  if (!path.isAbsolute(root.path) || !safePath(root.path)) return null
  const named = path.resolve(root.path)
  if (!root.anchor) {
    const canonical = await realpath(named).catch(() => null)
    return canonical && (await stat(canonical).catch(() => null))?.isDirectory() ? { named, canonical } : null
  }
  if (!path.isAbsolute(root.anchor) || !safePath(root.anchor)) return null
  const anchor = path.resolve(root.anchor)
  if (!inside(anchor, named)) return null
  const realAnchor = await realpath(anchor).catch(() => null)
  if (!realAnchor) return null
  const canonical = path.join(realAnchor, path.relative(anchor, named))
  let current = canonical
  while (path.relative(realAnchor, current) !== '') {
    const info = await lstat(current).catch(() => null)
    if (!info?.isDirectory() || info.isSymbolicLink()) return null
    const parent = path.dirname(current)
    if (parent === current) return null
    current = parent
  }
  const checked = await realpath(named).catch(() => null)
  return checked && path.relative(checked, canonical) === '' ? { named, canonical } : null
}

// Every declaration is checked against the conversation's current workspace and selected project
// and output roots. Metadata only: no file content is read, copied or sent. The resolved source
// path is returned so a later user click targets that file, not a mutable parent-symlink alias.
export async function presentFiles(files: readonly PresentedFile[], workspace: string, roots: readonly PresentRoot[]): Promise<PresentedFile[]> {
  const input = PresentInput.safeParse({ files })
  if (!input.success) throw Error('files 参数无效')
  if (!path.isAbsolute(workspace) || !safePath(workspace)) throw Error('会话工作目录无效')
  // Reject outside paths before touching their metadata, and resolve roots to compare canonical
  // paths after following parent symlinks. A missing root grants nothing.
  const allowed = await Promise.all(roots.map(canonicalRoot))
  const resolved: PresentedFile[] = []
  for (const { path: file, description } of input.data.files) {
    if (!safePath(file)) throw Error('交付文件路径无效')
    const named = path.resolve(workspace, file)
    const candidates = allowed.filter((root) => root && (inside(root.named, named) || inside(root.canonical, named)))
    if (!candidates.length) throw Error('文件不在当前会话工作目录、项目或产物目录内')
    const canonical = await realpath(named).catch(() => null)
    if (!canonical) throw Error('交付文件不存在')
    if (!safePath(canonical) || canonical.length > 4096 || !candidates.some((root) => root && inside(root.canonical, canonical))) {
      throw Error('文件不在当前会话工作目录、项目或产物目录内')
    }
    const [entry, target] = await Promise.all([lstat(named).catch(() => null), lstat(canonical).catch(() => null)])
    if (!entry?.isFile() || !target?.isFile() || entry.dev !== target.dev || entry.ino !== target.ino) {
      throw Error('只能交付普通文件')
    }
    resolved.push(description === undefined ? { path: canonical } : { path: canonical, description })
  }
  return resolved
}
