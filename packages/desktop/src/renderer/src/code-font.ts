import { usePreferences } from './preferences'
import { cssFontFamily } from './system-fonts'

// Bundled, so code and the terminal read the same on every platform; Chromium cannot name the
// system's SF Mono, and ui-monospace means nothing to it.
export const BUNDLED_CODE_FONT = 'Geist Mono Variable'
// Chinese has no place on a monospace grid; name it so it matches the interface's own Chinese face.
const FALLBACK = 'Menlo, Consolas, "PingFang SC", "Microsoft YaHei", monospace'

// The Chinese face code falls back to when the user has not picked a code Chinese family: the same
// one the interface already uses, so a count or inline-code list never switches to another style.
export function codeCjkFallback(uiFont: 'serif' | 'sans' | 'mono'): string {
  return uiFont === 'serif' ? 'Noto Serif SC' : 'Microsoft YaHei'
}

// The font stack code is set in: the family the user picked, if any, before the bundled one, and
// a Chinese family after both, which neither has the glyphs for.
export function codeFontStack(family: string, cjk = ''): string {
  return [family.trim() && cssFontFamily(family), cssFontFamily(BUNDLED_CODE_FONT), cjk.trim() && cssFontFamily(cjk), FALLBACK].filter(Boolean).join(', ')
}

// --mono follows the picked font: code blocks, diffs, file views and the terminal read the same.
export function startCodeFont(): void {
  const apply = ({ codeFontFamily, codeCjkFontFamily, uiFont }: { codeFontFamily: string; codeCjkFontFamily: string; uiFont: 'serif' | 'sans' | 'mono' }) => {
    const cjk = codeCjkFontFamily.trim() || codeCjkFallback(uiFont)
    document.documentElement.style.setProperty('--mono', codeFontStack(codeFontFamily, cjk))
  }
  apply(usePreferences.getState())
  usePreferences.subscribe((next, previous) => {
    if (next.codeFontFamily !== previous.codeFontFamily || next.codeCjkFontFamily !== previous.codeCjkFontFamily || next.uiFont !== previous.uiFont) apply(next)
  })
}
