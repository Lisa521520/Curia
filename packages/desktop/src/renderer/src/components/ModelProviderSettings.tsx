// Modified for Curia; see MODIFICATIONS.md.
import { SupportActions } from './ContactAuthor'
import { CcSwitchImportSettings } from './CcSwitchImportSettings'
import { keepProbe, probeProvider, useProviderProbes } from '../provider-probes'
import { getLocale, t } from '../i18n'
import { useLayoutEffect, useId, useRef, useState, type FormEvent } from 'react'
import {
  AGENT_KINDS, MODEL_PROVIDER_PRESETS, MODEL_PROVIDER_PRESET_IDS, providerUrlProblem, providerWireFor, sameModels,
  type AgentKind, type ModelProvider, type ModelProviderInput, type ModelProviderModels, type ProviderSmallJobs, type ModelProviderPreset, type ModelProviderPresetId, type ModelProviderProbe, type ProviderModel, type ProviderWire
} from '@antumi/protocol'
import { perform, useCore } from '../core-store'
import { askConfirm } from '../confirm-dialog'
import { agentLabel } from '../labels'
import { formatTokens, pickedIds } from '../provider-model-limits'
import { blankRow, listingSelection, modelsOfRows, reconcileListing, rowOf, rowProblems, withListedRows, withPastedRows, type ListingSelection, type ModelRow, type RowProblem } from '../provider-model-rows'
import { formatProviderHeaders, parseProviderHeaders } from '../provider-headers'
import { Segmented, SettingsRow } from './SettingsControls'
import { ChatPicker } from './ChatPicker'
import { PRESET_VENDOR } from '../provider-vendors'
import { SettingsEmptyState } from './SettingsEmptyState'
import { ArrowLeftIcon, CloseIcon, CloudIcon, PlusIcon } from './icons'
import './provider-settings.css'

type Draft = {
  id: string | null
  name: string
  preset: ModelProviderPreset
  // The local gateway a custom provider was started from, its addresses filled in; null when none.
  template: ProviderTemplate | null
  apiKey: string
  hasKey: boolean
  // The models, one a row of the table.
  rows: readonly ModelRow[]
  // Extra request headers, one `Name: value` a line, and where small jobs go.
  headers: string
  smallJobs: ProviderSmallJobs
  defaultModel: string
  smallModel: string
  agents: AgentKind[]
  anthropicUrl: string
  anthropicAuth: 'auth_token' | 'api_key'
  chatUrl: string
  responsesUrl: string
}

// A custom provider for a gateway on this machine, addresses at its default port: not a preset, whose
// addresses are fixed, as the user may have moved the port.
const PROVIDER_TEMPLATES = ['cliproxyapi'] as const
type ProviderTemplate = (typeof PROVIDER_TEMPLATES)[number]
type Choice = ModelProviderPreset | ProviderTemplate
const CLIPROXYAPI_URL = 'http://127.0.0.1:8317'

// The most models a provider holds (ModelProvider.models).
const MODEL_LIMIT = 100

const presetName = (id: ModelProviderPresetId) => (getLocale() === 'en' ? MODEL_PROVIDER_PRESETS[id].translations.en.name : MODEL_PROVIDER_PRESETS[id].name)
const presetNotes = (id: ModelProviderPresetId) => MODEL_PROVIDER_PRESETS[id].notes.map((note) => (getLocale() === 'en' ? note.en : note.zh))

function draftOfPreset(preset: ModelProviderPreset): Draft {
  const blank = { id: null, template: null, apiKey: '', hasKey: false, anthropicUrl: '', anthropicAuth: 'auth_token' as const, chatUrl: '', responsesUrl: '', headers: '', smallJobs: 'provider' as const }
  if (preset === 'custom') return { ...blank, name: '', preset, rows: [blankRow()], defaultModel: '', smallModel: '', agents: [] }
  const entry = MODEL_PROVIDER_PRESETS[preset]
  return {
    ...blank, name: presetName(preset), preset, rows: entry.models.map(rowOf),
    defaultModel: entry.defaultModel, smallModel: entry.smallModel, agents: [...entry.agents]
  }
}

// CLIProxyAPI serves all three wires under one port and takes its key in either header; the models
// are whatever accounts it holds, so they come from its list.
function draftOfTemplate(template: ProviderTemplate): Draft {
  const draft: Draft = {
    // Its accounts are subscriptions: nothing goes to them but what an agent sends itself.
    ...draftOfPreset('custom'), name: 'CLIProxyAPI', template, smallJobs: 'off',
    anthropicUrl: CLIPROXYAPI_URL, responsesUrl: `${CLIPROXYAPI_URL}/v1`, chatUrl: `${CLIPROXYAPI_URL}/v1`
  }
  const endpoints = endpointsOf(draft)
  return { ...draft, agents: (['claude', 'codex', 'opencode'] as const).filter((agent) => providerWireFor(endpoints, agent)) }
}

const draftOfChoice = (choice: Choice): Draft => (choice === 'cliproxyapi' ? draftOfTemplate(choice) : draftOfPreset(choice))

function draftOf(provider: ModelProvider): Draft {
  return {
    id: provider.id, template: null, name: provider.name, preset: provider.preset, apiKey: '', hasKey: provider.hasKey, headers: formatProviderHeaders(provider.headers ?? {}), smallJobs: provider.smallJobs ?? 'provider',
    rows: provider.models.map(rowOf),
    defaultModel: provider.defaultModel, smallModel: provider.smallModel, agents: [...provider.agents],
    anthropicUrl: provider.anthropic?.baseUrl ?? '', anthropicAuth: provider.anthropic?.auth ?? 'auth_token',
    chatUrl: provider.openai?.chatUrl ?? '', responsesUrl: provider.openai?.responsesUrl ?? ''
  }
}

