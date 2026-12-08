import { z } from 'zod'
import { antumiToolName } from './chat'

// DSH-style explicit delivery: a declaration of an already existing file, not its contents.
export const PRESENT_TOOL = 'present'
export const PRESENT_FILES_MAX = 4
const PATH_MAX = 4096
const DESCRIPTION_MAX = 400
// Chat drivers keep the pretty-printed input up to 4000 characters.
const INPUT_MAX = 3800
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u

const File = z.object({
  path: z.string().min(1).max(PATH_MAX).refine((path) => !CONTROL.test(path)),
  description: z.string().max(DESCRIPTION_MAX).refine((description) => !CONTROL.test(description)).optional()
}).strict()

export const PresentInput = z.object({ files: z.array(File).min(1).max(PRESENT_FILES_MAX) }).strict()
  .refine((input) => JSON.stringify(input, null, 2).length <= INPUT_MAX, { message: '交付文件参数过长' })

export type PresentedFile = z.infer<typeof File>

export function isPresentTool(name: string): boolean {
  return name === PRESENT_TOOL || antumiToolName(name) === PRESENT_TOOL
}

// The host and UI can run on different OSes: accept native POSIX and Windows paths, not
// URLs, drive-relative names, device namespaces, malformed UNC shares or directory roots.
function absoluteFilePath(path: string): boolean {
  if (path.length > PATH_MAX || CONTROL.test(path) || /[\\/]$/.test(path)) return false
  if (/^[a-zA-Z]:[\\/]/.test(path)) return path.length > 3 && !path.slice(3).includes(':') && !/[\\/](?:\.|\.\.)(?:[\\/]|$)/.test(path)
  if (/^[\\/]{2}/.test(path)) {
    const unc = /^[\\/]{2}([^\\/]+)[\\/]([^\\/]+)[\\/](.+)$/.exec(path)
    return Boolean(unc && !['.', '?', '..'].includes(unc[1]!) && !['.', '?', '..'].includes(unc[2]!)
      && !unc[3]!.includes(':') && !/[\\/](?:\.|\.\.)(?:[\\/]|$)/.test(path))
  }
  return path.startsWith('/') && path.length > 1 && !/\/(?:\.|\.\.)(?:\/|$)/.test(path)
}

const TextPart = z.object({ type: z.literal('text'), text: z.string() }).strict()
const AcpTextPart = z.object({ type: z.literal('content'), content: TextPart }).strict()
const TextParts = z.array(z.union([TextPart, AcpTextPart])).min(1).max(PRESENT_FILES_MAX)
const Result = z.object({ content: TextParts, isError: z.literal(false).optional() }).strict()

function textResult(output: string): string | null {
  // Normally drivers already merge MCP text parts. Historical and ACP items may retain the
  // original text-content wrapper; only that exact wrapper is accepted, never arbitrary JSON.
  if (output.startsWith('Presented ')) return output
  let raw: unknown
  try { raw = JSON.parse(output) } catch { return null }
  if (typeof raw === 'string') return raw
  const content = TextParts.safeParse(raw)
  const parts = content.success ? content.data : Result.safeParse(raw).data?.content
  if (parts) return parts.map((part) => part.type === 'text' ? part.text : part.content.text).join('\n')
  return TextPart.safeParse(raw).data?.text ?? null
}

// The DSH tool's successful text result is "Presented <absolute path>" per declared file.
// Use only authenticated tool records (caller supplies a ChatItem tool), not the final prose,
// and only the matching successful result: the input path may still be relative or an alias.
export function presentedFiles(tool: { name: string; status: string; input: string | null; output: string | null }): PresentedFile[] {
  if (tool.status !== 'done' || !isPresentTool(tool.name) || !tool.input || !tool.output) return []
  let raw: unknown
  try { raw = JSON.parse(tool.input) } catch { return [] }
  const input = PresentInput.safeParse(raw)
  if (!input.success) return []
  const text = textResult(tool.output)
  if (!text) return []
  const lines = text.replace(/\r?\n$/, '').split(/\r?\n/)
  if (lines.length !== input.data.files.length) return []
  const paths = lines.map((line) => line.startsWith('Presented ') ? line.slice('Presented '.length) : '')
  if (!paths.every(absoluteFilePath)) return []
  return paths.map((path, index) => {
    const description = input.data.files[index]?.description
    return description === undefined ? { path } : { path, description }
  })
}
