// Modified for Curia; see MODIFICATIONS.md.
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/geist-mono/wght.css'
import '@xterm/xterm/css/xterm.css'
import './styles.css'
import './workbench-icons.css'
import './workbench-motion.css'
import { App } from './App'
import { WindowsCaption } from './components/WindowsCaption'
import { startAppearance } from './appearance'
import { startBackgroundRest } from './background-rest'
import { startCodeFont } from './code-font'
import { startCloseBehavior } from './close-behavior'
import { watchTemporaryPastes } from './composer-files'
import { followRequestPopup, RequestPopup } from './components/RequestPopup'
import { startCoreConnection, useCore } from './core-store'
import { startPanelWindowHost } from './panel-window-host'
import { startPanelWindowPage, thisPanelKind } from './panel-window-page'
import { PanelWindow } from './components/PanelWindow'
import { CloseConfirmDialog } from './components/CloseConfirmDialog'
import { ConfirmDialog } from './components/ConfirmDialog'
import { ContactAuthorDialog } from './components/ContactAuthor'
import { WindowErrorBoundary } from './components/WindowErrorBoundary'
import { ServerFolderDialog } from './components/ServerFolderDialog'
import { SettingsPage } from './components/SettingsPage'
import { applyTitleBar, logRendererError } from './desktop-bridge'
import { startNotifications } from './notifications'
import { startDisabledAgentsMirror } from './installed-agents'
import { followPreferences } from './preferences'
import { startUnsavedEditRetries } from './unsaved-edits'
import { startUiLanguage } from './language'
import { startWorktreeUpdates } from './worktree-store'
import { startTooltipLayer } from './tooltip-layer'

// The card of waiting requests (main's request-popup.ts) is this page too, with only what it needs:
// the main window alone tells the user things, counts on the dock and keeps worktrees current.
const popup = location.hash === '#request-popup'
const panelKind = thisPanelKind()
const settingsPreview = import.meta.env.DEV && location.hash === '#settings'
const windowsCaption = !popup && !panelKind && !settingsPreview && window.antumi?.platform === 'win32' && Boolean(window.antumi.captionAction)
if (windowsCaption) document.documentElement.dataset.windowsCaption = ''
if (settingsPreview) useCore.setState({ settingsOpen: true, settingsSection: 'model-providers' })
if (window.antumi?.platform) document.documentElement.dataset.platform = window.antumi.platform

// Critical errors go to main's renderer.log so a crash leaves something to diagnose.
window.addEventListener('error', (event) => logRendererError(`window error: ${event.message} at ${event.filename}:${event.lineno}`))
window.addEventListener('unhandledrejection', (event) => logRendererError(`unhandled rejection: ${event.reason instanceof Error ? event.reason.stack ?? event.reason.message : String(event.reason)}`))

startUiLanguage()
followPreferences()
startTooltipLayer()

// Outside React so StrictMode's double-mount can't start two loops.
if (settingsPreview) {
  if (new URLSearchParams(location.search).has('port')) startCoreConnection('requests')
  startAppearance()
  startBackgroundRest()
  startCodeFont()
} else if (popup) {
  document.documentElement.dataset.window = 'request-popup'
  followRequestPopup()
  startCoreConnection('requests')
  startAppearance()
  startBackgroundRest()
  startCodeFont()
} else if (panelKind) {
  startPanelWindowPage()
  startCoreConnection()
  startAppearance()
  startBackgroundRest()
  startCodeFont()
} else {
  startCoreConnection()
  startAppearance()
  startBackgroundRest()
  startCodeFont()
  applyTitleBar()
  startUnsavedEditRetries()
  startWorktreeUpdates()
  startNotifications()
  startDisabledAgentsMirror()
  startPanelWindowHost()
  startCloseBehavior()
  const guardReload = (event: BeforeUnloadEvent) => {
    event.preventDefault()
    event.returnValue = true
  }
  watchTemporaryPastes((active) => {
    window.antumi?.setTemporaryPastePending?.(active)
    if (active) window.addEventListener('beforeunload', guardReload)
    else window.removeEventListener('beforeunload', guardReload)
  })
}

const root = document.getElementById('root')
if (!root) {
  throw new Error('missing #root')
}
createRoot(root).render(
  <StrictMode>
    {windowsCaption && <WindowsCaption />}
    <WindowErrorBoundary>
      {settingsPreview ? <div className="app"><SettingsPage /></div> : popup ? <RequestPopup /> : panelKind ? <PanelWindow kind={panelKind} /> : <App />}
      <ConfirmDialog />
      <CloseConfirmDialog />
      <ServerFolderDialog />
    </WindowErrorBoundary>
    <ContactAuthorDialog />
  </StrictMode>
)
