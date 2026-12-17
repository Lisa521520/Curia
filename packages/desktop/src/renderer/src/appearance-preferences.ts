// Modified for Curia; see MODIFICATIONS.md.
import { z } from 'zod'
import { AppearanceColor, DEFAULT_PREFERENCES, UI_FONTS, updateAppearanceColors, usePreferences, type AppearanceColors, type Preferences } from './preferences'
import { PALETTES, type Palette } from './palettes'
import { cssFontFamily } from './system-fonts'
import { codeFontStack } from './code-font'

export const APPEARANCE_SECTIONS = ['colors', 'chat', 'markdown', 'terminal', 'language'] as const
export type AppearanceSection = typeof APPEARANCE_SECTIONS[number]

const SECTION_PREFERENCES = {
  colors: ['theme', 'palette', 'appearanceColors', 'uiFont', 'uiFontFamily', 'uiFontSize', 'translucentSidebar', 'translucentSidebarOpacity', 'backdropMode', 'backdropPreset', 'backdropScope', 'backdropOpacity', 'backdropBlur', 'backdropSurfaceOpacity', 'backdropGlassBlur', 'backdropFit'],
  chat: ['chatFontSize', 'chatLineHeight', 'chatParagraphSpacing', 'chatFont', 'chatFontFamily', 'chatCjkFontFamily', 'chatWidth', 'foldTurns'],
  markdown: ['markdownTheme'],
  terminal: ['codeFontFamily', 'codeCjkFontFamily', 'terminalFontSize', 'terminalLineHeight', 'colorPrompt'],
  language: ['language']
} as const

export function changedAppearancePreferences(current: Preferences, defaults: Preferences, section: AppearanceSection) {
  return SECTION_PREFERENCES[section].filter((key) => key === 'appearanceColors'
    ? JSON.stringify(current[key]) !== JSON.stringify(defaults[key]) : current[key] !== defaults[key])
}

// Comparing uses a copy: the user's saved preferences never change until they reset the group.
export function withAppearanceDefaults(current: Preferences, defaults: Preferences, section: AppearanceSection): Preferences {
  const preview = { ...current }
  for (const key of SECTION_PREFERENCES[section]) Object.assign(preview, { [key]: defaults[key] })
  return preview
}

export type ColorMode = 'light' | 'dark'
export type AppearanceColorKey = 'accent' | 'surface' | 'ink'
export type VisualColors = Record<AppearanceColorKey, string>
const colors = (surface: string, ink: string, accent: string): VisualColors => ({ surface, ink, accent })

// These are the three editable palette swatches. styles.css's [data-palette] blocks are the source
// of truth; the values below are the fallback for environments without a document, and
// syncPaletteColorsFromCss reads the live tokens back over them once the styles are applied.
export const PALETTE_COLORS: Record<Palette, Record<ColorMode, VisualColors>> = {
  work: { light: colors('#f8f8f6', '#242424', '#3f3f3f'), dark: colors('#202020', '#f3f3f3', '#e0e0e0') },
  terracotta: { light: colors('#ffffff', '#080808', '#c2542d'), dark: colors('#0d0d0d', '#ffffff', '#e0754c') },
  indigo: { light: colors('#ffffff', '#282a30', '#5e6ad2'), dark: colors('#0f1011', '#f7f8f8', '#7170ff') },
  nord: { light: colors('#f8f9fb', '#2e3440', '#5e81ac'), dark: colors('#3b4252', '#eceff4', '#88c0d0') },
  paper: { light: colors('#fbf8f2', '#2a241d', '#a36d1c'), dark: colors('#231f1a', '#efe8dc', '#d9a24f') },
  catppuccin: { light: colors('#eff1f5', '#4c4f69', '#8839ef'), dark: colors('#1e1e2e', '#cdd6f4', '#cba6f7') }
}

// Read each palette's surface/ink/accent back from the live tokens so the settings swatches and
// thumbnails never drift from styles.css. A token written as light-dark() resolves through the
// probe's own color-scheme; the resolved colour comes back as rgb(), turned into hex here.
export function syncPaletteColorsFromCss(): void {
  if (typeof document === 'undefined' || !document.body) return
  const probe = document.createElement('div')
  probe.style.display = 'none'
  document.body.appendChild(probe)
  const hex = (token: string): string | null => {
    probe.style.color = `var(${token})`
    const match = getComputedStyle(probe).color.match(/rgba?\(([^)]+)\)/)
    const raw = match?.[1]
    if (!raw) return null
    const parts = raw.split(',').map((part) => Number.parseFloat(part.trim()))
    if (parts.length < 3 || parts.slice(0, 3).some((n) => Number.isNaN(n))) return null
    return '#' + parts.slice(0, 3).map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')
  }
  for (const palette of PALETTES) {
    probe.dataset.palette = palette
    for (const mode of ['light', 'dark'] as const) {
      probe.style.colorScheme = mode
      const surface = hex('--palette-surface'), ink = hex('--text'), accent = hex('--accent')
      if (surface && ink && accent) PALETTE_COLORS[palette][mode] = { surface, ink, accent }
    }
  }
  probe.remove()
}

