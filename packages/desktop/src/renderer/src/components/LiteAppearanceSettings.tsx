import { useId, useRef, useState, type ChangeEvent, type CSSProperties } from 'react'
import { t, useLocale } from '../i18n'
import { setPreference, UI_FONTS, usePreferences, type AppearanceColors } from '../preferences'
import { PALETTES, PALETTE_LABEL, type Palette } from '../palettes'
import {
  appearanceStyle, exportVisualAppearance, importVisualAppearance,
  resetVisualAppearance, setAppearanceColor, setAppearancePalette
} from '../appearance-preferences'
import { useAppearanceMode } from '../appearance'
import { CopyButton } from './CopyButton'
import { ChevronRightIcon, DownloadIcon, FolderIcon } from './icons'
import { SettingsRow, Stepper } from './SettingsControls'
import './lite-appearance-settings.css'

const messages = {
  description: ['选择应用中显示的颜色和字体', 'Choose the colors and typography used in the app'],
  style: ['视觉风格', 'Visual style'],
  mode: ['颜色模式', 'Color mode'],
  modeDescription: ['使用浅色或深色模式，或跟随系统设置', 'Use light or dark mode, or follow your system'],
  presetDescription: ['先选择一个预设，再调整其颜色和字体', 'Choose a palette and customize its colors and fonts'],
  accent: ['强调色', 'Accent'],
  accentDescription: ['设置高亮显示和选中控件的颜色', 'Set the color of highlights and selected controls'],
  surface: ['背景', 'Background'],
  surfaceDescription: ['设置应用内容的背景颜色', 'Set the background color of app content'],
  ink: ['前景', 'Foreground'],
  inkDescription: ['选择主要文本颜色', 'Choose the primary text color'],
  font: ['字体', 'Font'],
  fontDescription: ['设置菜单和控件的字体', 'Set the font for menus, reading and controls'],
  default: ['预设', 'Preset'],
  custom: ['自定义', 'Custom'],
  copy: ['复制主题配置', 'Copy theme settings'],
  import: ['导入 JSON 主题', 'Import JSON theme'],
  export: ['导出主题', 'Export theme'],
  invalidImport: ['无法读取有效的主题 JSON 文件。', 'Could not read a valid JSON theme file.'],
  imported: ['主题已导入。', 'Theme imported.'],
  advanced: ['高级', 'Advanced'],
  reset: ['重置为默认设置', 'Reset to defaults'],
  restoreColor: ['还原预设颜色', 'Restore preset color'],
  motion: ['界面动效', 'Interface motion'],
  motionOn: ['开启', 'On'],
  motionOff: ['关闭', 'Off'],
  interfaceSize: ['界面字号', 'Interface font size'],
  readingSize: ['阅读字号', 'Reading font size'],
  codeSize: ['代码字号', 'Code font size'],
  codeFont: ['等宽字体', 'Monospace font'],
  fontSerif: ['衬线', 'Serif'],
  fontSans: ['系统', 'System'],
  fontMono: ['等宽', 'Monospace']
} as const

function msg(key: keyof typeof messages, english: boolean): string {
  return messages[key][english ? 1 : 0]
}

export function useAppearanceDescription(): string {
  return msg('description', useLocale((s) => s.locale) === 'en')
}

const modes = ['system', 'light', 'dark'] as const
type Mode = typeof modes[number]
type ColorKey = 'accent' | 'surface' | 'ink'

function ModeThumbnail({ mode, palette, colors }: { mode: Mode, palette: Palette, colors: AppearanceColors }) {
  const screen = (variant: 'light' | 'dark') => {
    const { ink, surface } = appearanceStyle(palette, colors, variant)
    return <span className="lite-mode-layer" data-variant={variant} style={{ '--thumbnail-ink': ink, '--thumbnail-surface': surface } as CSSProperties}>
      <span className="lite-mode-screen">
        <span className="lite-mode-list">◎</span>
        <span className="lite-mode-content"><i /><i /><i /><i /><i /><b /></span>
      </span>
    </span>
  }
  return <span className="lite-mode-thumbnail" data-mode={mode} aria-hidden="true">
    {mode !== 'dark' && screen('light')}
    {mode !== 'light' && screen('dark')}
  </span>
}

