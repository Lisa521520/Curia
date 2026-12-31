// Modified for Curia; see MODIFICATIONS.md.
import { t } from '../i18n'
import { useEffect, useRef, useState } from 'react'
import type { ResolvedFile } from '@antumi/protocol'
import { canOpenFile, canRevealFile, filesHere, installedOpenWithApps, type OpenWithApp } from '../desktop-bridge'
import { FILE_MANAGER, revealResolvedFile } from '../file-actions'
import { usePreferences } from '../preferences'
import { fileOpenWithApps, openWithType, rememberOpenWith } from '../file-open-preference'
import { ContextMenu, MenuItem, type MenuPoint } from './ContextMenu'
import { ChevronDownIcon, ExternalIcon, FolderIcon } from './icons'

function AppIcon({ app }: { app: OpenWithApp }) {
  return app.icon ? <img className="open-with-icon" src={app.icon} alt="" /> : <ExternalIcon />
}

// Opens the file in the app last picked for this type, or another from the menu beside it: the editors and
// terminals installed here, the system's default app and the file manager.
export function OpenWithButton({ file }: { file: ResolvedFile }) {
  const [apps, setApps] = useState<OpenWithApp[]>([])
  const [menu, setMenu] = useState<MenuPoint | null>(null)
  const more = useRef<HTMLButtonElement>(null)
  const picked = usePreferences((preferences) => preferences.openWithByType[openWithType(file)] ?? preferences.openWithApp)
  const available = fileOpenWithApps(apps, file)
  useEffect(() => {
    let current = true
    void installedOpenWithApps().then((found) => { if (current) setApps(found) })
    return () => { current = false }
  }, [])
  // The app picked last; before any, the first editor; with none, the default app.
  const chosen = available.find((app) => app.id === picked) ?? null
  const open = (app: OpenWithApp | null) => rememberOpenWith(file, app)
  const close = () => setMenu(null)
  const remote = !filesHere()
  const defaultLabel = t(remote ? 'FileMenu.saveCopyAndOpen' : 'OpenWithButton.openWithDefaultApp')
  const label = chosen ? t('OpenWithButton.openWith', { value1: chosen.id === 'terminal' ? t('SettingsPage.terminal') : chosen.name }) : defaultLabel
  return <span className="open-with">
    <button type="button" className="tool-button open-with-main" aria-label={label} title={label} disabled={!chosen && !canOpenFile()}
      onClick={() => void open(chosen)}>
      {chosen ? <AppIcon app={chosen} /> : <ExternalIcon />}
    </button>
    {!(remote && available.length === 0) && <button type="button" className="tool-button open-with-more" ref={more} aria-label={t('OpenWithButton.openWithAnotherApp')} title={t('OpenWithButton.openWithAnotherApp')} aria-haspopup="menu" aria-expanded={menu !== null}
      onClick={(event) => {
        const bounds = event.currentTarget.getBoundingClientRect()
        setMenu((menu) => menu ? null : { x: bounds.right, y: bounds.bottom + 4 })
      }}>
      <ChevronDownIcon />
    </button>}
    {menu && <ContextMenu at={menu} align="end" trigger={more.current} label={t('OpenWithButton.openWithAnotherApp')} onClose={close}>
      {available.map((app) => <MenuItem key={app.id} label={app.id === 'terminal' ? t('SettingsPage.terminal') : app.name} icon={<AppIcon app={app} />} onSelect={() => { close(); void open(app) }} />)}
      {available.length > 0 && <div className="menu-separator" role="separator" />}
      {canOpenFile() && <MenuItem label={defaultLabel} icon={<ExternalIcon />} onSelect={() => { close(); void open(null) }} />}
      {canRevealFile() && <MenuItem label={t('FileMenu.showIn', { FILE_MANAGER: FILE_MANAGER() })} icon={<FolderIcon />} onSelect={() => { close(); void revealResolvedFile(file) }} />}
    </ContextMenu>}
  </span>
}
