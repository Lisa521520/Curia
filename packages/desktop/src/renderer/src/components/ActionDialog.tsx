import { useCallback, useLayoutEffect, useRef } from 'react'
import { closeActionDialog, openActionDialog, type ActionRequest } from '../action-dialog'
import { useOccludesBrowser } from '../browser-occlusion'
import { useCore } from '../core-store'
import { t } from '../i18n'
import { ClipCollection } from './ClipCollection'
import { CommandLibrary } from './CommandLibrary'
import { FocusQueue } from './FocusQueue'
import { ParallelAsk } from './ParallelAsk'
import { UsageInsights } from './UsageInsights'
import { CloseIcon } from './icons'
import './task-workspace.css'
import './action-dialog.css'

const titles = {
  focus: 'WorkQueue.title', parallel: 'Parallel.title', clips: 'Clips.title',
  commands: 'CommandLibrary.title', usage: 'UsageInsights.title'
} as const

export function ActionDialog({ request }: { request: ActionRequest }) {
  useOccludesBrowser()
  const dialog = useRef<HTMLDialogElement>(null)
  const parallel = useCore(s => s.rpc?.features.includes('discussion-parallel'))
  const guard = useRef<(() => Promise<boolean>) | null>(null)
  const closing = useRef(false)
  const onGuardChange = useCallback((check: typeof guard.current) => { guard.current = check }, [])
  const close = async (question?: string) => {
    if (closing.current) return
    closing.current = true
    try {
      if (guard.current && !await guard.current()) return
      closeActionDialog()
      if (question !== undefined) openActionDialog({ kind: 'parallel', prompt: question })
    } finally { closing.current = false }
  }
  useLayoutEffect(() => {
    const box = dialog.current
    box?.showModal()
    box?.querySelector<HTMLElement>('.action-content :is(input[type="search"], textarea):enabled')?.focus({ preventScroll: true })
    return () => box?.close()
  }, [])
  return <dialog className="modal action-dialog" ref={dialog} aria-labelledby="action-title"
    onCancel={event => { event.preventDefault(); void close() }}
    onClick={event => { if (event.target === event.currentTarget) void close() }}>
    <div className="modal-body">
      <header className="modal-header">
        <h2 id="action-title">{t(titles[request.kind])}</h2>
        <button type="button" className="icon-button modal-close" aria-label={t('Common.close')} onClick={() => void close()}><CloseIcon /></button>
      </header>
      <div className="action-content">
        {request.kind === 'parallel' && <ParallelAsk initialPrompt={request.prompt} onGuardChange={onGuardChange} />}
        {request.kind === 'focus' && <FocusQueue initialFilter={request.filter} />}
        {request.kind === 'clips' && <ClipCollection onClose={closeActionDialog} />}
        {request.kind === 'commands' && <CommandLibrary initialPrompt={request.prompt} onGuardChange={onGuardChange}
          onAsk={parallel ? text => void close(text) : undefined} />}
        {request.kind === 'usage' && <UsageInsights />}
      </div>
    </div>
  </dialog>
}
