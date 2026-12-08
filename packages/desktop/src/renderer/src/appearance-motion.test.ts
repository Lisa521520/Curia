import { afterEach, expect, it, vi } from 'vitest'

vi.mock('./desktop-bridge', () => ({
  canManageWallpaper: () => false,
  getWallpaper: async () => null,
  setNativeTheme: () => {}
}))

afterEach(() => vi.unstubAllGlobals())

it('applies motion preferences, follows system changes, and syncs other windows', async () => {
  const storage = new Map<string, string>()
  const root = { dataset: {}, style: { setProperty() {}, removeProperty() {} } }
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
