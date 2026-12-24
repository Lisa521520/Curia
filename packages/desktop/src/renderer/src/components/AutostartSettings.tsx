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
        ? 'Starts Curia in the background after sign-in and preloads sessions and the interface.'
        : '登录系统后在后台启动 Curia，预加载会话和界面。'}
      control={(labelId) => <Toggle labelId={labelId} checked={Boolean(state?.enabled)} disabled={busy || state === null || !state.supported} onChange={(next) => void update(next)} />}
    />
    {state && !state.supported && <p className="settings-row-description" role="status">{english ? 'Launch at startup is not supported on this system.' : '当前系统不支持开机自启动。'}</p>}
    {failed && <p className="settings-row-description" role="alert">{english ? 'Could not change the startup setting. Try again.' : '修改开机自启动失败，请重试。'}</p>}
    {closeSupported && <SettingsRow
      label={english ? 'When closing the window' : '关闭窗口时'}
      description={english
        ? 'Tray keeps notifications and the browser; Quit only closes the window — running agents keep going.'
        : '托盘保留通知和浏览器；退出只关窗口，后台 Agent 继续运行。'}
      control={(labelId) => <Segmented labelId={labelId} value={closeBehavior} onChange={(next) => void chooseClose(next)} options={[
        { value: 'tray' as const, label: english ? 'Tray' : '最小化到托盘' },
        { value: 'ask' as const, label: english ? 'Ask' : '每次询问' },
        { value: 'quit' as const, label: english ? 'Quit' : '直接退出' }
      ]} />}
    />}
  </SettingsGroup>
}
