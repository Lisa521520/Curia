// Modified for Curia; see MODIFICATIONS.md.
import { localized, t, tr } from '../i18n'
import { useEffect, useRef, useState } from 'react'
import { tidyProjectConfig, type ProjectConfig } from '@antumi/protocol'
import { useOccludesBrowser } from '../browser-occlusion'
import { perform, useCore } from '../core-store'
import { CloseIcon, SparkIcon } from './icons'
import './project-config-dialog.css'
import './secondary-project-dialogs.css'

type Loaded =
  | { state: 'loading' }
  | { state: 'ready'; file: string | null; config: ProjectConfig }
  // The file is there but cannot be read; saving writes over it.
  | { state: 'broken'; message: string }

// The fields as the user edits them: the files to copy one a line.
export type Draft = { copy: string; setup: string; check: string }

const draftOf = (config: ProjectConfig): Draft => ({ copy: (config.copy ?? []).join('\n'), setup: config.setup ?? '', check: config.check ?? '' })

// What a config holds, in a few words, for the project's row.
export function projectConfigSummary(config: ProjectConfig): string | null {
  const parts = [config.copy?.length ? t('ProjectConfigDialog.copyFiles', { value1: config.copy.length }) : null, config.setup ? t('ProjectConfigDialog.setupName') : null, config.check ? t('ProjectConfigDialog.checkName') : null].filter(Boolean)
  return parts.length > 0 ? parts.join(' · ') : null
}

const FIELD_NAMES: Record<keyof Draft, string> = localized(() => ({ copy: t('ProjectConfigDialog.filesToCopy'), setup: t('ProjectConfigDialog.setupName'), check: t('ProjectConfigDialog.checkName') }))

// Fills the fields left empty from a suggestion, the user's own words kept; and says what it did.
export function fillFromSuggestion(draft: Draft, suggestion: { config: ProjectConfig; from: string[] }): { draft: Draft; note: string } {
  const suggested = draftOf(suggestion.config)
  const filled = (Object.keys(FIELD_NAMES) as (keyof Draft)[]).filter((name) => !draft[name].trim() && suggested[name])
  const next = { ...draft, ...Object.fromEntries(filled.map((name) => [name, suggested[name]])) }
  if (suggestion.from.length === 0 && filled.length === 0) return { draft, note: t('ProjectConfigDialog.projectTypeNotRecognizedUseTheExamplesIn') }
  if (filled.length === 0) return { draft, note: t('ProjectConfigDialog.allFieldsAlreadyHaveValuesNothingChangedClear') }
  const by = suggestion.from.length > 0 ? t('ProjectConfigDialog.basedOn', { value1: suggestion.from.join('、') }) : ''
  return { draft: next, note: t('ProjectConfigDialog.filledReviewTheCommandsBeforeSaving', { by: by, value2: filled.map((name) => FIELD_NAMES[name]).join('、') }) }
}

export function configOf(draft: Draft): ProjectConfig {
  return tidyProjectConfig({ copy: draft.copy.split('\n'), setup: draft.setup, check: draft.check })
}

// A reconnect gives the dialog a new connection object for the same project: only a project
// not loaded yet, or one whose load failed or was cut off, is fetched again.
export type ConfigLoadPlan = { action: 'wait'; resetDraft: boolean } | { action: 'keep' } | { action: 'load'; resetDraft: boolean }

export function planConfigLoad(input: { connected: boolean; projectPath: string; loadedPath: string | null; draftPath: string | null }): ConfigLoadPlan {
  if (input.loadedPath === input.projectPath) return { action: 'keep' }
  const resetDraft = input.draftPath !== input.projectPath
  return input.connected ? { action: 'load', resetDraft } : { action: 'wait', resetDraft }
}

// A late answer belongs to neither another request nor another project.
export function isCurrentConfigResponse(input: { currentPath: string; requestPath: string; requestId: number; latestRequestId: number }): boolean {
  return input.currentPath === input.requestPath && input.requestId === input.latestRequestId
}

