// Modified for Curia; see MODIFICATIONS.md.
import type { ResolvedFile, RpcConnection } from '@antumi/protocol'
import { create } from 'zustand'
import { useCore } from './core-store'
import type { FileScope } from './file-tabs'

export type RecentFile = Readonly<ResolvedFile & { kind: 'file'; scope: FileScope; openedAt: number }>

const MAX_RECENT_FILES = 30
const EMPTY: readonly RecentFile[] = []
const useRecentList = create<{ rpc: RpcConnection | null; files: readonly RecentFile[] }>()(() => ({ rpc: null, files: EMPTY }))
let listening = false

// Paths belong to the connection that supplied them. A reconnect starts a fresh list.
function trackConnection(): void {
  if (listening) return
  listening = true
  useCore.subscribe((next, previous) => {
    if (next.rpc !== previous.rpc) useRecentList.setState({ rpc: null, files: EMPTY })
  })
}

export function useRecentFiles(): readonly RecentFile[] {
  const rpc = useCore((state) => state.rpc)
  return useRecentList((state) => rpc && state.rpc === rpc ? state.files : EMPTY)
}

export function recordOpenedFile(scope: FileScope, file: ResolvedFile): void {
  const rpc = useCore.getState().rpc
  if (!rpc || file.kind !== 'file' || (!scope.conversationId && !scope.roots.length)) return
  trackConnection()
  const item: RecentFile = { ...file, kind: 'file', scope: { conversationId: scope.conversationId, roots: [...scope.roots] }, openedAt: Date.now() }
  useRecentList.setState((state) => ({
    rpc,
    files: [item, ...(state.rpc === rpc ? state.files.filter((old) => old.path !== item.path) : EMPTY)].slice(0, MAX_RECENT_FILES)
  }))
}

// Already visible tabs can outlive a connection, so selecting one only promotes a known entry.
export function promoteOpenedFile(scope: FileScope, file: ResolvedFile): void {
  const { rpc, files } = useRecentList.getState()
  if (rpc && rpc === useCore.getState().rpc && files.some((entry) => entry.path === file.path)) recordOpenedFile(scope, file)
}

export function recentFileConnection(file: RecentFile): RpcConnection | null {
  const { rpc, files } = useRecentList.getState()
  return rpc === useCore.getState().rpc && files.includes(file) ? rpc : null
}

export function forgetRecentFile(file: RecentFile): void {
  useRecentList.setState((state) => ({ files: state.files.filter((entry) => entry !== file) }))
}
