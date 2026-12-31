// Modified for Curia; see MODIFICATIONS.md.
import { getLocale, t } from './i18n'
import { useMemo } from 'react'
import { AGENT_KINDS, type AgentKind, type Environment, type RpcConnection } from '@antumi/protocol'
import { useCore } from './core-store'
import { usePreferences } from './preferences'

// The agents core found on its path, in Curia's own order. Before core says, or on a core that
// does not look, every agent Curia knows, as before. None found also offers every one: the user
// then sees what there is to install, not an empty list, and the environment notice says what is
// wrong.
export function detectedAgents(environment: Environment | null): readonly AgentKind[] {
  if (!environment) return AGENT_KINDS
  const found = AGENT_KINDS.filter((kind) => environment.checks.some((check) => check.tool === kind && check.status !== 'missing'))
  return found.length > 0 ? found : AGENT_KINDS
}

// Just what the scan found (less those turned off): nothing before the scan answers, and nothing
// invented when it finds none. The new-conversation page uses this rather than the install list.
export function scannedAgents(environment: Environment | null, disabled: readonly AgentKind[] = []): readonly AgentKind[] {
  if (!environment) return []
  const found = AGENT_KINDS.filter((kind) => environment.checks.some((check) => check.tool === kind && check.status !== 'missing'))
  const enabled = found.filter((kind) => !disabled.includes(kind))
  return enabled.length > 0 ? enabled : found
}

// The agents Curia offers here: those found, less the ones the user turned off. Turning off every
// one is not allowed, but should it happen the found ones stand, so there is always a choice.
export function installedAgents(environment: Environment | null, disabled: readonly AgentKind[] = []): readonly AgentKind[] {
  const detected = detectedAgents(environment)
  const enabled = detected.filter((kind) => !disabled.includes(kind))
  return enabled.length > 0 ? enabled : detected
}

// The same, read outside a component.
export function currentInstalledAgents(): readonly AgentKind[] {
  return installedAgents(useCore.getState().environment, usePreferences.getState().disabledAgents)
}

// The agent a conversation could hand off to, or be told has room: another one that is here.
export function otherInstalledAgent(agent: AgentKind, installed: readonly AgentKind[]): AgentKind | null {
  return installed.find((kind) => kind !== agent) ?? null
}

// Core must keep the user's disabled agent list. Serialize writes on each connection, retry a
// transient rejection, and ignore the acknowledgement of a connection that has been replaced.
export function startDisabledAgentsMirror(): () => void {
  type Route = { rpc: RpcConnection; key: string }
  let pending: Route | null = null
  let failed: (Route & { attempts: number }) | null = null
  let timer: ReturnType<typeof setTimeout> | null = null
  let stopped = false
  const clearRetry = () => {
    if (timer) clearTimeout(timer)
    timer = null
    failed = null
  }
  const mirror = () => {
    if (stopped) return
    const { rpc, chatSettings } = useCore.getState()
    const wanted = [...usePreferences.getState().disabledAgents].sort()
    const key = wanted.join(',')
    if (failed && (failed.rpc !== rpc || failed.key !== key)) clearRetry()
    if (!rpc || !chatSettings?.disabledAgents || key === [...chatSettings.disabledAgents].sort().join(',')) {
      clearRetry()
      return
    }
    if (pending?.rpc === rpc || timer || (failed?.attempts ?? 0) >= 3) return
    const request = { rpc, key }
    pending = request
    const rejected = () => {
      if (stopped || pending !== request) return
      pending = null
      const current = useCore.getState()
      if (current.rpc !== rpc || [...usePreferences.getState().disabledAgents].sort().join(',') !== key) {
        clearRetry()
        mirror()
        return
      }
      const attempts = (failed?.attempts ?? 0) + 1
      failed = { ...request, attempts }
      if (attempts >= 3) {
        useCore.setState({ error: t('AgentSettings.syncFailed') })
        return
      }
      timer = setTimeout(() => { timer = null; mirror() }, 1000 * 2 ** (attempts - 1))
    }
    void rpc.call('system.setChatSettings', { disabledAgents: wanted }).then((settings) => {
      if (stopped || pending !== request) return
      // An acknowledged but un-applied configuration must not loop synchronously.
      if (!settings.disabledAgents || [...settings.disabledAgents].sort().join(',') !== key) {
        rejected()
        return
      }
      pending = null
      clearRetry()
      const current = useCore.getState()
      if (current.rpc === rpc && current.chatSettings) {
        useCore.setState({ chatSettings: { ...current.chatSettings, disabledAgents: settings.disabledAgents } })
      }
      mirror()
    }, rejected)
  }
  const offCore = useCore.subscribe(mirror)
  const offPreferences = usePreferences.subscribe(mirror)
  mirror()
  return () => { stopped = true; clearRetry(); offCore(); offPreferences() }
}

export function useInstalledAgents(): readonly AgentKind[] {
  const environment = useCore((s) => s.environment)
  const disabled = usePreferences((s) => s.disabledAgents)
  return useMemo(() => installedAgents(environment, disabled), [environment, disabled, getLocale()])
}

export function useScannedAgents(): readonly AgentKind[] {
  const environment = useCore((s) => s.environment)
  const disabled = usePreferences((s) => s.disabledAgents)
  return useMemo(() => scannedAgents(environment, disabled), [environment, disabled, getLocale()])
}

// What an agent picker may offer right now: a core that scans offers only what the scan found, with
// nothing before it answers or when it fails; a core that cannot scan keeps the old full list.
export type AgentChoices = {
  agents: readonly AgentKind[]
  scanning: boolean
  failed: boolean
  scansAgents: boolean
}

export function agentChoices(environment: Environment | null, disabled: readonly AgentKind[], scansAgents: boolean, scanFailed: boolean): AgentChoices {
  if (!scansAgents) return { agents: installedAgents(environment, disabled), scanning: false, failed: false, scansAgents }
  if (environment === null) return scanFailed
    ? { agents: [], scanning: false, failed: true, scansAgents }
    : { agents: [], scanning: true, failed: false, scansAgents }
  return { agents: scannedAgents(environment, disabled), scanning: false, failed: false, scansAgents }
}

export function useAgentChoices(): AgentChoices {
  const environment = useCore((s) => s.environment)
  const error = useCore((s) => s.environmentError)
  const rpc = useCore((s) => s.rpc)
  const disabled = usePreferences((s) => s.disabledAgents)
  // Before the connection is up, a scanning core is assumed; a core that is up and cannot scan keeps
  // the full list.
  const scansAgents = rpc ? rpc.features.includes('environment') : true
  return useMemo(() => agentChoices(environment, disabled, scansAgents, Boolean(error)), [environment, disabled, scansAgents, error, getLocale()])
}
