// Modified for Curia; see MODIFICATIONS.md.
import { afterEach, describe, expect, it } from 'vitest'
import { DEFAULT_PREFERENCES, parsePreferences, usePreferences } from './preferences'
import { activeColorMode, appearanceStyle, visualColorVariables, changedAppearancePreferences, withAppearanceDefaults, setAppearanceColor, setAppearancePalette, resetVisualAppearance, exportVisualAppearance, importVisualAppearance, uiFontStack } from './appearance-preferences'

describe('appearance group defaults', () => {
  const customized = {
    ...DEFAULT_PREFERENCES,
    theme: 'dark' as const,
    palette: 'nord' as const,
    chatFontSize: 18,
    chatLineHeight: 2,
    chatParagraphSpacing: 0.8,
    chatFontFamily: 'Custom family',
    terminalFontSize: 18,
    language: 'en' as const,
    notifications: false
  }

  it('compares a copy of one group without changing saved settings', () => {
    const preview = withAppearanceDefaults(customized, DEFAULT_PREFERENCES, 'chat')
    expect(preview.chatFontSize).toBe(DEFAULT_PREFERENCES.chatFontSize)
    expect(preview.chatFontFamily).toBe(DEFAULT_PREFERENCES.chatFontFamily)
    expect(preview.chatLineHeight).toBe(1.6)
    expect(preview.chatParagraphSpacing).toBe(0.4)
    expect(preview.palette).toBe('nord')
    expect(preview.terminalFontSize).toBe(18)
    expect(preview.notifications).toBe(false)
    expect(customized.chatFontSize).toBe(18)
    expect(customized.chatFontFamily).toBe('Custom family')
  })

  it('keeps language and chat preferences when resetting theme and palette', () => {
    const preview = withAppearanceDefaults(customized, DEFAULT_PREFERENCES, 'colors')
    expect(preview.theme).toBe(DEFAULT_PREFERENCES.theme)
    expect(preview.palette).toBe(DEFAULT_PREFERENCES.palette)
    expect(preview.language).toBe('en')
    expect(preview.chatFontSize).toBe(18)
    expect(preview.chatLineHeight).toBe(2)
  })

  it('offers only the selected group’s customized fields for a reset', () => {
    expect(changedAppearancePreferences(customized, DEFAULT_PREFERENCES, 'terminal')).toEqual(['terminalFontSize'])
    expect(changedAppearancePreferences(customized, DEFAULT_PREFERENCES, 'language')).toEqual(['language'])
    expect(changedAppearancePreferences(DEFAULT_PREFERENCES, DEFAULT_PREFERENCES, 'chat')).toEqual([])
  })

  it('compares and resets Markdown without changing the workspace palette or chat', () => {
    const current = { ...customized, markdownTheme: 'newsprint' as const }
    expect(changedAppearancePreferences(current, DEFAULT_PREFERENCES, 'markdown')).toEqual(['markdownTheme'])
    const preview = withAppearanceDefaults(current, DEFAULT_PREFERENCES, 'markdown')
    expect(preview.markdownTheme).toBe('default')
    expect(preview.palette).toBe('nord')
    expect(preview.chatFontSize).toBe(18)
    expect(current.markdownTheme).toBe('newsprint')
  })
})

describe('backdrop and glass group defaults', () => {
  const wallpaper = { ext: 'png' as const, version: '123-16', size: 16 }
  const current = {
    ...DEFAULT_PREFERENCES, backdropMode: 'image' as const, backdropPreset: 'forest' as const, backdropScope: 'frame' as const,
    backdropOpacity: 80, backdropBlur: 20, backdropSurfaceOpacity: 90, backdropGlassBlur: 24, backdropFit: 'contain' as const,
    wallpaper, chatFontSize: 18, terminalFontSize: 16, language: 'en' as const, notifications: false
  }
  it('compares every backdrop style knob and excludes the asset stamp', () => {
    expect(changedAppearancePreferences(current, DEFAULT_PREFERENCES, 'colors')).toEqual([
      'backdropMode', 'backdropPreset', 'backdropScope', 'backdropOpacity', 'backdropBlur', 'backdropSurfaceOpacity', 'backdropGlassBlur', 'backdropFit'
    ])
    expect(changedAppearancePreferences({ ...DEFAULT_PREFERENCES, wallpaper }, DEFAULT_PREFERENCES, 'colors')).toEqual([])
  })
  it('resets styling without deleting uploaded image metadata or other sections', () => {
    const reset = withAppearanceDefaults(current, DEFAULT_PREFERENCES, 'colors')
    expect(changedAppearancePreferences(reset, DEFAULT_PREFERENCES, 'colors')).toEqual([])
    expect(reset.backdropMode).toBe('none')
    expect(reset.wallpaper).toBe(wallpaper)
    expect(reset).toMatchObject({ chatFontSize: 18, terminalFontSize: 16, language: 'en', notifications: false })
    expect(current.backdropMode).toBe('image')
    expect(current.backdropBlur).toBe(20)
  })
  it('keeps every backdrop parameter and image while resetting another section', () => {
    for (const section of ['chat', 'terminal', 'markdown', 'language'] as const) {
      const reset = withAppearanceDefaults(current, DEFAULT_PREFERENCES, section)
      expect(changedAppearancePreferences(reset, current, 'colors')).toEqual([])
      expect(reset.wallpaper).toBe(wallpaper)
    }
  })
})