// A retry after a failed read keeps what the user typed; the first successful read fills the form.
export function draftForLoadedConfig(edited: boolean, config: ProjectConfig | null | undefined): Draft | null {
  return edited ? null : draftOf(config ?? {})
}

// A project's .antumi/project.json as a form: what a new worktree copies from the project, the
// command that readies it, and the one a task's work must pass before review. Saving writes the
// file in the project, where it is meant to be committed.
export function ProjectConfigDialog({ projectPath, onClose, onSaved }: { projectPath: string; onClose: () => void; onSaved?: (config: ProjectConfig | null) => void }) {
  useOccludesBrowser()
  const dialog = useRef<HTMLDialogElement>(null)
  const rpc = useCore((s) => s.rpc)
  const loadedPath = useRef<string | null>(null)
  const draftPath = useRef<string | null>(null)
  const edited = useRef(false)
  const requestSeq = useRef(0)
  const pathRef = useRef(projectPath)
  pathRef.current = projectPath
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' })
  const [draft, setDraft] = useState<Draft>({ copy: '', setup: '', check: '' })
  const [saving, setSaving] = useState(false)
  const [suggesting, setSuggesting] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [suggestError, setSuggestError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)

  useEffect(() => {
    const element = dialog.current
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    element?.showModal()
    return () => {
      element?.close()
      // Unmounting a modal removes it before the native dialog can hand focus back; return it
      // to the row/button that was focused when it opened.
      if (opener?.isConnected) opener.focus({ preventScroll: true })
    }
  }, [])
  useEffect(() => {
    const plan = planConfigLoad({ connected: rpc !== null, projectPath, loadedPath: loadedPath.current, draftPath: draftPath.current })
    if (plan.action === 'keep') return
    if (plan.resetDraft) {
      // Another project's draft must not linger, even while disconnected; the load runs on reconnect.
      requestSeq.current++
      loadedPath.current = null
      draftPath.current = projectPath
      edited.current = false
      setDraft({ copy: '', setup: '', check: '' })
      setLoaded({ state: 'loading' })
      setNote(null)
      setSuggestError(null)
      setSaveError(null)
    }
    if (plan.action !== 'load' || !rpc) return
    const requestId = ++requestSeq.current
    // Until this request succeeds the project counts as unloaded, so a reconnect retries it.
    loadedPath.current = null
    setLoaded({ state: 'loading' })
    let current = true
    const accept = () => current && isCurrentConfigResponse({ currentPath: pathRef.current, requestPath: projectPath, requestId, latestRequestId: requestSeq.current })
    rpc.call('projects.config', { path: projectPath }).then(
      (info) => {
        if (!accept()) return
        loadedPath.current = projectPath
        setLoaded({ state: 'ready', file: info ? `${info.path}/.antumi/project.json` : null, config: info?.config ?? {} })
        const next = draftForLoadedConfig(edited.current, info?.config)
        if (next) setDraft(next)
      },
      (error: unknown) => {
        if (accept()) setLoaded({ state: 'broken', message: error instanceof Error ? error.message : String(error) })
      }
    )
    return () => { current = false }
  }, [rpc, projectPath])

  const save = async () => {
    if (saving || suggesting || loaded.state === 'loading') return
    setSaving(true)
    setSaveError(null)
    try {
      const config = configOf(draft)
      // The RPC also returns null when it successfully removes an empty config.
      const result = await perform(async (connection) => ({ saved: await connection.call('projects.writeConfig', { path: projectPath, config }) }))
      if (result !== null) {
        onSaved?.(result.saved?.config ?? null)
        onClose()
      } else {
        setSaveError(useCore.getState().error ?? t('ProjectConfigDialog.saveFailed'))
      }
    } finally {
      setSaving(false)
    }
  }
  const suggest = async () => {
    if (suggesting || saving || loaded.state === 'loading') return
    setSuggesting(true)
    setSuggestError(null)
    try {
      const suggestion = await perform((connection) => connection.call('projects.suggestConfig', { path: projectPath }))
      if (!suggestion) { setSuggestError(useCore.getState().error ?? t('ProjectConfigDialog.suggestFailed')); return }
      const result = fillFromSuggestion(draft, suggestion)
      edited.current = true
      setDraft(result.draft)
      setNote(result.note)
    } finally {
      setSuggesting(false)
    }
  }
  const busy = suggesting || saving || loaded.state === 'loading'
  const close = () => { if (!saving) onClose() }
  const field = (name: keyof Draft) => ({
    value: draft[name],
    onChange: (event: { target: { value: string } }) => {
      edited.current = true
      setDraft((current) => ({ ...current, [name]: event.target.value }))
    }
  })

  return <dialog ref={dialog} className="modal project-config-dialog" aria-labelledby="project-config-title" onCancel={(event) => { event.preventDefault(); close() }}>
    <form className="modal-body" onSubmit={(event) => { event.preventDefault(); void save() }}>
      <header className="modal-header"><h2 id="project-config-title">{t('ProjectConfigDialog.projectConfiguration')}</h2><button type="button" className="icon-button modal-close" aria-label={t('Common.close')} disabled={saving} onClick={close}><CloseIcon /></button></header>
      <div className="project-config-content">
        <div className="project-config-source">
          <p className="project-trust-path">{loaded.state === 'ready' && loaded.file ? loaded.file : `${projectPath}/.antumi/project.json`}</p>
          <button type="button" className="button" disabled={busy} onClick={() => void suggest()}>
            <SparkIcon />{suggesting ? t('ProjectConfigDialog.inspectingProject') : t('ProjectConfigDialog.suggestFromProject')}
          </button>
        </div>
        {note && <p className="project-config-note" role="status">{note}</p>}
        {suggestError && <p className="modal-error" role="alert">{suggestError}</p>}
        {loaded.state === 'broken' && <p className="modal-error">{tr('ProjectConfigDialog.cannotReadExistingFileSavingOverwritesItWith', { value1: loaded.message })}</p>}
        <label className="modal-field">
          <span className="modal-label">{tr('ProjectConfigDialog.filesToCopyIntoANewWorktree', { value1: <span className="modal-optional">{t('ProjectConfigDialog.onePerLineRelativeToProjectRootE')}</span> })}</span>
          <textarea className="input modal-textarea mono project-config-copy" rows={2} spellCheck={false} placeholder=".env" disabled={busy} {...field('copy')} />
        </label>
        <label className="modal-field">
          <span className="modal-label">{tr('ProjectConfigDialog.setupRunOnceAfterCreatingAWorktree', { value1: <span className="modal-optional">{t('ProjectConfigDialog.forExampleInstallDependencies')}</span> })}</span>
          <textarea className="input modal-textarea mono" rows={2} spellCheck={false} placeholder="pnpm install、go mod download、uv sync…" disabled={busy} {...field('setup')} />
        </label>
        <label className="modal-field">
          <span className="modal-label">{tr('ProjectConfigDialog.checkRunBeforeSubmittingATaskForReview', { value1: <span className="modal-optional">{t('ProjectConfigDialog.onFailureKeepRunningAndSendOutputTo')}</span> })}</span>
          <textarea className="input modal-textarea mono" rows={2} spellCheck={false} placeholder="pnpm test、go test ./...、mvn -q test…" disabled={busy} {...field('check')} />
        </label>
        <p className="project-trust-note">{t('ProjectConfigDialog.commandsRunInYourLoginShellAtThe')}</p>
      </div>
      {saveError && <p className="modal-error" role="alert">{saveError}</p>}
      <footer className="modal-footer"><button type="button" className="button ghost" disabled={saving} onClick={close}>{t('Common.cancel')}</button><button type="submit" className="button primary" disabled={busy}>{saving ? t('Common.saving') : t('FileEditor.save')}</button></footer>
    </form>
  </dialog>
}
