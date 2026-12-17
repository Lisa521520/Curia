import { describe, expect, it, vi } from 'vitest'
import { createSidebarWindow, hasSidebarWindowMaterial, supportsSidebarWindowMaterial } from './sidebar-window-material'

describe('resident native sidebar background material', () => {
  it('is restricted to Windows 11 22H2 or later', () => {
    expect(supportsSidebarWindowMaterial('win32', '10.0.22621')).toBe(true)
    expect(supportsSidebarWindowMaterial('win32', '10.0.26200')).toBe(true)
    for (const release of ['10.0.19045', '10.0.22000', '6.3.9600', 'invalid']) {
      expect(supportsSidebarWindowMaterial('win32', release)).toBe(false)
    }
    expect(supportsSidebarWindowMaterial('linux', '10.0.26200')).toBe(false)
    expect(supportsSidebarWindowMaterial('darwin', '10.0.26200')).toBe(false)
  })

  it('sets Mica and transparent background only through the supported constructor', () => {
    const win = { setBackgroundMaterial: vi.fn(), setBackgroundColor: vi.fn() }
    const create = vi.fn(() => win)
    expect(createSidebarWindow(create, 'win32', '10.0.26200')).toBe(win)
    expect(create.mock.calls).toEqual([[{ backgroundMaterial: 'none', backgroundColor: '#00000000', transparent: true, frame: false, thickFrame: true }]])
    // Each preference toggle only queries the initialized window; no native mutation.
    for (let i = 0; i < 10; i++) expect(hasSidebarWindowMaterial(win)).toBe(true)
    expect(hasSidebarWindowMaterial({})).toBe(false)
    expect(win.setBackgroundMaterial).not.toHaveBeenCalled()
    expect(win.setBackgroundColor).not.toHaveBeenCalled()
  })

  it('uses the opaque constructor without native material on unsupported platforms', () => {
    const create = vi.fn(() => ({}))
    expect(hasSidebarWindowMaterial(createSidebarWindow(create, 'linux', '6.1.0'))).toBe(false)
    expect(hasSidebarWindowMaterial(createSidebarWindow(create, 'win32', '10.0.19045'))).toBe(false)
    expect(create.mock.calls).toEqual([[{}], [{}]])
  })

  it('falls back to the opaque constructor if material initialization throws', () => {
    const win = {}
    const create = vi.fn(() => win).mockImplementationOnce(() => { throw Error('unavailable') })
    expect(createSidebarWindow(create, 'win32', '10.0.26200')).toBe(win)
    expect(create.mock.calls).toEqual([[{ backgroundMaterial: 'none', backgroundColor: '#00000000', transparent: true, frame: false, thickFrame: true }], [{}]])
    expect(hasSidebarWindowMaterial(win)).toBe(false)
  })
})
