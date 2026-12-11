// Electron's background material is supported by DWM on Windows 11 22H2 and newer.
// It is not the BrowserWindow transparency flag (which would change the native frame).
export function supportsSidebarWindowMaterial(platform: string, release: string): boolean {
  const [major, , build] = release.split('.').map(Number)
  return platform === 'win32' && major === 10 && Number.isInteger(build) && build! >= 22621
}

type SidebarWindowMaterialOptions = {
  backgroundMaterial?: 'mica'
  backgroundColor?: string
}

const initialized = new WeakSet<object>()

// Set up the system backdrop once, while the main window is still hidden. Keep it
// resident for the life of this BrowserWindow: switching DWM material or native
// background colour at runtime can invalidate the whole HWND and flash the desktop.
// Disabling translucent sidebar is a renderer-only opaque cover; DWM stays Mica.
export function createSidebarWindow<T extends object>(
  create: (materialOptions: SidebarWindowMaterialOptions) => T,
  platform: string,
  release: string
): T {
  if (supportsSidebarWindowMaterial(platform, release)) {
    try {
      const win = create({ backgroundMaterial: 'mica', backgroundColor: '#00000000' })
      initialized.add(win)
      return win
    } catch {
      // If creation with the material is unavailable, use the normal opaque
      // constructor. The renderer can still offer its CSS-only backdrop.
    }
  }
  return create({})
}

// This is a read-only, per-window capability; no runtime setter exists here.
export function hasSidebarWindowMaterial(win: object): boolean {
  return initialized.has(win)
}
