// Modified for Curia; see MODIFICATIONS.md.
import { useBackendLocation } from '../backend-location-state'
import { useCore } from '../core-store'
import { t } from '../i18n'
import { agentUpdateOffered, agentUpdateScope } from '../maintenance-updates'
import { usePreferences } from '../preferences'

export function SettingsUpdateCount({ section }: { section: string }) {
  const scope = useBackendLocation((s) => agentUpdateScope(s.state))
  const ignored = usePreferences((s) => s.ignoredAgentUpdates[scope])
  const agents = useCore((s) => Object.values(s.agentCli).filter((status) => status && agentUpdateOffered(status, ignored)).length)
  const count = section === 'agents' ? agents : 0
  return count > 0 ? <span className="settings-update-count" aria-label={t('Updates.badge', { count })}>{count}</span> : null
}
