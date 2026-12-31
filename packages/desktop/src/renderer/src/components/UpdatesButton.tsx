// Modified for Curia; see MODIFICATIONS.md.
import { useState } from 'react'
import { AGENT_KINDS, type AgentCliStatus, type AgentKind, type Conversation } from '@antumi/protocol'
import { setSettingsOpen, upgradeAgentCli, useCore } from '../core-store'
import { cliErrorText, cliStatusText } from '../agent-cli-text'
import { agentLabel } from '../labels'
import { t } from '../i18n'
import { agentUpdateOffered, agentUpdateScope, checkMaintenanceUpdates, ignoreAgentUpdate, useMaintenanceUpdates } from '../maintenance-updates'
import { usePreferences } from '../preferences'
import { useBackendLocation } from '../backend-location-state'
import { Popover } from './Popover'
import { ArrowUpIcon } from './icons'

// Core sweeps blockers against the daemon's session list and clears them when the sessions end,
// so a reported blocker means in use even when its session is not visible in this window
// (another window, a group chat member, an archived chat, or a background daemon session).
export function agentUpdateInUse(status: Pick<AgentCliStatus, 'agent' | 'blockers'>, conversations: Readonly<Record<string, Conversation>>): boolean {
  if (status.blockers.length > 0) return true
  return Object.values(conversations).some((conversation) => conversation.sessionId !== null && conversation.agent === status.agent)
}

// An older core left `agent-cli-active` behind without blockers to back it; hide that orphaned
// error unless this window still sees the agent running. A current core clears both together.
export function agentUpdateError(status: Pick<AgentCliStatus, 'blockers' | 'error'>, inUse: boolean): string | null {
  return status.error === 'agent-cli-active' && !inUse && status.blockers.length === 0 ? null : status.error
}

function updatesToOffer(statuses: Partial<Record<AgentKind, AgentCliStatus>>, ignored: Partial<Record<AgentKind, string>> | undefined): AgentCliStatus[] {
  return AGENT_KINDS.flatMap((kind) => {
    const status = statuses[kind]
    return status && (agentUpdateOffered(status, ignored) || status.phase === 'starting' || status.phase === 'running') ? [status] : []
  })
}

export function UpdatesButton() {
  const statuses = useCore((s) => s.agentCli)
  const backend = useBackendLocation((s) => s.state)
  const scope = agentUpdateScope(backend)
  const ignored = usePreferences((s) => s.ignoredAgentUpdates[scope])
  const [open, setOpen] = useState(false)
  const count = updatesToOffer(statuses, ignored).length
  if (count === 0 && !open) return null
  const label = t('Updates.availableCount', { count })
  return <span className="menu-anchor statusbar-update-anchor maintenance-anchor">
    <button type="button" className="tool-button statusbar-update" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}>
      <ArrowUpIcon /><span>{label}</span>
    </button>
    {open && <UpdatesPanel onClose={() => setOpen(false)} />}
  </span>
}

export function UpdatesPanel({ onClose }: { onClose: () => void }) {
  const rpc = useCore((s) => s.rpc)
  const statuses = useCore((s) => s.agentCli)
  const conversations = useCore((s) => s.conversations)
  const backend = useBackendLocation((s) => s.state)
  const scope = agentUpdateScope(backend)
  const ignored = usePreferences((s) => s.ignoredAgentUpdates[scope])
  const checking = useMaintenanceUpdates((s) => s.checking)
  const checkError = useMaintenanceUpdates((s) => s.error)
  const [pending, setPending] = useState<string | null>(null)
  const agentUpdates = updatesToOffer(statuses, ignored)
  const count = agentUpdates.length
  const details = (section: string) => { onClose(); setSettingsOpen(true, section) }
  const backendLabel = backend?.running === 'ssh' && backend.chosen.kind === 'ssh' ? t('BackendLocation.ssh', { host: backend.chosen.host })
    : backend?.running === 'wsl' && backend.chosen.kind === 'wsl' ? t('BackendLocation.wsl', { distro: backend.chosen.distro }) : t('BackendLocation.local')
  const updateAgent = async (agent: Parameters<typeof upgradeAgentCli>[0]) => {
    if (pending) return
    setPending(`agent:${agent}`)
    try { await upgradeAgentCli(agent) } finally { setPending(null) }
  }
  return <Popover label={t('Updates.title')} onClose={onClose}>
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
            const inUse = agentUpdateInUse(status, conversations)
            const error = agentUpdateError(status, inUse)
            return <div className="maintenance-row" key={status.agent}>
              <div><span>{agentLabel(status.agent)}</span><p className="update-hint">{status.currentVersion} → {version}</p>
                {(running || inUse) && <p className="update-hint">{running ? cliStatusText(status) : t('Updates.agentInUse')}</p>}
                {error && <p className="update-error">{cliErrorText(error)}</p>}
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
  </Popover>
}
