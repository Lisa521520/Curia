// Modified for Curia; see MODIFICATIONS.md.
import { useSyncExternalStore } from 'react'
import { writeBootAppearance } from './appearance-boot'
import { activeColorMode, syncPaletteColorsFromCss, uiFontStack, visualColorVariables } from './appearance-preferences'
import { canManageWallpaper, getWallpaper, setNativeTheme, getNativeSidebarMaterial } from './desktop-bridge'
import { BACKDROP_CSS_VARIABLES, backdropCssVariables, isFullWindowBackdrop, resolveActiveBackdrop } from './backdrops'
import { setPreference, usePreferences, type Preferences } from './preferences'
import { createSidebarMaterialTransition } from './sidebar-material-transition'
import './translucent-sidebar.css'

const systemDark = window.matchMedia('(prefers-color-scheme: dark)')
const systemReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
const isRequestPopup = () => document.documentElement.dataset.window === 'request-popup'
const appearanceKeys = ['theme', 'palette', 'appearanceColors', 'uiFont', 'uiFontFamily', 'uiFontSize', 'terminalFontSize', 'translucentSidebarOpacity', 'backdropMode', 'backdropPreset', 'backdropScope', 'backdropOpacity', 'backdropBlur', 'backdropSurfaceOpacity', 'backdropGlassBlur', 'backdropFit', 'wallpaper'] as const
const themeKeys = ['theme', 'palette', 'appearanceColors', 'uiFont', 'uiFontFamily', 'uiFontSize', 'terminalFontSize', 'backdropMode', 'backdropPreset', 'backdropScope', 'backdropSurfaceOpacity', 'wallpaper'] as const
const themeListeners = new Set<() => void>()
let appliedColors = new Set<string>()
let appliedNativeTheme: Preferences['theme'] | undefined
const syncSidebarMaterial = createSidebarMaterialTransition({
  paint(enabled, native) {
    const root = document.documentElement
    if (native) root.dataset.sidebarMaterial = 'native'
    else delete root.dataset.sidebarMaterial
    if (enabled) root.dataset.translucentSidebar = ''
    else delete root.dataset.translucentSidebar
  },
  queryNative: window.antumi?.getSidebarMaterial ? getNativeSidebarMaterial : undefined
})

// A chosen wallpaper takes priority over Mica. Utility windows aren't affected.
function applySidebarMaterial(enabled: boolean, hasBackdrop: boolean): void {
  if (!document.documentElement.dataset.window) syncSidebarMaterial(enabled, hasBackdrop)
}

function applyVisualPreferences(preferences: Preferences) {
  const style = document.documentElement.style
  for (const name of appliedColors) style.removeProperty(name)
  const colors = visualColorVariables(preferences, activeColorMode(preferences.theme, systemDark.matches))
  for (const [name, value] of Object.entries(colors)) style.setProperty(name, value)
  appliedColors = new Set(Object.keys(colors))
  const font = uiFontStack(preferences.uiFont, preferences.uiFontFamily)
  document.documentElement.dataset.uiFont = preferences.uiFontFamily.trim() ? 'custom' : preferences.uiFont
  style.setProperty('--font', font)
  style.setProperty('--ui-font-family', font)
  style.setProperty('--ui-font-size', `${preferences.uiFontSize}px`)
  style.setProperty('--code-size', `${preferences.terminalFontSize}px`)
  // Tells boot.css that the live tokens are in place, so the skeleton follows them (including
  // wallpaper/translucency) instead of holding the startup summary.
  document.documentElement.dataset.bootPaint = ''
}

// Utility windows share this origin's storage but never paint the startup skeleton; only the main
// window writes the summary boot-early.js reads.
function saveBootAppearance(preferences: Preferences, wallpaperSupported: boolean): void {
  if (typeof location !== 'undefined' && location.hash) return
  writeBootAppearance(preferences, wallpaperSupported)
}

function apply(preferences: Preferences): void {
  const root = document.documentElement
  if (preferences.theme === 'system') delete root.dataset.theme
  else root.dataset.theme = preferences.theme
  root.dataset.palette = preferences.palette
  root.style.setProperty('--sidebar-frame-opacity', `${preferences.translucentSidebarOpacity}%`)
  // Do not send a native theme update for unrelated appearance changes, notably
  // when only the sidebar's CSS mask toggles.
  if (appliedNativeTheme !== preferences.theme) {
    appliedNativeTheme = preferences.theme
    setNativeTheme(preferences.theme)
  }
  applyVisualPreferences(preferences)

  const wallpaperSupported = canManageWallpaper()
  const active = isRequestPopup() ? { kind: 'none' as const } : resolveActiveBackdrop(preferences, wallpaperSupported)
  applySidebarMaterial(preferences.translucentSidebar, active.kind !== 'none')
  for (const name of BACKDROP_CSS_VARIABLES) root.style.removeProperty(name)
  if (active.kind === 'none') {
    delete root.dataset.backdrop
    delete root.dataset.backdropScope
  } else {
    root.dataset.backdrop = active.kind === 'preset' ? active.preset : 'custom'
    root.dataset.backdropScope = active.scope
    for (const [name, value] of Object.entries(backdropCssVariables(preferences, wallpaperSupported))) root.style.setProperty(name, value)
  }
  saveBootAppearance(preferences, wallpaperSupported)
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
  systemDark.addEventListener('change', () => {
    const next = usePreferences.getState()
    applyVisualPreferences(next)
    saveBootAppearance(next, canManageWallpaper())
  })
  usePreferences.subscribe((next, previous) => {
    if (next.uiMotion !== previous.uiMotion) applyUiMotion(next.uiMotion)
    if (appearanceKeys.some((key) => next[key] !== previous[key])) {
      apply(next)
      if (themeKeys.some((key) => next[key] !== previous[key])) {
        for (const listener of themeListeners) listener()
      }
    } else if (next.translucentSidebar !== previous.translucentSidebar) {
      // A mask-only change must not remove/reapply the palette, typography,
      // wallpaper CSS variables or other paint-affecting appearance state.
      const active = isRequestPopup() ? { kind: 'none' as const } : resolveActiveBackdrop(next, canManageWallpaper())
      applySidebarMaterial(next.translucentSidebar, active.kind !== 'none')
      saveBootAppearance(next, canManageWallpaper())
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
