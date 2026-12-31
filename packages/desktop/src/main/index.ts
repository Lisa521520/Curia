// Modified for Curia; see MODIFICATIONS.md.
import { existsSync, mkdirSync } from 'node:fs'
import { readFile, realpath, stat, writeFile } from 'node:fs/promises'
import { homedir, release } from 'node:os'
import { dirname, extname, isAbsolute, join } from 'node:path'
import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, nativeTheme, Notification, protocol, screen, session, shell, Tray, type OpenDialogOptions, type SaveDialogOptions, type WebContents } from 'electron'
import { z } from 'zod'
import { AgentPreviewRef, connectRpc, coreUrl, resolveUiLocale, UiLocale } from '@antumi/protocol'
import { AGENT_PREVIEW_SCHEME } from '../shared/agent-preview'
import { CloseBehavior, CloseConfirmResponse, DEFAULT_CLOSE_BEHAVIOR, supportsSystemTray } from '../shared/close-behavior'
import { readCloseBehavior, writeCloseBehavior } from './close-behavior-store'
import { autostartState, setAutostart, wasOpenedAtLogin } from './autostart'
import { AUTOSTART_ARG, isAutostartLaunch, isLoginLaunch, shouldStartHidden } from '../shared/autostart'
import { trayIconPath, trayMenuTemplate, WindowCloseController } from './system-tray'
import { applicationMenu } from './application-menu'
import { menuShortcutSenderAllowed } from './menu-shortcut-sender'
import { createSidebarWindow, hasSidebarWindowMaterial } from './sidebar-window-material'
import { appWindowWebPreferences } from './app-window-options'
import { applyNativeWindowGlass, controlNativeWindow } from './native-window-glass'
import type { BackendFileRead } from './linux-backend/backend-elsewhere'
import { ShortcutAction, ShortcutSettings } from '../shared/keyboard-shortcuts'
import { AppBackend } from './app-backend'
import { localWindowsFolderStart } from './wsl/wsl-folder-picker'
import { browseWslFolder } from './wsl/wsl-folder-browser'
import { DevRunner, validDevRunnerRequest } from './dev-runner'
import { BackendLocation } from '../shared/backend-location'
import { popupWindowOptions, RequestPopup } from './request-popup'
import { defaultIslandMode, islandDisplay } from './popup-placement'
import { panelWindowTitle, PanelWindows, parseDockPayload, parseHandoff, parsePanelCommands, parsePanelKind } from './panel-windows'
import { panelWindowBounds, panelWindowHash, type PanelKind } from '../shared/panel-window'
import { PanelBrowserContext, PanelQuote, PanelReceipt } from '../shared/panel-window'
import { startBrowserHost, type BrowserHost, type BrowserServer } from './browser/browser-host'
import { BrowserHostLifecycle } from './browser-host-lifecycle'
import { runPanelShortcut, type ForwardedPanelShortcut } from './panel-shortcut-target'
import { createSystemNotifications } from './system-notifications'
import { WindowSlot } from './browser/window-slot'
import { findBookmarkSources, htmlBookmarks, readBookmarkSource, type BookmarkPlaces } from './browser/bookmark-import'
import { defaultBrowserHomepage } from './browser/browser-homepage'
import { installedApps, openWith, type InstalledApp } from './open-with'
import { openServerFileCopy, SERVER_COPY_MAX_BYTES } from './server-file-copy'
import { VisualizationPages } from './visualization-pages'
import { AgentPreviewPages } from './agent-preview-pages'
import { WallpaperStore } from './wallpaper-store'
import { WALLPAPER_DIALOG_EXTENSIONS, WALLPAPER_SCHEME, MAX_WALLPAPER_BYTES } from '../shared/wallpaper'
import { VISUALIZATION_SCHEME } from '../shared/visualization-policy'
import { previewHtml } from './preview-html'
import { allowPreviewDir, previewPathAllowed } from './preview-allowlist'
import { logRenderer } from './renderer-log'
import { boundedDocumentRead, DOCUMENT_MAX_BYTES, documentFormat, previewDocument, type PreviewDocumentResult } from './document-preview'
import { curiaDataPaths } from './data-paths'

// Give this edition its own Chromium profile, database, daemon pipe and browser host.
// Match the gray antialiasing used by the Windows reference window on warm surfaces.
if (process.platform === 'win32') app.commandLine.appendSwitch('disable-lcd-text')
app.setName('Antumi Lite')
const dataPaths = curiaDataPaths(process.env, app.getPath('appData'), homedir())
mkdirSync(dataPaths.userData, { recursive: true })
app.setPath('userData', dataPaths.userData)
process.env.ANTUMI_HOME = dataPaths.antumiHome
if (dataPaths.dshHome !== undefined) process.env.DSH_HOME = dataPaths.dshHome

// The built-in browser: its tabs live here, in main, so a window closing or its renderer going
// never touches a page an agent is on. The slot puts the one on show into the window that asked.
const slot = new WindowSlot()
let browserHost: BrowserHost | null = null
let mainWindow: BrowserWindow | null = null
let mainRendererReady = false
let uiLocale: UiLocale = 'en'
// Daemon and core, on this machine, in a WSL distro or on an SSH host: asked here for where core is
// and how a path of its reads on this machine.
const backend = new AppBackend({
  locationFile: join(app.getPath('userData'), 'backend.json'),
  privateHostFile: join(app.getPath('userData'), 'wsl-browser-host.json'),
  version: app.getVersion(),
  packaged: app.isPackaged,
  platform: process.platform,
  resources: process.resourcesPath,
  nodeCache: join(app.getPath('userData'), 'linux-node'),
  // From source: pack-linux-backend's output, to try a backend in WSL or on a server.
  ...(process.env.ANTUMI_LINUX_BACKEND ? { linuxBackendFolder: process.env.ANTUMI_LINUX_BACKEND } : {}),
  ...(process.env.ANTUMI_SSH_CONFIG ? { sshConfig: process.env.ANTUMI_SSH_CONFIG } : {})
})
const uiText = (en: string, zh: string): string => uiLocale === 'en' ? en : zh
const PRELOAD = join(__dirname, '../preload/index.js')

let tray: Tray | null = null
let appQuitting = false
// Signed in: warm the whole app out of sight, so the first click on Curia only has to show it.
// Windows carries --autostart; a macOS login item carries no arguments and is recognized in whenReady.
let autostartLaunch = isAutostartLaunch(process.argv)
let mainWindowInitialized = false
let mainWindowReady = false
// Only the window created at launch can start hidden; one the user opens later always shows.
let launchWindowPending = true
// A second launch during an autostart start asks for the window even before it is ready to show.
let revealWhenReady = false
const traySupported = supportsSystemTray(process.platform)
const isTrayActive = (): boolean => tray !== null && !tray.isDestroyed()
const closeBehaviorFile = join(app.getPath('userData'), 'window-close.json')
let closeBehavior: CloseBehavior = DEFAULT_CLOSE_BEHAVIOR
let closeBehaviorWrite = Promise.resolve()
function saveCloseBehavior(behavior: CloseBehavior): Promise<void> {
  const write = closeBehaviorWrite.then(async () => {
    await writeCloseBehavior(closeBehaviorFile, behavior)
    closeBehavior = behavior
  })
  closeBehaviorWrite = write.catch(() => {})
  return write
}
function sendCloseBehavior(behavior: CloseBehavior): void {
  if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
    mainWindow.webContents.send('antumi:close-behavior-changed', behavior)
  }
}
const closeController = new WindowCloseController({
  getBehavior: () => closeBehavior,
  setBehavior: saveCloseBehavior,
  hideWindow: () => mainWindow?.hide(),
  revealWindow: () => revealMainWindow(),
  quitApp: () => app.quit(),
  isAppQuitting: () => appQuitting,
  isTrayActive,
  onBehaviorChanged: sendCloseBehavior,
  requestRendererConfirm: () => {
    if (!mainRendererReady || !mainWindow || mainWindow.isDestroyed() || mainWindow.webContents.isDestroyed() || mainWindow.webContents.isLoading()) return false
    mainWindow.webContents.send('antumi:close-confirm-request')
    return true
  },
  fallbackNativeConfirm: async () => {
    const options = {
      type: 'question' as const,
      title: 'Curia',
      message: uiText('What should happen when you close the window?', '关闭窗口时要执行什么操作？'),
      buttons: [uiText('Minimize to tray', '最小化到系统托盘'), uiText('Quit', '退出'), uiText('Cancel', '取消')],
      checkboxLabel: uiText('Remember my choice', '记住我的选择'),
      defaultId: 0,
      cancelId: 2
    }
    const result = mainWindow && !mainWindow.isDestroyed()
      ? await dialog.showMessageBox(mainWindow, options) : await dialog.showMessageBox(options)
    return { action: result.response === 0 ? 'tray' : result.response === 1 ? 'quit' : 'cancel', remember: result.checkboxChecked }
  }
})

