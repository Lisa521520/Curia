import { isAbsolute, posix } from 'node:path'
import type { BackendFileRead } from './linux-backend/backend-elsewhere'

// A file of a backend this machine has no path to, opened by saving a copy here and opening that
// copy. Edits belong to the saved file; nothing is written back to the server, and no temporary
// copy is kept or reused between opens.
export const SERVER_COPY_MAX_BYTES = 100 * 1024 * 1024

const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i

// The name suggested for the copy: the server file's own, made safe for this machine's filesystem.
// Linux allows characters Windows does not, and names Windows reserves.
export function localCopyName(serverPath: string, platform: NodeJS.Platform = process.platform): string {
  const name = posix.basename(serverPath)
  const safe = platform === 'win32' ? name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').replace(/[. ]+$/, '') : name
  if (!safe || safe === '.' || safe === '..') return 'server-file'
  if (platform === 'win32' && WINDOWS_RESERVED.test(safe)) return `_${safe}`
  return safe
}

export type ServerCopyOutcome =
  | { kind: 'opened'; path: string }
  | { kind: 'canceled' }
  | { kind: 'not-a-file' }
  | { kind: 'too-large' }
  | { kind: 'unavailable' }
  | { kind: 'invalid-target' }
  | { kind: 'write-failed'; path: string; detail: string }
  | { kind: 'open-failed'; path: string; detail: string }

export type ServerCopyActions = {
  // Where to save the copy, given the suggested name; null when the user cancels.
  chooseTarget(suggestedName: string): Promise<string | null>
  write(path: string, bytes: Buffer): Promise<void>
  open(path: string): Promise<string>
}

const detailOf = (error: unknown): string => error instanceof Error ? error.message : String(error)

// Reads the server file, saves it where the user chooses, then opens that copy. A target is chosen
// for every open, so a previous copy (edited or not) is never overwritten without the user naming
// it again, and only the chosen file is written.
export async function openServerFileCopy(read: Promise<BackendFileRead>, actions: ServerCopyActions, platform: NodeJS.Platform = process.platform): Promise<ServerCopyOutcome> {
  const found = await read
  if (found.kind === 'not-a-file') return { kind: 'not-a-file' }
  if (found.kind === 'too-large') return { kind: 'too-large' }
  if (found.kind !== 'file') return { kind: 'unavailable' }
  const target = await actions.chooseTarget(localCopyName(found.real, platform))
  if (target === null) return { kind: 'canceled' }
  if (!isAbsolute(target) || target.includes('\0')) return { kind: 'invalid-target' }
  try {
    await actions.write(target, found.bytes)
  } catch (error) {
    return { kind: 'write-failed', path: target, detail: detailOf(error) }
  }
  try {
    const opened = await actions.open(target)
    return opened ? { kind: 'open-failed', path: target, detail: opened } : { kind: 'opened', path: target }
  } catch (error) {
    return { kind: 'open-failed', path: target, detail: detailOf(error) }
  }
}
