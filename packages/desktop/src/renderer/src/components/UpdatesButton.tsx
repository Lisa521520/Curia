// Modified for Curia; see MODIFICATIONS.md.
import { useState } from 'react'
import { AGENT_KINDS } from '@antumi/protocol'
import { setSettingsOpen, upgradeAgentCli, useCore } from '../core-store'
import { cliErrorText, cliStatusText } from '../agent-cli-text'
import { agentLabel } from '../labels'
import { t } from '../i18n'
import { agentUpdateOffered, agentUpdateScope, checkMaintenanceUpdates, ignoreAgentUpdate, useMaintenanceUpdates } from '../maintenance-updates'
import { usePreferences } from '../preferences'
import { useBackendLocation } from '../backend-location-state'
import { Popover } from './Popover'
import { ArrowUpIcon } from './icons'

export function UpdatesButton() {
  const rpc = useCore((s) => s.rpc)
  const statuses = useCore((s) => s.agentCli)
  const conversations = useCore((s) => s.conversations)
  const backend = useBackendLocation((s) => s.state)
  const scope = agentUpdateScope(backend)
  const ignored = usePreferences((s) => s.ignoredAgentUpdates[scope])
  const checking = useMaintenanceUpdates((s) => s.checking)
  const checkError = useMaintenanceUpdates((s) => s.error)
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState<string | null>(null)
  const agentUpdates = AGENT_KINDS.flatMap((kind) => {
    const status = statuses[kind]
    return status && (agentUpdateOffered(status, ignored) || status.phase === 'starting' || status.phase === 'running') ? [status] : []
  })
  const count = agentUpdates.length
  const details = (section: string) => { setOpen(false); setSettingsOpen(true, section) }
  const backendLabel = backend?.running === 'ssh' && backend.chosen.kind === 'ssh' ? t('BackendLocation.ssh', { host: backend.chosen.host })
    : backend?.running === 'wsl' && backend.chosen.kind === 'wsl' ? t('BackendLocation.wsl', { distro: backend.chosen.distro }) : t('BackendLocation.local')
  const updateAgent = async (agent: Parameters<typeof upgradeAgentCli>[0]) => {
    if (pending) return
    setPending(`agent:${agent}`)
    try { await upgradeAgentCli(agent) } finally { setPending(null) }
  }
  if (count === 0 && !open) return null
  const label = t('Updates.availableCount', { count })
  return <span className="menu-anchor statusbar-update-anchor maintenance-anchor">
    <button type="button" className="tool-button statusbar-update" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}>
      <ArrowUpIcon /><span>{label}</span>
    </button>
    {open && <Popover label={t('Updates.title')} onClose={() => setOpen(false)}>
      <div className="update-card maintenance-card">
        <div className="maintenance-heading"><span className="update-title">{t('Updates.title')}</span><button className="button ghost" disabled={checking} onClick={() => void checkMaintenanceUpdates(true)}>{checking ? t('AppUpdate.checking') : t('AppUpdate.checkNow')}</button></div>
        {checkError && <p className="update-error" role="status">{t('Updates.checkFailed')} · {checkError}</p>}
        {count === 0 && <p className="muted">{t('Updates.none')}</p>}
        {agentUpdates.length > 0 && <section className="maintenance-group">
          <div className="maintenance-heading"><strong>Agent</strong></div>
          <p className="update-hint">{t('Updates.backendAgents')} · {backendLabel}</p>
          {agentUpdates.map((status) => {
            const version = status.latestVersion
            const running = status.phase === 'starting' || status.phase === 'running'
            const inUse = status.blockers.length > 0 || Object.values(conversations).some((conversation) => conversation.agent === status.agent && conversation.sessionId !== null)
            return <div className="maintenance-row" key={status.agent}>
              <div><span>{agentLabel(status.agent)}</span><p className="update-hint">{status.currentVersion} → {version}</p>
                {(running || inUse) && <p className="update-hint">{running ? cliStatusText(status) : t('Updates.agentInUse')}</p>}
                {status.error && <p className="update-error">{cliErrorText(status.error)}</p>}
              </div>
              <div className="update-actions">
                {!running && version && <button type="button" className="button ghost" onClick={() => ignoreAgentUpdate(scope, status.agent, version)}>{t('Updates.ignoreAgentVersion')}</button>}
                {status.canUpgrade ? <button className="button" disabled={pending !== null || running || inUse || status.phase === 'checking' || !rpc} onClick={() => void updateAgent(status.agent)}>{t('agentCli.upgrade')}</button> : <button className="button" onClick={() => details('agents')}>{t('Updates.upgradeInstructions')}</button>}
              </div>
            </div>
          })}
        </section>}
        <div className="update-actions"><button className="button ghost" onClick={() => details('agents')}>{t('Updates.settings')}</button></div>
      </div>
    </Popover>}
  </span>
}
