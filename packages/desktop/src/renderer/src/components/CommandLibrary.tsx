import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import {
  CHAT_COMMAND_ARGUMENTS,
  ChatCommandFields,
  MAX_CHAT_COMMANDS,
  MAX_PINNED_CHAT_COMMANDS
} from '@antumi/protocol'
import type { SavedChatCommand } from '@antumi/protocol'
import { useCore, refreshChatCommands } from '../core-store'
import { askConfirm } from '../confirm-dialog'
import { expandPrompt } from '../chat-commands'
import { t, getLocale } from '../i18n'
import { CopyButton } from './CopyButton'
import './command-library.css'

function fields(row: SavedChatCommand | null) {
  return {
    name: row?.name ?? '',
    description: row?.description ?? '',
    projectPath: row?.projectPath ?? '',
    prompt: row?.prompt ?? ''
  }
}

type Fields = ReturnType<typeof fields>

export function CommandLibrary({
  initialPrompt = '',
  onGuardChange,
  onAsk
}: {
  initialPrompt?: string
  onGuardChange: (guard: (() => Promise<boolean>) | null) => void
  onAsk?: (prompt: string) => void
}) {
  const rpc = useCore(s => s.rpc)
  const commands = useCore(s => s.chatCommands)
  const status = useCore(s => s.chatCommandsStatus)
  const supported = rpc?.features.includes('chat-commands')
  const pins = rpc?.features.includes('chat-command-pins')
  const ready = supported && status === 'ready'
  const live = useRef(rpc)
  const locked = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [args, setArgs] = useState('')

  function editor(row: SavedChatCommand | null, preset: Partial<Fields> = {}) {
    return { row, owner: rpc, value: { ...fields(row), ...preset } }
  }

  const [draft, setDraft] = useState(() => editor(null, { prompt: initialPrompt }))
  const { row, owner, value } = draft
  const dirty = JSON.stringify(value) !== JSON.stringify(fields(row))
  const foreign = owner !== null && owner !== rpc && (row !== null || dirty)
  const selected = commands.find(c => c.id === row?.id)
  const missing = ready && row !== null && (!selected || JSON.stringify(fields(selected)) !== JSON.stringify(fields(row)))
  const pinned = selected?.pinnedAt != null
  const pinCount = commands.filter(c => c.pinnedAt != null).length
  const full = commands.length >= MAX_CHAT_COMMANDS
  const preview = expandPrompt(value.prompt.trim(), args)
  const needle = query.trim().replace(/^\//, '').toLocaleLowerCase(getLocale())
  const matches = commands.filter(c =>
    [c.name, c.description, c.projectPath, c.prompt].some(
      part => part?.toLocaleLowerCase(getLocale()).includes(needle)
    )
  )

  useLayoutEffect(() => {
    live.current = ready ? rpc : null
    return () => { live.current = null }
  }, [ready, rpc])

  const run = useCallback(async (work: () => Promise<boolean | void>) => {
    if (locked.current) return false
    locked.current = true
    setBusy(true)
    setError('')
    try {
      return (await work()) !== false
    } catch (cause) {
      setError(cause instanceof Error && cause.message ? cause.message : t('CommandLibrary.failed'))
      return false
    } finally {
      locked.current = false
      setBusy(false)
    }
  }, [])

  const discard = useCallback(async () => !dirty || askConfirm({
    message: t('CommandLibrary.discard'),
    confirm: t('CommandLibrary.leave'),
    danger: true
  }), [dirty])

  useLayoutEffect(() => {
    onGuardChange(() => run(discard))
    return () => onGuardChange(null)
  }, [onGuardChange, run, discard])

  function client() {
    if (!rpc || rpc !== live.current || rpc !== useCore.getState().rpc) throw new Error(t('CommandLibrary.changed'))
    return rpc
  }

  function choose(next: SavedChatCommand | null, preset?: Partial<Fields>) {
    void run(async () => {
      if (!(await discard())) return
      client()
      setDraft(editor(next, preset))
      setArgs('')
    })
  }

  function update(patch: Partial<Fields>) {
    setError('')
    setDraft({ ...draft, owner: rpc, value: { ...value, ...patch } })
  }

  function save() {
    void run(async () => {
      const parsed = ChatCommandFields.safeParse({
        ...value,
        projectPath: value.projectPath.trim() || null
      })
      if (!parsed.success) throw new Error(t('CommandLibrary.invalid'))
      const data = parsed.data
      if (commands.some(c => c.id !== row?.id && c.projectPath === data.projectPath &&
        c.name.toLowerCase() === data.name.toLowerCase())) {
        throw new Error(t('CommandLibrary.duplicate'))
      }
      const saved = await client().call('chatCommands.save', {
        ...data, ...(row ? { id: row.id } : {})
      })
      client()
      setDraft(editor(saved))
    })
  }

  function remove() {
    if (!row) return
    void run(async () => {
      if (!(await askConfirm({
        message: `/${row.name}\n${t('CommandLibrary.removeConfirm')}`,
        confirm: t('CommandLibrary.remove'),
        danger: true
      }))) return
      await client().call('chatCommands.delete', { id: row.id })
      client()
      setDraft(editor(null))
      setArgs('')
    })
  }

  const examples = [
    ['review', t('CommandLibrary.review')],
    ['diagnose', t('CommandLibrary.diagnose')],
    ['verify', t('CommandLibrary.verify')]
  ] as const

  return (
    <div className="command-library">
      <p>{t('CommandLibrary.help')} {pins && t('CommandLibrary.warning')}</p>
      {!ready && <div role="status">
        {!rpc ? t('CommandLibrary.offline') : !supported ? t('CommandLibrary.unsupported')
          : status === 'loading' ? t('CommandLibrary.loading') : <>
            {t('CommandLibrary.failed')}{' '}
            <button className="link-button" disabled={busy}
              onClick={() => void run(refreshChatCommands)}>{t('CommandLibrary.retry')}</button>
          </>}
      </div>}
      {ready && (foreign || missing) && <p role="alert">{t('CommandLibrary.changed')}</p>}
      {error && <div role="alert">{error}</div>}
      <div className="cl-layout">
        <fieldset className="cl-browser" disabled={busy || !ready}>
          <button className="button" onClick={() => choose(null)}>
            {t('CommandLibrary.new')} {ready && `${commands.length}/${MAX_CHAT_COMMANDS}`}
          </button>
          <input className="modal-input" type="search" value={query}
            aria-label={t('CommandLibrary.search')} placeholder={t('CommandLibrary.search')}
            onChange={e => setQuery(e.target.value)} />
          {ready && <div className="cl-list">
            {matches.length === 0 && <p>{t('CommandLibrary.empty')}</p>}
            {matches.map(c => (
              <button key={c.id} aria-pressed={!foreign && c.id === row?.id}
                onClick={() => choose(c)}>
                {pins && c.pinnedAt != null && '★ '}/{c.name}
                <small>{c.projectPath ?? t('CommandLibrary.global')}</small>
              </button>
            ))}
          </div>}
          <div className="cl-actions">
            <span>{t('CommandLibrary.examples')}</span>
            {examples.map(([name, prompt]) => (
              <button className="link-button" key={name}
                onClick={() => choose(null, { name, prompt })}>/{name}</button>
            ))}
          </div>
        </fieldset>
        <div className="cl-editor">
          <fieldset disabled={busy || !ready || foreign || !!missing}>
            <div className="cl-identity">
              <label>{t('CommandLibrary.name')}
                <input className="modal-input" value={value.name} maxLength={40}
                  onChange={e => update({ name: e.target.value })} />
              </label>
              <label>{t('CommandLibrary.description')}
                <input className="modal-input" value={value.description} maxLength={200}
                  onChange={e => update({ description: e.target.value })} />
              </label>
            </div>
            <label>{t('CommandLibrary.scope')}
              <input className="modal-input" value={value.projectPath}
                placeholder={t('CommandLibrary.global')}
                onChange={e => update({ projectPath: e.target.value })} />
            </label>
            <label>{t('CommandLibrary.prompt')} · {CHAT_COMMAND_ARGUMENTS}
              <textarea className="modal-input" rows={4} value={value.prompt} maxLength={20000}
                onChange={e => update({ prompt: e.target.value })} />
            </label>
            <div className="cl-actions">
              <button className="button primary" disabled={!dirty || (!row && full)}
                onClick={save}>{t('CommandLibrary.save')}</button>
              {row && pins && <button className="button"
                disabled={!pinned && pinCount >= MAX_PINNED_CHAT_COMMANDS}
                onClick={() => void run(async () => {
                  await client().call('chatCommands.pin', { id: row.id, pinned: !pinned })
                  client()
                })}>
                {pinned ? t('CommandLibrary.unpin') : t('CommandLibrary.pin')}
                {' '}{pinCount}/{MAX_PINNED_CHAT_COMMANDS}
              </button>}
              {row && <button className="link-button cl-remove" onClick={remove}>
                {t('CommandLibrary.remove')}
              </button>}
            </div>
            {!row && full && ready && <p>{t('CommandLibrary.full')}</p>}
          </fieldset>
          <label>{t('CommandLibrary.args')}
            <input className="modal-input" value={args} disabled={busy}
              onChange={e => setArgs(e.target.value)} />
          </label>
          <div className="cl-actions">
            {t('CommandLibrary.preview')}
            {preview && <CopyButton text={preview} label={t('CommandLibrary.copy')} />}
            {preview && onAsk && row && !dirty && <button type="button" className="link-button"
              disabled={busy || !ready || foreign || missing} onClick={() => onAsk(preview)}>{t('Parallel.selection')}</button>}
          </div>
          {preview && <pre>{preview}</pre>}
        </div>
      </div>
    </div>
  )
}