function windowIcon() {
  if (process.platform === 'darwin') return undefined
  const path = trayIconPath({ packaged: app.isPackaged, resourcesPath: process.resourcesPath, mainDir: __dirname, platform: process.platform, exists: existsSync })
  if (!path) return undefined
  const image = nativeImage.createFromPath(path)
  return image.isEmpty() ? undefined : image
}
function refreshTrayMenu(): void {
  if (!isTrayActive()) return
  tray?.setContextMenu(Menu.buildFromTemplate(trayMenuTemplate(uiLocale, { onShow: () => revealMainWindow(), onQuit: () => app.quit() })))
}
function createSystemTray(): void {
  if (!traySupported) return
  const image = windowIcon()
  if (!image) return
  try {
    const icon = image.resize({ width: 16, height: 16, quality: 'best' })
    for (const size of [24, 32]) {
      icon.addRepresentation({ scaleFactor: size / 16, buffer: image.resize({ width: size, height: size, quality: 'best' }).toPNG() })
    }
    tray = new Tray(icon)
    tray.setToolTip('Curia')
    refreshTrayMenu()
    tray.on('click', () => revealMainWindow())
    tray.on('double-click', () => revealMainWindow())
  } catch (error: unknown) {
    console.error('[antumi] system tray did not start', error)
    tray = null
  }
}

ipcMain.handle('antumi:close-behavior-get', () => ({ supported: isTrayActive(), behavior: closeBehavior }))
ipcMain.handle('antumi:close-behavior-set', async (event, behavior: unknown) => {
  if (!fromMain(event.sender)) return
  const parsed = CloseBehavior.safeParse(behavior)
  if (!parsed.success) return
  if (!isTrayActive()) return { supported: false, behavior: closeBehavior }
  await saveCloseBehavior(parsed.data)
  closeController.cancelPrompt()
  sendCloseBehavior(closeBehavior)
  return { supported: isTrayActive(), behavior: closeBehavior }
})
ipcMain.handle('antumi:close-confirm-response', async (event, response: unknown) => {
  if (!fromMain(event.sender)) return
  const parsed = CloseConfirmResponse.safeParse(response)
  if (parsed.success) await closeController.resolveConfirm(parsed.data)
})

ipcMain.handle('antumi:autostart-get', (event) => fromMain(event.sender) ? autostartState() : { supported: false, enabled: false })
ipcMain.handle('antumi:autostart-set', (event, enabled: unknown) => {
  if (!fromMain(event.sender) || typeof enabled !== 'boolean') return autostartState()
  return setAutostart(enabled)
})

// Files an agent wrote, served to the preview frames in the chat: antumi-preview://file/<path>.
// Registered before the app is ready, as a standard scheme so relative links inside a page resolve.
const PREVIEW_SCHEME = 'antumi-preview'
protocol.registerSchemesAsPrivileged([
  { scheme: PREVIEW_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
  { scheme: AGENT_PREVIEW_SCHEME, privileges: { standard: true, secure: true, stream: true } },
  { scheme: VISUALIZATION_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } },
  { scheme: WALLPAPER_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } }
])
const visualizationPages = new VisualizationPages()
const agentPreviewPages = new AgentPreviewPages()
const wallpaperStore = new WallpaperStore(join(app.getPath('userData'), 'wallpaper'))

const PREVIEW_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.avif': 'image/avif', '.bmp': 'image/bmp',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf'
}
// The page may style itself and run its own scripts, but reach nothing else: no network, no other
// frames, no forms, no parent. The renderer's sandbox on the frame keeps it off the app too. The
// frame has no origin of its own (sandboxed), so its files are named by scheme rather than 'self'.
const previewPolicy = (source: string) => [
  "default-src 'none'", `style-src ${source} 'unsafe-inline'`, `img-src ${source} data: blob:`, `font-src ${source} data:`,
  `script-src ${source} 'unsafe-inline'`, `media-src ${source} data: blob:`, "connect-src 'none'", "frame-src 'none'",
  "base-uri 'none'", "form-action 'none'"
].join('; ')

const PREVIEW_MAX_BYTES = 32 * 1024 * 1024

function previewResponse(real: string, body: Buffer, source = `${PREVIEW_SCHEME}:`): Response {
  const type = PREVIEW_TYPES[extname(real).toLowerCase()] ?? 'application/octet-stream'
  const content = type.startsWith('text/html') ? previewHtml(body.toString('utf8')) : body
  return new Response(content, { headers: { 'content-type': type, 'content-security-policy': previewPolicy(source), 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } })
}

async function servePreview(request: Request): Promise<Response> {
  const url = new URL(request.url)
  const named = decodeURIComponent(url.pathname)
  if (url.host !== 'file') return new Response('not found', { status: 404 })
  // A file of a backend this machine has no path to is read through its way there.
  const remote = backend.files()?.read(named, PREVIEW_MAX_BYTES)
  if (remote) {
    const found = await remote
    return found.kind === 'file' ? previewResponse(found.real, found.bytes) : new Response('not found', { status: 404 })
  }
  // A Windows path comes as /C:/x (see urlPath in the renderer).
  const spelled = process.platform === 'win32' && /^\/[a-zA-Z]:\//.test(named) ? named.slice(1) : named
  // A file of a backend in WSL is read where this machine reaches it.
  const path = backend.fromBackendPath(spelled)
  if (!path || !isAbsolute(path)) return new Response('not found', { status: 404 })
  try {
    // The path as it really is: a link may not lead the frame somewhere else under a page's name.
    const real = await realpath(path)
    // Only within a directory the renderer has shown a file from; never an arbitrary absolute path.
    if (!previewPathAllowed(real)) return new Response('not found', { status: 404 })
    const info = await stat(real)
    if (!info.isFile() || info.size > PREVIEW_MAX_BYTES) return new Response('not found', { status: 404 })
    return previewResponse(real, await readFile(real))
  } catch {
    return new Response('not found', { status: 404 })
  }
}

// The renderer names a file it is about to show; its directory becomes readable to the preview frame.
ipcMain.on('antumi:preview-allow', (_event, named: unknown) => {
  if (typeof named !== 'string' || !named) return
  const spelled = process.platform === 'win32' && /^\/[a-zA-Z]:\//.test(named) ? named.slice(1) : named
  const path = backend.fromBackendPath(spelled)
  if (!path || !isAbsolute(path)) return
  allowPreviewDir(dirname(path))
  void realpath(path).then((real) => allowPreviewDir(dirname(real))).catch(() => {})
})

// Main stays thin: tasks, git and PTYs live in core/daemon, so the window
// can close or crash without touching running agents. Browser tabs are the one exception, and
// they are kept apart from the window for the same reason.
// The lights sit in the middle of the title bar's row: the pane headers' height, or the lower title
// bar of its own the renderer shows with the menu collapsed to icons (styles.css, window-frame.css).
const TRAFFIC_LIGHTS = { x: 20, y: 19 }
const COMPACT_TRAFFIC_LIGHTS = { x: 20, y: 13 }

