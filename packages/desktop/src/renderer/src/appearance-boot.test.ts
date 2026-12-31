// Modified for Curia; see MODIFICATIONS.md.
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'
import { appearanceStyle, uiFontStack, visualColorVariables } from './appearance-preferences'
import { BOOT_APPEARANCE_STORAGE_KEY, BOOT_COLOR_VARIABLES, bootAppearanceSummary, writeBootAppearance } from './appearance-boot'
import { DEFAULT_PREFERENCES } from './preferences'

const custom = {
  ...DEFAULT_PREFERENCES,
  theme: 'dark' as const,
  palette: 'work' as const,
  uiFont: 'serif' as const,
  uiFontFamily: 'Iowan Old Style',
  translucentSidebar: true,
  translucentSidebarOpacity: 40,
  backdropMode: 'preset' as const,
  backdropPreset: 'aurora' as const,
  backdropScope: 'frame' as const,
  appearanceColors: { light: {}, dark: { surface: '#101010', ink: '#e8e8e8', accent: '#4cc9f0' } }
}

const saved = { theme: 'dark', palette: 'work', uiMotion: 'on', chatWidth: 'narrow', uiFontSize: 16 }
const bootEarlySource = readFileSync(new URL('../public/boot-early.js', import.meta.url), 'utf8')
const bootCss = readFileSync(new URL('../public/boot.css', import.meta.url), 'utf8')

type BootRun = {
  preferences?: unknown
  summary?: unknown
  storedSummary?: string | null
  hash?: string
  systemDark?: boolean
}

// Executes the real pre-paint script with only the browser surface it touches, so the assertions
// cover the parsing/fallback path that runs before React and before boot.css is applied.
function runBoot(options: BootRun) {
  const styleProps: Record<string, string> = {}
  const attrs: Record<string, string> = {}
  const storage = new Map<string, string>()
  if (options.preferences !== undefined) {
    storage.set('antumi.preferences', typeof options.preferences === 'string' ? options.preferences : JSON.stringify(options.preferences))
  }
  if ('storedSummary' in options) {
    if (typeof options.storedSummary === 'string') storage.set(BOOT_APPEARANCE_STORAGE_KEY, options.storedSummary)
  } else if (options.summary !== undefined) {
    storage.set(BOOT_APPEARANCE_STORAGE_KEY, typeof options.summary === 'string' ? options.summary : JSON.stringify(options.summary))
  }
  const root = {
    style: {
      setProperty: (name: string, value: string) => { styleProps[name] = value },
      removeProperty: (name: string) => { delete styleProps[name] }
    },
    setAttribute: (name: string, value: string) => { attrs[name] = value },
    removeAttribute: (name: string) => { delete attrs[name] },
    hasAttribute: (name: string) => name in attrs,
    dataset: {}
  }
  const window = { innerWidth: 1280, __boot: [] as [string, number][] }
  const sandbox = {
    document: { documentElement: root, getElementById: () => null },
    window,
    location: { hash: options.hash ?? '', reload: () => {} },
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => { storage.set(key, value) }
    },
    matchMedia: (query: string) => ({ matches: query.includes('prefers-color-scheme') ? options.systemDark === true : false }),
    performance: { now: () => 0 },
    setTimeout: () => 0
  }
  runInNewContext(bootEarlySource, sandbox, { filename: 'boot-early.js' })
  return { styleProps, attrs, storage, window }
}

