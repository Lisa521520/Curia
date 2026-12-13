import { create } from 'zustand'
import type { WorkFilter } from './work-queue'

export type ActionRequest =
  | { kind: 'focus'; filter?: WorkFilter }
  | { kind: 'parallel' | 'commands'; prompt?: string }
  | { kind: 'clips' | 'usage' }

export const useActionDialog = create<{ request: ActionRequest | null }>()(() => ({ request: null }))

// A second request must never overwrite an editor with unsaved changes.
export function openActionDialog(request: ActionRequest): void {
  if (!useActionDialog.getState().request) useActionDialog.setState({ request })
}

export function closeActionDialog(): void {
  useActionDialog.setState({ request: null })
}