function createWindow(): void {
  const launchWindow = launchWindowPending
  launchWindowPending = false
  // On macOS the sidebar and pane headers take the title bar's place; the renderer
  // mirrors this check (desktop-bridge applyTitleBar) to lay out around the lights.
  const insetTitleBar = process.platform === 'darwin'
  const customCaption = process.platform === 'win32'
  const win = createSidebarWindow((materialOptions) => new BrowserWindow({
    icon: windowIcon(),
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    title: 'Curia',
    titleBarStyle: insetTitleBar || customCaption ? 'hidden' : 'default',
    trafficLightPosition: insetTitleBar ? TRAFFIC_LIGHTS : undefined,
    // Preserve the system frame's resize behavior; Windows draws an app-local caption with larger controls.
    autoHideMenuBar: !insetTitleBar,
    // Real transparency is a resident window property; the renderer exposes or masks it.
    ...materialOptions,
    show: false,
    webPreferences: appWindowWebPreferences(PRELOAD)
  }), process.platform, release())
  mainWindow = win
  mainWindowReady = false
  mainRendererReady = false
  // DWM composes the acrylic accent behind the transparent custom-caption surface. Applying it
  // as soon as the HWND exists (and again before the first show) keeps startup free of a flash.
  if (hasSidebarWindowMaterial(win)) {
    applyNativeWindowGlass(win, { onError: (error) => console.warn('[antumi] native window glass unavailable', error) })
  }
  // An editable field's right-click menu keeps only the four edit actions; undo/redo stay on keys.
  win.webContents.on('context-menu', (event, params) => {
    if (!params.isEditable) return
    event.preventDefault()
    const zh = uiLocale.startsWith('zh')
    Menu.buildFromTemplate([
      { role: 'cut', label: zh ? '剪切' : 'Cut' },
      { role: 'copy', label: zh ? '复制' : 'Copy' },
      { role: 'paste', label: zh ? '粘贴' : 'Paste' },
      { role: 'selectAll', label: zh ? '全选' : 'Select All' }
    ]).popup({ window: win })
  })
  win.on('close', (event) => { void closeController.handleClose(event).catch((error: unknown) => console.error('[antumi] window close failed', error)) })
  // A renderer that dies leaves a transparent, blurred window with nothing in it. Bring a fresh one
  // back; the backend and running agents are untouched. After a few crashes in a row, ask first.
  let rendererCrashes: number[] = []
  win.webContents.on('render-process-gone', (_event, details) => {
    logRenderer(`render-process-gone reason=${details.reason} exitCode=${details.exitCode}`)
    if (mainWindow === win) { mainRendererReady = false; closeController.cancelPrompt() }
    if (appQuitting || details.reason === 'clean-exit' || win.isDestroyed()) return
    const now = Date.now()
    rendererCrashes = rendererCrashes.filter((at) => now - at < 120_000).concat(now)
    if (rendererCrashes.length > 3) {
      logRenderer(`renderer crashed ${rendererCrashes.length} times in 2 minutes; asking before reloading`)
      void dialog.showMessageBox(win, {
        type: 'error',
        title: 'Curia',
        message: uiText('Curia’s window stopped unexpectedly', 'Curia 界面意外退出了'),
        detail: uiText('The backend and running conversations are still alive. Reload the window to continue.', '后台和正在运行的会话都还在，重新加载界面即可继续。'),
        buttons: [uiText('Reload window', '重新加载界面'), uiText('Quit Curia', '退出 Curia')],
        defaultId: 0,
        cancelId: 1,
        noLink: true
      }).then(({ response }) => {
        if (response === 0) { rendererCrashes = []; if (!win.isDestroyed()) win.webContents.reload() }
        else app.quit()
      }).catch((error: unknown) => console.error('[antumi] crash recovery prompt failed', error))
      return
    }
    logRenderer(`renderer crashed; reloading window (attempt ${rendererCrashes.length})`)
    const delay = rendererCrashes.length === 1 ? 250 : 1000
    setTimeout(() => {
      if (appQuitting || win.isDestroyed() || win.webContents.isDestroyed()) return
      win.webContents.reload()
    }, delay)
  })
  win.webContents.on('did-start-navigation', (_event, _url, inPlace, isMainFrame) => {
    if (mainWindow === win && isMainFrame && !inPlace) {
      mainRendererReady = false
      closeController.cancelPrompt()
    }
  })
  win.once('ready-to-show', () => {
    if (hasSidebarWindowMaterial(win)) {
      applyNativeWindowGlass(win, { onError: (error) => console.warn('[antumi] native window glass unavailable', error) })
    }
    mainWindowReady = true
    // A login launch warms the app out of sight; on Windows and Linux the tray icon shows this
    // window, on macOS the Dock or a second launch does.
    if (launchWindow && shouldStartHidden(process.platform, autostartLaunch, isTrayActive(), revealWhenReady)) return
    revealWhenReady = false
    win.show()
  })
  if (insetTitleBar) {
    // Fullscreen hides the traffic lights, so the renderer drops the space kept for them.
    // Resent on every load so a reload while fullscreen keeps the right layout.
    const sendFullScreen = () => win.webContents.send('antumi:full-screen', win.isFullScreen())
    win.on('enter-full-screen', sendFullScreen)
    win.on('leave-full-screen', sendFullScreen)
    win.webContents.on('did-finish-load', sendFullScreen)
  }
  if (customCaption) {
    const sendCaptionState = () => {
      if (!win.isDestroyed() && !win.webContents.isDestroyed()) {
        win.webContents.send('antumi:caption-state', { maximized: win.isMaximized(), fullscreen: win.isFullScreen() })
      }
    }
    win.on('maximize', sendCaptionState)
    win.on('unmaximize', sendCaptionState)
    // Transparent frameless windows do not consistently emit maximize/unmaximize on every
    // Windows build; resize/restore also covers Snap and keeps the caption's restore icon true.
    win.on('resize', sendCaptionState)
    win.on('restore', sendCaptionState)
    win.on('enter-full-screen', sendCaptionState)
    win.on('leave-full-screen', sendCaptionState)
    win.webContents.on('did-finish-load', sendCaptionState)
  }
  // Back in the window, the user sees what waits in its chat; the card has done its job.
  win.on('focus', () => requestPopup.want(false))
  // The card is the window's: it goes with it, so a closed window leaves nothing on screen.
  win.once('closed', () => {
    closeController.cancelPrompt()
    if (mainWindow === win) { mainWindowReady = false; mainRendererReady = false; mainWindow = null }
    requestPopup.destroy()
  })
  loadRenderer(win)
  slot.attachWindow(win)
  win.webContents.on('did-finish-load', () => {
    if (mainWindow === win) { mainRendererReady = true; panelWindows.announce() }
  })
}

function loadRenderer(win: BrowserWindow, hash?: string): void {
  const owner = win.webContents.id
  // A visualization or a plugin page may run scripts, but cannot replace its sandbox with a remote
  // page, nor with another of its kind: only the renderer points a frame at one.
  const framed = [PREVIEW_SCHEME, AGENT_PREVIEW_SCHEME, VISUALIZATION_SCHEME].map((scheme) => `${scheme}:`)
  win.webContents.on('will-frame-navigate', (event) => {
    const from = event.frame?.url ?? ''
    if (!event.isMainFrame && (from.startsWith(`${AGENT_PREVIEW_SCHEME}:`) || from.startsWith(`${VISUALIZATION_SCHEME}:`) || !framed.some((scheme) => event.url.startsWith(scheme)) && event.url !== 'about:blank')) event.preventDefault()
  })
  const release = () => { visualizationPages.remove(owner); agentPreviewPages.remove(owner) }
  win.webContents.on('destroyed', release)
  // A reload or crash loses the page's open overlays and its "uncovered" word. Put menu shortcuts
  // and the browser view back to their resting state, or the reloaded page inherits either.
  const pageReplaced = () => {
    if (win.isDestroyed() || win.webContents.isDestroyed()) return
    win.webContents.setIgnoreMenuShortcuts(false)
    slot.clearOcclusion(win)
  }
  win.webContents.on('render-process-gone', pageReplaced)
  win.webContents.on('did-start-navigation', (_event, _url, inPlace, isMainFrame) => {
    if (isMainFrame) release()
    if (isMainFrame && !inPlace) pageReplaced()
  })
  // A file dropped outside a drop target would otherwise replace the app with that file.
  win.webContents.on('will-navigate', (event, url) => {
    if (url !== win.webContents.getURL()) {
      event.preventDefault()
    }
  })
  // A link in a reply: a web page goes to the browser (a dev server's http:// too), and a note to
  // Obsidian, whose scheme only opens, searches or makes notes in the user's own vaults; nothing
  // else may open a window, or start an app through its scheme.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url) || /^obsidian:/i.test(url)) {
      void shell.openExternal(url)
    }
    return { action: 'deny' }
  })
  if (process.env.ELECTRON_RENDERER_URL) {
    void win.loadURL(hash ? `${process.env.ELECTRON_RENDERER_URL}#${hash}` : process.env.ELECTRON_RENDERER_URL)
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'), hash ? { hash } : {})
  }
}