// A preset's endpoints come from its table; a custom provider's from what was typed.
function endpointsOf(draft: Draft): Pick<ModelProvider, 'anthropic' | 'openai'> {
  if (draft.preset !== 'custom') return { anthropic: MODEL_PROVIDER_PRESETS[draft.preset].anthropic, openai: MODEL_PROVIDER_PRESETS[draft.preset].openai }
  const chatUrl = draft.chatUrl.trim() || null
  const responsesUrl = draft.responsesUrl.trim() || null
  return {
    anthropic: draft.anthropicUrl.trim() ? { baseUrl: draft.anthropicUrl.trim(), auth: draft.anthropicAuth, env: {} } : null,
    openai: chatUrl || responsesUrl ? { chatUrl, responsesUrl } : null
  }
}

// The rows as models; images: whether the table sets image support (a core that keeps it).
const modelsOf = (draft: Draft, images: boolean) => modelsOfRows(draft.rows, images)

// The rows as changed, the default and small model kept where they still are among them.
function withRows(draft: Draft, rows: readonly ModelRow[]): Draft {
  const next = modelsOfRows(rows, false).map((model) => model.id)
  return { ...draft, rows, defaultModel: next.includes(draft.defaultModel) ? draft.defaultModel : next[0] ?? '', smallModel: next.includes(draft.smallModel) ? draft.smallModel : next[0] ?? '' }
}

// An older core keeps neither headers nor where small jobs go: they are sent only to one that does.
function inputOf(draft: Draft, extras: boolean, images: boolean): ModelProviderInput {
  const endpoints = endpointsOf(draft)
  return {
    ...(extras ? { headers: parseProviderHeaders(draft.headers).headers, smallJobs: draft.smallJobs } : {}),
    id: draft.id, name: draft.name.trim(), preset: draft.preset, ...(draft.preset === 'custom' ? endpoints : {}),
    models: modelsOf(draft, images), defaultModel: draft.defaultModel, smallModel: draft.smallModel,
    agents: draft.agents.filter((agent) => providerWireFor(endpoints, agent)), apiKey: draft.apiKey.trim() || null
  }
}

// Where a key would go: a kept key goes only where it was saved to go (model-providers.ts in core).
function addressesOf(draft: Draft): string {
  const { anthropic, openai } = endpointsOf(draft)
  return JSON.stringify([anthropic?.baseUrl ?? null, openai?.chatUrl ?? null, openai?.responsesUrl ?? null])
}

type UrlField = 'anthropicUrl' | 'chatUrl' | 'responsesUrl'
function urlProblems(draft: Draft): Partial<Record<UrlField, string>> {
  if (draft.preset !== 'custom') return {}
  const problems: Partial<Record<UrlField, string>> = {}
  for (const field of ['anthropicUrl', 'chatUrl', 'responsesUrl'] as const) {
    const url = draft[field].trim()
    if (url && providerUrlProblem(url) !== null) problems[field] = url
  }
  return problems
}

function PresetPicker({ value, onPick }: { value: Choice; onPick: (choice: Choice) => void }) {
  const choices = [...MODEL_PROVIDER_PRESET_IDS, ...PROVIDER_TEMPLATES, 'custom' as const]
  return <ChatPicker label={t('ModelProviderSettings.plan')} value={value} placeholder="" hideHeading
    size="large" align="end" placement="below" options={choices.map(choice => ({
      value: choice, label: choiceName(choice), description: choiceHint(choice),
      icon: <ChoiceMark choice={choice} />,
      suffix: choice === 'custom' || choice === 'cliproxyapi' ? undefined : t(MODEL_PROVIDER_PRESETS[choice].verified ? 'ModelProviderSettings.verified' : 'ModelProviderSettings.unverified')
    }))} onChange={next => { const choice = choices.find(item => item === next); if (choice) onPick(choice) }} />
}

function ChoiceMark({ choice }: { choice: Choice }) {
  if (choice === 'custom') return <span className="provider-mark" data-vendor="custom" aria-hidden="true">+</span>
  if (choice === 'cliproxyapi') return <span className="provider-mark" data-vendor="local" aria-hidden="true">C</span>
  return <span className="provider-mark" data-vendor={PRESET_VENDOR[choice].vendor} aria-hidden="true">{PRESET_VENDOR[choice].mark}</span>
}

const choiceName = (choice: Choice) => (choice === 'custom' ? t('ModelProviderSettings.custom') : choice === 'cliproxyapi' ? 'CLIProxyAPI' : presetName(choice))
const choiceHint = (choice: Choice) => (choice === 'custom' ? t('ModelProviderSettings.customHint') : choice === 'cliproxyapi' ? t('ModelProviderSettings.cliProxyHint') : presetHost(choice))

function presetHost(preset: ModelProviderPresetId): string {
  const { anthropic, openai } = MODEL_PROVIDER_PRESETS[preset]
  const url = anthropic?.baseUrl ?? openai?.chatUrl ?? openai?.responsesUrl ?? ''
  try {
    const parsed = new URL(url)
    return `${parsed.host}${parsed.pathname.replace(/\/$/, '')}`
  } catch {
    return url
  }
}

type Listing = ListingSelection & { result: ModelProviderModels; filter: string }

