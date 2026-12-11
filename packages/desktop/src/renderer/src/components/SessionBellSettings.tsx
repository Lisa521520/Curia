import { SettingsGroup, SettingsRow } from './SettingsControls'
import { ChatPicker } from './ChatPicker'
import { canNotify, notify } from '../desktop-bridge'
import { setPreference, usePreferences } from '../preferences'
import { setSessionBell, useSessionBell } from '../session-bell'
import { t, useLocale } from '../i18n'
import './session-bell-settings.css'

export function SessionBellSettings() {
  const english = useLocale(state => state.locale) === 'en'
  const master = usePreferences(p => p.notifications)
  const bell = useSessionBell()
  const choices = [
    ['turnEnd', 'SessionBell.turnEnd'], ['question', 'SessionBell.question'], ['approval', 'SessionBell.approval']
  ] as const
  const mode = !master ? 'off' : bell.onlyUnfocused ? 'background' : 'always'
  const modeLabel = t('SettingsPage.systemNotifications')
  return <SettingsGroup title={english ? 'Desktop notifications' : '桌面通知'}>
    <SettingsRow label={modeLabel} description={english ? 'Team and delegated sessions notify only in the background.' : '团队与委派会话仅在后台提醒。'} control={() => <ChatPicker
      label={modeLabel} value={mode} placeholder="" placement="below" hideHeading
      options={[
        { value: 'off', label: english ? 'Off' : '关闭' },
        { value: 'background', label: english ? 'In background' : '仅后台' },
        { value: 'always', label: english ? 'Always' : '始终' }
      ]}
      onChange={next => {
        if (next === 'off') { setPreference('notifications', false); return }
        if (next !== 'background' && next !== 'always') return
        setSessionBell('onlyUnfocused', next === 'background')
        setPreference('notifications', true)
      }}
    />} />
    <SettingsRow label={english ? 'Session events' : '普通会话提醒事件'} control={labelId => <div className="session-bell-events" role="group" aria-labelledby={labelId}>
      {choices.map(([key, label]) => <label key={key}>
        <input type="checkbox" disabled={!master || !canNotify()} checked={bell[key]} onChange={event => setSessionBell(key, event.target.checked)} />
        {t(label)}
      </label>)}
    </div>} />
    <SettingsRow label={english ? 'Notification test' : '通知测试'} control={() => <button type="button" className="button" disabled={!master || !canNotify()} onClick={() => notify({ title: t('SessionBell.title'), body: t('SessionBell.testBody') })}>{t('SessionBell.test')}</button>} />
  </SettingsGroup>
}