// Brings the main window up, on a page the renderer is told of when there is one.
function revealMainWindow(target?: unknown): void {
  if (appQuitting) return
  if (!mainWindow || mainWindow.isDestroyed()) createWindow()
  const win = mainWindow
  if (!win) return
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
  if (target !== undefined) {
    if (win.webContents.isLoading()) win.webContents.once('did-finish-load', () => win.webContents.send('antumi:notification-click', target))
    else win.webContents.send('antumi:notification-click', target)
  }
}

const requestPopup = new RequestPopup(() => {
  const win = new BrowserWindow(popupWindowOptions(PRELOAD))
  loadRenderer(win, 'request-popup')
  return win
})

function createPanelWindow(kind: PanelKind, slot: number): BrowserWindow {
  const win = new BrowserWindow({
    icon: windowIcon(),
    width: 1100,
    height: 760,
    minWidth: 720,
    minHeight: 480,
    title: panelWindowTitle(kind, uiLocale),
    show: false,
    autoHideMenuBar: true,
    webPreferences: appWindowWebPreferences(PRELOAD)
  })
  // The page's title is the app name; this window is one panel, and says so.
  win.on('page-title-updated', (event) => event.preventDefault())
  const displays = screen.getAllDisplays()
  const mainBounds = mainWindow && !mainWindow.isDestroyed() ? mainWindow.getBounds() : null
  const mainDisplay = mainBounds ? screen.getDisplayMatching(mainBounds) : screen.getPrimaryDisplay()
  win.setBounds(panelWindowBounds(mainDisplay.workArea, displays.filter((display) => display.id !== mainDisplay.id).map((display) => display.workArea), slot))
  win.once('ready-to-show', () => win.show())
  loadRenderer(win, panelWindowHash(kind))
  return win
}

const panelWindows = new PanelWindows(createPanelWindow, (message) => {
  mainWindow?.webContents.send('antumi:panel-windows', message)
})

function fromMain(sender: WebContents): boolean {
  return sender === mainWindow?.webContents
}

// The installed DSH developer runner is reachable only from the main renderer frame.
const devRunner = new DevRunner(join(process.resourcesPath, 'plugins', 'dsh-dev-runner', 'host.mjs'))
app.on('will-quit', () => devRunner.close())
ipcMain.handle('antumi:dev-runner-available', (event) => fromMain(event.sender) && event.senderFrame === event.sender.mainFrame && devRunner.available())
ipcMain.handle('antumi:dev-runner-request', (event, target: unknown, method: unknown, body: unknown) => {
  if (!fromMain(event.sender) || event.senderFrame !== event.sender.mainFrame ||
      !event.senderFrame?.url.startsWith('file:') || !validDevRunnerRequest(target, method, body)) throw Error('Invalid developer runner request')
  return devRunner.request(target, String(method), typeof body === 'string' ? body : undefined)
})

ipcMain.handle('antumi:caption-state', (event) => {
  if (!fromMain(event.sender) || process.platform !== 'win32' || !mainWindow) return null
  return { maximized: mainWindow.isMaximized(), fullscreen: mainWindow.isFullScreen() }
})
ipcMain.on('antumi:caption-action', (event, action: unknown) => {
  const win = mainWindow
  if (!win || !fromMain(event.sender) || process.platform !== 'win32') return
  if (action === 'minimize') win.minimize()
  else if (action === 'maximize') {
    // A frameless transparent window does not enter WS_MAXIMIZE through win.maximize(): Electron
    // only stretches it over the work area, isMaximized() stays false and the caption never
    // changes to "restore" (so clicking again does nothing). Use the real Win32 state instead;
    // the helper call is asynchronous so this thread keeps pumping while Windows responds.
    const command = win.isMaximized() ? 'restore' : 'maximize'
    const fallback = () => { if (!win.isDestroyed()) { if (command === 'restore') win.unmaximize(); else win.maximize() } }
    if (!hasSidebarWindowMaterial(win)) {
      fallback()
      return
    }
    void controlNativeWindow(win, command, { onError: (error) => console.warn('[antumi] caption command failed', error) }).then((ok) => { if (!ok) fallback() })
  } else if (action === 'close') win.close()
})

// The browser panel's say over the tab on show: which one, where it sits, whether something is
// over it. Bounds arrive as the renderer's CSS pixels; the window's zoom turns them into points.
const Bounds = z.object({ x: z.number().finite(), y: z.number().finite(), width: z.number().finite().min(0), height: z.number().finite().min(0) })
ipcMain.on('antumi:compact-title-bar', (event, compact: unknown) => {
  const owner = BrowserWindow.fromWebContents(event.sender)
  if (!owner || process.platform !== 'darwin' || typeof compact !== 'boolean') return
  owner.setWindowButtonPosition(compact ? COMPACT_TRAFFIC_LIGHTS : TRAFFIC_LIGHTS)
})
ipcMain.on('antumi:panel-shortcuts', (event, settings: unknown) => {
  if (event.sender !== mainWindow?.webContents) return
  const parsed = ShortcutSettings.safeParse(settings)
  if (parsed.success) slot.setPanelShortcuts(parsed.data)
})
ipcMain.handle('antumi:browser-show', (event, tabId: unknown, focus: unknown) => {
  const owner = BrowserWindow.fromWebContents(event.sender)
  if (!owner) return
  const id = typeof tabId === 'string' ? tabId : null
  const view = id ? browserHost?.viewOf(id) ?? null : null
  slot.show(owner, id, view, id ? (browserHost?.viewportOf(id) ?? null) : null)
  if (focus === true && view && !view.webContents.isDestroyed()) view.webContents.focus()
})
ipcMain.on('antumi:browser-bounds', (event, bounds: unknown) => {
  const owner = BrowserWindow.fromWebContents(event.sender)
  const parsed = Bounds.safeParse(bounds)
  if (!owner || !parsed.success) return
  const zoom = event.sender.getZoomFactor()
  const { x, y, width, height } = parsed.data
  slot.setBounds(owner, { x: Math.round(x * zoom), y: Math.round(y * zoom), width: Math.round(width * zoom), height: Math.round(height * zoom) })
})
ipcMain.handle('antumi:browser-occluded', (event, occluded: unknown) => {
  const owner = BrowserWindow.fromWebContents(event.sender)
  if (owner) slot.setOccluded(owner, occluded === true)
})
// While a menu or dialog covers the panel, the native browser view is taken down. Capture its
// last frame first so the renderer can keep painting the page frozen behind the overlay instead
// of the browser area going blank. Take the frame through the tab's debugger: capturePage() on
// this Electron build returns a frame scaled and cropped as if the display scale were applied
// twice (it looks zoomed in), and JPEG smoothing made it read blurrier than the live page. The
// CDP screenshot is the full visible viewport at its physical pixels, lossless.
ipcMain.handle('antumi:browser-snapshot', async (event) => {
  const owner = BrowserWindow.fromWebContents(event.sender)
  if (!owner || !slot.isHost(owner)) return null
  const tabId = slot.shownTabId()
  const view = tabId ? browserHost?.viewOf(tabId) ?? null : null
  if (!view || view.webContents.isDestroyed()) return null
  try {
    const debug = view.webContents.debugger
    if (!debug.isAttached()) debug.attach('1.3')
    const shot = await debug.sendCommand('Page.captureScreenshot', { format: 'png', fromSurface: true })
    if (typeof shot?.data !== 'string') return null
    return `data:image/png;base64,${shot.data}`
  } catch {
    return null
  }
})

// new-group-chat comes only from a file panel window's palette; it is not a shortcut in settings.
const PanelShortcut = z.object({ action: z.union([ShortcutAction, z.literal('new-group-chat')]), addressFocused: z.boolean() })

ipcMain.on('antumi:panel-host-ready', (event) => {
  if (fromMain(event.sender)) panelWindows.announce()
})
ipcMain.on('antumi:panel-receipt', (event, payload: unknown) => {
  if (!fromMain(event.sender)) return
  const parsed = PanelReceipt.safeParse(payload)
  if (parsed.success) panelWindows.acknowledge(parsed.data.id, parsed.data.accepted)
})

