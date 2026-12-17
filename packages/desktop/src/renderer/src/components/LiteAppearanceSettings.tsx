import { useRef, useState, type ChangeEvent, type CSSProperties } from 'react'
import { t, useLocale } from '../i18n'
import { setPreference, usePreferences, type AppearanceColors } from '../preferences'
import { PALETTES, PALETTE_LABEL, type Palette } from '../palettes'
import {
  appearanceStyle, exportVisualAppearance, importVisualAppearance,
  resetVisualAppearance, setAppearanceColor, setAppearancePalette
} from '../appearance-preferences'
import { useAppearanceMode } from '../appearance'
import { DownloadIcon, FolderIcon } from './icons'
import { handleRadioKeys, SettingsGroup, SettingsRow, Stepper, Toggle } from './SettingsControls'
import { ChatPicker } from './ChatPicker'
import { cssFontFamily, systemFontFamilies } from '../system-fonts'
import './lite-appearance-settings.css'

const messages = {
  style: ['视觉风格', 'Visual style'],
  mode: ['颜色模式', 'Color mode'],
  accent: ['强调色', 'Accent'],
  surface: ['背景', 'Background'],
  ink: ['前景', 'Foreground'],
  font: ['字体', 'Font'],
  import: ['导入 JSON 主题', 'Import JSON theme'],
  export: ['导出主题', 'Export theme'],
  invalidImport: ['无法读取有效的主题 JSON 文件。', 'Could not read a valid JSON theme file.'],
  imported: ['主题已导入。', 'Theme imported.'],
  typography: ['字体与阅读', 'Typography and reading'],
  interface: ['界面偏好', 'Interface preferences'],
  themeFile: ['主题文件', 'Theme file'],
  reset: ['重置为默认设置', 'Reset to defaults'],
  restoreColor: ['还原预设颜色', 'Restore preset color'],
  language: ['语言', 'Language'],
  translucentSidebar: ['半透明侧边栏', 'Translucent sidebar'],
  translucentSidebarDescription: ['让背景透过侧边栏显示', 'Let the background show through the sidebar'],
  translucentOpacity: ['侧边栏不透明度', 'Sidebar opacity'],
  translucentOpacityDescription: ['拖动实时调整玻璃透明程度', 'Drag to adjust the glass opacity live'],
  motion: ['界面动效', 'Interface motion'],
  motionOn: ['开启', 'On'],
  motionOff: ['关闭', 'Off'],
  interfaceSize: ['界面字号', 'Interface font size'],
  readingSize: ['阅读字号', 'Reading font size'],
  codeSize: ['代码字号', 'Code font size'],
  fontSerif: ['衬线', 'Serif'],
  fontSans: ['系统', 'System'],
  fontMono: ['等宽', 'Monospace']
} as const

export const appearanceSearchText = Object.values(messages).flat().join(' ')

