import { ModelBrandIcon } from './ModelBrandIcon'
import { discussionModelId } from '../discussion-model-identity'
import { useEffect, useMemo, useState } from 'react'
import type { AgentKind, ChatCatalog, ModelProvider } from '@antumi/protocol'
import { resolveModel } from '../agent-models'
import { useCore } from '../core-store'
import { t } from '../i18n'
import { catalogKey, dshRoute } from '../model-provider-choice'
import { ChatModelPicker, modelMeta, type ModelOption, type PickerSize } from './ChatPicker'
import { effortLabel } from './ChatOptionsBar'

type ModelSelection = { modelProvider?: string; model?: string; effort?: string }
type RoutedModel = { option: ModelOption; provider?: string; model?: string }
const keyOf = (provider?: string, model?: string) => JSON.stringify([provider ?? null, model ?? null])

export function DiscussionModels({ agent, selection: incomingSelection, catalog, providersSupported, invalidEffort, busy, placement, size, onChange }: {
  agent: AgentKind
  selection: ModelSelection
  catalog: ChatCatalog | null | undefined
  providersSupported: boolean
  invalidEffort?: boolean
  busy: boolean
  placement?: 'above' | 'below'
  size?: PickerSize
  onChange: (selection: ModelSelection) => void
}) {
  const rpc = useCore((state) => state.rpc)
  // DSH runs on its own configuration: never offer Curia providers here, and treat a legacy
  // modelProvider on the selection as absent (picking a model then clears it in the caller).
  const selection = agent === 'dsh' && incomingSelection.modelProvider ? { ...incomingSelection, modelProvider: undefined } : incomingSelection
  const providers = useMemo<ModelProvider[]>(() => [], [])
  const [catalogs, setCatalogs] = useState<Record<string, ChatCatalog | null>>({})
  useEffect(() => {
    if (!rpc) return
    let current = true
    const pending = providers.filter((provider) => !(catalogKey(agent, provider) in catalogs) && provider.id !== selection.modelProvider)
    if (pending.length) void Promise.all(pending.map(async (provider) => {
      const value = await rpc.call('conversations.chatCatalog', { agent, modelProvider: provider.id }).catch(() => null)
      return [catalogKey(agent, provider), value] as const
    })).then((entries) => { if (current) setCatalogs((known) => ({ ...known, ...Object.fromEntries(entries) })) })
    return () => { current = false }
  }, [agent, providers, rpc, selection.modelProvider, catalogs])

  const selectedProvider = providers.find((provider) => provider.id === selection.modelProvider)
  const selectedCatalog = catalog === undefined && selectedProvider ? catalogs[catalogKey(agent, selectedProvider)] : catalog
  const resolved = resolveModel(selectedCatalog, selection)
  const chosen = selection.model ?? resolved.model?.id
  const current = keyOf(selection.modelProvider, chosen)
  const options: RoutedModel[] = []
  const collect = (source: ChatCatalog | null | undefined, provider?: string, description?: string) => {
    for (const model of source?.models ?? []) options.push({
      provider, model: model.id,
      option: { value: keyOf(provider, model.id), label: model.label, icon: <ModelBrandIcon agent={agent} model={model.id} />, description: description ?? model.description, suffix: modelMeta(model), efforts: model.efforts.map((value) => ({ value, label: effortLabel(value) })) }
    })
  }
  if (!selection.modelProvider) collect(selectedCatalog)
  for (const provider of providers) collect(provider.id === selection.modelProvider ? selectedCatalog : catalogs[catalogKey(agent, provider)], provider.id, provider.name)
  if (selection.modelProvider && !providers.some((provider) => provider.id === selection.modelProvider)) collect(selectedCatalog, selection.modelProvider)
  if (!options.some((item) => item.option.value === current)) options.unshift({
    provider: selection.modelProvider, model: chosen,
    option: { value: current, label: chosen ? (agent === 'dsh' ? dshRoute(chosen)?.model ?? chosen : chosen) : (catalog === undefined ? t('AgentModelPicker.loadingModels') : t('ChatPicker.defaultModel')), efforts: [], disabled: Boolean(chosen) }
  })
  if (!providers.length && !selectedCatalog?.models.length) return <span className="chat-options-note muted">{options[0]?.option.label}</span>
  return <ChatModelPicker allowReselect showSelectedIcon={false} align="start" placement={placement} size={size} models={options.map((item) => item.option)}
    model={current} effort={invalidEffort ? selection.effort ?? null : resolved.effort ?? null} disabled={busy}
    onModel={(value) => {
      const next = options.find((item) => item.option.value === value)
      if (next && !next.option.disabled) onChange({ modelProvider: next.provider, model: next.model, effort: selection.effort && next.option.efforts.some((effort) => effort.value === selection.effort) ? selection.effort : undefined })
    }} onEffort={(effort) => onChange({ ...selection, model: chosen, effort })} />
}
