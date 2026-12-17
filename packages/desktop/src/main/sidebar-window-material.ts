// Electron's background material is supported by DWM on Windows 11 22H2 and newer.
// The supported constructor pairs it with a transparent, custom-caption frameless window.
export function supportsSidebarWindowMaterial(platform: string, release: string): boolean {
  const [major, , build] = release.split('.').map(Number)
  return platform === 'win32' && major === 10 && Number.isInteger(build) && build! >= 22621
}

type SidebarWindowMaterialOptions = {
  backgroundMaterial?: 'mica' | 'acrylic' | 'none'
  backgroundColor?: string
  transparent?: boolean
  frame?: boolean
  thickFrame?: boolean
}

const initialized = new WeakSet<object>()

// Acrylic and Mica are focus-dependent system materials: Windows replaces them with a solid
// fallback when another app takes focus. Use a focus-independent transparent surface instead;
// the renderer supplies the adjustable tint, backdrop blur and rounded outer clipping.
export function createSidebarWindow<T extends object>(
  create: (materialOptions: SidebarWindowMaterialOptions) => T,
  platform: string,
  release: string
): T {
  if (supportsSidebarWindowMaterial(platform, release)) {
    try {
      const win = create({ backgroundMaterial: 'none', backgroundColor: '#00000000', transparent: true, frame: false, thickFrame: true })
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
