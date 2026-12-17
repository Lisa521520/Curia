import { useEffect, useState } from 'react'
import { z } from 'zod'
import { t, useLocale } from '../i18n'
import './windows-caption.css'

const CaptionState = z.object({ maximized: z.boolean(), fullscreen: z.boolean() })

// Keep the app's native resize frame and window lifecycle; only the caption controls are drawn here.
export function WindowsCaption() {
  useLocale((state) => state.locale)
  const [state, setState] = useState({ maximized: false, fullscreen: false })
  useEffect(() => {
    const bridge = window.antumi
    let live = true
    const update = (raw: unknown) => {
      const parsed = CaptionState.safeParse(raw)
      if (live && parsed.success) {
        setState(parsed.data)
        document.documentElement.toggleAttribute('data-caption-fullscreen', parsed.data.fullscreen)
        document.documentElement.toggleAttribute('data-caption-maximized', parsed.data.maximized)
      }
    }
    const stop = bridge?.onCaptionState?.(update)
    void bridge?.captionState?.().then(update, () => {})
    return () => { live = false; stop?.(); document.documentElement.removeAttribute('data-caption-fullscreen'); document.documentElement.removeAttribute('data-caption-maximized') }
  }, [])
  if (state.fullscreen) return null
  const action = (value: 'minimize' | 'maximize' | 'close') => window.antumi?.captionAction?.(value)
  const restore = t(state.maximized ? 'WindowsCaption.restore' : 'WindowsCaption.maximize')
  return <div className="windows-caption">
    <div className="windows-caption-title"><span className="windows-caption-mark" aria-hidden="true" /></div>
    <div className="windows-caption-actions">
      <button type="button" aria-label={t('WindowsCaption.minimize')} title={t('WindowsCaption.minimize')} onClick={() => action('minimize')}>
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 8h12" /></svg>
      </button>
      <button type="button" aria-label={restore} title={restore} onClick={() => action('maximize')}>
        <svg viewBox="0 0 16 16" aria-hidden="true">{state.maximized ? <><path d="M5 4V2h9v9h-2" /><rect x="2" y="5" width="9" height="9" /></> : <rect x="2.5" y="2.5" width="11" height="11" />}</svg>
      </button>
      <button type="button" className="windows-caption-close" aria-label={t('WindowsCaption.close')} title={t('WindowsCaption.close')} onClick={() => action('close')}>
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3 3 10 10M13 3 3 13" /></svg>
      </button>
    </div>
  </div>
}