ipcMain.handle('antumi:panel-window-open', (event, kind: unknown, commands: unknown) => {
  if (!fromMain(event.sender)) return false
  const parsedKind = parsePanelKind(kind)
  const parsedCommands = parsePanelCommands(commands)
  if (!parsedKind || !parsedCommands) return false
  panelWindows.open(parsedKind, parsedCommands)
  return true
})
ipcMain.handle('antumi:panel-window-focus', (event, kind: unknown) => {
  if (!fromMain(event.sender)) return
  const parsed = parsePanelKind(kind)
  if (parsed) panelWindows.focus(parsed)
})
ipcMain.handle('antumi:panel-window-close', (event, kind: unknown) => {
  if (!fromMain(event.sender)) return
  const parsed = parsePanelKind(kind)
  if (parsed) panelWindows.dismiss(parsed)
})
ipcMain.on('antumi:panel-window-command', (event, kind: unknown, command: unknown) => {
  if (!fromMain(event.sender)) return
  const parsedKind = parsePanelKind(kind)
  const parsedCommands = parsePanelCommands([command])
  const parsed = parsedCommands?.[0]
  if (parsedKind && parsed) panelWindows.send(parsedKind, parsed)
})
ipcMain.on('antumi:panel-window-dock', (event, payload: unknown) => {
  const kind = panelWindows.owns(event.sender)
  const parsed = parseDockPayload(payload)
  if (kind && parsed && parsed.docked === kind) {
    // The panel is about to sit in the main window: bring that window up, not just its object.
    revealMainWindow()
    panelWindows.dock(kind, parsed)
  }
})
ipcMain.on('antumi:panel-window-hide', (event, payload: unknown) => {
  const kind = panelWindows.owns(event.sender)
  const parsed = parseHandoff(payload)
  if (kind && parsed) {
    // On Windows/Linux the last window closes the app, including any unclaimed file handoff.
    if (parsed.files && !mainWindow && process.platform !== 'darwin') createWindow()
    panelWindows.hide(kind, parsed)
  }
})
ipcMain.handle('antumi:panel-quote', (event, payload: unknown) => {
  if (!panelWindows.owns(event.sender)) return false
  const parsed = PanelQuote.safeParse(payload)
  if (!parsed.success) return false
  // The quote lands in the main window's composer; show it so the result is visible.
  revealMainWindow()
  return panelWindows.deliver({ type: 'quote', ...parsed.data })
})
ipcMain.handle('antumi:panel-browser-context', (event, payload: unknown) => {
  if (!panelWindows.owns(event.sender)) return false
  const parsed = PanelBrowserContext.safeParse(payload)
  if (!parsed.success) return false
  revealMainWindow()
  return panelWindows.deliver({ type: 'browser-context', ...parsed.data })
})
// The main window's renderer applies a forwarded shortcut to its own store. A page that is still
// loading (a window opened for this shortcut) has not subscribed yet, so wait for it to load.
function sendPanelShortcutToMain(shortcut: ForwardedPanelShortcut): void {
  const win = mainWindow
  if (!win || win.isDestroyed() || win.webContents.isDestroyed()) return
  const send = () => {
    if (!win.isDestroyed() && !win.webContents.isDestroyed()) win.webContents.send('antumi:panel-shortcut', shortcut)
  }
  if (!mainRendererReady || win.webContents.isLoading()) win.webContents.once('did-finish-load', send)
  else send()
}

ipcMain.on('antumi:panel-shortcut', (event, payload: unknown) => {
  const windowKind = panelWindows.owns(event.sender)
  if (!windowKind) return
  const parsed = PanelShortcut.safeParse(payload)
  if (!parsed.success) return
  runPanelShortcut(parsed.data, windowKind, panelWindows.kinds(), {
    revealMain: () => revealMainWindow(),
    sendToMain: sendPanelShortcutToMain,
    sendToPanel: (kind, command) => panelWindows.send(kind, command),
    focusPanel: (kind) => panelWindows.focus(kind),
    closePanel: (kind) => panelWindows.dismiss(kind)
  })
})

// The version that runs, which a build may set apart from the source's package.json (a beta).
ipcMain.handle('antumi:app-version', () => app.getVersion())
ipcMain.handle('antumi:visualization-create', (event, document: unknown) => {
  if (event.senderFrame !== event.sender.mainFrame) throw new Error('Invalid visualization owner')
  return visualizationPages.create(event.sender.id, document)
})
ipcMain.handle('antumi:visualization-remove', (event, url: unknown) => {
  if (event.senderFrame === event.sender.mainFrame && typeof url === 'string') visualizationPages.remove(event.sender.id, url)
})
ipcMain.handle('antumi:agent-preview-create', (event, reference: unknown) => {
  if (event.senderFrame !== event.sender.mainFrame) throw new Error('Invalid preview owner')
  return agentPreviewPages.create(event.sender.id, AgentPreviewRef.parse(reference))
})
ipcMain.handle('antumi:agent-preview-remove', (event, host: unknown) => {
  if (event.senderFrame === event.sender.mainFrame && typeof host === 'string') agentPreviewPages.remove(event.sender.id, host)
})
const validWallpaperSender = (event: Electron.IpcMainInvokeEvent) => event.senderFrame === event.sender.mainFrame && !requestPopup.owns(event.sender)
ipcMain.handle('antumi:wallpaper-get', (event) => validWallpaperSender(event) ? wallpaperStore.getState() : null)
ipcMain.handle('antumi:wallpaper-pick', async (event) => {
  if (!validWallpaperSender(event)) return { ok: false, reason: 'invalid-file' }
  const options: OpenDialogOptions = {
    title: uiText('Choose background image', '选择背景图片'),
    properties: ['openFile'],
    filters: [{ name: uiText('Images', '图片'), extensions: [...WALLPAPER_DIALOG_EXTENSIONS] }]
  }
  const window = BrowserWindow.fromWebContents(event.sender)
  const result = window ? await dialog.showOpenDialog(window, options) : await dialog.showOpenDialog(options)
  if (result.canceled || !result.filePaths[0]) return { ok: false, reason: 'canceled' }
  return wallpaperStore.setFromFile(result.filePaths[0])
})
ipcMain.handle('antumi:wallpaper-set-file', (event, localPath: unknown) => {
  if (!validWallpaperSender(event) || typeof localPath !== 'string') return { ok: false, reason: 'invalid-file' }
  return wallpaperStore.setFromFile(localPath)
})
ipcMain.handle('antumi:wallpaper-set-bytes', (event, bytes: unknown) => {
  if (!validWallpaperSender(event) || !(bytes instanceof Uint8Array)) return { ok: false, reason: 'invalid-file' }
  if (bytes.byteLength > MAX_WALLPAPER_BYTES) return { ok: false, reason: 'too-large' }
  return wallpaperStore.setFromBytes(bytes)
})
ipcMain.handle('antumi:wallpaper-clear', async (event) => {
  if (!validWallpaperSender(event)) return false
  return wallpaperStore.clear().then(() => true, () => false)
})

ipcMain.handle('antumi:core-endpoint', () => backend.coreEndpoint())

// Where the backend runs, and the choice of it for the next start: the app talks to one backend
// for as long as it runs, so a new choice restarts it.
ipcMain.handle('antumi:backend-location', () => backend.state())
// Where the backend runs and whether its files are reached here, without listing WSL distros:
// asked as each window opens, and each time a folder is picked.
ipcMain.handle('antumi:backend-access', async () => {
  await backend.start()
  return backend.access()
})
ipcMain.handle('antumi:backend-location-set', async (_event, location: unknown) => {
  const parsed = BackendLocation.safeParse(location)
  if (!parsed.success) return false
  await backend.choose(parsed.data)
  // app.relaunch() repeats this process's arguments. A backend switch is a user-requested restart,
  // so leave out `--autostart`, or the restarted app starts hidden in the tray and seems to vanish.
  app.relaunch({ args: process.argv.slice(1).filter((arg) => arg !== AUTOSTART_ARG) })
  app.quit()
  return true
})
// A file or folder dropped on the window, put where the backend runs for core to read there: its
// path there, or what went wrong as { error }. Refused where core reads this machine's files itself.
ipcMain.handle('antumi:put-dropped', async (_event, local: unknown) => {
  if (typeof local !== 'string' || !isAbsolute(local)) return { error: uiText('Invalid file path', '文件路径无效') }
  const files = backend.files()
  if (!files) return { error: uiText('Curia reads the files of this computer itself', 'Curia 能直接读到这台电脑上的文件') }
  const done = await files.put(local, 'drops')
  if (done.kind === 'ok') return { path: done.path }
  if (done.kind === 'too-large') return { error: uiText('Over 100 MB, too large to put on the server', '超过 100 MB，不能放到服务器上') }
  return { error: uiText(`Could not put it on the server: ${done.detail}`, `没能放到服务器上：${done.detail}`) }
})

