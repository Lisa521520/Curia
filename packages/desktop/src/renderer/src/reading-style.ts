// Modified for Curia; see MODIFICATIONS.md.
import type { CSSProperties } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { usePreferences, type Preferences } from './preferences'
import { uiFontStack } from './appearance-preferences'
import { cssFontFamily } from './system-fonts'

export type ReadingPreferences = Pick<Preferences, 'uiFont' | 'uiFontFamily' | 'chatFont' | 'chatFontFamily' | 'chatCjkFontFamily' | 'chatFontSize' | 'chatLineHeight' | 'chatParagraphSpacing' | 'chatWidth'>
type ReadingStyle = CSSProperties & Record<'--reading-font' | '--reading-size' | '--reading-line-height' | '--reading-paragraph-spacing' | '--reading-width', string>

export function readingStyle(preferences: ReadingPreferences): ReadingStyle {
  const serif = preferences.chatFont === 'serif'
  const customCjk = preferences.chatCjkFontFamily.trim()
  const cjk = customCjk ? cssFontFamily(customCjk) : null
  const custom = preferences.chatFont === 'custom' && preferences.chatFontFamily.trim() ? cssFontFamily(preferences.chatFontFamily) : ''
  // System chat follows the interface's font (including a locally picked one, and its Chinese
  // fallback) instead of jumping back to the serif preset; serif chat keeps its own reading face.
  const reading = serif
    ? `'Iowan Old Style', 'Palatino Linotype', Georgia, ${cjk ?? "'Songti SC', 'Noto Serif CJK SC', 'SimSun'"}, serif`
    : [custom, cjk, uiFontStack(preferences.uiFont, preferences.uiFontFamily)].filter(Boolean).join(', ')
  return {
    '--reading-font': reading,
    '--reading-size': `${preferences.chatFontSize}px`,
    '--reading-line-height': String(preferences.chatLineHeight),
    '--reading-paragraph-spacing': `${preferences.chatParagraphSpacing}em`,
    '--reading-width': preferences.chatWidth === 'full' ? '100%' : preferences.chatWidth === 'medium' ? '1200px' : 'var(--page-reading)'
  }
}

export function useReadingStyle() {
  return usePreferences(useShallow(readingStyle))
}
