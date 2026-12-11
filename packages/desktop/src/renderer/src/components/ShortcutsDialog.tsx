import { useEffect, useState } from 'react'
import { SHORTCUTS, SHORTCUT_GROUPS, SHORTCUT_GROUP_LABELS, reservedActionShortcut, shortcutBinding, shortcutBindings, shortcutConflict, withShortcut, type ShortcutAction } from '../../../shared/keyboard-shortcuts'
import { useCore } from '../core-store'
import { currentShortcutLabel, SHORTCUT_PLATFORM } from '../keyboard-shortcuts'
import { setPreference, usePreferences } from '../preferences'
import { t, useLocale } from '../i18n'
import './shortcuts-dialog.css'

export function ShortcutsSettings() {
  useLocale((state) => state.locale)
  const open = useCore((state) => state.settingsOpen)
  const settings = usePreferences((state) => state.panelShortcuts)
  const [recording, setRecording] = useState<ShortcutAction | null>(null)
  const [error, setError] = useState<{ action: ShortcutAction; message: string } | null>(null)

  useEffect(() => {
    if (!open) { setRecording(null); setError(null) }
  }, [open])

  useEffect(() => {
    if (!open || !recording) return
    const capture = (event: KeyboardEvent) => {
      event.preventDefault()
      event.stopImmediatePropagation()
      if (event.repeat) return
      if (event.key === 'Escape') {
        setRecording(null)
        setError(null)
        return
      }
      if (['Control', 'Shift', 'Alt', 'Meta'].includes(event.key)) return
      const binding = shortcutBinding(event)
      const current = usePreferences.getState().panelShortcuts
      if (!binding || reservedActionShortcut(recording, binding, SHORTCUT_PLATFORM)) {
        setError({ action: recording, message: t('KeyboardShortcuts.invalidBinding') })
        return
      }
      const conflict = shortcutConflict(current, SHORTCUT_PLATFORM, recording, [binding])
      if (conflict) {
        setError({ action: recording, message: t('KeyboardShortcuts.bindingConflict', { action: t(SHORTCUTS[conflict].label) }) })
        return
      }
      setPreference('panelShortcuts', withShortcut(current, SHORTCUT_PLATFORM, recording, binding))
      setRecording(null)
      setError(null)
    }
    window.addEventListener('keydown', capture, true)
    return () => window.removeEventListener('keydown', capture, true)
  }, [open, recording])

  const reset = (action: ShortcutAction) => {
    const current = usePreferences.getState().panelShortcuts
    const next = withShortcut(current, SHORTCUT_PLATFORM, action, undefined)
    const conflict = shortcutConflict(next, SHORTCUT_PLATFORM, action, shortcutBindings(next, SHORTCUT_PLATFORM, action))
    setRecording(null)
    if (conflict) {
      setError({ action, message: t('KeyboardShortcuts.bindingConflict', { action: t(SHORTCUTS[conflict].label) }) })
      return
    }
    setPreference('panelShortcuts', next)
    setError(null)
  }

  return (
    <div className="shortcuts-settings" data-shortcut-recording={open && recording !== null || undefined}>
      {SHORTCUT_GROUPS.map((group) => (
        <section key={group} className="shortcuts-group">
          <h3>{t(SHORTCUT_GROUP_LABELS[group])}</h3>
          <ul>
            {(Object.keys(SHORTCUTS) as ShortcutAction[]).filter((action) => SHORTCUTS[action].group === group).map((action) => (
              <li key={action}>
                <span>{t(SHORTCUTS[action].label)}</span>
                <div className="shortcuts-actions">
                  <button type="button" className="button shortcut-binding" aria-label={t('KeyboardShortcuts.editBinding', { action: t(SHORTCUTS[action].label) })}
                    aria-pressed={recording === action} onClick={() => {
                      setError(null)
                      setRecording(recording === action ? null : action)
                    }}>
                    {recording === action ? t('KeyboardShortcuts.recordBinding') : currentShortcutLabel(action, settings) || t('KeyboardShortcuts.unassigned')}
                  </button>
                  {recording === action
                    ? <button type="button" className="button ghost" onClick={() => { setRecording(null); setError(null) }}>{t('Common.cancel')}</button>
                    : settings[SHORTCUT_PLATFORM]?.[action] !== undefined && <button type="button" className="button ghost" onClick={() => reset(action)}>{t('KeyboardShortcuts.resetBinding')}</button>}
                </div>
                {error?.action === action && <p className="shortcut-error" role="alert">{error.message}</p>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