// A file dropped on the window, named as core reads it. Synchronous, as the drop's handler is.
ipcMain.on('antumi:backend-path', (event, path: unknown) => {
  event.returnValue = typeof path === 'string' ? backend.toBackendPath(path) : null
})

// A folder or file the user picked, as core names it. One a backend in WSL cannot reach (another
// distro's, a network share), or any on this machine for a backend that has no path to them (a
// server), is said so rather than handed over as a path that leads nowhere.
function picked(window: BrowserWindow | null, path: string | undefined): string | null {
  if (!path) return null
  const named = backend.toBackendPath(path)
  if (named) return named
  const message = backend.files()
    ? uiText('Curia runs on another machine, which cannot reach the files of this computer', 'Curia 运行在另一台机器上，访问不到这台电脑上的文件')
    : uiText('This place cannot be reached from the WSL distro Curia runs in', '运行 Curia 的 WSL 发行版访问不到这个位置')
  const options = { type: 'warning' as const, message, detail: path }
  if (window && !window.isDestroyed()) dialog.showMessageBoxSync(window, options)
  else dialog.showMessageBoxSync(options)
  return null
}

// Drives prefers-color-scheme in every window and the native chrome with it.
ipcMain.handle('antumi:set-theme', (_event, theme: unknown) => {
  if (theme === 'system' || theme === 'light' || theme === 'dark') {
    nativeTheme.themeSource = theme
  }
})

// The sidebar can only query the backdrop established when its main window was
// created. Never reconfigure the native window in response to renderer preferences.
function sidebarMaterialAvailable(sender: WebContents): boolean {
  const win = mainWindow
  return !!win && !win.isDestroyed() && sender === win.webContents && hasSidebarWindowMaterial(win)
}
ipcMain.handle('antumi:get-sidebar-material', (event) => sidebarMaterialAvailable(event.sender))
// Compatibility with older renderer bundles: this channel is read-only too.
ipcMain.handle('antumi:set-sidebar-material', (event, _enabled: unknown) => sidebarMaterialAvailable(event.sender))

ipcMain.handle('antumi:set-language', (event, locale: unknown) => {
  if (event.sender !== mainWindow?.webContents && !requestPopup.owns(event.sender)) return
  const parsed = UiLocale.safeParse(locale)
  if (!parsed.success || parsed.data === uiLocale) return
  uiLocale = parsed.data
  refreshTrayMenu()
  panelWindows.retitle(uiLocale)
  Menu.setApplicationMenu(Menu.buildFromTemplate(applicationMenu(uiLocale, process.platform, app.getName())))
})

// While a shortcut is being recorded in Settings, or the keyboard is in a panel window's browser
// panel or terminal, the application menu's own accelerators (reload, close window, zoom, full
// screen…) would run first. The main window and an open panel window hold them off for as long as
// they are listening, and a reload/crash below puts them back.
ipcMain.handle('antumi:set-menu-shortcuts-ignored', (event, ignored: unknown) => {
  if (!menuShortcutSenderAllowed(event.sender, mainWindow?.webContents, panelWindows) || typeof ignored !== 'boolean') return false
  event.sender.setIgnoreMenuShortcuts(ignored)
  return true
})

// Chrome's words for a page that asks before it is left, over the window the user is in. Modal and
// synchronous: Electron needs the answer before the page's leaving goes on or is called off.
function confirmLeavePage(): boolean {
  const window = BrowserWindow.getFocusedWindow() ?? mainWindow
  const options = {
    type: 'question' as const,
    buttons: [uiText('Leave', '离开'), uiText('Stay', '留下')],
    defaultId: 1,
    cancelId: 1,
    message: uiText('Leave site?', '离开此网站？'),
    detail: uiText('Changes you made may not be saved.', '系统可能不会保存您所做的更改。')
  }
  return (window && !window.isDestroyed() ? dialog.showMessageBoxSync(window, options) : dialog.showMessageBoxSync(options)) === 0
}

// The local directory picker belongs to the main renderer and the trusted detached Git panel.
ipcMain.handle('antumi:wsl-folder-browse', async (event, request: unknown) => {
  const access = backend.access()
  const pickerWindow = fromMain(event.sender) || panelWindows.owns(event.sender) === 'git'
  if (!pickerWindow || event.senderFrame !== event.sender.mainFrame ||
      !event.senderFrame?.url.startsWith('file:') || process.platform !== 'win32' || access.where !== null || !access.filesHere) {
    return { kind: 'error', code: 'unavailable' }
  }
  const result = await browseWslFolder(request)
  if (result.kind !== 'pick') return result
  // A backend change while the directory was being checked must not return the old location.
  const current = backend.access()
  if (current.where !== null || !current.filesHere) return { kind: 'error', code: 'unavailable' }
  const target = backend.toBackendPath(result.target)
  return target ? { kind: 'pick', target } : { kind: 'error', code: 'unavailable' }
})

ipcMain.handle('antumi:pick-folder', async (event, defaultPath: unknown, title: unknown, source: unknown) => {
  const window = BrowserWindow.fromWebContents(event.sender)
  // The renderer names a place as core does. A browse origin applies only to a local Windows
  // backend; other backends retain their own folder dialog/path mapping.
  const previous = typeof defaultPath === 'string' ? backend.fromBackendPath(defaultPath) : null
  let start = previous ?? backend.dialogStart()
  if (process.platform === 'win32' && backend.access().where === null && (source === 'windows' || source === 'wsl')) {
    const folder = await localWindowsFolderStart(source, previous, homedir())
    if (folder === null) {
      const message = uiText('No WSL folder available', '没有可用的 WSL 文件夹')
      if (window && !window.isDestroyed()) dialog.showMessageBoxSync(window, { type: 'warning', message })
      else dialog.showMessageBoxSync({ type: 'warning', message })
      return null
    }
    start = folder
  }
  const options: OpenDialogOptions = {
    title: typeof title === 'string' && title ? title : uiText('Choose code repository', '选择代码仓库'),
    properties: ['openDirectory'],
    defaultPath: start
  }
  const result = window ? await dialog.showOpenDialog(window, options) : await dialog.showOpenDialog(options)
  return result.canceled ? null : picked(window, result.filePaths[0])
})

// Bookmarks to bring into the built-in browser: from another browser's profile on this machine, or
// from a page of them a browser exported. Read here, where the user's files are; core keeps them.
// A path the renderer named, which is core's, as this machine opens it. `~` is core's home: a
// backend in WSL has put the distro's there already, one on this machine has this machine's.
function hereOf(path: string): string | null {
  const here = backend.fromBackendPath(path)
  return here !== null && (here === '~' || /^~[\\/]/.test(here)) ? join(homedir(), here.slice(1)) : here
}

const bookmarkPlaces = (): BookmarkPlaces => ({ platform: process.platform, home: homedir(), env: process.env })
ipcMain.handle('antumi:browser-homepage', async () => {
  try { return await defaultBrowserHomepage(app.getApplicationNameForProtocol('https://'), bookmarkPlaces()) } catch { return null }
})
ipcMain.handle('antumi:bookmark-sources', () => findBookmarkSources(bookmarkPlaces()))
ipcMain.handle('antumi:bookmark-read', (_event, id: unknown) => (typeof id === 'string' ? readBookmarkSource(id, bookmarkPlaces()) : []))
ipcMain.handle('antumi:bookmark-pick-html', async (event) => {
  const options: OpenDialogOptions = {
    title: uiText('Choose exported bookmarks', '选择导出的收藏文件'),
    properties: ['openFile'],
    filters: [{ name: uiText('Bookmarks page', '收藏网页文件'), extensions: ['html', 'htm'] }]
  }
  const window = BrowserWindow.fromWebContents(event.sender)
  const result = window ? await dialog.showOpenDialog(window, options) : await dialog.showOpenDialog(options)
  const file = result.canceled ? null : result.filePaths[0]
  if (!file) return null
  const info = await stat(file)
  if (info.size > 64 * 1024 * 1024) return []
  return htmlBookmarks(await readFile(file, 'utf8'))
})

