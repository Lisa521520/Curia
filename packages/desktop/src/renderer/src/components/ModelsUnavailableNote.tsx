import { useEffect, useState } from 'react'
import type { AgentKind, ModelProvider, RpcConnection } from '@antumi/protocol'
import { invalidateChatCatalog, refreshChatCatalog } from '../agent-models'
import { setSettingsOpen, useCore } from '../core-store'
import { checkStatusText } from '../environment-text'
import { t } from '../i18n'
import { reasonText } from '../labels'
import { catalogKey, providerFor } from '../model-provider-choice'

// Asks core to probe again and writes that answer into the shared cache under the key the draft's
// picker reads, so Retry can replace an unavailable picker without reloading the window.
export async function retryModelsUnavailable(rpc: RpcConnection | null, agent: AgentKind, provider: string | null, providers: readonly ModelProvider[]): Promise<void> {
  if (!rpc) return
  invalidateChatCatalog(agent)
  const record = provider ? providerFor(providers, provider, agent) : null
  const key = provider ? (record ? catalogKey(agent, record) : `${agent}|${provider}|missing`) : agent
  await refreshChatCatalog(rpc, key, agent, provider).catch(() => {})
}

// Where a picker has no models: why, and the settings that fix it. The agent's own check comes
// first, since a CLI that is missing or the wrong version is what core would refuse anyway. A
// provider that offers this agent no models has no core problem to report, so say so itself.
export function ModelsUnavailableNote({ agent, provider = null }: { agent: AgentKind; provider?: string | null }) {
  const rpc = useCore((state) => state.rpc)
  const providers = useCore((state) => state.modelProviders)
  const check = useCore((state) => state.environment?.checks.find((entry) => entry.tool === agent))
  const broken = check && (check.status === 'missing' || check.problem) ? check : null
  const [problem, setProblem] = useState<{ reason: string; message: string } | null>(null)
  const [retrying, setRetrying] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    setProblem(null)
    if (broken || !rpc?.features.includes('chat-catalog-problem')) return
    let current = true
    rpc.call('conversations.chatCatalogProblem', { agent }).then((found) => { if (current) setProblem(found) }, () => {})
    return () => { current = false }
  }, [agent, rpc, broken, attempt])
  const retry = () => {
    if (retrying) return
    setRetrying(true)
    void retryModelsUnavailable(rpc, agent, provider, providers).finally(() => {
      setRetrying(false)
      // A retry that still finds nothing may have found a different reason; ask for it again.
      setAttempt((value) => value + 1)
    })
  }
  const reason = broken ? checkStatusText(broken) : problem ? reasonText(problem.reason, problem.message) : provider ? t('ModelsUnavailable.providerNoModels') : null
  if (!reason) return null
  const settings = !broken && !problem && provider ? 'model-providers' : 'agents'
  return (
    <span className="chat-options-note models-unavailable">
      {t('ModelsUnavailable.text', { reason })}
      <button type="button" className="link-button" disabled={retrying || !rpc} onClick={retry}>{t('Common.retry')}</button>
      <button type="button" className="link-button" onClick={() => setSettingsOpen(true, settings)}>{t('ModelsUnavailable.openSettings')}</button>
    </span>
  )
}
