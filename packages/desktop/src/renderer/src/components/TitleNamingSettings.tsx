import type { TitleNaming } from '@antumi/protocol'
import { setChatSettings, useCore } from '../core-store'
import { t } from '../i18n'
import { Segmented, SettingsRow } from './SettingsControls'

const OPTIONS = [
  { value: 'off', label: 'TitleNamingSettings.off' },
  { value: 'first', label: 'TitleNamingSettings.summarizeFirstTurn' },
  { value: 'latest', label: 'TitleNamingSettings.updateEveryTurn' }
] as const

// Older cores leave titleNaming out; there is nothing to offer them.
export function TitleNamingSettings() {
  const mode = useCore((state) => state.chatSettings?.titleNaming)
  if (mode === undefined) return null
  return (
    <SettingsRow
      label={t('TitleNamingSettings.conversationTitleNaming')}
      description={t('TitleNamingSettings.description')}
      control={(labelId) => (
        <div className="title-naming-options">
          <Segmented<TitleNaming>
            labelId={labelId}
            value={mode}
            options={OPTIONS.map((option) => ({ value: option.value, label: t(option.label) }))}
            onChange={(titleNaming) => {
              if (titleNaming !== mode) void setChatSettings({ titleNaming })
            }}
          />
        </div>
      )}
    />
  )
}