// The models the endpoints listed, to pick from: those already in the list start picked.
function ModelListing({ listing, current, onChange, onTake }: { listing: Listing; current: readonly string[]; onChange: (next: Listing | null) => void; onTake: (taken: Listing) => void }) {
  const { result, picked, filter } = listing
  const shown = result.models.filter((model) => !filter.trim() || `${model.id} ${model.label ?? ''}`.toLowerCase().includes(filter.trim().toLowerCase()))
  const total = pickedIds(current, result.models.map((model) => model.id), picked).length
  const toggle = (id: string, on: boolean) => {
    const next = new Set(picked)
    if (on) next.add(id)
    else next.delete(id)
    onChange({ ...listing, picked: next })
  }
  return (
    <div className="provider-model-listing">
      {result.models.length > 0 && <input className="input" value={filter} onChange={(event) => onChange({ ...listing, filter: event.target.value })} placeholder={t('ModelProviderSettings.listedSearch')} aria-label={t('ModelProviderSettings.listedSearch')} autoFocus />}
      {result.models.length > 0
        ? <ul className="provider-model-listed">
          {shown.map((model) => (
            <li key={model.id}><label>
              <input type="checkbox" checked={picked.has(model.id)} onChange={(event) => toggle(model.id, event.target.checked)} />
              <span className="mono">{model.id}</span>
              {(model.label || model.contextWindow !== null) && <span className="muted">{[model.label, model.contextWindow !== null ? t('ModelProviderSettings.listedContext', { value1: formatTokens(model.contextWindow) }) : null].filter(Boolean).join(' · ')}</span>}
            </label></li>
          ))}
        </ul>
        : <p className="settings-note">{t('ModelProviderSettings.listedEmpty')}</p>}
      {result.endpoints.some((endpoint) => !endpoint.ok) && (
        <ul className="provider-checks" role="status">
          {result.endpoints.map((endpoint) => (
            <li key={endpoint.wire} className="provider-check" data-ok={endpoint.ok}>
              <span>{endpoint.ok ? '✓' : '✗'} {WIRE_LABELS[endpoint.wire]}</span>
              <span className="muted">{endpoint.ok ? ` · ${t('ModelProviderSettings.listedCount', { value1: endpoint.count })}` : ` · ${endpoint.status ?? t('ModelProviderSettings.noResponse')}${endpoint.message ? ` · ${endpoint.message}` : ''}`}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="plugin-actions">
        {total > MODEL_LIMIT && <span className="settings-note warning">{t('ModelProviderSettings.tooManyModels', { value1: MODEL_LIMIT })}</span>}
        <button type="button" className="button ghost" onClick={() => onChange(null)}>{t('Common.cancel')}</button>
        {result.models.length > 0 && <button type="button" className="button" disabled={total === 0 || total > MODEL_LIMIT} onClick={() => onTake(listing)}>{t('ModelProviderSettings.listedTake', { value1: total })}</button>}
      </div>
    </div>
  )
}

const SMALL_JOBS = ['provider', 'account', 'off'] as const satisfies readonly ProviderSmallJobs[]
const SMALL_JOB_LABELS = { provider: 'ModelProviderSettings.smallJobsProvider', account: 'ModelProviderSettings.smallJobsAccount', off: 'ModelProviderSettings.smallJobsOff' } as const satisfies Record<ProviderSmallJobs, string>

// One row of the model table. locked: a preset's list on an older core, which keeps only its ids.
function ModelRowCells({ row, problems, locked, images, focus, onChange, onRemove }: {
  row: ModelRow; problems: readonly RowProblem[]; locked: boolean; images: boolean; focus: boolean
  onChange: (patch: Partial<ModelRow>) => void; onRemove: () => void
}) {
  const name = row.id.trim() || t('ModelProviderSettings.newModel')
  const cell = (field: 'id' | 'label' | 'context' | 'output' | 'efforts', label: string, placeholder: string, mono: boolean) => (
    <label className="provider-model-cell" role="cell"><span className="provider-mobile-label">{label}</span><input className={`input${mono ? ' mono' : ''}`} value={row[field]} onChange={(event) => onChange({ [field]: event.target.value })} placeholder={placeholder} spellCheck={false}
      aria-label={field === 'id' ? label : `${name} ${label}`} aria-invalid={problems.includes(field) || (field === 'id' && problems.includes('duplicate'))} disabled={locked} autoFocus={field === 'id' && focus} /></label>
  )
  return (
    <div className="provider-model-row" role="row">
      {cell('id', t('ModelProviderSettings.modelId'), 'model-id', true)}
      {cell('label', t('ModelProviderSettings.modelLabel'), '', false)}
      {cell('context', t('ModelProviderSettings.limitContext'), t('ModelProviderSettings.limitUnknown'), true)}
      {cell('output', t('ModelProviderSettings.limitOutput'), t('ModelProviderSettings.limitUnknown'), true)}
      {cell('efforts', t('ModelProviderSettings.efforts'), 'low, high', true)}
      {images && <label role="cell" className="provider-model-images"><span className="provider-mobile-label">{t('ModelProviderSettings.images')}</span><input type="checkbox" checked={row.images} disabled={locked} onChange={(event) => onChange({ images: event.target.checked })} aria-label={`${name} ${t('ModelProviderSettings.images')}`} /></label>}
      <span role="cell">{!locked && <button type="button" className="icon-button provider-model-remove" onClick={onRemove} aria-label={`${t('ModelProviderSettings.removeModel')} ${name}`}><CloseIcon /></button>}</span>
    </div>
  )
}

function ProviderForm({ initial, onDone }: { initial: Draft; onDone: (saved: ModelProvider | null, retest?: boolean) => void }) {
  const [draft, setDraft] = useState(initial)
  const [saving, setSaving] = useState(false)
  const [listing, setListing] = useState<Listing | 'running' | null>(null)
  const connected = useCore((s) => s.connection === 'connected')
  const listingRun = useRef(0)
  // The rows as last rendered: a fetch that resolves after the table was edited starts from them.
  const rowsRef = useRef(initial.rows)
  rowsRef.current = draft.rows
  const invalidateListing = () => {
    listingRun.current += 1
    setListing(null)
  }
  const canList = useCore((s) => s.rpc?.features.includes('model-provider-models') ?? false)
  const canExtras = useCore((s) => s.rpc?.features.includes('model-provider-headers') ?? false)
  const canImages = useCore((s) => s.rpc?.features.includes('provider-model-images') ?? false)
  const [pasting, setPasting] = useState<string | null>(null)
  const [focusKey, setFocusKey] = useState<string | null>(null)
  const authId = useId()
  const keyHintId = useId()
  const modelsId = useId()
  const form = useRef<HTMLFormElement>(null)
  const pasteButton = useRef<HTMLButtonElement>(null)
  const nameInput = useRef<HTMLInputElement>(null)
  const fetchButton = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    form.current?.closest('.settings-content')?.scrollTo({ top: 0 })
    if (draft.id !== null) return
    // The click that opened this subpage unmounts its button after this effect; retry after the
    // browser has dropped focus on the body so the name field gets it instead.
    const focusName = () => {
      if (window.document.activeElement !== window.document.body) return
      nameInput.current?.focus({ preventScroll: true })
    }
    requestAnimationFrame(() => requestAnimationFrame(focusName))
    const timer = window.setTimeout(focusName, 140)
    return () => window.clearTimeout(timer)
  }, [])
  const set = (patch: Partial<Draft>) => {
    if (['apiKey', 'headers', 'anthropicUrl', 'chatUrl', 'responsesUrl', 'anthropicAuth'].some((field) => field in patch)) invalidateListing()
    setDraft((current) => ({ ...current, ...patch }))
  }
  const endpoints = endpointsOf(draft)
  const models = modelsOf(draft, canImages)
  const ids = models.map((model) => model.id)
  const servable = AGENT_KINDS.filter((agent) => providerWireFor(endpoints, agent))
  const badUrls = urlProblems(draft)
  const badUrlCount = Object.keys(badUrls).length
  const presetId = draft.preset === 'custom' ? null : draft.preset
  const preset = presetId ? MODEL_PROVIDER_PRESETS[presetId] : null
  // Saved as the preset's own list, core keeps it following the preset (model-providers.ts).
  const followsPreset = preset !== null && sameModels(models, preset.models)
  // An older core keeps a preset's list by its ids alone, and would drop what is edited there.
  const locked = preset !== null && !canList
  const problems = rowProblems(draft.rows)
  const hasEndpoint = Boolean(endpoints.anthropic || endpoints.openai)
  const moved = draft.id !== null && addressesOf(draft) !== addressesOf(initial)
  const { headers: typedHeaders, bad: badHeaders } = parseProviderHeaders(draft.headers)
  const keyReady = Boolean(draft.apiKey.trim() || (draft.hasKey && !moved))
  const ready = connected && draft.name.trim() && keyReady && ids.includes(draft.defaultModel) && ids.includes(draft.smallModel)
    && draft.agents.some((agent) => servable.includes(agent)) && badUrlCount === 0 && hasEndpoint && problems.size === 0 && ids.length <= MODEL_LIMIT && !(canExtras && badHeaders.length)
  const canFetch = connected && canList && hasEndpoint && badUrlCount === 0 && keyReady && listing !== 'running'
  const usesSmallModel = !canExtras || draft.smallJobs === 'provider'
  const saveNeedsTest = draft.id === null || Boolean(draft.apiKey.trim()) || addressesOf(draft) !== addressesOf(initial) || draft.anthropicAuth !== initial.anthropicAuth
    || draft.defaultModel !== initial.defaultModel || draft.smallModel !== initial.smallModel || draft.headers !== initial.headers || draft.smallJobs !== initial.smallJobs

  // Picking a preset starts its form over; the key typed so far stays.
  const pick = (next: Choice) => {
    invalidateListing()
    setDraft((current) => ({ ...draftOfChoice(next), apiKey: current.apiKey }))
  }
  const setRows = (update: (rows: readonly ModelRow[]) => readonly ModelRow[]) => {
    const rows = update(rowsRef.current)
    rowsRef.current = rows
    setDraft((current) => withRows(current, rows))
    // The listing stays open while the table is edited: its checks move with the table so taking
    // it neither drops a row just added nor restores one just removed.
    setListing((current) => (current && current !== 'running' ? reconcileListing(current, current.result.models.map((model) => model.id), rows) : current))
  }
  const setCell = (key: string, patch: Partial<ModelRow>) => setRows((rows) => rows.map((row) => (row.key === key ? { ...row, ...patch } : row)))
  const addRow = () => { const row = blankRow(); setFocusKey(row.key); setRows((rows) => [...rows, row]) }
  // Focus a control that replaces the one just removed. The browser may reset focus to the body
  // only after the click finishes, so retry once after the next frame as well.
  const refocusIfLost = (getTarget: () => HTMLElement | null | undefined) => {
    const run = () => {
      if (window.document.activeElement !== window.document.body) return
      getTarget()?.focus({ preventScroll: true })
    }
    requestAnimationFrame(() => requestAnimationFrame(run))
    window.setTimeout(run, 140)
  }
  // Removing the row whose remove button had focus unmounts that button; land on 「添加模型」.
  const removeRow = (key: string) => {
    setRows((rows) => rows.filter((row) => row.key !== key))
    refocusIfLost(() => form.current?.querySelector<HTMLElement>('.provider-model-actions .button'))
  }
  // Closing the paste box removes its textarea/buttons; return focus to the link that opened it.
  const closePasting = () => {
    setPasting(null)
    refocusIfLost(() => pasteButton.current)
  }
  // The preset's models whole, their contexts and efforts too.
  const restorePreset = (entry: NonNullable<typeof preset>) => setRows(() => entry.models.map(rowOf))
  const fetchModels = async () => {
    const run = ++listingRun.current
    setListing('running')
    const result = await perform((rpc) => rpc.call('modelProviders.fetchModels', { id: draft.id, preset: draft.preset, ...endpoints, apiKey: draft.apiKey.trim() || null, ...(canExtras ? { headers: typedHeaders } : {}) }))
    if (run !== listingRun.current) return
    setListing(result ? { ...listingSelection(result.models.map((model) => model.id), rowsRef.current), result, filter: '' } : null)
  }
  const takeListed = (taken: Listing) => {
    setDraft((current) => {
      // What the endpoint tells fills a cell left empty, never one typed.
      const ticks = reconcileListing(taken, taken.result.models.map((model) => model.id), current.rows)
      return withRows(current, withListedRows(current.rows, taken.result.models, ticks.picked))
    })
    setListing(null)
    refocusIfLost(() => fetchButton.current)
  }
  const closeListing = () => {
    setListing(null)
    refocusIfLost(() => fetchButton.current)
  }
  const leave = async () => {
    if (saving) return
    if (JSON.stringify(draft) !== JSON.stringify(initial) && !await askConfirm({ message: t('ProfileEditor.discardQuestion'), confirm: t('ProfileEditor.discard') })) return
    onDone(null)
  }
  const save = async (event?: FormEvent) => {
    event?.preventDefault()
    if (!ready || saving) return
    setSaving(true)
    const saved = await perform((rpc) => rpc.call('modelProviders.save', inputOf(draft, canExtras, canImages)))
    setSaving(false)
    if (saved) onDone(saved, saveNeedsTest)
  }

  return (
    <form ref={form} className="chat-command-form provider-settings-form" onSubmit={(event) => void save(event)}>
      <div className="settings-section-toolbar provider-form-heading">
        <div><button type="button" className="link-button" disabled={saving} onClick={() => void leave()}><ArrowLeftIcon />{t('SettingsPage.backToProviders')}</button><h3>{t(draft.id ? 'ModelProviderSettings.edit' : 'ModelProviderSettings.add')}</h3></div>
      </div>
      {!connected && <SettingsEmptyState icon={<CloudIcon />} title={t('SettingsPage.providersDisconnected')}>{t('Common.connectToCoreToView')}</SettingsEmptyState>}
      {draft.id === null && <SettingsRow label={t('ModelProviderSettings.plan')} description={presetId ? t(MODEL_PROVIDER_PRESETS[presetId].verified ? 'ModelProviderSettings.verifiedPresetHint' : 'ModelProviderSettings.unverifiedHint') : undefined} control={() =>
        <PresetPicker value={draft.template ?? draft.preset} onPick={pick} />} />}
      <section className="provider-form-section">
        <label className="chat-command-field">
          <span>{t('Common.name')}</span>
          <input ref={nameInput} className="input" value={draft.name} onChange={(event) => set({ name: event.target.value })} maxLength={60} autoFocus={draft.id !== null} />
        </label>
        <label className="chat-command-field">
          <span>API Key</span>
          <input className="input mono" aria-label="API Key" aria-describedby={keyHintId} type="password" autoComplete="new-password" value={draft.apiKey} onChange={(event) => set({ apiKey: event.target.value })}
            placeholder={draft.hasKey && !moved ? t('Common.alreadySetLeaveEmptyToKeep') : ''} />
          <span id={keyHintId} className="chat-command-hint">
            {draft.hasKey && moved && !draft.apiKey.trim() && <span className="warning">{t('ModelProviderSettings.keyAgain')} </span>}
            {t('ModelProviderSettings.keyHint')}
            {preset && <> <a className="provider-link" href={preset.keyUrl} target="_blank" rel="noreferrer">{t('ModelProviderSettings.getKey')}</a></>}
          </span>
        </label>
        {presetId && presetNotes(presetId)[0] && <p className="settings-note">{presetNotes(presetId)[0]}</p>}
        {draft.template === 'cliproxyapi' && <p className="settings-note">{t('ModelProviderSettings.cliProxyNote')}</p>}
      </section>
      <section className="provider-form-section">
        <h3 className="settings-subsection-title">{t('ModelProviderSettings.addresses')}</h3>
        {preset ? (
          <div className="chat-command-field">
            <ul className="provider-endpoints mono">
              {preset.anthropic && <li>{preset.anthropic.baseUrl}<span className="muted"> · Anthropic</span></li>}
              {preset.openai?.responsesUrl && <li>{preset.openai.responsesUrl}<span className="muted"> · Responses</span></li>}
              {preset.openai?.chatUrl && <li>{preset.openai.chatUrl}<span className="muted"> · Chat Completions</span></li>}
            </ul>
            {presetId && presetNotes(presetId).slice(1).map((note) => <span key={note} className="chat-command-hint">{note}</span>)}
          </div>
        ) : (
          <>
            <label className="chat-command-field">
              <span>{t('ModelProviderSettings.anthropicUrl')}</span>
              <input className="input mono" value={draft.anthropicUrl} aria-invalid={badUrls.anthropicUrl ? true : undefined} onChange={(event) => set({ anthropicUrl: event.target.value })} placeholder="https://api.example.com/anthropic" spellCheck={false} />
              <span className="chat-command-hint">{badUrls.anthropicUrl ? <span className="warning">{t('ModelProviderSettings.badUrl')}</span> : t('ModelProviderSettings.anthropicUrlHint')}</span>
            </label>
            {draft.anthropicUrl.trim() && (
              <div className="chat-command-field">
                <span id={authId}>{t('ModelProviderSettings.keyHeader')}</span>
                <Segmented labelId={authId} value={draft.anthropicAuth} options={[{ value: 'auth_token', label: 'Authorization: Bearer' }, { value: 'api_key', label: 'x-api-key' }]} onChange={(anthropicAuth) => set({ anthropicAuth })} />
              </div>
            )}
            <label className="chat-command-field">
              <span>{t('ModelProviderSettings.responsesUrl')}</span>
              <input className="input mono" value={draft.responsesUrl} aria-invalid={badUrls.responsesUrl ? true : undefined} onChange={(event) => set({ responsesUrl: event.target.value })} placeholder="https://api.example.com/v1" spellCheck={false} />
              <span className="chat-command-hint">{badUrls.responsesUrl ? <span className="warning">{t('ModelProviderSettings.badUrl')}</span> : t('ModelProviderSettings.responsesUrlHint')}</span>
            </label>
            <label className="chat-command-field">
              <span>{t('ModelProviderSettings.chatUrl')}</span>
              <input className="input mono" value={draft.chatUrl} aria-invalid={badUrls.chatUrl ? true : undefined} onChange={(event) => set({ chatUrl: event.target.value })} placeholder="https://api.example.com/v1" spellCheck={false} />
              <span className="chat-command-hint">{badUrls.chatUrl ? <span className="warning">{t('ModelProviderSettings.badUrl')}</span> : t('ModelProviderSettings.openaiUrlHint')}</span>
            </label>
          </>
        )}
      </section>
      <section className="provider-form-section">
        <div className="chat-command-field">
          <div className="provider-models-head">
            <span id={modelsId}>{t('ModelProviderSettings.models')}</span>
            {canList && <button type="button" ref={fetchButton} className="link-button" disabled={!canFetch} onClick={() => void fetchModels()}>{listing === 'running' ? t('ModelProviderSettings.fetchingModels') : t('ModelProviderSettings.fetchModels')}</button>}
          </div>
          {canList && connected && !canFetch && listing !== 'running' && badUrlCount === 0 && <span className="chat-command-hint">{t('ModelProviderSettings.fetchModelsNeeds')}</span>}
          {listing && listing !== 'running' && <ModelListing listing={listing} current={ids} onChange={(next) => (next === null ? closeListing() : setListing(next))} onTake={takeListed} />}
          <div className="provider-model-table" role="table" aria-labelledby={modelsId} data-images={canImages}>
            <div className="provider-model-row provider-model-row-head" role="row">
              {[t('ModelProviderSettings.modelId'), t('ModelProviderSettings.modelLabel'), t('ModelProviderSettings.limitContext'), t('ModelProviderSettings.limitOutput'), t('ModelProviderSettings.efforts'), ...(canImages ? [t('ModelProviderSettings.images')] : [])].map((title) => <span key={title} role="columnheader">{title}</span>)}
              <span role="columnheader" aria-label={t('ModelProviderSettings.removeModel')} />
            </div>
            {draft.rows.map((row) => <ModelRowCells key={row.key} row={row} problems={problems.get(row.key) ?? []} locked={locked} images={canImages} focus={row.key === focusKey}
              onChange={(patch) => setCell(row.key, patch)} onRemove={() => removeRow(row.key)} />)}
          </div>
          <div className="provider-model-actions">
            {!locked && <>
              <button type="button" className="button" onClick={addRow}><PlusIcon />{t('ModelProviderSettings.addModel')}</button>
              <button type="button" ref={pasteButton} className="link-button" onClick={() => setPasting(pasting === null ? '' : null)}>{t('ModelProviderSettings.pasteModels')}</button>
            </>}
            {preset && (followsPreset
              ? <span className="chat-command-hint">{t('ModelProviderSettings.modelsFollowPreset')}</span>
              : <button type="button" className="link-button" onClick={() => restorePreset(preset)}>{t('ModelProviderSettings.restorePresetModels')}</button>)}
          </div>
          {!locked && pasting !== null && (
            <div className="provider-model-paste">
              <textarea className="input mono mcp-args" rows={4} value={pasting} onChange={(event) => setPasting(event.target.value)} placeholder={t('ModelProviderSettings.pasteHint')} aria-label={t('ModelProviderSettings.pasteModels')} spellCheck={false} autoFocus />
              <div className="plugin-actions">
                <button type="button" className="button ghost" onClick={closePasting}>{t('Common.cancel')}</button>
                <button type="button" className="button" disabled={!pasting.trim()} onClick={() => { const text = pasting; setRows((rows) => withPastedRows(rows, text)); closePasting() }}>{t('ModelProviderSettings.pasteAdd')}</button>
              </div>
            </div>
          )}
          <span className="chat-command-hint">
            {problems.size > 0 ? <span className="warning">{t('ModelProviderSettings.rowsInvalid')}</span> : t('ModelProviderSettings.modelsHint')}
            {ids.length > MODEL_LIMIT && <span className="warning"> {t('ModelProviderSettings.tooManyModels', { value1: MODEL_LIMIT })}</span>}
          </span>
        </div>
        {ids.length > 0 && <SettingsRow label={t('ModelProviderSettings.defaultModel')} control={() =>
          ids.length === 1 ? <span className="provider-fixed-model">{ids[0]}</span> :
            <ChatPicker hideHeading label={t('ModelProviderSettings.defaultModel')} value={draft.defaultModel} placeholder="" size="field" placement="below"
              options={ids.map((id) => ({ value: id, label: id }))} onChange={(defaultModel) => set({ defaultModel })} />
        } />}
        {!canExtras && ids.length > 0 && <SettingsRow label={t('ModelProviderSettings.smallModel')} description={t('ModelProviderSettings.smallModelHint')} control={() =>
          ids.length === 1 ? <span className="provider-fixed-model">{ids[0]}</span> :
            <ChatPicker hideHeading label={t('ModelProviderSettings.smallModel')} value={draft.smallModel} placeholder="" size="field" placement="below"
              options={ids.map((id) => ({ value: id, label: id }))} onChange={(smallModel) => set({ smallModel })} />
        } />}
        <div className="chat-command-field">
          <span>{t('ModelProviderSettings.agents')}</span>
          <span className="mcp-agents">
            {servable.map((agent) => (
              <label key={agent} className="mcp-agent">
                <input type="checkbox" checked={draft.agents.includes(agent)}
                  onChange={(event) => set({ agents: event.target.checked ? [...draft.agents, agent] : draft.agents.filter((each) => each !== agent) })} />
                {agentLabel(agent)}
              </label>
            ))}
          </span>
          {servable.length === 0 && <span className="chat-command-hint">{t('ModelProviderSettings.noCompatibleAgents')}</span>}
        </div>
      </section>
      {canExtras && (
        <section className="provider-form-section">
          <h3 className="settings-subsection-title">{t('SettingsPage.providerAdvanced')}</h3>
          <SettingsRow label={t('ModelProviderSettings.smallJobs')} description={t('ModelProviderSettings.smallJobsHint')} control={() =>
            <ChatPicker hideHeading label={t('ModelProviderSettings.smallJobs')} value={draft.smallJobs} placeholder="" size="field" placement="below"
              options={SMALL_JOBS.map((value) => ({ value, label: t(SMALL_JOB_LABELS[value]) }))}
              onChange={(value) => { const next = SMALL_JOBS.find((each) => each === value); if (next) set({ smallJobs: next }) }} />
          } />
          {usesSmallModel && ids.length > 0 && <SettingsRow label={t('ModelProviderSettings.smallModel')} control={() =>
            ids.length === 1 ? <span className="provider-fixed-model">{ids[0]}</span> : <ChatPicker hideHeading label={t('ModelProviderSettings.smallModel')} value={draft.smallModel} placeholder="" size="field" placement="below"
              options={ids.map((id) => ({ value: id, label: id }))} onChange={(smallModel) => set({ smallModel })} />
          } />}
          <label className="chat-command-field">
            <span>{t('ModelProviderSettings.headers')}</span>
            <textarea className="input mono mcp-args" rows={3} value={draft.headers} onChange={(event) => set({ headers: event.target.value })} spellCheck={false} placeholder="User-Agent: my-client/1.0" aria-invalid={badHeaders.length > 0} />
            <span className="chat-command-hint">{badHeaders.length
              ? <span className="warning">{t('ModelProviderSettings.headersInvalid', { value1: badHeaders.map((each) => each.line).join('、') })}</span>
              : t('ModelProviderSettings.headersHint')}</span>
          </label>
        </section>
      )}
      <div className="chat-command-actions provider-form-actions">
        <button type="button" className="button ghost" disabled={saving} onClick={() => void leave()}>{t('Common.cancel')}</button>
        <button type="submit" className="button primary" disabled={!ready || saving}>{saving ? t('Common.saving') : t(saveNeedsTest ? 'Common.saveAndTest' : 'FileEditor.save')}</button>
      </div>
    </form>
  )
}

const WIRE_LABELS: Record<ProviderWire, string> = { anthropic: 'Anthropic', 'openai-responses': 'Responses', 'openai-chat': 'Chat Completions' }

function ProbeResult({ probe }: { probe: ModelProviderProbe }) {
  return (
    <ul className="provider-checks" role="status">
      {probe.checks.map((check) => (
        <li key={`${check.wire}/${check.model}`} className="provider-check" data-ok={check.ok}>
          <span>{check.ok ? '✓' : '✗'} {WIRE_LABELS[check.wire]} · <span className="mono">{check.model}</span></span>
          <span className="muted">
            {check.ok ? ` · ${check.latencyMs ?? 0} ms` : ` · ${check.status ?? t('ModelProviderSettings.noResponse')}${check.message ? ` · ${check.message}` : ''}`}
          </span>
        </li>
      ))}
      {!probe.ok && <li className="settings-note">{t('ModelProviderSettings.probeFailedHint')}<SupportActions error={probe.checks.filter((check) => !check.ok).map((check) => `${check.wire} · ${check.model}: ${check.status ?? ''} ${check.message ?? ''}`).join('\n')} /></li>}
    </ul>
  )
}

function ProviderRow({ provider, probe, onProbe, onEdit }: { provider: ModelProvider; probe: ModelProviderProbe | 'running' | undefined; onProbe: () => void; onEdit: () => void }) {
  const [busy, setBusy] = useState(false)
  const preset = provider.preset === 'custom' ? null : provider.preset
  const remove = async () => {
    if (!await askConfirm({ message: t('ModelProviderSettings.removeWarning'), confirm: t('Common.confirmDeletion'), danger: true })) return
    setBusy(true)
    try { await perform((rpc) => rpc.call('modelProviders.remove', { id: provider.id })) } finally { setBusy(false) }
  }
  return (
    <article className="provider-entry">
      <div className="settings-row">
        <div className="settings-row-text">
          <div className="agent-row-head"><span className="provider-mark" data-vendor={preset ? PRESET_VENDOR[preset].vendor : 'custom'} aria-hidden="true">{preset ? PRESET_VENDOR[preset].mark : '+'}</span><span className="settings-row-label">{provider.name}</span><span className="settings-state-pill" role="status" data-state={!provider.hasKey ? 'warning' : probe === 'running' ? 'pending' : probe ? (probe.ok ? 'ok' : 'error') : 'pending'}>{!provider.hasKey ? t('ModelProviderSettings.noKey') : probe === 'running' ? t('ModelProviderSettings.testing') : probe ? (probe.ok ? t('SettingsPage.providerTested') : t('SettingsPage.providerTestFailed')) : t('SettingsPage.providerUntested')}</span></div>
          <p className="settings-row-description">
            {t('ModelProviderSettings.summary', { value1: provider.agents.map(agentLabel).join('、'), value2: provider.defaultModel })}
          </p>
          {preset && (
            <p className="settings-row-description">
              <a className="provider-link" href={MODEL_PROVIDER_PRESETS[preset].consoleUrl} target="_blank" rel="noreferrer">{t('ModelProviderSettings.console')}</a>
            </p>
          )}
        </div>
      </div>
      {probe && probe !== 'running' && <ProbeResult probe={probe} />}
      <div className="plugin-actions">
        {provider.hasKey && <button type="button" className="button" disabled={busy || probe === 'running'} onClick={onProbe}>{t('Common.testConnection')}</button>}
        <button type="button" className="button" data-provider-edit={provider.id} disabled={busy} onClick={onEdit}>{t('chatTools.edit')}</button>
        <button type="button" className="button ghost" disabled={busy} onClick={() => void remove()}>{t('Common.delete')}</button>
      </div>
    </article>
  )
}

// Third-party coding plans an agent can be started on in place of its own account. Nothing goes into
// the agents' own configuration; the key stays in Curia's credentials.
export function ModelProviderSettings() {
  const connected = useCore((s) => s.connection === 'connected')
  const providers = useCore((s) => s.modelProviders)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [importing, setImporting] = useState(false)
  const canImport = useCore((s) => s.rpc?.features.includes('cc-switch-import') ?? false)
  const probes = useProviderProbes((state) => state.probes)
  // Returning from add/edit/import unmounts the whole subpage; put focus back on the button that
  // opened it (the edited provider's 编辑, or 添加服务商), since the trigger itself was removed.
  const finishSubpage = (selector: string) => {
    const focusTarget = () => {
      if (window.document.activeElement !== window.document.body) return
      const target = window.document.querySelector<HTMLElement>(selector)
        ?? window.document.querySelector<HTMLElement>('[data-provider-add]')
      target?.focus({ preventScroll: true })
    }
    requestAnimationFrame(() => requestAnimationFrame(focusTarget))
    window.setTimeout(focusTarget, 140)
  }
  if (importing) return <CcSwitchImportSettings onDone={() => { setImporting(false); finishSubpage('[data-cc-switch-import]') }} />
  if (draft) {
    const id = draft.id
    return <ProviderForm key={id ?? 'new'} initial={draft} onDone={(saved, retest) => {
      setDraft(null)
      finishSubpage(id ? `[data-provider-edit="${CSS.escape(id)}"]` : '[data-provider-add]')
      if (saved && retest) void probeProvider(saved.id)
      else if (saved) keepProbe(saved.id, saved.revision - 1, saved.revision)
    }} />
  }
  if (!connected) return <SettingsEmptyState icon={<CloudIcon />} title={t('SettingsPage.providersDisconnected')}>{t('Common.connectToCoreToView')}</SettingsEmptyState>
  return (
    <div className="provider-settings">
      <div className="settings-section-toolbar">
        <button type="button" data-provider-add="" className="button primary" onClick={() => setDraft(draftOfPreset('custom'))}><PlusIcon />{t('ModelProviderSettings.add')}</button>
        {canImport && <button type="button" data-cc-switch-import="" className="button" onClick={() => setImporting(true)}>{t('CcSwitchImport.title')}</button>}
      </div>
      {providers.length === 0 && <SettingsEmptyState icon={<CloudIcon />} title={t('SettingsPage.providerGetStarted')}>{t('SettingsPage.providerEmptyHint')}</SettingsEmptyState>}
      {providers.map((provider) => <ProviderRow key={provider.id} provider={provider} probe={probes[provider.id]?.revision === provider.revision ? probes[provider.id]?.result : undefined} onProbe={() => void probeProvider(provider.id)} onEdit={() => setDraft(draftOf(provider))} />)}
    </div>
  )
}
