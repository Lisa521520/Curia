import { useCore } from '../core-store'
import { t } from '../i18n'
import { setPredictionsEnabled, usePredictionsEnabled } from '../composer-predictions'
import { SettingsRow, Toggle } from './SettingsControls'

export function ComposerPredictionSetting() {
  const supported = useCore(s => s.rpc?.features.includes('composer-predictions') ?? false)
  const enabled = usePredictionsEnabled()
  return supported ? <SettingsRow
    label={t('ComposerPredictions.setting')}
    control={(labelId) => <Toggle labelId={labelId} checked={enabled} onChange={setPredictionsEnabled} />}
  /> : null
}