// Shows a file a reply names in the system's file manager: the first of the paths the renderer
// resolved it to that exists. Showing never opens or runs it, so a path an agent wrote cannot start
// anything.
ipcMain.handle('antumi:reveal-file', async (_event, candidates: unknown) => {
  // Files this machine has no path to are in no file manager here.
  if (!Array.isArray(candidates) || backend.files()) return null
  for (const candidate of candidates.slice(0, 20)) {
    if (typeof candidate !== 'string') continue
    const path = hereOf(candidate)
    if (!path || !isAbsolute(path)) continue
    try {
      await stat(path)
    } catch {
      continue
    }
    shell.showItemInFolder(path)
    return path
  }
  return null
})

// A file of a backend this machine has no path to: the user saves a copy here, and the default app
// opens that copy. Edits stay in the saved file; nothing is written back to the server.
function serverCopyFolder(): string {
  try {
    const downloads = app.getPath('downloads')
    if (existsSync(downloads)) return downloads
  } catch { /* fall back to the home folder */ }
  return homedir()
}

async function openServerFile(named: string, read: Promise<BackendFileRead>, window: BrowserWindow | null): Promise<string> {
  const outcome = await openServerFileCopy(read, {
    chooseTarget: async (suggested) => {
      const options: SaveDialogOptions = {
        title: uiText('Save a server file copy (edits stay local)', '保存服务器文件副本（编辑不会写回服务器）'),
        buttonLabel: uiText('Save copy and open', '保存副本并打开'),
        defaultPath: join(serverCopyFolder(), suggested),
        properties: ['showOverwriteConfirmation'],
        ...(process.platform === 'darwin' ? { message: uiText('Edits are kept in the local copy; the server file is not changed.', '编辑只保存在本机副本，服务器上的文件不变。') } : {})
      }
      const result = window && !window.isDestroyed() ? await dialog.showSaveDialog(window, options) : await dialog.showSaveDialog(options)
      return result.canceled || !result.filePath ? null : result.filePath
    },
    write: (path, bytes) => writeFile(path, bytes),
    open: (path) => shell.openPath(path)
  })
  switch (outcome.kind) {
    case 'opened':
    case 'canceled':
      return ''
    case 'not-a-file':
      return uiText('A folder on the server cannot be opened on this computer', '服务器上的文件夹不能在这台电脑上打开')
    case 'too-large':
      return uiText('The file is over 100 MB, too large to open from the server', '文件超过 100 MB，不能从服务器上打开')
    case 'invalid-target':
      return uiText('Cannot save the copy: the chosen location is invalid', '无法保存副本：所选位置无效')
    case 'write-failed':
      return uiText(`Cannot save a copy of the server file: ${outcome.path} (${outcome.detail})`, `无法保存服务器文件副本：${outcome.path}（${outcome.detail}）`)
    case 'open-failed':
      return uiText(`Saved a copy, but cannot open it with the default app: ${outcome.path} (${outcome.detail})`, `已保存副本，但无法用默认应用打开：${outcome.path}（${outcome.detail}）`)
    case 'unavailable':
      return uiText(`Cannot open file: ${named}`, `无法打开文件：${named}`)
  }
}

ipcMain.handle('antumi:open-file', async (event, named: unknown) => {
  const remote = typeof named === 'string' ? backend.files()?.read(named, SERVER_COPY_MAX_BYTES) : undefined
  if (remote && typeof named === 'string') return openServerFile(named, remote, BrowserWindow.fromWebContents(event.sender)).catch(() => uiText(`Cannot open file: ${named}`, `无法打开文件：${named}`))
  const file = typeof named === 'string' ? backend.fromBackendPath(named) : null
  if (!file || !isAbsolute(file) || file.includes('\0')) return uiText('Invalid file path', '文件路径无效')
  try {
    const info = await stat(file)
    if (!info.isFile() && !info.isDirectory()) return uiText('This file cannot be opened', '不支持打开此文件')
    return await shell.openPath(file)
  } catch {
    return uiText(`Cannot open file: ${file}`, `无法打开文件：${file}`)
  }
})

// User-selected document preview. Like image preview, reads backend paths through the active
// backend, but accepts only supported document types and returns bounded bytes, never executable HTML.
ipcMain.handle('antumi:preview-document', async (_event, named: unknown, known: unknown): Promise<PreviewDocumentResult> => {
  const format = typeof named === 'string' && !named.includes('\0') ? documentFormat(named) : null
  if (!format || typeof named !== 'string') return { kind: 'error', reason: 'unavailable' }
  const revision = typeof known === 'string' && /^[0-9a-f]{64}$/.test(known) ? known : undefined
  try {
    const remote = backend.files()?.read(named, DOCUMENT_MAX_BYTES)
    if (remote) {
      const found = await remote
      if (found.kind !== 'file') return { kind: 'error', reason: found.kind === 'too-large' ? 'too-large' : 'unavailable' }
      return previewDocument(format, found.bytes, process.env.LOCALAPPDATA, revision)
    }
    const file = backend.fromBackendPath(named)
    if (!file || !isAbsolute(file)) return { kind: 'error', reason: 'unavailable' }
    const bytes = await boundedDocumentRead(await realpath(file))
    return bytes === null ? { kind: 'error', reason: 'too-large' } : previewDocument(format, bytes, process.env.LOCALAPPDATA, revision)
  } catch { return { kind: 'error', reason: 'unavailable' } }
})

// The editors and terminals installed here, looked for once a run: apps come and go rarely, and a
// new one shows after a restart.
let apps: Promise<InstalledApp[]> | null = null
const exists = (path: string) => stat(path).then(() => true, () => false)
const foundApps = () => (apps ??= installedApps(process.platform, homedir(), exists))

// Each with its own icon, read from the app itself, so nothing of a brand is bundled here. As the
// Finder shows it: getFileIcon goes by the extension on macOS, so every .app gets the same one.
// Where this machine has no path to the backend's files, only those that open them there themselves.
ipcMain.handle('antumi:open-with-apps', async () => Promise.all((await foundApps()).filter((entry) => backend.files()?.editors.includes(entry.id) ?? true).map(async ({ path, ...entry }) => {
  const icon = await (process.platform === 'win32' ? app.getFileIcon(path, { size: 'normal' }) : nativeImage.createThumbnailFromPath(path, { width: 64, height: 64 })).then((image) => image.toDataURL(), () => null)
  return { ...entry, icon }
})))

// A file opened in one of those apps, named by its id: the renderer never names what runs.
ipcMain.handle('antumi:open-with', async (_event, named: unknown, id: unknown) => {
  // Where this machine has no path to the file, only an editor that reaches it itself, by its URL.
  const files = backend.files()
  if (files) {
    if (typeof named !== 'string' || !named.startsWith('/') || named.includes('\0')) return uiText('Invalid file path', '文件路径无效')
    const url = typeof id === 'string' ? files.editorUrl(id, named, (await files.isDirectory(named)) === false) : null
    if (!url) return uiText('This app cannot open files on the server', '这个应用打不开服务器上的文件')
    try {
      await shell.openExternal(url)
      return ''
    } catch {
      return uiText(`Cannot open on the server: ${named}`, `无法打开服务器上的：${named}`)
    }
  }
  const file = typeof named === 'string' ? backend.fromBackendPath(named) : null
  if (!file || !isAbsolute(file) || file.includes('\0')) return uiText('Invalid file path', '文件路径无效')
  const chosen = (await foundApps()).find((entry) => entry.id === id)
  if (!chosen) return uiText('App not found', '找不到这个应用')
  try {
    await openWith(chosen, file)
    return ''
  } catch {
    return uiText(`Cannot open with ${chosen.name}: ${file}`, `无法用 ${chosen.name} 打开：${file}`)
  }
})

// What the renderer says and where a click leads; the target is handed back as it came.
const Notice = z.object({ title: z.string().max(200), body: z.string().max(1000), target: z.unknown() })

