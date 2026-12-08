import { z } from 'zod'

// A narrow, local directory-picker wire. No arbitrary commands, file reads or writes.
const distro = z.string().min(1).max(256).regex(/^[^\\/:*?"<>|\u0000-\u001f]+$/).refine((name) => name === name.trim() && !name.endsWith('.'))
const linuxPath = z.string().min(1).max(4096).refine((value) =>
  value.startsWith('/') && !/[\\:*?"<>|\u0000-\u001f]/.test(value) && !value.split('/').some((part) => part === '..' || (part !== '.' && /[. ]$/.test(part))))
export const WslFolderRequest = z.union([
  z.object({ kind: z.literal('distros') }).strict(),
  z.object({ kind: z.literal('home'), distro }).strict(),
  z.object({ kind: z.literal('list'), distro, path: linuxPath }).strict(),
  z.object({ kind: z.literal('pick'), distro, path: linuxPath }).strict()
])
export type WslFolderRequest = z.infer<typeof WslFolderRequest>

export type WslFolderEntry = { name: string; path: string; hidden: boolean }
export type WslFolderListing = { distro: string; path: string; target: string; entries: WslFolderEntry[]; truncated: boolean }
export type WslFolderResponse =
  | { kind: 'distros'; distros: { name: string; isDefault: boolean }[] }
  | { kind: 'home'; home: string }
  | ({ kind: 'list' } & WslFolderListing)
  | { kind: 'pick'; target: string }
  | { kind: 'error'; code: 'unavailable' | 'invalid' | 'not-found' | 'denied' | 'unreadable' }
