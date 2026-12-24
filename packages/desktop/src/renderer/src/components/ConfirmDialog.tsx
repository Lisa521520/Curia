// Modified for Curia; see MODIFICATIONS.md.
import { useEffect, useRef, useState } from 'react'
import { t } from '../i18n'
import { useOccludesBrowser } from '../browser-occlusion'
import { confirmParts, useConfirmDialog } from '../confirm-dialog'
import { WarningIcon } from './icons'

// The app's own confirm box, in every window: the question as the title, what it means under it.
export function ConfirmDialog() {
  const asking = useConfirmDialog((state) => state.asking)
  return asking ? <ConfirmForm key={asking.id} /> : null
}

function ConfirmForm() {
  useOccludesBrowser()
  const dialog = useRef<HTMLDialogElement>(null)
  const submit = useRef<HTMLButtonElement>(null)
  const cancelButton = useRef<HTMLButtonElement>(null)
  const asking = useConfirmDialog((state) => state.asking)
  const [ticked, setTicked] = useState(asking?.option?.checked ?? false)
  const [selected, setSelected] = useState(() => new Set(asking?.choices?.filter((choice) => choice.checked).map((choice) => choice.key)))
  // Enter takes the action only when it loses nothing; otherwise focus stays on Cancel, first.
  useEffect(() => {
    const element = dialog.current
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    element?.showModal()
    const current = useConfirmDialog.getState().asking
    if (current?.focusCancel || current?.danger) cancelButton.current?.focus()
    else submit.current?.focus()
    return () => {
      element?.close()
      // Unmounting removes the dialog before the native close can return focus; put it back on
      // the button/row that asked (unless the action removed it).
      if (opener?.isConnected) opener.focus({ preventScroll: true })
    }
  }, [])
  if (!asking) return null
  const { message, confirm, cancel, danger, option, answer } = asking
  const { title, body } = confirmParts(message)
  return <dialog ref={dialog} className="modal confirm-dialog" data-danger={danger || undefined} aria-labelledby="confirm-dialog-title" aria-describedby={body ? 'confirm-dialog-body' : undefined} onCancel={(event) => { event.preventDefault(); answer(false) }}>
    <form className="confirm-dialog-body" onKeyDown={event => {
      if (asking.focusCancel && event.key === 'Enter' && event.repeat) event.preventDefault()
    }} onSubmit={(event) => {
      event.preventDefault()
      if (!asking.requireChoice || selected.size) answer(true, ticked, [...selected])
    }}>
      {danger && <span className="confirm-dialog-icon" aria-hidden="true"><WarningIcon /></span>}
      <div className="confirm-dialog-text">
        <h2 id="confirm-dialog-title">{title}</h2>
        {body && <p id="confirm-dialog-body">{body}</p>}
        {option && <label className="confirm-dialog-option"><input type="checkbox" checked={ticked} onChange={(event) => setTicked(event.target.checked)} />{option.label}</label>}
        {!!asking.choices?.length && <div className="confirm-dialog-choices">
          {asking.choices.map((choice) => <label key={choice.key} className="confirm-dialog-option">
            <input type="checkbox" checked={selected.has(choice.key)} onChange={(event) => {
              const next = new Set(selected)
              if (event.target.checked) next.add(choice.key)
              else next.delete(choice.key)
              setSelected(next)
            }} />{choice.label}
          </label>)}
        </div>}
      </div>
      <footer className="confirm-dialog-footer">
        <button ref={cancelButton} type="button" className="button" onClick={() => answer(false)}>{cancel ?? t('Common.cancel')}</button>
        <button ref={submit} disabled={asking.requireChoice && !selected.size} type="submit" className={danger ? 'button danger' : 'button primary'}>{confirm}</button>
      </footer>
    </form>
  </dialog>
}
