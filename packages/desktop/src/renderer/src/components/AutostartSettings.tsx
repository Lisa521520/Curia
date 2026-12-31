// Modified for Curia; see MODIFICATIONS.md.
import { useEffect, useState } from 'react'
import type { AutostartState } from '../../../shared/autostart'
import type { CloseBehavior } from '../../../shared/close-behavior'
import { getAutostartState, setAutostartEnabled } from '../desktop-bridge'
import {
  retryCloseBehavior, updateCloseBehavior, useCloseBehavior, useCloseBehaviorSaveFailed, useCloseBehaviorSaving, useCloseBehaviorSupported
} from '../close-behavior'
import { t, useLocale } from '../i18n'
import { handleRadioKeys, SettingsGroup, SettingsRow, Toggle } from './SettingsControls'
import { SlidingSegments } from './SlidingSegments'

const DEFAULT_STATE: AutostartState = { supported: false, enabled: false }

// The close row's wording is not in messages, so Settings search indexes it from here.
const CLOSE_TEXT = {
  title: ['关闭窗口时', 'When closing the window'],
  description: ['托盘保留通知和浏览器；退出只关窗口，后台 Agent 继续运行。', 'Tray keeps notifications and the browser; Quit only closes the window — running agents keep going.'],
  tray: ['最小化到托盘', 'Tray'],
  ask: ['每次询问', 'Ask'],
  quit: ['直接退出', 'Quit']
} as const
function closeText(key: keyof typeof CLOSE_TEXT, english: boolean): string {
  return CLOSE_TEXT[key][english ? 1 : 0]
}
export const closeBehaviorSearchText = Object.values(CLOSE_TEXT).flat().join(' ')

type CloseOption = { value: CloseBehavior; label: string }

function closeOptions(english: boolean): readonly CloseOption[] {
  return [
    { value: 'tray', label: closeText('tray', english) },
    { value: 'ask', label: closeText('ask', english) },
    { value: 'quit', label: closeText('quit', english) }
  ]
}

// Segmented has no disabled state of its own, so this row builds the same radio group with real
// disabled buttons while a save is in flight; the shared .segmented rules supply the busy look.
function CloseBehaviorControl({ labelId, value, busy, options, onChange }: {
  labelId: string
  value: CloseBehavior
  busy: boolean
  options: readonly CloseOption[]
  onChange: (value: CloseBehavior) => void
}) {
  return (
    <SlidingSegments className="segmented" selection={value} role="radiogroup" aria-labelledby={labelId} aria-busy={busy || undefined} onKeyDown={handleRadioKeys}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          tabIndex={option.value === value ? 0 : -1}
          disabled={busy}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </SlidingSegments>
  )
}

export type AutostartSettingsViewProps = {
  english: boolean
  state: AutostartState | null
  busy: boolean
  failed: boolean
  closeSupported: boolean
  closeBehavior: CloseBehavior
  closeSaving: boolean
  closeFailed: boolean
  onUpdate: (enabled: boolean) => void
  onChooseClose: (behavior: CloseBehavior) => void
  onRetryClose: () => void
}

// Props-only view so the failed and busy close-behavior states render the same on the server.
export function AutostartSettingsView({
  english, state, busy, failed, closeSupported, closeBehavior, closeSaving, closeFailed, onUpdate, onChooseClose, onRetryClose
}: AutostartSettingsViewProps) {
  const label = english ? 'Launch at startup' : '开机自启动'
  const options = closeOptions(english)
  return <SettingsGroup title={english ? 'Startup' : '启动'}>
    <SettingsRow
      label={label}
      description={english
        ? 'Starts Curia in the background after sign-in and preloads sessions and the interface.'
        : '登录系统后在后台启动 Curia，预加载会话和界面。'}
      control={(labelId) => <Toggle labelId={labelId} checked={Boolean(state?.enabled)} disabled={busy || state === null || !state.supported} onChange={onUpdate} />}
    />
    {state && !state.supported && <p className="settings-row-description" role="status">{english ? 'Launch at startup is not supported on this system.' : '当前系统不支持开机自启动。'}</p>}
    {failed && <p className="settings-row-description" role="alert">{english ? 'Could not change the startup setting. Try again.' : '修改开机自启动失败，请重试。'}</p>}
    {closeSupported && <>
      <SettingsRow
        label={closeText('title', english)}
        description={closeText('description', english)}
        control={(labelId) => <CloseBehaviorControl labelId={labelId} value={closeBehavior} busy={closeSaving} options={options} onChange={onChooseClose} />}
      />
      {closeFailed && <p className="settings-row-description" role="alert">
        {t('SettingsPage.closeBehaviorSaveFailed')}{' '}
        <button type="button" className="link-button" disabled={closeSaving} onClick={onRetryClose}>{t('Common.retry')}</button>
      </p>}
    </>}
  </SettingsGroup>
}

export function AutostartSettings() {
  const english = useLocale((state) => state.locale) === 'en'
  const [state, setState] = useState<AutostartState | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const closeSupported = useCloseBehaviorSupported()
  const closeBehavior = useCloseBehavior()
  const closeSaving = useCloseBehaviorSaving()
  const closeFailed = useCloseBehaviorSaveFailed()
  useEffect(() => {
    let live = true
    void getAutostartState().then((found) => { if (live) setState(found) }, () => { if (live) setState(DEFAULT_STATE) })
    return () => { live = false }
  }, [])
  const update = async (next: boolean) => {
    if (busy || !state?.supported) return
    setBusy(true)
    setFailed(false)
    try {
      const found = await setAutostartEnabled(next)
      setState(found)
      if (!found.supported || found.enabled !== next) setFailed(true)
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  const chooseClose = (next: CloseBehavior) => {
    if (closeSaving || !closeSupported) return
    void updateCloseBehavior(next)
  }
  const retryClose = () => {
    if (closeSaving || !closeSupported) return
    void retryCloseBehavior()
  }
  return <AutostartSettingsView
    english={english}
    state={state}
    busy={busy}
    failed={failed}
    closeSupported={closeSupported}
    closeBehavior={closeBehavior}
    closeSaving={closeSaving}
    closeFailed={closeFailed}
    onUpdate={(next) => void update(next)}
    onChooseClose={chooseClose}
    onRetryClose={retryClose}
  />
}
