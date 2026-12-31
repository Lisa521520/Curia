import { afterEach, expect, it, vi } from 'vitest'

vi.mock('./desktop-bridge', () => ({
  canManageWallpaper: () => false,
  getWallpaper: async () => null,
  setNativeTheme: () => {}
}))

afterEach(() => vi.unstubAllGlobals())

it('applies motion preferences, follows system changes, and syncs other windows', async () => {
  const storage = new Map<string, string>()
  const root = { dataset: {}, style: { setProperty: vi.fn(), removeProperty: vi.fn() } }
  const media = Object.assign(new EventTarget(), { matches: true })
  const windowEvents = new EventTarget()
  vi.stubGlobal('window', {
    matchMedia: (query: string) => query.includes('reduced-motion') ? media : Object.assign(new EventTarget(), { matches: false }),
    addEventListener: windowEvents.addEventListener.bind(windowEvents)
  })
  vi.stubGlobal('document', { documentElement: root })
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value)
  })
  const { followPreferences, setPreference, usePreferences } = await import('./preferences')
  const { startAppearance } = await import('./appearance')
  startAppearance()
  followPreferences()
  expect(root.dataset).toMatchObject({ uiMotion: 'off' })
  // The startup summary is written from the applied appearance, not only when settings change.
  expect(JSON.parse(storage.get('antumi.bootAppearance') ?? '{}')).toMatchObject({
    version: 1, theme: 'light', palette: 'work', translucentSidebar: false,
    colors: { dark: { '--boot-fallback-surface': '#202020', '--boot-fallback-text': '#f3f3f3' } }
  })

  // Transparency alone is a paint mask: don't reset any theme or typography variables.
  root.style.setProperty.mockClear()
  root.style.removeProperty.mockClear()
  setPreference('translucentSidebar', true)
  expect(root.dataset).toHaveProperty('translucentSidebar')
  expect(JSON.parse(storage.get('antumi.bootAppearance') ?? '{}').translucentSidebar).toBe(true)
  setPreference('translucentSidebar', false)
  expect(root.dataset).not.toHaveProperty('translucentSidebar')
  expect(JSON.parse(storage.get('antumi.bootAppearance') ?? '{}').translucentSidebar).toBe(false)
  expect(root.style.setProperty).not.toHaveBeenCalled()
  expect(root.style.removeProperty).not.toHaveBeenCalled()

  media.matches = false
  media.dispatchEvent(new Event('change'))
  expect(root.dataset).toMatchObject({ uiMotion: 'on' })

  setPreference('uiMotion', 'off')
  expect(root.dataset).toMatchObject({ uiMotion: 'off' })
  expect(JSON.parse(storage.get('antumi.preferences') ?? '{}').uiMotion).toBe('off')

  const saved = JSON.parse(storage.get('antumi.preferences') ?? '{}')
  storage.set('antumi.preferences', JSON.stringify({ ...saved, uiMotion: 'on' }))
  windowEvents.dispatchEvent(Object.assign(new Event('storage'), { key: 'antumi.preferences' }))
  expect(usePreferences.getState().uiMotion).toBe('on')
  expect(root.dataset).toMatchObject({ uiMotion: 'on' })

  media.matches = true
  media.dispatchEvent(new Event('change'))
  expect(root.dataset).toMatchObject({ uiMotion: 'on' })

  setPreference('uiMotion', 'system')
  expect(root.dataset).toMatchObject({ uiMotion: 'off' })

  const { resetVisualAppearance } = await import('./appearance-preferences')
  setPreference('uiMotion', 'on')
  resetVisualAppearance()
  expect(usePreferences.getState().uiMotion).toBe('system')
  expect(root.dataset).toMatchObject({ uiMotion: 'off' })
})