export function activeColorMode(theme: Preferences['theme'], systemDark: boolean): ColorMode {
  return theme === 'system' ? systemDark ? 'dark' : 'light' : theme
}

const channels = (color: string) => [1, 3, 5].map((start) => Number.parseInt(color.slice(start, start + 2), 16))

function luminance(color: string): number {
  const [r = 0, g = 0, b = 0] = channels(color).map((value) => {
    const channel = value / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const al = luminance(a)
  const bl = luminance(b)
  return (Math.max(al, bl) + 0.05) / (Math.min(al, bl) + 0.05)
}

function contrastingInk(color: string): string {
  return contrast(color, '#000000') >= contrast(color, '#ffffff') ? '#000000' : '#ffffff'
}

function mix(a: string, b: string, ratio: number): string {
  const bc = channels(b)
  return '#' + channels(a).map((channel, index) =>
    Math.round(channel * ratio + (bc[index] ?? 0) * (1 - ratio)).toString(16).padStart(2, '0')
  ).join('')
}

// Muted labels should remain legible against both content and the nearby sidebar.
// Prefer the configured color, moving toward a contrasting ink if its tint is too weak.
function readableTint(ink: string, background: string, sidebar: string, initial: number, minimum: number): string {
  const readable = (color: string) => contrast(color, background) >= minimum && contrast(color, sidebar) >= minimum
  const score = (color: string) => Math.min(contrast(color, background), contrast(color, sidebar))
  const target = readable(ink) ? ink : score('#000000') >= score('#ffffff') ? '#000000' : '#ffffff'
  for (let step = initial; step <= 100; step += 1) {
    const value = mix(target, background, step / 100)
    if (readable(value)) return value
  }
  return target
}

export function appearanceStyle(palette: Palette, selected: AppearanceColors, mode: ColorMode): VisualColors {
  const base = PALETTE_COLORS[palette][mode]
  const custom = selected[mode]
  const surface = custom.surface ?? base.surface
  // A custom background alone must not make the untouched default text disappear.
  const ink = custom.ink ?? (custom.surface && contrast(base.ink, surface) < 4.5 ? contrastingInk(surface) : base.ink)
  return { accent: custom.accent ?? base.accent, surface, ink }
}

export function setAppearanceColor(mode: ColorMode, key: AppearanceColorKey, value: string): void {
  const parsed = AppearanceColor.safeParse(value)
  if (!parsed.success && value !== '') return
  updateAppearanceColors((selected) => ({ ...selected, [mode]: { ...selected[mode], [key]: parsed.success ? parsed.data.toLowerCase() : undefined } }))
}

export function setAppearancePalette(palette: Palette): void {
  usePreferences.setState({ palette, appearanceColors: { light: {}, dark: {} } })
}

const SERIF = "ui-serif, Georgia, Cambria, 'Times New Roman', Times, 'Noto Serif SC', 'SimSun', serif"
const SANS = "system-ui, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif"
export function uiFontStack(font: Preferences['uiFont'], family = ''): string {
  const fallback = font === 'mono' ? codeFontStack('') : font === 'sans' ? SANS : SERIF
  return family.trim() ? cssFontFamily(family) + ', ' + fallback : fallback
}

export function resetVisualAppearance(): void {
  const { theme, palette, appearanceColors, uiFont, uiFontFamily, uiFontSize, uiMotion, translucentSidebar, translucentSidebarOpacity, chatFontSize, chatLineHeight, terminalFontSize, codeFontFamily } = DEFAULT_PREFERENCES
  usePreferences.setState({ theme, palette, appearanceColors, uiFont, uiFontFamily, uiFontSize, uiMotion, translucentSidebar, translucentSidebarOpacity, chatFontSize, chatLineHeight, terminalFontSize, codeFontFamily })
}

const colorSet = z.object({ accent: AppearanceColor.optional(), surface: AppearanceColor.optional(), ink: AppearanceColor.optional() }).strict()
const visualTransfer = z.object({
  palette: z.enum(PALETTES),
  theme: z.enum(['light', 'dark', 'system']),
  appearanceColors: z.object({ light: colorSet, dark: colorSet }),
  uiFont: z.enum(UI_FONTS),
  uiFontFamily: z.string().max(200).optional(),
  uiFontSize: z.number().int().min(10).max(22),
  uiMotion: z.enum(['system', 'on', 'off']).optional(),
  translucentSidebar: z.boolean().optional(),
  translucentSidebarOpacity: z.number().int().min(20).max(95).optional(),
  chatLineHeight: z.number().min(1.4).max(2.4).optional(),
  chatFontSize: z.number().int().min(10).max(20),
  terminalFontSize: z.number().int().min(10).max(20),
  codeFontFamily: z.string().max(200).optional()
}).strict()

export function exportVisualAppearance(_mode: ColorMode): string {
  const { palette, theme, appearanceColors, uiFont, uiFontFamily, uiFontSize, uiMotion, translucentSidebar, translucentSidebarOpacity, chatFontSize, chatLineHeight, terminalFontSize, codeFontFamily } = usePreferences.getState()
  return JSON.stringify({ palette, theme, appearanceColors, uiFont, uiFontFamily, uiFontSize, uiMotion, translucentSidebar, translucentSidebarOpacity, chatFontSize, chatLineHeight, terminalFontSize, codeFontFamily }, null, 2)
}

export function importVisualAppearance(raw: string, mode: ColorMode): boolean {
  let object: unknown
  try { object = JSON.parse(raw) } catch { return false }
  const complete = visualTransfer.safeParse(object)
  if (complete.success) {
    usePreferences.setState({ ...complete.data, uiFontFamily: complete.data.uiFontFamily ?? '' })
    return true
  }
  const partial = colorSet.safeParse(object)
  if (!partial.success || !Object.keys(partial.data).length) return false
  updateAppearanceColors((selected) => ({ ...selected, [mode]: { ...selected[mode], ...partial.data } }))
  return true
}

// Override related tokens together only when the user edits a swatch. Returning no color
// overrides for a stock palette keeps its curated light and dark values authoritative.
export function visualColorVariables(preferences: Pick<Preferences, 'palette' | 'appearanceColors'>, mode: ColorMode): Record<string, string> {
  const { palette, appearanceColors } = preferences
  const custom = appearanceColors[mode]
  const { accent, surface, ink } = appearanceStyle(palette, appearanceColors, mode)
  const mixed = (a: string, b: string, ratio: number) => `color-mix(in srgb, ${a} ${ratio}%, ${b})`
  const variables: Record<string, string> = {}
  const tint = contrast(ink, surface) < 4.5 ? contrastingInk(surface) : ink
  if (custom.surface || custom.ink) {
    const ratio = mode === 'light' ? 98 : 94
    const tintedSidebar = mix(surface, tint, ratio / 100)
    // A foreground already close to the contrast limit should not lose contrast
    // on the nearby tinted sidebar.
    const direction = contrast(tint, tintedSidebar) >= 4.5 ? tint : contrastingInk(tint)
    const sidebar = mix(surface, direction, ratio / 100)
    variables['--palette-surface'] = surface
    variables['--palette-bg'] = mixed(surface, direction, ratio)
    variables['--surface-elevated'] = mixed(surface, direction, 97)
    variables['--surface-float'] = 'var(--surface-elevated)'
    variables['--user-bubble'] = mixed(surface, direction, 94)
    variables['--composer-bg'] = surface
    variables['--text'] = ink
    variables['--mark-mono'] = ink
    variables['--text-muted'] = readableTint(ink, surface, sidebar, 73, 4.5)
    variables['--text-3'] = readableTint(ink, surface, sidebar, 56, 4.5)
    variables['--palette-border'] = mixed(tint, surface, 10)
    variables['--palette-border-2'] = mixed(tint, surface, 16)
    variables['--surface-muted'] = mixed(tint, 'transparent', 5)
    variables['--fill'] = mixed(tint, 'transparent', 4)
    variables['--fill-2'] = mixed(tint, 'transparent', 8)
  }
  if (custom.accent) {
    variables['--accent'] = accent
    variables['--accent-bg'] = mixed(accent, 'transparent', mode === 'light' ? 14 : 18)
    variables['--focus'] = mixed(accent, 'transparent', 50)
    variables['--accent-text'] = contrastingInk(accent)
  }
  return variables
}
