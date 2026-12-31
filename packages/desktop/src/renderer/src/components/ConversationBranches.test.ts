import { afterEach, describe, expect, it, vi } from 'vitest'
import { registerKeyboardOverlay, topKeyboardOverlay } from '../overlay-keyboard'
import { openBranchActionDialog } from './ConversationBranches'

const element = () => ({ isConnected: true }) as HTMLElement
const escape = () => Object.assign(new Event('keydown', { cancelable: true }), { key: 'Escape', isComposing: false })
const cleanup: (() => void)[] = []

afterEach(() => {
  for (const release of cleanup.splice(0).reverse()) release()
  vi.unstubAllGlobals()
})

function dialogStub() {
  const focus = vi.fn()
  const dialog = Object.assign(new EventTarget(), {
    isConnected: true,
    showModal: vi.fn(),
    close: vi.fn(),
    querySelector: vi.fn(() => ({ focus })),
  })
  return { dialog: dialog as unknown as HTMLDialogElement, focus }
}

describe('branch action dialog keyboard layer', () => {
  it('closes only the dialog on Escape and leaves the popover open until its own Escape', () => {
    const document = new EventTarget()
    vi.stubGlobal('document', document)
    const popover = element()
    const closePopover = vi.fn()
    const releasePopover = registerKeyboardOverlay(popover, closePopover)
    cleanup.push(releasePopover)
    const { dialog, focus } = dialogStub()
    const closeDialog = vi.fn()
    const releaseDialog = openBranchActionDialog(dialog, closeDialog)
    cleanup.push(releaseDialog)
    expect(topKeyboardOverlay()).toBe(dialog)
    expect(focus).toHaveBeenCalledOnce()

    const dialogEscape = escape()
    document.dispatchEvent(dialogEscape)
    expect(dialogEscape.defaultPrevented).toBe(true)
    expect(closeDialog).toHaveBeenCalledOnce()
    expect(closePopover).not.toHaveBeenCalled()

    releaseDialog()
    expect(topKeyboardOverlay()).toBe(popover)
    expect((dialog as unknown as { close: ReturnType<typeof vi.fn> }).close).toHaveBeenCalledOnce()

    const popoverEscape = escape()
    document.dispatchEvent(popoverEscape)
    expect(closePopover).toHaveBeenCalledOnce()
    expect(closeDialog).toHaveBeenCalledOnce()
  })

  it('shows the dialog as a modal with the action field focused', () => {
    const document = new EventTarget()
    vi.stubGlobal('document', document)
    const { dialog, focus } = dialogStub()
    const release = openBranchActionDialog(dialog, () => {})
    cleanup.push(release)
    const shown = dialog as unknown as { showModal: ReturnType<typeof vi.fn>; close: ReturnType<typeof vi.fn> }
    expect(shown.showModal).toHaveBeenCalledOnce()
    expect(focus).toHaveBeenCalledOnce()
    expect(shown.close).not.toHaveBeenCalled()
  })
})
