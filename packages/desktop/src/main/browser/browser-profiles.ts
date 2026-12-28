import path from 'node:path'

export type BrowserPlaces = { platform: NodeJS.Platform; home: string; env: NodeJS.ProcessEnv }
export type BrowserDataRoot = 'local' | 'roaming'

export type ChromiumBrowser = {
  id: string
  name: string
  applications: readonly string[]
  dirs: Partial<Record<NodeJS.Platform, string>>
  // Opera on Windows keeps its user data in Roaming AppData rather than Local AppData.
  root?: BrowserDataRoot
  searchHomepage: string | null
}

export const CHROMIUM_BROWSERS: ReadonlyArray<ChromiumBrowser> = [
  { id: 'chrome', name: 'Google Chrome', applications: ['googlechrome', 'chrome'], dirs: { darwin: 'Google/Chrome', win32: 'Google/Chrome/User Data', linux: 'google-chrome' }, searchHomepage: 'https://www.google.com/' },
  { id: 'edge', name: 'Microsoft Edge', applications: ['microsoftedge', 'msedge'], dirs: { darwin: 'Microsoft Edge', win32: 'Microsoft/Edge/User Data', linux: 'microsoft-edge' }, searchHomepage: 'https://www.bing.com/' },
  { id: 'ego', name: 'Ego Lite', applications: ['ego', 'egobrowser', 'egolite'], dirs: { win32: 'Citro Labs/ego lite/User Data' }, searchHomepage: null },
  { id: 'brave', name: 'Brave', applications: ['brave', 'bravebrowser'], dirs: { darwin: 'BraveSoftware/Brave-Browser', win32: 'BraveSoftware/Brave-Browser/User Data', linux: 'BraveSoftware/Brave-Browser' }, searchHomepage: 'https://search.brave.com/' },
  { id: 'arc', name: 'Arc', applications: ['arc'], dirs: { darwin: 'Arc/User Data' }, searchHomepage: null },
  { id: 'vivaldi', name: 'Vivaldi', applications: ['vivaldi', 'vivaldistable'], dirs: { darwin: 'Vivaldi', win32: 'Vivaldi/User Data', linux: 'vivaldi' }, searchHomepage: null },
  { id: 'opera', name: 'Opera', applications: ['opera'], dirs: { darwin: 'com.operasoftware.Opera', win32: 'Opera Software/Opera Stable', linux: 'opera' }, root: 'roaming', searchHomepage: null },
  { id: 'opera-gx', name: 'Opera GX', applications: ['operagx'], dirs: { darwin: 'com.operasoftware.OperaGX', win32: 'Opera Software/Opera GX Stable', linux: 'opera-gx' }, root: 'roaming', searchHomepage: null },
  { id: 'yandex', name: 'Yandex Browser', applications: ['yandex', 'yandexbrowser'], dirs: { darwin: 'Yandex/YandexBrowser', win32: 'Yandex/YandexBrowser/User Data', linux: 'yandex-browser' }, searchHomepage: null },
  { id: '360chrome', name: '360 极速浏览器', applications: ['360chrome'], dirs: { win32: '360Chrome/Chrome/User Data' }, searchHomepage: null },
  { id: '360chromex', name: '360 极速浏览器 X', applications: ['360chromex'], dirs: { win32: '360ChromeX/Chrome/User Data' }, searchHomepage: null },
  { id: 'chromium', name: 'Chromium', applications: ['chromium', 'chromiumbrowser'], dirs: { darwin: 'Chromium', win32: 'Chromium/User Data', linux: 'chromium' }, searchHomepage: 'https://www.google.com/' }
]

export function browserDataRoot({ platform, home, env }: BrowserPlaces, root: BrowserDataRoot = 'local'): string | null {
  if (platform === 'darwin') return path.join(home, 'Library', 'Application Support')
  if (platform === 'win32') return (root === 'roaming' ? env.APPDATA : env.LOCALAPPDATA) ?? null
  if (platform === 'linux') return env.XDG_CONFIG_HOME ?? path.join(home, '.config')
  return null
}

// The user-data folder of a Chromium-based browser, where it keeps Local State and its profiles.
export function chromiumBrowserDataDir(browser: ChromiumBrowser, places: BrowserPlaces): string | null {
  const dir = browser.dirs[places.platform]
  const root = browserDataRoot(places, browser.root)
  return dir && root ? path.join(root, dir) : null
}

export function browserApplicationId(application: string): string {
  return application.toLowerCase().replace(/\.(?:desktop|app)$/, '').replace(/[^a-z0-9]/g, '')
}

export function validBrowserProfileDir(dir: string): boolean {
  return dir !== '' && !dir.includes('..') && !/[\\/]/.test(dir)
}