function ColorField({ labelId, color, onChange }: {
  labelId: string, color: string, onChange: (value: string) => void
}) {
  return <label className="lite-appearance-color-control">
    <input type="color" value={color} aria-labelledby={labelId} onChange={(event) => onChange(event.target.value)} />
    <span aria-hidden="true">{color.toUpperCase()}</span>
  </label>
}

export function LiteAppearanceSettings() {
  const english = useLocale((state) => state.locale) === 'en'
  const text = (key: keyof typeof messages) => msg(key, english)
  const theme = usePreferences((s) => s.theme)
  const palette = usePreferences((s) => s.palette)
  const colors = usePreferences((s) => s.appearanceColors)
  const uiFont = usePreferences((s) => s.uiFont)
  const uiFontSize = usePreferences((s) => s.uiFontSize)
  const uiMotion = usePreferences((s) => s.uiMotion)
  const chatFontSize = usePreferences((s) => s.chatFontSize)
  const terminalFontSize = usePreferences((s) => s.terminalFontSize)
  const codeFontFamily = usePreferences((s) => s.codeFontFamily)
  const activeMode = useAppearanceMode()
  const activeColors = appearanceStyle(palette, colors, activeMode)
  const fileInput = useRef<HTMLInputElement>(null)
  const advancedId = useId()
  const [notice, setNotice] = useState<{ ok: boolean } | null>(null)
  const [advanced, setAdvanced] = useState(false)
  const importTheme = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      const ok = file.size <= 256_000 && importVisualAppearance(await file.text(), activeMode)
      setNotice({ ok })
    } catch {
      setNotice({ ok: false })
    }
  }
  const exportTheme = () => {
    const blob = new Blob([exportVisualAppearance(activeMode)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'antumi-theme.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const colorControl = (key: ColorKey, labelId: string) =>
    <div className="lite-appearance-color-actions">
      {key === 'accent' && <select
        className="lite-appearance-select"
        aria-label={text(key)}
        value={colors[activeMode][key] ? 'custom' : 'default'}
        onChange={(event) => setAppearanceColor(activeMode, key, event.target.value === 'default' ? '' : activeColors[key])}
      >
        <option value="default">{text('default')}</option>
        <option value="custom">{text('custom')}</option>
      </select>}
      {key !== 'accent' && colors[activeMode][key] && <button type="button" className="lite-appearance-reset" onClick={() => setAppearanceColor(activeMode, key, '')}>{text('restoreColor')}</button>}
      <ColorField labelId={labelId} color={activeColors[key]} onChange={(color) => setAppearanceColor(activeMode, key, color)} />
    </div>
  return <div className="lite-appearance">
    <section className="lite-appearance-style" aria-label={text('style')}>
      <h3>{text('style')}</h3>
      <SettingsRow label={text('mode')} description={text('modeDescription')} control={(labelId) =>
        <div className="lite-mode-options" role="radiogroup" aria-labelledby={labelId}>
          {modes.map((mode) => {
            const label = t(mode === 'system' ? 'SettingsPage.system' : mode === 'light' ? 'SettingsPage.light' : 'SettingsPage.dark')
            return <button type="button" key={mode} className="lite-mode-button" role="radio" aria-label={label}
              aria-checked={theme === mode} title={label} onClick={() => setPreference('theme', mode)}>
              <ModeThumbnail mode={mode} palette={palette} colors={colors} />
            </button>
          })}
        </div>
      } />
      <SettingsRow label={t('SettingsPage.theme')} description={text('presetDescription')} control={(labelId) =>
        <div className="lite-appearance-theme-actions">
          <input ref={fileInput} type="file" accept=".json,application/json" hidden onChange={(event) => void importTheme(event)} aria-label={text('import')} />
          <button type="button" className="lite-theme-action" title={text('export')} aria-label={text('export')} onClick={exportTheme}><DownloadIcon /></button>
          <CopyButton label={text('copy')} text={exportVisualAppearance(activeMode)} />
          <span className="lite-palette-wrap"><span aria-hidden="true" className="lite-palette-mark">Aa</span><select className="lite-appearance-select lite-palette-select" aria-labelledby={labelId} value={palette}
            onChange={(event) => { const next = PALETTES.find((id) => id === event.target.value); if (next) setAppearancePalette(next) }}>
            {PALETTES.map((id) => <option key={id} value={id}>{PALETTE_LABEL[id].name}</option>)}
          </select></span>
        </div>
      } />
      {(['accent', 'surface', 'ink'] as const).map((key) => <SettingsRow key={key} label={text(key)}
        description={text(key === 'accent' ? 'accentDescription' : key === 'surface' ? 'surfaceDescription' : 'inkDescription')} control={(id) => colorControl(key, id)} />)}
      <SettingsRow label={text('font')} description={text('fontDescription')} control={(labelId) =>
        <select className="lite-appearance-select" aria-labelledby={labelId} value={uiFont} onChange={(event) => { const next = UI_FONTS.find((id) => id === event.target.value); if (next) setPreference('uiFont', next) }}>
          <option value="serif">{text('fontSerif')}</option>
          <option value="sans">{text('fontSans')}</option>
          <option value="mono">{text('fontMono')}</option>
        </select>
      } />
      {notice && <p className="lite-theme-notice" data-error={!notice.ok} role="status">{text(notice.ok ? 'imported' : 'invalidImport')}</p>}
    </section>
    <section className="lite-appearance-advanced">
      <div className="lite-appearance-advanced-header">
        <button className="lite-appearance-expand" type="button" aria-expanded={advanced} aria-controls={advancedId} onClick={() => setAdvanced(!advanced)}>
          {text('advanced')}<ChevronRightIcon />
        </button>
        <button type="button" className="lite-appearance-reset" onClick={() => { resetVisualAppearance(); setNotice(null) }}>{text('reset')}</button>
      </div>
      <div id={advancedId} hidden={!advanced}>
        <SettingsRow label={text('motion')} control={(labelId) =>
          <select className="lite-appearance-select" aria-labelledby={labelId} value={uiMotion} onChange={(event) => {
            const next = event.target.value
            if (next === 'system' || next === 'on' || next === 'off') setPreference('uiMotion', next)
          }}>
            <option value="system">{t('SettingsPage.system')}</option>
            <option value="on">{text('motionOn')}</option>
            <option value="off">{text('motionOff')}</option>
          </select>
        } />
        <SettingsRow label={text('import')} control={() => <button type="button" className="lite-appearance-select" onClick={() => fileInput.current?.click()}><FolderIcon /> {text('import')}</button>} />
        <SettingsRow label={text('interfaceSize')} control={(labelId) =>
          <Stepper labelId={labelId} value={uiFontSize} min={10} max={22} unit="px" onChange={(next) => setPreference('uiFontSize', next)} />
        } />
        <SettingsRow label={text('readingSize')} control={(labelId) =>
          <Stepper labelId={labelId} value={chatFontSize} min={10} max={20} unit="px" onChange={(next) => setPreference('chatFontSize', next)} />
        } />
        <SettingsRow label={text('codeSize')} control={(labelId) =>
          <Stepper labelId={labelId} value={terminalFontSize} min={10} max={20} unit="px" onChange={(next) => setPreference('terminalFontSize', next)} />
        } />
        <SettingsRow label={text('codeFont')} control={(labelId) =>
          <input className="lite-appearance-font-input" aria-labelledby={labelId} value={codeFontFamily}
            onChange={(event) => setPreference('codeFontFamily', event.target.value.slice(0, 200))} />
        } />
      </div>
    </section>
  </div>
}