describe('startup appearance summary', () => {
  it('takes custom colours from the runtime variables and marks the custom mode', () => {
    const summary = bootAppearanceSummary(custom)
    const dark = visualColorVariables(custom, 'dark')
    const colors = summary.colors.dark
    expect(summary.version).toBe(1)
    expect(summary.theme).toBe('dark')
    expect(summary.palette).toBe('work')
    expect(summary.custom).toEqual({ light: false, dark: true })
    expect(colors['--boot-fallback-bg']).toBe(dark['--palette-bg'])
    expect(colors['--boot-fallback-surface']).toBe(dark['--palette-surface'])
    expect(colors['--boot-fallback-border']).toBe(dark['--palette-border'])
    expect(colors['--boot-fallback-fill']).toBe(dark['--fill'])
    expect(colors['--boot-fallback-fill-2']).toBe(dark['--fill-2'])
    expect(colors['--boot-fallback-input']).toBe(dark['--composer-bg'])
    expect(colors['--boot-fallback-text']).toBe(dark['--text'])
    expect(colors['--boot-fallback-accent']).toBe(dark['--accent'])
    expect(colors['--boot-fallback-bg']).toBe('color-mix(in srgb, #101010 94%, #e8e8e8)')
    expect(colors['--boot-fallback-surface']).toBe('#101010')
    expect(colors['--boot-fallback-accent']).toBe('#4cc9f0')
    // The untouched light side stays on the stock palette and leaves the palette fallback alone.
    expect(summary.colors.light['--boot-fallback-bg']).toBeUndefined()
    expect(summary.colors.light['--boot-fallback-border']).toBeUndefined()
    expect(summary.colors.light['--boot-fallback-input']).toBeUndefined()
    expect(summary.colors.light['--boot-fallback-surface']).toBe('#f8f8f6')
    expect(summary.colors.light['--boot-fallback-text']).toBe('#242424')
  })

  it('treats a custom accent alone as custom without inventing background overrides', () => {
    const accentOnly = {
      ...DEFAULT_PREFERENCES,
      theme: 'dark' as const,
      palette: 'indigo' as const,
      appearanceColors: { light: {}, dark: { accent: '#00ff88' } }
    }
    const summary = bootAppearanceSummary(accentOnly)
    expect(summary.custom.dark).toBe(true)
    expect(summary.colors.dark['--boot-fallback-bg']).toBeUndefined()
    expect(summary.colors.dark['--boot-fallback-accent']).toBe('#00ff88')
    expect(summary.colors.dark['--boot-fallback-surface']).toBe(appearanceStyle('indigo', accentOnly.appearanceColors, 'dark').surface)
  })

  it('carries the interface font stack, translucent sidebar and active backdrop', () => {
    const summary = bootAppearanceSummary(custom, false)
    expect(summary.font).toBe(uiFontStack('serif', 'Iowan Old Style'))
    expect(summary.font).toContain('"Iowan Old Style"')
    expect(summary.translucentSidebar).toBe(true)
    expect(summary.translucentSidebarOpacity).toBe(40)
    expect(summary.backdrop).toEqual({ active: true, kind: 'preset', preset: 'aurora', scope: 'frame' })
  })

  it('marks an image backdrop only where wallpapers are supported, without storing its URL', () => {
    const image = {
      ...DEFAULT_PREFERENCES,
      backdropMode: 'image' as const,
      backdropScope: 'full' as const,
      wallpaper: { ext: 'png' as const, version: '1-2', size: 16 }
    }
    expect(bootAppearanceSummary(image, true).backdrop).toEqual({ active: true, kind: 'image', scope: 'full' })
    expect(bootAppearanceSummary(image, false).backdrop).toEqual({ active: false, kind: 'none' })
    expect(JSON.stringify(bootAppearanceSummary(image, true))).not.toContain('antumi-wallpaper')
    expect(bootAppearanceSummary({ ...image, wallpaper: null }, true).backdrop).toEqual({ active: false, kind: 'none' })
  })

  it('resolves stock palettes on the saved system theme without custom overrides', () => {
    const stock = { ...DEFAULT_PREFERENCES, theme: 'system' as const, palette: 'nord' as const }
    const summary = bootAppearanceSummary(stock)
    expect(summary.theme).toBe('system')
    expect(summary.palette).toBe('nord')
    expect(summary.custom).toEqual({ light: false, dark: false })
    for (const mode of ['light', 'dark'] as const) {
      const resolved = appearanceStyle('nord', stock.appearanceColors, mode)
      expect(summary.colors[mode]['--boot-fallback-surface']).toBe(resolved.surface)
      expect(summary.colors[mode]['--boot-fallback-text']).toBe(resolved.ink)
      expect(summary.colors[mode]['--boot-fallback-accent']).toBe(resolved.accent)
      expect(summary.colors[mode]['--boot-fallback-bg']).toBeUndefined()
      expect(summary.colors[mode]['--boot-fallback-border']).toBeUndefined()
      expect(summary.colors[mode]['--boot-fallback-fill']).toBeUndefined()
      expect(summary.colors[mode]['--boot-fallback-fill-2']).toBeUndefined()
      expect(summary.colors[mode]['--boot-fallback-input']).toBeUndefined()
    }
  })

  it('writes the summary under its own key and tolerates unavailable storage', () => {
    const entries = new Map<string, string>()
    writeBootAppearance(custom, true, { setItem: (key, value) => { entries.set(key, value) } })
    expect(JSON.parse(entries.get(BOOT_APPEARANCE_STORAGE_KEY) ?? '{}')).toEqual(bootAppearanceSummary(custom, true))
    expect(() => writeBootAppearance(custom, true, { setItem: () => { throw new Error('quota') } })).not.toThrow()
  })
})

