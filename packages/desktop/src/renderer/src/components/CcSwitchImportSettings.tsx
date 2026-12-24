// Modified for Curia; see MODIFICATIONS.md.
import { useEffect, useRef, useState } from 'react'
import { AgentKind, type ProviderImportPreview, type ProviderImportResult } from '@antumi/protocol'
import { perform, useCore } from '../core-store'
import { t } from '../i18n'
import { agentLabel } from '../labels'
import { ArrowLeftIcon } from './icons'

function appLabel(app: string): string {
  const kind = AgentKind.safeParse(app)
  return kind.success ? agentLabel(kind.data) : app
}

export function CcSwitchImportSettings({ onDone }: { onDone: () => void }) {
  const [directory, setDirectory] = useState('')
  const [preview, setPreview] = useState<ProviderImportPreview | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [result, setResult] = useState<ProviderImportResult | null>(null)
  const [busy, setBusy] = useState<'reading' | 'importing' | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const rpc = useCore((state) => state.rpc)
  const connected = useCore((state) => state.connection === 'connected')
  const ready = connected && Boolean(rpc?.features.includes('cc-switch-import'))
  const directoryInput = useRef<HTMLInputElement>(null)
  const resultRef = useRef<HTMLParagraphElement>(null)

  // A preview belongs to the directory and Core instance that issued its token.
  const clearPreview = () => {
    setPreview(null)
    setSelected(new Set())
    setResult(null)
    setFailed(null)
  }
  useEffect(() => { clearPreview() }, [rpc])
  useEffect(() => {
    // The click that opened this subpage can leave focus on the body; land it on the directory field.
    const focusDirectory = () => {
      if (window.document.activeElement !== window.document.body) return
      directoryInput.current?.focus()
    }
    requestAnimationFrame(() => requestAnimationFrame(focusDirectory))
    const timer = window.setTimeout(focusDirectory, 140)
    return () => window.clearTimeout(timer)
  }, [])
  // 重新读取 brings the form back; return focus to the directory field that the result replaced.
  const readAgain = () => {
    clearPreview()
    const focusDirectory = () => {
      if (window.document.activeElement !== window.document.body) return
      directoryInput.current?.focus()
    }
    requestAnimationFrame(() => requestAnimationFrame(focusDirectory))
    window.setTimeout(focusDirectory, 140)
  }

  async function scan() {
    if (!ready || busy) return
    setBusy('reading'); clearPreview()
    try {
      const found = await perform((rpc) => rpc.call('modelProviders.previewCcSwitch', { ...(directory.trim() ? { directory: directory.trim() } : {}) }))
      if (useCore.getState().rpc !== rpc) return
      if (!found) { setFailed(useCore.getState().error ?? t('CcSwitchImport.failed')); return }
      setPreview(found)
      setSelected(new Set(found.candidates.filter((entry) => !entry.issue).map((entry) => entry.id)))
    } finally { setBusy(null) }
  }

  async function importSelected() {
    if (!ready || busy || !preview || !selected.size) return
    setBusy('importing'); setFailed(null)
    try {
      const imported = await perform((rpc) => rpc.call('modelProviders.importCcSwitch', { token: preview.token, ids: [...selected] }))
      if (useCore.getState().rpc !== rpc) return
      if (imported) {
        setResult(imported)
        // The import button and its sticky bar leave with the result; land on the summary.
        const focusResult = () => {
          if (window.document.activeElement !== window.document.body) return
          resultRef.current?.focus()
        }
        requestAnimationFrame(() => requestAnimationFrame(focusResult))
        window.setTimeout(focusResult, 140)
      } else setFailed(useCore.getState().error ?? t('CcSwitchImport.failed'))
    } finally { setBusy(null) }
  }

  return <div className="provider-settings provider-import">
    <div className="settings-section-toolbar provider-form-heading">
      <div>{!result && <button type="button" className="link-button" disabled={busy !== null} onClick={onDone}><ArrowLeftIcon />{t('CcSwitchImport.back')}</button>}
        <h3>{t('CcSwitchImport.title')}</h3></div>
    </div>
    {!result && <p className="settings-note">{t('CcSwitchImport.hint')}</p>}
    {!ready && <p className="settings-note" role="status">{t(connected ? 'CcSwitchImport.unsupportedCore' : 'AgentProxy.disconnected')}</p>}
    {!result && <form className="provider-import-form" onSubmit={(event) => { event.preventDefault(); void scan() }}>
      <label className="settings-field">{t('CcSwitchImport.directory')}<input ref={directoryInput} className="input" value={directory} placeholder="~/.cc-switch" autoFocus disabled={busy !== null} onChange={(event) => { setDirectory(event.target.value); clearPreview() }} /></label>
      <p className="settings-note">{t('CcSwitchImport.locationHint')}</p>
      <button type="submit" className="button" disabled={!ready || busy !== null}>{t(busy === 'reading' ? 'CcSwitchImport.reading' : 'CcSwitchImport.read')}</button>
    </form>}
    {failed && <p className="settings-note warning" role="alert">{failed}</p>}
    {preview && <>
      <p className="settings-note mono">{preview.directory}</p>
      {preview.candidates.length === 0 && <p className="settings-note">{t('CcSwitchImport.empty')}</p>}
      {!result && preview.candidates.map((entry) => {
        const Row = entry.issue ? 'div' : 'label'
        return <Row key={entry.id} className="settings-row">
        <div className="settings-row-text">
          <span className="settings-row-label">{entry.name} · {appLabel(entry.app)}</span>
          {entry.endpoint && <p className="settings-row-description mono">{entry.endpoint}</p>}
          <p className="settings-row-description">{entry.issue ? t(`CcSwitchImport.issue.${entry.issue}`) : entry.models.length ? entry.models.join(' · ') : t('CcSwitchImport.fetchModels')}</p>
        </div>
        {!entry.issue && <input type="checkbox" aria-label={entry.name} disabled={!ready || busy !== null} checked={selected.has(entry.id)} onChange={(event) => {
          const checked = event.target.checked
          setSelected((earlier) => { const next = new Set(earlier); if (checked) next.add(entry.id); else next.delete(entry.id); return next })
        }} />}
      </Row>})}
      {!result && preview.candidates.some((entry) => !entry.issue) && <div className="settings-section-toolbar provider-import-actions">
        <p>{t('CcSwitchImport.selected', { count: selected.size })}</p>
        <button type="button" className="button primary" disabled={!ready || busy !== null || !selected.size} onClick={() => void importSelected()}>{t(busy === 'importing' ? 'CcSwitchImport.importing' : 'CcSwitchImport.import')}</button>
      </div>}
    </>}
    {result && <>
      <p role="status" tabIndex={-1} ref={resultRef}>{t('CcSwitchImport.summary', { imported: result.items.filter((entry) => entry.status === 'imported').length, skipped: result.items.filter((entry) => entry.status === 'skipped').length, failed: result.items.filter((entry) => entry.status === 'failed').length })}</p>
      {result.items.map((entry) => <div key={entry.id} className="settings-row"><div className="settings-row-text"><span className="settings-row-label">{entry.name}</span><p className="settings-row-description">{entry.issue ? t(`CcSwitchImport.issue.${entry.issue}`) : t('CcSwitchImport.imported')}</p></div></div>)}
      <div className="settings-section-toolbar provider-import-actions"><button type="button" className="button" onClick={readAgain}>{t('CcSwitchImport.readAgain')}</button><button type="button" className="button primary" onClick={onDone}>{t('CcSwitchImport.done')}</button></div>
    </>}
  </div>
}
