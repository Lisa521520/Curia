// Modified for Curia; see MODIFICATIONS.md.

// Folders a conversation has named in its messages, newest first. A follow-up reply that names only
// a file can still be opened from the folder the conversation was reading a moment ago.
const MAX_FOLDERS = 16
const byConversation = new Map<string, readonly string[]>()

export function rememberNamedFolders(conversationId: string, folders: readonly string[]): void {
  if (!conversationId || folders.length === 0) return
  const previous = byConversation.get(conversationId) ?? []
  const next = [...new Set([...folders, ...previous])].slice(0, MAX_FOLDERS)
  if (next.length !== previous.length || next.some((folder, index) => folder !== previous[index])) byConversation.set(conversationId, next)
}

export function knownNamedFolders(conversationId: string | null | undefined): readonly string[] {
  return conversationId ? byConversation.get(conversationId) ?? [] : []
}
