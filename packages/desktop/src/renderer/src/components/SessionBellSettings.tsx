import { SettingsGroup, SettingsRow, Toggle } from './SettingsControls'
import { canNotify, notify } from '../desktop-bridge'
import { setPreference, usePreferences } from '../preferences'
import { setSessionBell, useSessionBell } from '../session-bell'
import { t } from '../i18n'

export function SessionBellSettings() {
  const master = usePreferences(p => p.notifications)
  const bell = useSessionBell()
  const choices = [
    ['turnEnd', 'SessionBell.turnEnd'], ['question', 'SessionBell.question'],
    ['approval', 'SessionBell.approval'], ['onlyUnfocused', 'SessionBell.onlyUnfocused']
  ] as const
  return <SettingsGroup>
    <SettingsRow label={t('SettingsPage.systemNotifications')} control={labelId => <Toggle labelId={labelId} checked={master} onChange={value => setPreference('notifications', value)} />} />
    {choices.map(([key, label]) => <SettingsRow key={key} label={t(label)} control={labelId => <Toggle labelId={labelId} checked={bell[key]} onChange={value => setSessionBell(key, value)} />} />)}
    <button type="button" className="button" disabled={!canNotify()} onClick={() => notify({ title: t('SessionBell.title'), body: t('SessionBell.testBody'), target: { kind: 'routines' } })}>{t('SessionBell.test')}</button>
  </SettingsGroup>
}
