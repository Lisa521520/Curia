// Modified for Curia; see MODIFICATIONS.md.
import { appearanceStyle, uiFontStack, visualColorVariables, type ColorMode } from './appearance-preferences'
import { resolveActiveBackdrop, type Backdrop, type BackdropScope } from './backdrops'
import type { Preferences } from './preferences'

// The startup skeleton runs before appearance.ts can paint the live tokens. This snapshot lets
// boot-early.js show the resolved appearance from the first paint; it is rewritten on every apply
// from the same helpers the app uses, so the two cannot drift.
export const BOOT_APPEARANCE_STORAGE_KEY = 'antumi.bootAppearance'
export const BOOT_APPEARANCE_VERSION = 1

// Each skeleton role takes the live variable the app would paint for that role. Only custom
// appearanceColors override these in visualColorVariables; stock palettes keep boot.css's curated
// palette fallbacks, so no palette colour is repeated here.
const BOOT_COLOR_SOURCES = [
  ['--boot-fallback-bg', ['--palette-bg']],
  ['--boot-fallback-surface', ['--palette-surface']],
  ['--boot-fallback-border', ['--palette-border']],
  ['--boot-fallback-fill', ['--fill']],
  ['--boot-fallback-fill-2', ['--fill-2']],
  ['--boot-fallback-input', ['--composer-bg']],
  ['--boot-fallback-text', ['--text']],
  ['--boot-fallback-accent', ['--accent']]
] as const

export type BootColorVariable = typeof BOOT_COLOR_SOURCES[number][0]
export type BootColorValues = Partial<Record<BootColorVariable, string>>
// boot-early.js keeps the same role list; the test checks the two do not drift.
export const BOOT_COLOR_VARIABLES: BootColorVariable[] = BOOT_COLOR_SOURCES.map(([role]) => role)
export type BootBackdropSummary = {
  active: boolean
  kind: 'none' | 'preset' | 'image'
  preset?: Backdrop
  scope?: BackdropScope
}
export type BootAppearanceSummary = {
  version: typeof BOOT_APPEARANCE_VERSION
  theme: Preferences['theme']
  palette: Preferences['palette']
  font: string
  colors: Record<ColorMode, BootColorValues>
  // Whether the mode's colours come from custom appearanceColors; boot.css holds those on the
  // summary until appearance.ts marks the live tokens as painted.
  custom: Record<ColorMode, boolean>
  translucentSidebar: boolean
  translucentSidebarOpacity: number
  backdrop: BootBackdropSummary
}

// The summary's colours are the runtime's own values: visualColorVariables for anything the user
// customised, and appearanceStyle (synced from styles.css) for the resolved surface, ink and accent.
export function bootAppearanceColors(preferences: Preferences, mode: ColorMode): BootColorValues {
  const variables = visualColorVariables(preferences, mode)
  const resolved = appearanceStyle(preferences.palette, preferences.appearanceColors, mode)
  const values: BootColorValues = {}
  for (const [role, sources] of BOOT_COLOR_SOURCES) {
    const value = sources.map((name) => variables[name]).find((entry) => entry !== undefined)
    if (value !== undefined) values[role] = value
  }
  values['--boot-fallback-surface'] ??= resolved.surface
  values['--boot-fallback-text'] ??= resolved.ink
  values['--boot-fallback-accent'] ??= resolved.accent
  return values
}

function hasCustomColors(preferences: Preferences, mode: ColorMode): boolean {
  return Object.keys(visualColorVariables(preferences, mode)).length > 0
}

export function bootAppearanceSummary(preferences: Preferences, wallpaperSupported = false): BootAppearanceSummary {
  const active = resolveActiveBackdrop(preferences, wallpaperSupported)
  const backdrop: BootBackdropSummary = active.kind === 'none'
    ? { active: false, kind: 'none' }
    : active.kind === 'preset'
      ? { active: true, kind: 'preset', preset: active.preset, scope: active.scope }
      : { active: true, kind: 'image', scope: active.scope }
  return {
    version: BOOT_APPEARANCE_VERSION,
    theme: preferences.theme,
    palette: preferences.palette,
    font: uiFontStack(preferences.uiFont, preferences.uiFontFamily),
    colors: { light: bootAppearanceColors(preferences, 'light'), dark: bootAppearanceColors(preferences, 'dark') },
    custom: { light: hasCustomColors(preferences, 'light'), dark: hasCustomColors(preferences, 'dark') },
    translucentSidebar: preferences.translucentSidebar,
    translucentSidebarOpacity: preferences.translucentSidebarOpacity,
    backdrop
  }
}

export function writeBootAppearance(
  preferences: Preferences,
  wallpaperSupported: boolean,
  storage: Pick<Storage, 'setItem'> | undefined = typeof localStorage === 'undefined' ? undefined : localStorage
): void {
  try {
    storage?.setItem(BOOT_APPEARANCE_STORAGE_KEY, JSON.stringify(bootAppearanceSummary(preferences, wallpaperSupported)))
  } catch {
    // Storage full or blocked: boot-early.js keeps its stock palette fallback.
  }
}
