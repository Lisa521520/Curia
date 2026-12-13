import { create } from 'zustand'
import { canReuseConversation, maskedCredentialTitle, memberLetter, type Conversation, type Discussion, type DiscussionPost } from '@antumi/protocol'
import { t } from './i18n'

export type Clip = { id: number; source: string; block: string | null; text: string; selected: boolean; memberId?: string }
type Chats = Readonly<Record<string, Conversation>>
type Groups = Readonly<Record<string, Discussion>>
export const useClips = create<{ items: Clip[] }>()(() => ({ items: [] }))
let next = 0

export function clipSource(chat: Conversation | undefined): chat is Conversation {
  return !!chat && chat.archivedAt == null && canReuseConversation(chat)
}

// Only explicitly collected text. Neither renderer storage nor the backend is a clipboard.
export function addClip(chat: Conversation | undefined, block: string | null, text: string): boolean {
  if (!clipSource(chat) || !text.trim()) return false
  return collect(chat.id, block, text)
}

export function addAnswerClip(group: Discussion, post: Pick<DiscussionPost, 'discussionId' | 'id' | 'memberId' | 'text' | 'state' | 'kind'>) {
  if (group.id !== post.discussionId || group.archivedAt != null || post.state !== 'done' || !post.text.trim()
    || !post.memberId || post.kind === 'user' || post.kind === 'notice' || !memberLetter(group, post.memberId)) return false
  return collect(group.id, post.id, post.text, post.memberId)
}

function collect(source: string, block: string | null, text: string, memberId?: string) {
  const { items } = useClips.getState()
  if (items.some(item => item.source === source && item.memberId === memberId && item.block === block && item.text === text)) return true
  if (items.length >= 40 || items.reduce((sum, item) => sum + item.text.length, text.length) > 300_000) return false
  useClips.setState({ items: [...items, { id: ++next, source, memberId, block, text, selected: true }] })
  return true
}

export function removeClip(id: number) {
  useClips.setState(s => ({ items: s.items.filter(item => item.id !== id) }))
}

export function moveClip(id: number, step: -1 | 1) {
  const items = [...useClips.getState().items]
  const index = items.findIndex(item => item.id === id)
  if (index < 0 || !items[index + step]) return
  items.splice(index + step, 0, ...items.splice(index, 1))
  useClips.setState({ items })
}

export function selectClips(selected: boolean, id?: number) {
  useClips.setState(s => ({ items: s.items.map(item => id === undefined || item.id === id ? { ...item, selected } : item) }))
}

export function availableClip(item: Clip, chats: Chats, groups: Groups) {
  if (!item.memberId) return clipSource(chats[item.source])
  const group = groups[item.source]
  return !!group && group.archivedAt == null && !!memberLetter(group, item.memberId)
}

export function pruneClips(chats: Chats, groups: Groups = {}) {
  const { items } = useClips.getState()
  const remaining = items.filter(item => availableClip(item, chats, groups))
  if (remaining.length !== items.length) useClips.setState({ items: remaining })
}

const safeTitle = (title: string) => maskedCredentialTitle(title).replace(/\s+/g, ' ').trim() || t('Common.nameMissing')

export function clipTitle(item: Clip, chats: Chats, groups: Groups) {
  if (!item.memberId) return safeTitle(chats[item.source]?.title ?? '')
  const group = groups[item.source]
  if (!group) return t('Common.nameMissing')
  const member = group.members.find(m => m.id === item.memberId) ?? group.formerMembers.find(m => m.id === item.memberId)
  const name = group.anonymous ? memberLetter(group, item.memberId) : member?.name
  return safeTitle(group.title) + ' · ' + safeTitle(name ?? '')
}

// Build one plain-text hunk for the existing diff viewer. At most about a
// million LCS cells (2 MB). Larger replies keep the original side-by-side view.
export function compareClips(before: string, after: string) {
  const left = before.split(/\r\n?|\n/, 2001)
  const right = after.split(/\r\n?|\n/, 2001)
  if (left.length + right.length > 2000) return null
  const width = right.length + 1
  const lengths = new Uint16Array((left.length + 1) * width)
  for (let i = left.length - 1; i >= 0; i--) {
    for (let j = right.length - 1; j >= 0; j--) {
      const at = i * width + j
      lengths[at] = left[i] === right[j]
        ? 1 + lengths[at + width + 1]!
        : Math.max(lengths[at + width]!, lengths[at + 1]!)
    }
  }
  const rows = [`@@ -1,${left.length} +1,${right.length} @@`]
  let i = 0, j = 0
  while (i < left.length || j < right.length) {
    const at = i * width + j
    if (left[i] === right[j]) {
      rows.push(' ' + left[i++])
      j++
    } else if (j === right.length || (i < left.length && lengths[at + width]! >= lengths[at + 1]!)) {
      rows.push('-' + left[i++])
    } else {
      rows.push('+' + right[j++])
    }
  }
  return { patch: rows.join('\n'), added: right.length - lengths[0]!, removed: left.length - lengths[0]! }
}

export function clipDraft(items: Clip[], chats: Chats, groups: Groups = {}) {
  const selected = items.filter(item => item.selected && availableClip(item, chats, groups))
  if (!selected.length) return null
  // Member sessions, projects and permissions never travel with an excerpt.
  const single = selected.every(item => !item.memberId && item.source === selected[0]!.source) ? chats[selected[0]!.source] : null
  const details = selected.map(item => {
    const title = clipTitle(item, chats, groups).replace(/[\\`*_{}[\]<>|~]/g, '\\$&')
    return '## ' + title + '\n\n' + item.text
  }).join('\n\n---\n\n')
  return {
    title: single || selected.length === 1 ? clipTitle(selected[0]!, chats, groups).slice(0, 200) : t('Clips.clipTitle', { count: selected.length }),
    details, repos: single?.projectPaths ?? [], agent: single?.agent ?? null
  }
}
