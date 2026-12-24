import { agentDescriptor, type AgentKind, type AgentReadiness } from '@antumi/protocol'
import { t } from './i18n'

export function agentReadinessText(readiness: AgentReadiness, agent?: AgentKind): string {
  if (readiness.state === 'ready') {
    if (readiness.via === 'provider') return t('Readiness.providerReady')
    if (readiness.authSource === 'native-provider') return t('Readiness.nativeProviderReady')
    if (readiness.authSource === 'account') return t('Readiness.signedInReady')
    return t('Readiness.accountReady')
  }
  if (readiness.state === 'provider-failed') return t('SetupGuide.providerFailed')
  if (readiness.state === 'unknown-auth' && agent) {
    const descriptor = agentDescriptor(agent)
    if (descriptor.setup === 'provider') return t('Readiness.unknownProvider')
    // CLI-only accounts (Kimi, Gemini, Cursor, ...) are not inspected by Curia; say plainly that
    // signing in is what is left, instead of implying a provider might be missing too.
    if (descriptor.setup === 'account' && descriptor.capabilities.modelProviders.length === 0) return t('Readiness.needs-account')
  }
  return t(`Readiness.${readiness.state}`)
}