describe('editable visual styles', () => {
  afterEach(() => usePreferences.setState(DEFAULT_PREFERENCES))

  it('resolves both stock palettes with independently persisted custom colors', () => {
    const parsed = parsePreferences({ appearanceColors: { light: { accent: '#336699', ink: 'invalid' }, dark: { ink: '#fffefe' } } })
    expect(appearanceStyle(parsed.palette, parsed.appearanceColors, 'light')).toEqual({ accent: '#336699', surface: '#f9f9f7', ink: '#2d2d2b' })
    expect(appearanceStyle(parsed.palette, parsed.appearanceColors, 'dark')).toEqual({ accent: '#cc785c', surface: '#262624', ink: '#fffefe' })
    expect(activeColorMode('system', false)).toBe('light')
    expect(activeColorMode('system', true)).toBe('dark')
    expect(activeColorMode('light', true)).toBe('light')
  })

  it('sets only requested mode and updates related tokens when customized', () => {
    setAppearanceColor('light', 'surface', '#fafafa')
    setAppearanceColor('dark', 'accent', '#012345')
    const state = usePreferences.getState()
    expect(visualColorVariables(state, 'light')).toMatchObject({ '--palette-surface': '#fafafa', '--composer-bg': '#fafafa' })
    expect(visualColorVariables(state, 'dark')).toMatchObject({ '--accent': '#012345', '--accent-text': '#ffffff' })
    expect(visualColorVariables(state, 'light')['--accent']).toBeUndefined()
    setAppearanceColor('light', 'surface', '')
    expect(visualColorVariables(usePreferences.getState(), 'light')).toEqual({})
    setAppearancePalette('nord')
    expect(usePreferences.getState().appearanceColors).toEqual({ light: {}, dark: {} })
    expect(appearanceStyle('nord', usePreferences.getState().appearanceColors, 'dark').surface).toBe('#3b4252')
  })

  it('keeps background-only changes legible and derives related chrome tokens', () => {
    const state = parsePreferences({ appearanceColors: { light: { surface: '#101010' } } })
    expect(appearanceStyle(state.palette, state.appearanceColors, 'light').ink).toBe('#ffffff')
    const variables = visualColorVariables(state, 'light')
    expect(variables).toMatchObject({ '--text': '#ffffff', '--palette-surface': '#101010', '--palette-bg': 'color-mix(in srgb, #101010 98%, #ffffff)', '--palette-border': 'color-mix(in srgb, #ffffff 10%, #101010)' })
    expect(variables['--text-muted']).not.toEqual('#101010')
    expect(variables['--text-3']).not.toEqual('#101010')
    const explicit = parsePreferences({ appearanceColors: { dark: { surface: '#f9f9f9', ink: '#ababab' } } })
    // Explicit foreground remains what the user chose, while auxiliary colors remain readable.
    expect(appearanceStyle(explicit.palette, explicit.appearanceColors, 'dark').ink).toBe('#ababab')
    expect(visualColorVariables(explicit, 'dark')['--palette-border']).toContain('#000000')
  })

  it('exports both modes and imports atomically without taking over unrelated preferences', () => {
    usePreferences.setState({ theme: 'dark', uiFont: 'sans', uiFontSize: 18, uiMotion: 'off', codeFontFamily: 'Consolas', notifications: false })
    setAppearanceColor('dark', 'ink', '#e1e1e1')
    setAppearanceColor('light', 'surface', '#f0f0f0')
    const data = exportVisualAppearance('dark')
    resetVisualAppearance()
    expect(usePreferences.getState().uiFont).toBe('serif')
    expect(usePreferences.getState().codeFontFamily).toBe(DEFAULT_PREFERENCES.codeFontFamily)
    expect(importVisualAppearance(data, 'light')).toBe(true)
    expect(usePreferences.getState()).toMatchObject({ theme: 'dark', uiFont: 'sans', uiFontSize: 18, uiMotion: 'off', codeFontFamily: 'Consolas', notifications: false, appearanceColors: { light: { surface: '#f0f0f0' }, dark: { ink: '#e1e1e1' } } })
    const legacy = JSON.parse(data)
    delete legacy.codeFontFamily
    delete legacy.uiMotion
    usePreferences.setState({ codeFontFamily: 'Courier New' })
    expect(importVisualAppearance(JSON.stringify(legacy), 'light')).toBe(true)
    expect(usePreferences.getState().codeFontFamily).toBe('Courier New')
    expect(importVisualAppearance('{"ink":"not-a-color"}', 'dark')).toBe(false)
    expect(usePreferences.getState().appearanceColors.dark.ink).toBe('#e1e1e1')
    expect(importVisualAppearance('{"accent":"#ffaabb"}', 'light')).toBe(true)
    expect(usePreferences.getState().appearanceColors.light).toMatchObject({ surface: '#f0f0f0', accent: '#ffaabb' })
    expect(uiFontStack('sans')).toContain('Segoe UI')
    expect(uiFontStack('mono')).toContain('monospace')
  })
})