describe('boot-early appearance', () => {
  it('applies the saved summary before first paint', () => {
    const summary = bootAppearanceSummary(custom, true)
    const run = runBoot({ preferences: saved, summary })
    expect(run.attrs['data-boot-theme']).toBe('dark')
    expect(run.attrs['data-palette']).toBe('work')
    expect(run.attrs).toHaveProperty('data-boot-appearance-colors')
    expect(run.attrs).toHaveProperty('data-boot-translucent')
    expect(run.attrs['data-boot-backdrop']).toBe('preset:aurora')
    expect(run.attrs['data-boot-backdrop-scope']).toBe('frame')
    for (const [name, value] of Object.entries(summary.colors.dark)) expect(run.styleProps[name]).toBe(value)
    expect(run.styleProps['--boot-ui-font-family']).toBe(summary.font)
    // Geometry and motion keep reading the preferences as before.
    expect(run.styleProps['--boot-ui-font-size']).toBe('16px')
    expect(run.attrs['data-boot-motion']).toBe('on')
  })

  it.each([
    ['missing', undefined],
    ['corrupt JSON', '{not json'],
    ['wrong shape', JSON.stringify({ version: 1, palette: 'work', theme: 'dark' })],
    ['another palette', JSON.stringify({ ...bootAppearanceSummary(custom, true), palette: 'nord' })],
    ['another theme', JSON.stringify({ ...bootAppearanceSummary(custom, true), theme: 'light' })]
  ])('falls back to the saved palette when the summary is %s', (_label, storedSummary) => {
    const run = runBoot({ preferences: saved, storedSummary })
    expect(run.attrs['data-boot-theme']).toBe('dark')
    expect(run.attrs['data-palette']).toBe('work')
    expect(run.attrs).not.toHaveProperty('data-boot-appearance-colors')
    expect(run.attrs).not.toHaveProperty('data-boot-translucent')
    expect(run.attrs).not.toHaveProperty('data-boot-backdrop')
    expect(run.attrs).not.toHaveProperty('data-boot-backdrop-scope')
    expect(Object.keys(run.styleProps).filter((name) => name.startsWith('--boot-fallback-'))).toEqual([])
    expect(run.styleProps['--boot-ui-font-family']).toBeUndefined()
  })

  it('keeps the stock fallback when the preferences JSON is unreadable', () => {
    const run = runBoot({ preferences: '{broken', summary: bootAppearanceSummary(custom, true) })
    expect(run.attrs['data-boot-theme']).toBe('light')
    expect(run.attrs['data-palette']).toBe('work')
    expect(run.attrs).not.toHaveProperty('data-boot-appearance-colors')
    expect(Object.keys(run.styleProps).filter((name) => name.startsWith('--boot-fallback-'))).toEqual([])
    expect(run.window.__boot).toHaveLength(1)
  })

  it('picks the light or dark side of the summary for a saved system theme', () => {
    const summary = { ...bootAppearanceSummary(custom, true), theme: 'system' }
    const system = { ...saved, theme: 'system' }
    const light = runBoot({ preferences: system, summary, systemDark: false })
    expect(light.attrs['data-boot-theme']).toBe('light')
    expect(light.styleProps['--boot-fallback-bg']).toBeUndefined()
    expect(light.styleProps['--boot-fallback-surface']).toBe(summary.colors.light['--boot-fallback-surface'])
    expect(light.attrs).not.toHaveProperty('data-boot-appearance-colors')
    const dark = runBoot({ preferences: system, summary, systemDark: true })
    expect(dark.attrs['data-boot-theme']).toBe('dark')
    expect(dark.styleProps['--boot-fallback-bg']).toBe(summary.colors.dark['--boot-fallback-bg'])
    expect(dark.attrs).toHaveProperty('data-boot-appearance-colors')
  })

  it('keeps a stock summary on the palette fallback without the custom hold', () => {
    const stock = {
      ...DEFAULT_PREFERENCES,
      palette: 'nord' as const,
      theme: 'dark' as const,
      uiFont: 'sans' as const,
      uiFontFamily: '',
      translucentSidebar: false,
      backdropMode: 'none' as const
    }
    const summary = bootAppearanceSummary(stock, true)
    const run = runBoot({ preferences: stock, summary })
    expect(run.attrs['data-boot-theme']).toBe('dark')
    expect(run.attrs['data-palette']).toBe('nord')
    expect(run.attrs).not.toHaveProperty('data-boot-appearance-colors')
    expect(run.attrs).not.toHaveProperty('data-boot-translucent')
    expect(run.attrs).not.toHaveProperty('data-boot-backdrop')
    expect(run.styleProps['--boot-fallback-bg']).toBeUndefined()
    expect(run.styleProps['--boot-fallback-surface']).toBe(appearanceStyle('nord', DEFAULT_PREFERENCES.appearanceColors, 'dark').surface)
    expect(run.styleProps['--boot-fallback-text']).toBe(appearanceStyle('nord', DEFAULT_PREFERENCES.appearanceColors, 'dark').ink)
    expect(run.styleProps['--boot-ui-font-family']).toBe(uiFontStack('sans', ''))
  })

  it('skips utility windows', () => {
    const run = runBoot({ preferences: saved, summary: bootAppearanceSummary(custom, true), hash: '#request-popup' })
    expect(run.attrs).toHaveProperty('data-boot-skip')
    expect(Object.keys(run.styleProps)).toEqual([])
  })
})

