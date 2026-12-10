import { useEffect, useRef } from 'react'
import { SHORTCUTS, SHORTCUT_GROUPS, SHORTCUT_GROUP_LABELS, type ShortcutAction } from '../../../shared/keyboard-shortcuts'
import { currentShortcutLabel } from '../keyboard-shortcuts'
import { t, useLocale } from '../i18n'
import { CloseIcon } from './icons'
import './shortcuts-dialog.css'

// The help menu's reference card: every binding, grouped, with the key it currently answers to.
export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  useLocale((state) => state.locale)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = dialog.current
    node?.showModal()
    return () => node?.close()
  }, [])
  return (
    <dialog ref={dialog} className="modal shortcuts-dialog" aria-labelledby="shortcuts-dialog-title" onCancel={(event) => { event.preventDefault(); onClose() }}>
      <header className="modal-header">
        <h2 id="shortcuts-dialog-title">{t('ShortcutsDialog.title')}</h2>
        <button type="button" className="icon-button" aria-label={t('Common.close')} onClick={onClose}><CloseIcon /></button>
      </header>
      <div className="shortcuts-dialog-body">
        {SHORTCUT_GROUPS.map((group) => {
          const actions = (Object.keys(SHORTCUTS) as ShortcutAction[]).filter((action) => SHORTCUTS[action].group === group)
          if (actions.length === 0) return null
          return (
            <section key={group} className="shortcuts-group">
              <h3>{t(SHORTCUT_GROUP_LABELS[group])}</h3>
              <ul>
                {actions.map((action) => (
                  <li key={action}>
                    <span>{t(SHORTCUTS[action].label)}</span>
                    <kbd>{currentShortcutLabel(action)}</kbd>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      </div>
    </dialog>
  )
}
