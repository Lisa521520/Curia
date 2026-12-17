// Modified for Curia; see MODIFICATIONS.md.
import { useEffect, useState } from 'react'
import type { AutostartState } from '../../../shared/autostart'
import { getAutostartState, setAutostartEnabled } from '../desktop-bridge'
import { useLocale } from '../i18n'
import { SettingsGroup, SettingsRow, Toggle } from './SettingsControls'

const DEFAULT_STATE: AutostartState = { supported: false, enabled: false }

export function AutostartSettings() {
  const english = useLocale((state) => state.locale) === 'en'
  const [state, setState] = useState<AutostartState | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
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
  const label = english ? 'Launch at startup' : '开机自启动'
  return <SettingsGroup title={english ? 'Startup' : '启动'}>
    <SettingsRow
      label={label}
      description={english
        ? 'After you sign in, Curia starts quietly in the tray and preloads sessions, history and the interface. Opening it then takes a moment, not a launch.'
        : '登录 Windows 后自动在后台预启动（不弹窗），提前加载会话、历史和界面；之后点 Curia 图标就能直接打开，不用等启动。'}
      control={(labelId) => <Toggle labelId={labelId} checked={Boolean(state?.enabled)} disabled={busy || state === null || !state.supported} onChange={(next) => void update(next)} />}
    />
    {state && !state.supported && <p className="settings-row-description" role="status">{english ? 'Launch at startup is not supported on this system.' : '当前系统不支持开机自启动。'}</p>}
    {failed && <p className="settings-row-description" role="alert">{english ? 'Could not change the startup setting. Try again.' : '修改开机自启动失败，请重试。'}</p>}
    {state?.supported && !failed && <p className="settings-row-description" role="status">{state.enabled
      ? (english ? 'On — Curia preloads in the background after sign-in; the tray icon opens it instantly.' : '已开启：登录后在后台预加载；托盘图标或桌面快捷方式一点即开。')
      : (english ? 'Off — Curia starts only when you open it.' : '未开启：只在手动打开 Curia 时启动。')}</p>}
  </SettingsGroup>
}
