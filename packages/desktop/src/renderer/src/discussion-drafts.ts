import { useSyncExternalStore } from 'react'
import { ChatImage, MAX_CHAT_IMAGES, MAX_DISCUSSION_FILES } from '@antumi/protocol'
import { z } from 'zod'

// Group drafts are separate from single-chat composer drafts. Persist only text, settings and
// attachment references; pending uploads are process-local and finish into the same key.
const Settings = z.object({
  choice: z.enum(['auto', 'roundtable', 'review', 'research']),
  rounds: z.number().int().nullable(),
  anonymous: z.boolean(),
  requirements: z.string()
})
const Draft = z.object({
  text: z.string(),
  images: z.array(ChatImage).max(MAX_CHAT_IMAGES),
  files: z.array(z.string()).max(MAX_DISCUSSION_FILES),
  asTopic: z.boolean(),
  projects: z.array(z.string()).optional(),
  teamId: z.string().optional(),
  settings: Settings.optional()
})
type Draft = z.infer<typeof Draft>
export type DiscussionDraftData = Readonly<Omit<Draft, 'images' | 'files' | 'projects'>> & {
  readonly images: readonly ChatImage[]
  readonly files: readonly string[]
  readonly projects?: readonly string[]
}
type Entry = {
  data: DiscussionDraftData
  uploading: number
  putting: number
  busy: boolean
}
const empty: Entry = { data: { text: '', images: [], files: [], asTopic: false }, uploading: 0, putting: 0, busy: false }
const STORAGE_KEY = 'antumi.discussion-drafts'

type StoragePort = Pick<Storage, 'getItem' | 'setItem'>
function readStored(storage?: StoragePort): Record<string, Entry> {
  try {
    const raw: unknown = JSON.parse(storage?.getItem(STORAGE_KEY) ?? '{}')
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
    return Object.fromEntries(Object.entries(raw).flatMap(([key, data]) => {
      const parsed = Draft.safeParse(data)
      return parsed.success ? [[key, { ...empty, data: parsed.data }]] : []
    }))
  } catch { return {} }
}

export function createDiscussionDraftStore(storage?: StoragePort) {
  const entries = new Map(Object.entries(readStored(storage)))
  const listeners = new Set<() => void>()
  const epochs = new Map<string, number>()
  // A mode handoff or a new source topic is applied once. Merely returning to a previously
  // mounted group must restore edits, not replace them with that old handoff payload.
  const consumed = new WeakSet<object>()
  const get = (key: string) => entries.get(key) ?? empty
  const persist = () => {
    const data = Object.fromEntries([...entries].map(([key, entry]) => [key, entry.data]))
    try { storage?.setItem(STORAGE_KEY, JSON.stringify(data)) } catch { /* Keep in memory. */ }
  }
  const publish = () => listeners.forEach((listener) => listener())
  return {
    get,
    epoch: (key: string) => epochs.get(key) ?? 0,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } },
    seed(key: string, defaults: DiscussionDraftData, carry?: object | null) {
      const fresh = carry && !consumed.has(carry)
      if (carry) consumed.add(carry)
      if (!entries.has(key) || (fresh && !get(key).busy && !get(key).uploading && !get(key).putting)) {
        entries.set(key, { ...empty, data: defaults })
        persist()
      }
      return get(key)
    },
    update(key: string, patch: (current: DiscussionDraftData) => DiscussionDraftData) {
      const current = get(key)
      entries.set(key, { ...current, data: patch(current.data) })
      persist()
      publish()
    },
    runtime(key: string, patch: (current: Entry) => Partial<Pick<Entry, 'uploading' | 'putting' | 'busy'>>) {
      const current = get(key)
      entries.set(key, { ...current, ...patch(current) })
      publish()
    },
    clear(key: string) {
      epochs.set(key, (epochs.get(key) ?? 0) + 1)
      entries.delete(key)
      persist()
      publish()
    }
  }
}

const storage = (() => { try { return globalThis.localStorage } catch { return undefined } })()
export const discussionDrafts = createDiscussionDraftStore(storage)
export function discussionDraftKey(id: string) { return `discussion:${id}` }
export function newDiscussionDraftKey(fromId?: string) { return `new:${fromId ?? 'blank'}` }
export function useDiscussionDraft(key: string) {
  return useSyncExternalStore(discussionDrafts.subscribe, () => discussionDrafts.get(key), () => discussionDrafts.get(key))
}

// Clear only the group draft that became this single-chat draft, provided another editing action
// did not change it meanwhile.
export function clearTransferredDiscussionDraft(key: string, carry: {
  text: string; images?: readonly ChatImage[]; files?: readonly string[]; projects: readonly string[]
}) {
  const { data, uploading, putting, busy } = discussionDrafts.get(key)
  if (busy || uploading || putting || data.text !== carry.text) return
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  if (same(data.images, carry.images ?? []) && same(data.files, carry.files ?? []) && same(data.projects ?? [], carry.projects)) discussionDrafts.clear(key)
}