function msg(key: keyof typeof messages, english: boolean): string {
  return messages[key][english ? 1 : 0]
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
  const uiFontFamily = usePreferences((s) => s.uiFontFamily)
  const uiFontSize = usePreferences((s) => s.uiFontSize)
  const uiMotion = usePreferences((s) => s.uiMotion)
  const translucentSidebar = usePreferences((s) => s.translucentSidebar)
  const translucentSidebarOpacity = usePreferences((s) => s.translucentSidebarOpacity)
  const language = usePreferences((s) => s.language)
  const chatFontSize = usePreferences((s) => s.chatFontSize)
  const terminalFontSize = usePreferences((s) => s.terminalFontSize)
  const [fonts, setFonts] = useState<string[]>([])
  const loadFonts = () => void systemFontFamilies().then((found) => {
    if (found) setFonts(found.filter((name) => name.length <= 200))
  })
  const activeMode = useAppearanceMode()
  const activeColors = appearanceStyle(palette, colors, activeMode)
  const fileInput = useRef<HTMLInputElement>(null)
  const [notice, setNotice] = useState<{ ok: boolean } | null>(null)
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
    link.download = 'curia-theme.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const colorControl = (key: ColorKey, labelId: string) =>
    <div className="lite-appearance-color-actions">
      {colors[activeMode][key] && <button type="button" className="button ghost" aria-label={`${text(key)}：${text('restoreColor')}`} onClick={() => setAppearanceColor(activeMode, key, '')}>{text('restoreColor')}</button>}
      <ColorField labelId={labelId} color={activeColors[key]} onChange={(color) => setAppearanceColor(activeMode, key, color)} />
    </div>
  const fontOptions = (names: string[], selected: string) => [...new Set([...names, ...(selected ? [selected] : [])])]
    .map((name) => ({ value: 'family:' + name, label: name, fontFamily: cssFontFamily(name) }))
  return <div className="lite-appearance">
    <SettingsGroup title={text('style')}>
      <SettingsRow label={text('mode')} control={(labelId) =>
        <div className="lite-mode-options" role="radiogroup" aria-labelledby={labelId} onKeyDown={handleRadioKeys}>
          {modes.map((mode) => {
            const label = t(mode === 'system' ? 'SettingsPage.system' : mode === 'light' ? 'SettingsPage.light' : 'SettingsPage.dark')
            return <button type="button" key={mode} className="lite-mode-button" role="radio" aria-label={label}
              aria-checked={theme === mode} tabIndex={theme === mode ? 0 : -1} title={label} onClick={() => setPreference('theme', mode)}>
              <ModeThumbnail mode={mode} palette={palette} colors={colors} />
            </button>
          })}
        </div>
      } />
      <SettingsRow label={t('SettingsPage.theme')} control={(labelId) =>
        <div className="lite-appearance-theme-actions">
          <input ref={fileInput} type="file" accept=".json,application/json" hidden onChange={(event) => void importTheme(event)} aria-label={text('import')} />
          <span className="lite-palette-wrap"><ChatPicker label={t('SettingsPage.theme')} value={palette} placeholder="" placement="below"
            options={PALETTES.map((id) => ({ value: id, label: PALETTE_LABEL[id].name }))}
            onChange={(value) => { const next = PALETTES.find((id) => id === value); if (next) setAppearancePalette(next) }} /></span>
        </div>
      } />
      {(['accent', 'surface', 'ink'] as const).map((key) => <SettingsRow key={key} label={text(key)} control={(id) => colorControl(key, id)} />)}
      <SettingsRow label={text('themeFile')} control={() =>
        <div className="lite-appearance-theme-actions">
          <button type="button" className="button" onClick={() => fileInput.current?.click()}><FolderIcon />{text('import')}</button>
          <button type="button" className="button" onClick={exportTheme}><DownloadIcon />{text('export')}</button>
        </div>
      } />
      {notice && <p className="lite-theme-notice" data-error={!notice.ok} role="status">{text(notice.ok ? 'imported' : 'invalidImport')}</p>}
      <SettingsRow label={text('translucentSidebar')} description={text('translucentSidebarDescription')} control={(labelId) =>
        <Toggle labelId={labelId} checked={translucentSidebar} onChange={(next) => setPreference('translucentSidebar', next)} />
      } />
      <SettingsRow label={text('translucentOpacity')} description={text('translucentOpacityDescription')} control={(labelId) =>
        <div className="lite-opacity-control">
          <input type="range" min={20} max={95} step={1} value={translucentSidebarOpacity} disabled={!translucentSidebar}
            aria-labelledby={labelId} onChange={(event) => setPreference('translucentSidebarOpacity', Number(event.target.value))} />
          <output aria-live="polite">{translucentSidebarOpacity}%</output>
        </div>
      } />
    </SettingsGroup>
    <SettingsGroup title={text('typography')}>
      <SettingsRow label={text('font')} control={() =>
        <ChatPicker label={text('font')} value={uiFontFamily ? 'family:' + uiFontFamily : uiFont} placeholder="" align="end" hideHeading onOpen={loadFonts}
          options={[
            { value: 'sans', label: text('fontSans') },
            { value: 'serif', label: text('fontSerif'), fontFamily: 'ui-serif, Georgia, serif' },
            { value: 'mono', label: text('fontMono'), fontFamily: 'monospace' },
            ...fontOptions(fonts, uiFontFamily)
          ]}
          onChange={(next) => {
            if (next.startsWith('family:')) setPreference('uiFontFamily', next.slice(7))
            else if (next === 'serif' || next === 'sans' || next === 'mono') usePreferences.setState({ uiFont: next, uiFontFamily: '' })
          }} />
      } />
      <SettingsRow label={text('interfaceSize')} control={(labelId) =>
        <Stepper labelId={labelId} value={uiFontSize} min={10} max={22} unit="px" onChange={(next) => setPreference('uiFontSize', next)} />
      } />
      <SettingsRow label={text('readingSize')} control={(labelId) =>
        <Stepper labelId={labelId} value={chatFontSize} min={10} max={20} unit="px" onChange={(next) => setPreference('chatFontSize', next)} />
      } />
      <SettingsRow label={text('codeSize')} control={(labelId) =>
        <Stepper labelId={labelId} value={terminalFontSize} min={10} max={20} unit="px" onChange={(next) => setPreference('terminalFontSize', next)} />
      } />
    </SettingsGroup>
    <SettingsGroup title={text('interface')}>
      <SettingsRow label={text('language')} control={() =>
        <ChatPicker label={text('language')} value={language} placeholder="" placement="below" hideHeading
          options={[{ value: 'system', label: t('SettingsPage.system') }, { value: 'zh-CN', label: '简体中文' }, { value: 'en', label: 'English' }]}
          onChange={(next) => { if (next === 'system' || next === 'zh-CN' || next === 'en') setPreference('language', next) }} />
      } />
      <SettingsRow label={text('motion')} control={() =>
        <ChatPicker label={text('motion')} value={uiMotion} placeholder="" placement="below" hideHeading
          options={[{ value: 'system', label: t('SettingsPage.system') }, { value: 'on', label: text('motionOn') }, { value: 'off', label: text('motionOff') }]}
          onChange={(next) => { if (next === 'system' || next === 'on' || next === 'off') setPreference('uiMotion', next) }} />
      } />
    </SettingsGroup>
    <div className="settings-page-actions">
      <button type="button" className="button" onClick={() => { resetVisualAppearance(); setNotice(null) }}>{text('reset')}</button>
    </div>
  </div>
}
