// Modified for Curia; see MODIFICATIONS.md.
import { useEffect, useState } from 'react'
import type { AutostartState } from '../../../shared/autostart'
import type { CloseBehavior } from '../../../shared/close-behavior'
import { getAutostartState, setAutostartEnabled } from '../desktop-bridge'
import { updateCloseBehavior, useCloseBehavior, useCloseBehaviorSupported } from '../close-behavior'
import { useLocale } from '../i18n'
import { Segmented, SettingsGroup, SettingsRow, Toggle } from './SettingsControls'

const DEFAULT_STATE: AutostartState = { supported: false, enabled: false }

export function AutostartSettings() {
  const english = useLocale((state) => state.locale) === 'en'
  const [state, setState] = useState<AutostartState | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const closeSupported = useCloseBehaviorSupported()
  const closeBehavior = useCloseBehavior()
  const [closeBusy, setCloseBusy] = useState(false)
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
  const chooseClose = async (next: CloseBehavior) => {
    if (closeBusy || !closeSupported) return
    setCloseBusy(true)
    try { await updateCloseBehavior(next) } finally { setCloseBusy(false) }
  }
  const label = english ? 'Launch at startup' : '开机自启动'
  return <SettingsGroup title={english ? 'Startup' : '启动'}>
    <SettingsRow
      label={label}
      description={english
        ? 'After you sign in, Curia starts automatically and preloads sessions, history and the interface. On Windows it waits quietly in the tray; opening it then takes a moment, not a launch.'
        : '登录系统后自动启动 Curia，提前加载会话、历史和界面；Windows 下会在托盘后台预启动（不弹窗），之后点 Curia 图标就能直接打开，不用等启动。'}
      control={(labelId) => <Toggle labelId={labelId} checked={Boolean(state?.enabled)} disabled={busy || state === null || !state.supported} onChange={(next) => void update(next)} />}
    />
    {state && !state.supported && <p className="settings-row-description" role="status">{english ? 'Launch at startup is not supported on this system.' : '当前系统不支持开机自启动。'}</p>}
    {failed && <p className="settings-row-description" role="alert">{english ? 'Could not change the startup setting. Try again.' : '修改开机自启动失败，请重试。'}</p>}
    {state?.supported && !failed && <p className="settings-row-description" role="status">{state.enabled
      ? (english ? 'On — Curia starts and preloads after sign-in; on Windows the tray icon opens it instantly.' : '已开启：登录后自动启动并预加载；Windows 下可从托盘图标或桌面快捷方式直接打开。')
      : (english ? 'Off — Curia starts only when you open it.' : '未开启：只在手动打开 Curia 时启动。')}</p>}
    {closeSupported && <SettingsRow
      label={english ? 'When closing the window' : '关闭窗口时'}
      description={english
        ? 'Minimize to tray keeps notifications and the built-in browser running; reopen from the tray icon. Quit closes only the window — Agents already running in the background keep going. Ask lets you choose each time.'
        : '最小化到托盘：通知和内置浏览器继续运行，随时可从托盘图标打开。直接退出：只关闭桌面窗口，后台运行中的 Agent 不受影响。每次询问：关闭时再选。'}
      control={(labelId) => <Segmented labelId={labelId} value={closeBehavior} onChange={(next) => void chooseClose(next)} options={[
        { value: 'tray' as const, label: english ? 'Tray' : '最小化到托盘' },
        { value: 'ask' as const, label: english ? 'Ask' : '每次询问' },
        { value: 'quit' as const, label: english ? 'Quit' : '直接退出' }
      ]} />}
    />}
  </SettingsGroup>
}
