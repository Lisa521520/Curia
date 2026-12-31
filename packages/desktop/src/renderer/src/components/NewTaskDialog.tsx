// Modified for Curia; see MODIFICATIONS.md.
import { useLayoutSizeMotion } from './LayoutReveal'
import { SupportActions } from './ContactAuthor'
import { ProviderPicker } from './ProviderPicker'
import { usePreferences } from '../preferences'
import { t, tr } from '../i18n'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { agentDescriptor, AgentKind, checkStart, IMAGE_MIME_TYPES, MAX_TASK_IMAGES, type RpcParams, type TaskImage } from '@antumi/protocol'
import { dismissError, perform, refreshEnvironment, selectTask, setNewTaskOpen, useCore } from '../core-store'
import { defaultAgent } from '../default-agent'
import { useAgentChoices } from '../installed-agents'
import { isShortcut, useShortcutLabel } from '../keyboard-shortcuts'
import { AgentQuotaHint, useRecommendation } from './AgentQuota'
import { DependencyPicker } from './DependencyPicker'
import { ProjectPicker } from './ProjectPicker'
import { ImageStrip } from './ImageStrip'
import { ImageViewer } from './ImageViewer'
import { imageFilesOf, uploadImageFiles } from '../attachment-images'
import { CloseIcon, MaximizeIcon, RestoreIcon } from './icons'
import { ChatPicker } from './ChatPicker'
import { executorOptions } from './TaskExecutorPicker'
import { MarkdownEditor } from './MarkdownEditor'
import { SourceLink } from './SourceLink'
import { useOccludesBrowser } from '../browser-occlusion'
import { servingProviders } from '../model-provider-choice'
import './task-setup.css'

function PaperclipIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m7.3 11.9 5.2-5.2a2.3 2.3 0 0 1 3.3 3.3l-6.6 6.6a4 4 0 0 1-5.7-5.7l6.7-6.7a1.7 1.7 0 0 1 2.4 2.4l-6.6 6.6" />
    </svg>
  )
}

export type CreationAttempt = { key: string; id: string }
// A form submission keeps its creation id until it succeeds: core then hands back the task a lost
// answer already made, while a changed form or the next task gets a new id.
export function creationAttempt(previous: CreationAttempt | null, key: string, newId: string): CreationAttempt {
  return previous && previous.key === key ? previous : { key, id: newId }
}

