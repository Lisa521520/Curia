import { useSyncExternalStore } from 'react'
import { activeColorMode, syncPaletteColorsFromCss, uiFontStack, visualColorVariables } from './appearance-preferences'
import { canManageWallpaper, getWallpaper, setNativeTheme } from './desktop-bridge'
import { BACKDROP_CSS_VARIABLES, backdropCssVariables, isFullWindowBackdrop, resolveActiveBackdrop } from './backdrops'
import { setPreference, usePreferences, type Preferences } from './preferences'

const systemDark = window.matchMedia('(prefers-color-scheme: dark)')
const systemReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
const isRequestPopup = () => document.documentElement.dataset.window === 'request-popup'
const appearanceKeys = ['theme', 'palette', 'appearanceColors', 'uiFont', 'uiFontSize', 'terminalFontSize', 'backdropMode', 'backdropPreset', 'backdropScope', 'backdropOpacity', 'backdropBlur', 'backdropSurfaceOpacity', 'backdropGlassBlur', 'backdropFit', 'wallpaper'] as const
const themeKeys = ['theme', 'palette', 'appearanceColors', 'uiFont', 'uiFontSize', 'terminalFontSize', 'backdropMode', 'backdropPreset', 'backdropScope', 'backdropSurfaceOpacity', 'wallpaper'] as const
const themeListeners = new Set<() => void>()
let appliedColors = new Set<string>()

function applyVisualPreferences(preferences: Preferences) {
  const style = document.documentElement.style
  for (const name of appliedColors) style.removeProperty(name)
  const colors = visualColorVariables(preferences, activeColorMode(preferences.theme, systemDark.matches))
  for (const [name, value] of Object.entries(colors)) style.setProperty(name, value)
  appliedColors = new Set(Object.keys(colors))
  const font = uiFontStack(preferences.uiFont)
  style.setProperty('--font', font)
  style.setProperty('--ui-font-family', font)
  style.setProperty('--ui-font-size', `${preferences.uiFontSize}px`)
  style.setProperty('--code-size', `${preferences.terminalFontSize}px`)
}

function apply(preferences: Preferences): void {
  const root = document.documentElement
  if (preferences.theme === 'system') delete root.dataset.theme
  else root.dataset.theme = preferences.theme
  root.dataset.palette = preferences.palette
  setNativeTheme(preferences.theme)
  applyVisualPreferences(preferences)

  const active = isRequestPopup() ? { kind: 'none' as const } : resolveActiveBackdrop(preferences, canManageWallpaper())
  for (const name of BACKDROP_CSS_VARIABLES) root.style.removeProperty(name)
  if (active.kind === 'none') {
    delete root.dataset.backdrop
    delete root.dataset.backdropScope
  } else {
    root.dataset.backdrop = active.kind === 'preset' ? active.preset : 'custom'
    root.dataset.backdropScope = active.scope
    for (const [name, value] of Object.entries(backdropCssVariables(preferences, canManageWallpaper()))) root.style.setProperty(name, value)
  }
}

function applyUiMotion(preference: Preferences['uiMotion']): void {
  document.documentElement.dataset.uiMotion = preference === 'system'
    ? (systemReducedMotion.matches ? 'off' : 'on') : preference
}

export function startAppearance(): void {
  syncPaletteColorsFromCss()
  apply(usePreferences.getState())
  applyUiMotion(usePreferences.getState().uiMotion)
  systemReducedMotion.addEventListener('change', () => applyUiMotion(usePreferences.getState().uiMotion))
  systemDark.addEventListener('change', () => applyVisualPreferences(usePreferences.getState()))
  usePreferences.subscribe((next, previous) => {
    if (next.uiMotion !== previous.uiMotion) applyUiMotion(next.uiMotion)
    if (appearanceKeys.some((key) => next[key] !== previous[key])) {
      apply(next)
      if (themeKeys.some((key) => next[key] !== previous[key])) {
        for (const listener of themeListeners) listener()
      }
    }
  })
  if (!isRequestPopup() && canManageWallpaper()) {
    void getWallpaper().then((diskWallpaper) => {
      const saved = usePreferences.getState().wallpaper
      if (saved?.ext !== diskWallpaper?.ext || saved?.version !== diskWallpaper?.version || saved?.size !== diskWallpaper?.size) {
        setPreference('wallpaper', diskWallpaper)
      }
    })
  }
}

export function isDarkTheme(): boolean {
  return getComputedStyle(document.documentElement).colorScheme === 'dark'
}

export function isTransparentTerminalSurface(): boolean {
  return isFullWindowBackdrop(usePreferences.getState(), canManageWallpaper(), isRequestPopup())
}

// Tokens are applied before subscribers re-read the terminal and editor colours.
export function onThemeChange(listener: () => void): () => void {
  systemDark.addEventListener('change', listener)
  themeListeners.add(listener)
  return () => {
    systemDark.removeEventListener('change', listener)
    themeListeners.delete(listener)
  }
}

export function useAppearanceMode() {
  const theme = usePreferences((state) => state.theme)
  const dark = useSyncExternalStore(onThemeChange, () => systemDark.matches, () => false)
  return activeColorMode(theme, dark)
}