// A system notification from the renderer, which decides what is worth one; clicking it brings
// the window up and tells the renderer where to go. Main only relays: what is said is the
// renderer's, so an older or newer renderer changes nothing here.
const systemNotifications = createSystemNotifications({
  supported: () => Notification.isSupported(),
  create: (options) => new Notification(options),
  reveal: (target) => revealMainWindow(target),
  platform: process.platform,
  // Windows clicks on notifications whose object is no longer in memory (a restart, or a toast
  // left in the Action Center) only reach the app through this callback.
  handleActivation: process.platform === 'win32' && typeof Notification.handleActivation === 'function'
    ? (listener) => Notification.handleActivation(listener)
    : undefined,
  log: (message, error) => {
    if (error === undefined) console.error(message)
    else console.error(message, error)
  }
})

ipcMain.handle('antumi:notify', (_event, notice: unknown) => {
  const parsed = Notice.safeParse(notice)
  if (!parsed.success) return false
  return systemNotifications.notify(parsed.data)
})

// A critical renderer error or crash, kept on disk beside the backend logs for diagnosis.
ipcMain.on('antumi:renderer-error', (_event, message: unknown) => {
  if (typeof message === 'string' && message) logRenderer(message.slice(0, 4000))
})

// How many things wait on the user, on the dock icon (macOS) or launcher (Linux). Windows shows
// no count without an overlay icon, which this does not draw.
ipcMain.handle('antumi:set-badge', (_event, count: unknown) => {
  if (typeof count === 'number' && Number.isInteger(count) && count >= 0) app.setBadgeCount(count)
})

// The card of waiting requests (request-popup.ts). Only the main window asks for it or puts it
// away, and only the card says how it is laid out or where a click on it leads.
ipcMain.handle('antumi:request-popup-default-mode', () => {
  return defaultIslandMode(islandDisplay(screen.getAllDisplays(), screen.getPrimaryDisplay()), process.platform)
})
ipcMain.handle('antumi:request-popup', (event, wanted: unknown) => {
  if (event.sender !== mainWindow?.webContents || typeof wanted !== 'boolean') return
  requestPopup.want(wanted)
})
ipcMain.handle('antumi:request-popup-mode', (event, mode: unknown) => {
  if (event.sender !== mainWindow?.webContents || (mode !== 'requests' && mode !== 'always')) return
  requestPopup.setMode(mode)
})
const PopupAttention = z.array(z.string()).max(10_000)
ipcMain.on('antumi:request-popup-attention', (event, unseen: unknown) => {
  const parsed = PopupAttention.safeParse(unseen)
  if (event.sender !== mainWindow?.webContents || !parsed.success) return
  requestPopup.setAttention(parsed.data)
})
const PopupLayout = z.object({ visible: z.boolean(), height: z.number().finite().min(0).max(10_000) })
ipcMain.on('antumi:request-popup-layout', (event, layout: unknown) => {
  const parsed = PopupLayout.safeParse(layout)
  if (!requestPopup.owns(event.sender) || !parsed.success) return
  requestPopup.layout(parsed.data.visible, parsed.data.height)
})
ipcMain.on('antumi:request-popup-interactive', (event, interactive: unknown) => {
  if (!requestPopup.owns(event.sender) || typeof interactive !== 'boolean') return
  requestPopup.setInteractive(interactive)
})
// The target goes to the main window as a notification's would, which checks it the same way.
ipcMain.handle('antumi:request-popup-open', (event, target: unknown) => {
  if (!requestPopup.owns(event.sender)) return
  requestPopup.want(false)
  revealMainWindow(target)
})

// How often a daemon an update left running, busy at launch, is asked again whether it can go,
// and a daemon that is gone is started again.
const OLD_DAEMON_CHECK_MS = 5 * 60_000

// Packaged, a second launch would race the first for daemon and core; hand it to the open window.
const primary = !app.isPackaged || app.requestSingleInstanceLock()
if (!primary) {
  app.quit()
}
app.on('second-instance', () => {
  if (appQuitting) return
  // A user launch during an autostart start arrives before the window exists; remember it so the
  // window shows as soon as it is ready instead of staying hidden in the tray.
  revealWhenReady = true
  if (mainWindowInitialized) revealMainWindow()
})

// macOS has no tray: a Dock click or reopening the app brings back the window a login launch left
// hidden, and creates one when it was closed. Before the window is ready, ask for it on ready.
app.on('activate', () => {
  if (appQuitting) return
  if (!mainWindowInitialized) {
    revealWhenReady = true
    return
  }
  if (!mainWindow) {
    createWindow()
    return
  }
  if (!mainWindowReady) {
    revealWhenReady = true
    return
  }
  revealMainWindow()
})

// After the backend: ensureBackend may move the home, and the host file belongs in the one core reads.
// Elsewhere, tabs go out through the backend's machine where it can, and downloads are put where
// the agent reads them where this machine has no path to its files.
const browserHostLifecycle = new BrowserHostLifecycle<BrowserHost>({
  start: async () => {
    let remote: BrowserServer | null = null
    try {
      await backend.start()
      const files = backend.files()
      remote = {
        proxy: await backend.browserProxy(),
        mirror: files ? async (local: string) => { const put = await files.put(local, 'downloads'); return put.kind === 'ok' ? put.path : null } : null
      }
    } catch {
      // No backend machine: the browser still runs on this machine, without its tabs going out there.
    }
    return startBrowserHost(slot, backend.browserHostFile(), confirmLeavePage, remote, () => uiLocale)
  },
  onStarted: (host) => {
    browserHost = host
    backend.browserHostStarted(host.server)
  },
  quit: () => app.quit(),
  exit: (code) => app.exit(code)
})

void app.whenReady().then(async () => {
  if (!primary) return
  protocol.handle(PREVIEW_SCHEME, servePreview)
  protocol.handle(AGENT_PREVIEW_SCHEME, (request) => agentPreviewPages.serve(request, async ({ conversationId, path }, resource, origin) => {
    const endpoint = await backend.coreEndpoint()
    if (!endpoint) return new Response('not found', { status: 404 })
    const rpc = await connectRpc(coreUrl(endpoint))
    try {
      const file = await rpc.call('previews.read', { conversationId, path, resource })
      return file ? previewResponse(resource, Buffer.from(file.data, 'base64'), origin) : new Response('not found', { status: 404 })
    } finally {
      rpc.close()
    }
  }))
  protocol.handle(VISUALIZATION_SCHEME, (request) => visualizationPages.serve(request))
  protocol.handle(WALLPAPER_SCHEME, (request) => wallpaperStore.serve(request))
  // Windows names a notification's sender by this id, the installer's shortcut carries the same.
  if (process.platform === 'win32') app.setAppUserModelId('dev.antumi.lite')
  // Register before any window exists: a click that launched the app is held for this handler.
  systemNotifications.listen()
  uiLocale = resolveUiLocale('system', app.getPreferredSystemLanguages())
  Menu.setApplicationMenu(Menu.buildFromTemplate(applicationMenu(uiLocale, process.platform, app.getName())))
  closeBehavior = await readCloseBehavior(closeBehaviorFile)
  if (appQuitting) return
  // A macOS login item starts the app without --autostart; ask the login item service once ready.
  autostartLaunch = isLoginLaunch(process.platform, process.argv, wasOpenedAtLogin())
  createSystemTray()
  mainWindowInitialized = true
  createWindow()
  void browserHostLifecycle.start()
  // A failed check is only logged: the next tick tries again.
  setInterval(
    () => void backend.replaceOldDaemon().catch((error: unknown) => console.error('[antumi] the old daemon was not replaced', error)),
    OLD_DAEMON_CHECK_MS
  ).unref()
})

app.on('before-quit', (event) => {
  appQuitting = true
  closeController.cancelPrompt()
  // Preferences live in localStorage, which Chromium writes to disk a little later; an update's
  // relaunch could otherwise start on the choice made just before it.
  session.defaultSession.flushStorageData()
  panelWindows.beginQuit()
  backend.stop()
  // The tabs go with the app, and the host file with them, so core sees the browser as closed
  // rather than finding a port nothing answers on. A host still starting is waited for, then closed.
  if (browserHostLifecycle.beforeQuit()) event.preventDefault()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('will-quit', () => {
  tray?.destroy()
  tray = null
})
