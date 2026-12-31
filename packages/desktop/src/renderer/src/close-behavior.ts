import { create } from 'zustand'
import { DEFAULT_CLOSE_BEHAVIOR, type CloseBehavior, type CloseConfirmAction } from '../../shared/close-behavior'
import { getCloseBehavior, onCloseBehaviorChanged, onCloseConfirmRequest, respondCloseConfirm, setCloseBehavior } from './desktop-bridge'

// `failed` means the bridge could not persist or confirm the choice; `unsupported` means the
// preference is not offered at all, and `busy` rejects a second save while one is in flight.
export type CloseBehaviorUpdateResult = { ok: true } | { ok: false; error: 'unsupported' | 'busy' | 'failed' }

type CloseBehaviorStore = {
  supported: boolean
  behavior: CloseBehavior
  confirmOpen: boolean
  submitting: boolean
  saving: boolean
  // The choice a failed save rolled back from; non-null is what keeps the failure and its retry visible.
  retryTarget: CloseBehavior | null
}

const useCloseBehaviorStore = create<CloseBehaviorStore>()(() => ({
  supported: false,
  behavior: DEFAULT_CLOSE_BEHAVIOR,
  confirmOpen: false,
  submitting: false,
  saving: false,
  retryTarget: null
}))

let started = false
let revision = 0
let promptVersion = 0

// Starts once in the main window: subscribes to main's tray/close pushes and loads the saved choice.
export function startCloseBehavior(): void {
  if (started) return
  started = true
  onCloseBehaviorChanged((behavior) => {
    revision += 1
    useCloseBehaviorStore.setState({ behavior, retryTarget: null })
  })
  onCloseConfirmRequest(() => {
    promptVersion += 1
    useCloseBehaviorStore.setState({ confirmOpen: true })
  })
  const initialRevision = revision
  void getCloseBehavior().then((state) => {
    useCloseBehaviorStore.setState((current) => ({
      supported: state.supported,
      behavior: revision === initialRevision ? state.behavior : current.behavior
    }))
  })
}

export function useCloseBehavior(): CloseBehavior {
  return useCloseBehaviorStore((state) => state.behavior)
}

export function useCloseBehaviorSupported(): boolean {
  return useCloseBehaviorStore((state) => state.supported)
}

export function useCloseConfirmOpen(): boolean {
  return useCloseBehaviorStore((state) => state.confirmOpen)
}

export function useCloseConfirmSubmitting(): boolean {
  return useCloseBehaviorStore((state) => state.submitting)
}

export function useCloseBehaviorSaving(): boolean {
  return useCloseBehaviorStore((state) => state.saving)
}

export function useCloseBehaviorSaveFailed(): boolean {
  return useCloseBehaviorStore((state) => state.retryTarget !== null)
}

function failedUpdate(): CloseBehaviorUpdateResult {
  return { ok: false, error: 'failed' }
}

function settleRollback(previous: CloseBehavior, next: CloseBehavior): CloseBehaviorUpdateResult {
  useCloseBehaviorStore.setState({ behavior: previous, saving: false, retryTarget: next })
  return failedUpdate()
}

// A push from main while the write was in flight is authoritative. If it already put the requested
// choice in place, the write counts as applied; otherwise the user still needs a retry.
function settleSuperseded(next: CloseBehavior): CloseBehaviorUpdateResult {
  const current = useCloseBehaviorStore.getState()
  if (current.behavior === next) {
    useCloseBehaviorStore.setState({ saving: false, retryTarget: null })
    return { ok: true }
  }
  useCloseBehaviorStore.setState({ saving: false, retryTarget: next })
  return failedUpdate()
}

export async function updateCloseBehavior(next: CloseBehavior): Promise<CloseBehaviorUpdateResult> {
  const current = useCloseBehaviorStore.getState()
  if (!current.supported) return { ok: false, error: 'unsupported' }
  if (current.saving) return { ok: false, error: 'busy' }
  if (current.behavior === next) {
    // Picking the already selected option dismisses an earlier failure instead of writing again.
    useCloseBehaviorStore.setState({ retryTarget: null })
    return { ok: true }
  }
  const previous = current.behavior
  const ticket = ++revision
  useCloseBehaviorStore.setState({ behavior: next, saving: true, retryTarget: null })
  try {
    const state = await setCloseBehavior(next)
    if (revision !== ticket) return settleSuperseded(next)
    if (state.supported && state.behavior === next) {
      useCloseBehaviorStore.setState({ supported: true, behavior: state.behavior, saving: false, retryTarget: null })
      return { ok: true }
    }
    return settleRollback(previous, next)
  } catch {
    // desktop-bridge normally reports an IPC failure as unsupported; a direct throw still rolls back.
    return revision === ticket ? settleRollback(previous, next) : settleSuperseded(next)
  }
}

export async function retryCloseBehavior(): Promise<CloseBehaviorUpdateResult> {
  const { retryTarget, saving } = useCloseBehaviorStore.getState()
  if (retryTarget === null) return failedUpdate()
  if (saving) return { ok: false, error: 'busy' }
  return updateCloseBehavior(retryTarget)
}

export async function submitCloseConfirm(action: CloseConfirmAction, remember: boolean): Promise<void> {
  const current = useCloseBehaviorStore.getState()
  if (!current.confirmOpen || current.submitting) return
  const version = promptVersion
  useCloseBehaviorStore.setState({ submitting: true })
  try {
    await respondCloseConfirm({ action, remember: action === 'cancel' ? false : remember })
  } catch {
    // Main may have already canceled the prompt or closed; release the modal state either way.
  } finally {
    useCloseBehaviorStore.setState((state) => ({
      submitting: false,
      confirmOpen: promptVersion === version ? false : state.confirmOpen
    }))
  }
}
