import { z } from 'zod'
import type { AgentMemory } from '@antumi/protocol'

// What is typed into a memory entry's form and not saved yet, kept like a profile's fields so
// returning to the agent, or reopening the app, picks the words up again where they were left.
const Draft = z.object({ text: z.string(), project: z.string().nullable().default(null) })
export type MemoryDraft = z.infer<typeof Draft>
const STORAGE_KEY = 'antumi.agent-memory-drafts'
// profileId -> entry id ('new' for an entry being added) -> draft.
let drafts: Record<string, Record<string, MemoryDraft>> = {}
let loaded = false

function loadDrafts(): void {
  if (loaded) return
  loaded = true
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    const profiles = z.record(z.string(), z.unknown()).safeParse(stored)
    if (!profiles.success) return
    for (const [profileId, value] of Object.entries(profiles.data)) {
      const entries = z.record(z.string(), z.unknown()).safeParse(value)
      if (!entries.success) continue
      for (const [entry, value] of Object.entries(entries.data)) {
        const draft = Draft.safeParse(value)
        if (draft.success) drafts = { ...drafts, [profileId]: { ...drafts[profileId], [entry]: draft.data } }
      }
    }
  } catch {
    // No storage, or something else under the key: nothing to restore.
  }
}

function writeDrafts(): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(drafts))
    return true
  } catch {
    return false
  }
}

export function readMemoryDraft(profileId: string, entry: string): MemoryDraft | null {
  loadDrafts()
  return drafts[profileId]?.[entry] ?? null
}

// A draft of null clears that entry's draft, as keeping or discarding it does. The words stay in
// memory when storage is blocked, so the open form still has them.
export function saveMemoryDraft(profileId: string, entry: string, draft: MemoryDraft | null): boolean {
  loadDrafts()
  if (draft === null) {
    const entries = drafts[profileId]
    if (entries !== undefined) {
      const { [entry]: _removed, ...rest } = entries
      if (Object.keys(rest).length > 0) {
        drafts = { ...drafts, [profileId]: rest }
      } else {
        const { [profileId]: _cleared, ...others } = drafts
        drafts = others
      }
    }
  } else {
    drafts = { ...drafts, [profileId]: { ...drafts[profileId], [entry]: Draft.parse(draft) } }
  }
  return writeDrafts()
}

// Clearing an agent's memories, or leaving them, drops every draft kept for it.
export function clearMemoryDrafts(profileId: string): boolean {
  loadDrafts()
  const { [profileId]: _cleared, ...rest } = drafts
  drafts = rest
  return writeDrafts()
}

// The entry to reopen on returning to an agent: its new entry first, else the draft of an entry
// still in its list. A draft whose entry was deleted elsewhere has nowhere to show and stays out.
export function restoredMemoryEntry(profileId: string, memories: readonly Pick<AgentMemory, 'id'>[]): string | null {
  loadDrafts()
  const entries = drafts[profileId]
  if (entries === undefined) return null
  if (entries.new !== undefined) return 'new'
  return memories.find((memory) => entries[memory.id] !== undefined)?.id ?? null
}

// Whether the words in a form differ from what is kept, and so need a draft. Changing only where a
// new entry applies is not words yet: a draft begins once there is something to keep.
export function memoryDraftOf(memory: Pick<AgentMemory, 'text'> | null, text: string, project: string | null): MemoryDraft | null {
  return text.trim() === (memory?.text ?? '') ? null : { text, project }
}