export function NewTaskDialog() {
  const submitKey = useShortcutLabel('submit-form')
  useOccludesBrowser()
  const tasks = useCore((s) => s.tasks)
  const connected = useCore((s) => s.connection === 'connected')
  const error = useCore((s) => s.error)
  const dialog = useRef<HTMLDialogElement>(null)
  const titleInput = useRef<HTMLInputElement>(null)
  const imageInput = useRef<HTMLInputElement>(null)
  const ids = useId()
  // Source proposals can prefill the same form.
  const [draft] = useState(() => useCore.getState().newTaskDraft)
  const sourceDraft = draft?.sourceDraft
  const proposal = sourceDraft?.draft.task
  const [title, setTitle] = useState(draft?.title ?? '')
  const [repos, setRepos] = useState<string[]>(() => [...(draft?.repos ?? [])])
  const [agent, setAgent] = useState<AgentKind | null>(() => (draft ? draft.agent : defaultAgent(tasks, useCore.getState().conversations)))
  const { agents: installed, scanning, failed, scansAgents } = useAgentChoices()
  // A picked agent is usable only once the scan confirms it; a core that cannot scan confirms all.
  const agentAvailable = !scansAgents || (agent !== null && installed.includes(agent))
  const selectedAgent = agentAvailable ? agent : null
  const providersSupported = useCore((state) => state.rpc?.features.includes('provider-selection-v2') ?? false)
  const providers = useCore((state) => state.modelProviders)
  const defaults = usePreferences((state) => state.defaultProviders)
  const [providerOverrides, setProviderOverrides] = useState<Partial<Record<AgentKind, string | null>>>({})
  const defaultProvider = selectedAgent ? defaults[selectedAgent] ?? null : null
  const draftProvider = proposal && selectedAgent === proposal.agent ? proposal.modelProvider ?? null : defaultProvider
  const providerOverride = selectedAgent ? providerOverrides[selectedAgent] : undefined
  // DSH runs on its own configuration: an old default provider / proposal for it is ignored.
  const providerId = selectedAgent === 'dsh' ? null : providerOverride === undefined ? draftProvider : providerOverride
  const recommended = useRecommendation(installed)?.agent ?? null
  const squads = useCore((state) => state.squads)
  const [squadId, setSquadId] = useState<string | null>(draft?.squadId ?? null)
  const [dependsOn, setDependsOn] = useState<string[]>(() => proposal?.dependsOn?.filter((id) => tasks[id]) ?? [])
  const [details, setDetails] = useState(proposal?.details ?? draft?.details ?? '')
  // The details editor holds its own text; a new key starts it empty for the next task.
  const [detailsKey, setDetailsKey] = useState(0)
  const [images, setImages] = useState<TaskImage[]>([])
  const [uploading, setUploading] = useState(0)
  const pendingImages = useRef(0)
  const [viewing, setViewing] = useState<number | null>(null)
  const [expanded, setExpanded] = useState(false)
  const { sizing, begin: beginSizeMotion } = useLayoutSizeMotion()
  const [createMore, setCreateMore] = useState(false)
  const [lastCreated, setLastCreated] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // State lags a render behind; the ref stops a double press from creating twice.
  const submitting = useRef(false)
  const creation = useRef<CreationAttempt | null>(null)
  const canSubmit = title.trim() !== '' && connected && !busy && uploading === 0 && images.length <= MAX_TASK_IMAGES

  const canLaunch = canSubmit && !createMore && repos.length > 0 && Boolean(selectedAgent || squadId)
    && (!squadId || dependsOn.every((id) => tasks[id]?.status === 'done'))

  // Images go up as soon as they are added; the task only names them on creation.
  const addImages = async (files: File[]) => {
    if (submitting.current) return
    // Reserve the batch before the first await, including drops and pastes in the same render.
    const available = Math.max(0, MAX_TASK_IMAGES - images.length - pendingImages.current)
    if (files.length > available) useCore.setState({ error: t('labels.upTo20ImagesPerTask') })
    const accepted = files.slice(0, available)
    if (!accepted.length) return
    pendingImages.current += accepted.length
    setUploading(pendingImages.current)
    try {
      const added = await uploadImageFiles(accepted)
      setImages((current) => {
        const next = new Map(current.map((image) => [image.id, image]))
        for (const image of added) if (!next.has(image.id) && next.size < MAX_TASK_IMAGES) next.set(image.id, image)
        return [...next.values()]
      })
    } finally {
      pendingImages.current -= accepted.length
      setUploading(pendingImages.current)
    }
  }

  useEffect(() => {
    const element = dialog.current
    if (element && !element.open) {
      element.showModal()
    }
    // showModal focuses the first focusable element (the close button); React's
    // autoFocus never sets the attribute it would honor instead.
    titleInput.current?.focus()
    dismissError()
    return () => element?.close()
  }, [])

  useEffect(() => {
    if (detailsKey > 0) titleInput.current?.focus()
  }, [detailsKey])

  // Once the scan has answered, a default or carried agent it did not confirm gives way to one the
  // scan did, as the default would have been picked after the scan.
  useEffect(() => {
    if (scanning || failed || !scansAgents || agent === null || installed.includes(agent)) return
    const preferred = defaultAgent(tasks, useCore.getState().conversations)
    const fallback = preferred && installed.includes(preferred) ? preferred : installed.length === 1 ? installed[0]! : null
    setAgent(fallback)
  }, [scanning, failed, scansAgents, agent, installed, tasks])

  // While the create request is in flight the dialog stays put: dismissing it would let the
  // finished request navigate away or open the launch dialog after the user thought they cancelled.
  const close = () => {
    if (!busy) setNewTaskOpen(false)
  }

  async function submit(launch = false) {
    if (!canSubmit || (launch && !canLaunch) || submitting.current || pendingImages.current) {
      return
    }
    submitting.current = true
    setBusy(true)
    dismissError()
    const proposedModel = proposal && proposal.agent === selectedAgent && (proposal.modelProvider ?? null) === providerId
      ? { model: proposal.model, effort: proposal.effort }
      : {}
    const fields: RpcParams<'tasks.create'> = {
      title: title.trim(),
      details: details.trim() ? details : undefined,
      repos,
      dependsOn,
      agent: selectedAgent,
      ...(squadId ? { squadId } : providersSupported ? { launch: { ...proposedModel, ...(selectedAgent === 'dsh' ? {} : { modelProvider: providerId }) } } : {}),
      images: images.map(({ id, name }) => ({ id, name }))
    }
    // A retry of this form keeps its id, so a create whose answer was lost returns the task core
    // already made. Source drafts are claimed through their own draft instead.
    const creationId = sourceDraft ? null : (creation.current = creationAttempt(creation.current, JSON.stringify(fields), crypto.randomUUID())).id
    const task = await perform((rpc) => sourceDraft
      ? rpc.call('sources.createTaskFromDraft', { id: sourceDraft.conversationId, draftId: sourceDraft.draft.id, task: fields })
      : rpc.call('tasks.create', { ...fields, ...(creationId ? { creationId } : {}) })
    )
    submitting.current = false
    setBusy(false)
    if (!task) {
      return
    }
    // The form succeeds here; a later submit is another task and gets a new id.
    creation.current = null
    if (createMore) {
      // Keep repos and agent: a batch of tasks usually shares them.
      setTitle('')
      setDetails('')
      setDetailsKey((key) => key + 1)
      setDependsOn([])
      setImages([])
      setLastCreated(task.title)
    } else {
      // The RPC response can arrive before its task event. Make the new task available to
      // the launch dialog without replacing a later event that has already reached the store.
      useCore.setState((state) => state.tasks[task.id] ? {} : { tasks: { ...state.tasks, [task.id]: task } })
      if (launch && checkStart(task, task.dependsOn.flatMap((id) => tasks[id] ? [tasks[id]] : [])) === null) {
        close()
        useCore.setState({ taskLaunchId: task.id, taskLaunchDirect: false, squadLaunch: false, squadPlan: null })
      } else {
        selectTask(task.id)
        close()
      }
    }
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (!event.repeat && isShortcut('submit-form', event.nativeEvent)) {
      event.preventDefault()
      void submit()
    }
  }

  // The dialog element itself is only hit on the backdrop; its content fills it.
  const onBackdrop = (event: MouseEvent) => {
    if (event.target === dialog.current) {
      close()
    }
  }

  return (
    <dialog
      ref={dialog}
      className="modal new-task-dialog"
      data-expanded={expanded || undefined}
      data-layout-sizing={sizing || undefined}
      aria-labelledby={`${ids}-heading`}
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
      onKeyDown={onKeyDown}
      onClick={onBackdrop}
      onPaste={(event) => {
        const files = imageFilesOf(event.clipboardData)
        if (files.length > 0) {
          event.preventDefault()
          void addImages(files)
        }
      }}
      onDragOver={(event) => event.dataTransfer.types.includes('Files') && event.preventDefault()}
      onDrop={(event) => {
        const files = imageFilesOf(event.dataTransfer)
        if (files.length > 0) {
          event.preventDefault()
          void addImages(files)
        }
      }}
    >
      <div className="modal-body new-task-body">
        <header className="new-task-header">
          <div className="new-task-breadcrumb">
            <h2 id={`${ids}-heading`}>{t('NewTaskDialog.createdManually')}</h2>
            {sourceDraft && <SourceLink source={sourceDraft.source} />}
          </div>
          <div className="new-task-window-actions">
            <button type="button" className="icon-button" aria-label={expanded ? t('NewTaskDialog.restoreWindow') : t('NewTaskDialog.expandWindow')} onClick={() => { beginSizeMotion(); setExpanded((value) => !value) }}>
              {expanded ? <RestoreIcon /> : <MaximizeIcon />}
            </button>
            <button type="button" className="icon-button" aria-label={t('Common.close')} onClick={close}>
              <CloseIcon />
            </button>
          </div>
        </header>

        <div className="new-task-content" inert={busy}>
          <div className="new-task-editor">
            <label className="task-field-heading" htmlFor={`${ids}-title`}>{t('NewTaskDialog.taskTitle')}</label>
            <input
              id={`${ids}-title`}
              ref={titleInput}
              className="new-task-title"
              disabled={busy}
              aria-label={t('NewTaskDialog.taskTitle')}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => {
                // ⌘↵ is handled by the dialog; composing Enter only commits the IME input.
                if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.nativeEvent.isComposing && !e.repeat) {
                  e.preventDefault()
                  void submit()
                }
              }}
              maxLength={200}
            />
            <div className="task-field-heading">{t('NewTaskDialog.taskDetails')}</div>
            <MarkdownEditor
              key={detailsKey}
              className="new-task-details"
              value={details}
              onChange={setDetails}
              onSubmit={() => void submit()}
              label={t('NewTaskDialog.taskDetails')}
              hint=""
            />
          </div>

          {(images.length > 0 || uploading > 0) && (
            <div className="new-task-images">
              <ImageStrip
                images={images}
                uploading={uploading}
                onOpen={setViewing}
                onRemove={(id) => setImages((current) => current.filter((image) => image.id !== id))}
              />
            </div>
          )}

          <section className="new-task-properties" aria-label={t('TaskDetail.taskProperties')}>
            <h3 className="task-form-section-title">{t('TaskDetail.taskProperties')}</h3>
            <div className="task-form-row">
              <span className="task-form-label">{t('ChatMentionMenu.project')}</span>
              <div className="task-form-control">
                <ProjectPicker
                  projects={repos.map((repoPath) => ({ path: repoPath, worktreePath: null }))}
                  onChange={setRepos}
                  summary
                />
              </div>
            </div>
            <div className="task-form-row">
              <span className="task-form-label">{t('NewTaskDialog.assignee')}</span>
              <div className="task-form-control">
                {scanning && <p className="muted" role="status">{t('ConversationDraft.scanningAgents')}</p>}
                {failed && <p className="muted" role="alert">{t('ConversationDraft.agentsScanFailed')}<button type="button" className="link-button" onClick={() => void refreshEnvironment()}>{t('Common.retry')}</button></p>}
                {!scanning && !failed && scansAgents && installed.length === 0 && <p className="muted" role="status">{t('ConversationDraft.noAgentsFound')}</p>}
                <ChatPicker
                  label={t('NewTaskDialog.assignee')}
                  value={squadId ? `squad:${squadId}` : selectedAgent ?? ''}
                  placeholder={squadId ? t('NewTaskDialog.developmentSquad') : t('AgentPicker.chooseAgent')}
                  options={executorOptions(installed, squads, squadId, recommended)}
                  size="field"
                  placement="below"
                  onChange={(value) => {
                    if (value.startsWith('squad:')) { setSquadId(value.slice(6)); return }
                    setSquadId(null)
                    const parsed = AgentKind.safeParse(value)
                    setAgent(parsed.success ? parsed.data : null)
                  }}
                />
              </div>
            </div>
            {providersSupported && selectedAgent !== 'dsh' && selectedAgent && !squadId && agentDescriptor(selectedAgent).capabilities.modelProviders.length > 0 && (providerId !== null || servingProviders(providers, selectedAgent).length > 0) && (
              <div className="task-form-row">
                <span className="task-form-label">{t('ProviderPicker.provider')}</span>
                <div className="task-form-control">
                  <ProviderPicker agent={selectedAgent} value={providerId} remember={!sourceDraft} hideWhenLocalOnly onChange={(provider) => {
                    if (sourceDraft) setProviderOverrides((known) => ({ ...known, [selectedAgent]: provider }))
                  }} onManage={() => setNewTaskOpen(false)} size="field" placement="below" />
                </div>
              </div>
            )}
            <div className="task-form-row">
              <span className="task-form-label">{t('NewTaskDialog.dependencies')}</span>
              <div className="task-form-control"><DependencyPicker taskId={null} dependsOn={dependsOn} onChange={setDependsOn} /></div>
            </div>
            {!sourceDraft && <label className="task-form-row new-task-batch-setting"><span className="task-form-label">{t('NewTaskDialog.createMore', { value1: '', value2: '' })}</span><span className="task-form-control"><span className="switch"><input type="checkbox" role="switch" checked={createMore} onChange={(e) => setCreateMore(e.target.checked)} /><span className="switch-track" aria-hidden="true" /></span></span></label>}
            {selectedAgent && <AgentQuotaHint agent={selectedAgent} />}
          </section>
        </div>
        {viewing !== null && images.length > 0 && (
          <ImageViewer
            images={images}
            index={Math.min(viewing, images.length - 1)}
            onIndex={setViewing}
            onClose={() => setViewing(null)}
            onRename={(id, name) => setImages((current) => current.map((image) => (image.id === id ? { ...image, name } : image)))}
          />
        )}

        {/* The app's toast renders below the modal's top layer, so errors show here instead. */}
        {error && (
          <p className="modal-error" role="alert">
            {error}<SupportActions error={error} />
          </p>
        )}

        <footer className="modal-footer new-task-footer">
          <button type="button" className="new-task-attach" disabled={busy} aria-label={t('ChatImages.addImages')} title={t('NewTaskDialog.addImagesOrPasteOrDragThemHere')} onClick={() => imageInput.current?.click()}>
            <PaperclipIcon /><span>{t('ChatImages.addImages')}</span>
          </button>
          <input
            ref={imageInput}
            disabled={busy}
            type="file"
            hidden
            multiple
            accept={IMAGE_MIME_TYPES.join(',')}
            onChange={(event) => {
              const files = [...(event.target.files ?? [])]
              event.target.value = ''
              if (files.length > 0) void addImages(files)
            }}
          />
          <span className="new-task-footer-spacer" />
          {createMore && lastCreated && <span className="muted modal-created">{tr('NewTaskDialog.created', { lastCreated: lastCreated })}</span>}
          <div className="new-task-submit-actions">
            <button type="button" className={`button${createMore || !canLaunch ? ' primary' : ''}`} aria-label={t('NewTaskDialog.saveTask')} disabled={!canSubmit} data-tooltip={submitKey} onClick={() => void submit()}>{t('NewTaskDialog.saveTask')}</button>
            {!createMore && <button type="button" className="button primary" aria-label={t('NewTaskDialog.createAndLaunch')} disabled={!canLaunch} data-tooltip={!repos.length ? t('NewTaskDialog.chooseProjectToLaunch') : undefined} onClick={() => void submit(true)}>{t('NewTaskDialog.createAndLaunch')}</button>}
          </div>
        </footer>
      </div>
    </dialog>
  )
}