describe('boot stylesheet', () => {
  it('uses the runtime-derived fallback variables and summary markers for the skeleton', () => {
    for (const name of [...BOOT_COLOR_VARIABLES, '--boot-ui-font-family']) expect(bootCss).toContain(name)
    expect(bootCss).toMatch(/html\[data-booting\]\[data-boot-appearance-colors\]:not\(\[data-boot-paint\]\)\s*\{\s*background:\s*var\(--boot-fallback-bg\);/)
    expect(bootCss).toMatch(/--boot-bg:\s*var\(--boot-fallback-bg\);/)
    expect(bootCss).toMatch(/--boot-main:\s*var\(--boot-fallback-surface\);/)
    expect(bootCss).toMatch(/--boot-line:\s*var\(--boot-fallback-border\);/)
    expect(bootCss).toMatch(/--boot-fill:\s*var\(--boot-fallback-fill\);/)
    expect(bootCss).toMatch(/--boot-bar:\s*var\(--boot-fallback-fill-2\);/)
    expect(bootCss).toMatch(/--boot-input-bg:\s*var\(--boot-fallback-input\);/)
    expect(bootCss).toMatch(/--boot-input-line:\s*var\(--boot-fallback-border\);/)
    expect(bootCss).toMatch(/color:\s*var\(--boot-fallback-text,\s*var\(--text,\s*inherit\)\);/)
    expect(bootCss).toMatch(/font-family:\s*var\(--boot-ui-font-family,\s*var\(--font,\s*inherit\)\);/)
    expect(bootCss).toContain('html[data-booting][data-boot-translucent]:not([data-boot-backdrop]) #boot')
    // Stock palette fallbacks stay for old versions and corrupt summaries.
    for (const palette of ['work', 'terracotta', 'indigo', 'nord', 'paper', 'catppuccin']) {
      expect(bootCss).toContain(`html[data-booting][data-palette='${palette}']`)
    }
  })

  it('keeps every boot-early role in step with the summary writer', () => {
    for (const name of BOOT_COLOR_VARIABLES) expect(bootEarlySource).toContain(`'${name}'`)
  })
})
