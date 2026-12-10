import { useState } from 'react'
import { AGENT_KINDS, agentDescriptor, agentReadiness, agentSetupIdentity, isAgentKind } from '@antumi/protocol'
import { agentReadinessText } from '../agent-readiness-text'
import { refreshEnvironment, setSettingsOpen, useCore } from '../core-store'
import { getLocale, t, useLocale } from '../i18n'
import { agentLabel } from '../labels'
import { setPreference, usePreferences } from '../preferences'
import { useProviderProbes } from '../provider-probes'
import { updateSetup } from '../setup-controller'
import { preferredSetupAgent, setupResumable, setupStep } from '../setup-progress'
import { useExternalSessionsWhen } from '../external-sessions'
import { ChatPicker } from './ChatPicker'
import { ResumableSessionList } from './ResumableSessions'
import { AgentIcon, CloseIcon } from './icons'
import './setup-guide.css'

export function SetupGuide() {
  useLocale((state) => state.locale)
  const progress = usePreferences((state) => state.setup)
  const disabled = usePreferences((state) => state.disabledAgents)
  const environment = useCore((state) => state.environment)
  const providers = useCore((state) => state.modelProviders)
  const connected = useCore((state) => state.connection === 'connected')
  const loginOpen = useCore((state) => state.login !== null)
  const taskLaunchId = useCore((state) => state.taskLaunchId)
  const newTaskOpen = useCore((state) => state.newTaskOpen)
  const settingsOpen = useCore((state) => state.settingsOpen)
  const features = useCore((state) => state.rpc?.features)
  const probes = useProviderProbes((state) => state.probes)
  const [refreshing, setRefreshing] = useState(false)
  const [showAllSessions, setShowAllSessions] = useState(false)
  // Looked for from the start, so it is there by the time the agent is.
  const sessions = useExternalSessionsWhen(progress.status === 'active')

  if (progress.status !== 'active') return null
  const situation = { environment, disabled, providers, sources: [], probes, sessions }
  const agent = progress.agent ?? preferredSetupAgent(situation)
  const readiness = agent ? agentReadiness(agent, environment, disabled, providers, probes) : null
  const step = connected ? setupStep({ ...progress, sourceChoice: 'skip' }, situation) : 'waiting'
  const descriptor = agent ? agentDescriptor(agent, getLocale()) : null
  const canProvide = Boolean(descriptor?.capabilities.modelProviders.length && features?.includes('model-providers'))
  const resumable = setupResumable(situation)
  const pause = () => updateSetup({ status: 'paused' })
  const goAgents = () => setSettingsOpen(true, 'agents')
  const goProviders = () => setSettingsOpen(true, 'model-providers')
  const providerFirst = canProvide && (readiness?.state === 'needs-provider' || readiness?.state === 'provider-failed' || (readiness?.state === 'unknown-auth' && descriptor?.setup === 'provider'))
  const openAgentFix = providerFirst ? goProviders : goAgents
  const primaryClass = settingsOpen ? 'button' : 'button primary'
  const confirm = () => { if (agent) updateSetup({ confirmed: agentSetupIdentity(agent, environment) }) }
  const refresh = async () => {
    setRefreshing(true)
    try { await refreshEnvironment() } finally { setRefreshing(false) }
  }
  const provider = readiness?.state === 'ready' && readiness.via === 'provider' ? readiness.provider : null
  const probe = provider && probes[provider.id]?.revision === provider.revision ? probes[provider.id]?.result : null
  const text = step === 'waiting' ? t(connected ? 'SetupGuide.waiting' : 'SetupGuide.disconnected')
    : step === 'agent' ? readiness ? agentReadinessText(readiness, agent ?? undefined) : t('SetupGuide.noSupportedAgent')
    : step === 'sessions' ? t('ResumableSessions.title')
    : t('SetupGuide.done')

  return (
    <aside className="setup-guide" aria-label={t('SetupGuide.title')} data-blocked={loginOpen || newTaskOpen || taskLaunchId !== null || settingsOpen || undefined}>
      <div className="setup-guide-inner">
        <div className="setup-guide-speech">
          <div className="setup-guide-content">
            <ol className="setup-guide-steps">
              {(['waiting', 'agent', 'sessions', 'done'] as const).map((s, i) => {
                const at = ['waiting', 'agent', 'sessions', 'done'].indexOf(step)
                return <li key={s} data-state={i < at ? 'done' : i === at ? 'current' : 'todo'}>{t(s === 'waiting' ? 'SetupGuide.stepConnect' : s === 'agent' ? 'SetupGuide.stepAgent' : s === 'sessions' ? 'SetupGuide.stepSessions' : 'SetupGuide.stepDone')}</li>
              })}
            </ol>
            <div className="setup-guide-heading">
              {step === 'agent' && agent && <ChatPicker
                label={t('SetupGuide.chooseAgent')} value={agent} placeholder={t('SetupGuide.chooseAgent')} placement="above"
                options={AGENT_KINDS.filter((kind) => environment?.checks.some((entry) => entry.tool === kind)).map((kind) => ({ value: kind, label: agentLabel(kind), icon: <AgentIcon agent={kind} />, description: agentReadinessText(agentReadiness(kind, environment, disabled, providers, probes), kind) }))}
                onChange={(value) => { if (isAgentKind(value)) updateSetup({ agent: value, confirmed: null }) }}
              />}
              <span role="status">{text}</span>
              <button type="button" className="icon-button setup-guide-close" aria-label={t('SetupGuide.pause')} title={t('SetupGuide.pause')} onClick={pause}><CloseIcon /></button>
            </div>
            <div className="setup-guide-details">
              {step === 'agent' && descriptor && <p>{readiness?.state === 'missing' || readiness?.state === 'cli-missing' ? descriptor.environment.missing?.hint ?? descriptor.environment.install
                : readiness?.state === 'incompatible-version' ? descriptor.environment.outdated?.status
                : readiness?.state === 'needs-account' || readiness?.state === 'needs-provider' || readiness?.state === 'unknown-auth' || readiness?.state === 'authorize-on-use' ? descriptor.environment.signIn : null}</p>}
              {step !== 'agent' && step !== 'waiting' && step !== 'sessions' && readiness?.state === 'unknown-auth' && <p>{t('SetupGuide.confirmed')}</p>}
              {step === 'agent' && readiness?.state === 'provider-failed' && readiness.message && <p>{readiness.message}</p>}
              {step !== 'agent' && step !== 'waiting' && step !== 'sessions' && readiness?.state === 'authorize-on-use' && <p>{t('SetupGuide.deferredAuth')}</p>}
              {step !== 'waiting' && step !== 'sessions' && provider && <p>{t('SetupGuide.providerConfigured', { name: provider.name })} {t(probe === 'running' ? 'SetupGuide.providerTesting' : probe ? probe.ok ? 'SetupGuide.providerPassed' : 'SetupGuide.providerFailed' : 'SetupGuide.providerUntested')}</p>}
              {step === 'sessions' && <p>{sessions === null ? t('SetupGuide.findingSessions') : t('SetupGuide.sessionsFound', { count: resumable.count })}</p>}
              {step === 'sessions' && resumable.shown.length > 0 && <ResumableSessionList sessions={showAllSessions ? resumable.all : resumable.shown} onResumed={() => updateSetup({ sessionChoice: 'resumed' })} />}
            </div>
            <div className="setup-guide-actions">
              {step === 'agent' && readiness?.state === 'disabled' && agent && <button type="button" className={primaryClass} onClick={() => setPreference('disabledAgents', disabled.filter((entry) => entry !== agent))}>{t('SetupGuide.enable')}</button>}
              {step === 'agent' && readiness?.state !== 'disabled' && <button type="button" className={primaryClass} onClick={openAgentFix}>{t(providerFirst ? 'SetupGuide.providers' : 'SetupGuide.agents')}</button>}
              {step === 'agent' && canProvide && descriptor?.setup !== 'provider' && (readiness?.state === 'needs-account' || readiness?.state === 'unknown-auth') && <button type="button" className="button" onClick={goProviders}>{t('SetupGuide.providers')}</button>}
              {step === 'agent' && (readiness?.state === 'unknown-auth' || readiness?.state === 'authorize-on-use') && <button type="button" className="button" onClick={confirm}>{t(readiness.state === 'authorize-on-use' ? 'SetupGuide.deferAuth' : 'SetupGuide.confirm')}</button>}
              {step === 'agent' && <button type="button" className="button ghost" disabled={refreshing || !connected} onClick={() => void refresh()}>{t(refreshing ? 'SetupGuide.checking' : 'SetupGuide.refresh')}</button>}
              {step === 'sessions' && resumable.count > 0 && <button type="button" className="button ghost" aria-expanded={showAllSessions} onClick={() => setShowAllSessions(!showAllSessions)}>{t(showAllSessions ? 'ChatPlan.collapse' : 'ResumableSessions.viewAll')}</button>}
              {step === 'sessions' && <button type="button" className="button ghost" onClick={() => updateSetup({ sessionChoice: 'skip' })}>{t('SetupGuide.skipSessions')}</button>}
              {step === 'done' && <button type="button" className={primaryClass} onClick={() => updateSetup({ status: 'complete' })}>{t('SetupGuide.finish')}</button>}
              {step !== 'waiting' && step !== 'sessions' && provider && <button type="button" className="button ghost" onClick={goProviders}>{t('SetupGuide.providers')}</button>}
              <button type="button" className="button ghost" onClick={pause} title={t('SetupGuide.resumeHint')}>{t('SetupGuide.pause')}</button>
            </div>
          </div>
        </div>
      </div>
    </aside>
  )
}
