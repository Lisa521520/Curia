// Browser layout, navigation semantics and glyphs adapted from dsh-wsl-folder 1.1.1 (MIT).
// No integration with DSH's terminal / agent hooks. Only the local read-only directory picker.
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { getLocale } from '../i18n'
import { useOccludesBrowser } from '../browser-occlusion'
import type { WslFolderListing, WslFolderRequest, WslFolderResponse } from '../../../shared/wsl-folder-browser'
import './dsh-wsl-folder-browser.css'

type Browse = (request: WslFolderRequest) => Promise<WslFolderResponse>
type Distro = { name: string; isDefault: boolean }
const zh = {
  title: '选择 WSL 目录', distro: '发行版', edit: '编辑路径', close: '关闭',
  hidden: '显示隐藏文件', loading: '加载中…', empty: '没有子文件夹', noDistro: '没有可用的 WSL 发行版',
  cancel: '取消', open: '打开', adding: '正在添加…', truncated: '文件夹过多，仅显示前 1200 个。',
  unavailable: '无法连接本机 WSL', invalid: '请输入有效的 Linux 绝对路径', 'not-found': '目录不存在',
  denied: '没有权限读取这个目录', unreadable: '无法读取这个目录'
}
const en: typeof zh = {
  title: 'Select WSL Directory', distro: 'Distribution', edit: 'Edit path', close: 'Close',
  hidden: 'Show hidden files', loading: 'Loading…', empty: 'No subfolders', noDistro: 'No WSL distributions',
  cancel: 'Cancel', open: 'Open', adding: 'Adding…', truncated: 'Too many folders; showing the first 1200.',
  unavailable: 'Cannot reach local WSL', invalid: 'Enter a valid absolute Linux path', 'not-found': 'Directory not found',
  denied: 'Permission denied', unreadable: 'Cannot read this directory'
}

type IconKind = 'folder' | 'chevron' | 'close' | 'edit' | 'check'
const iconPaths: Record<IconKind, string> = {
  folder: 'M2 4.5A1.5 1.5 0 0 1 3.5 3h2.8l1.4 1.5h4.8A1.5 1.5 0 0 1 14 6v5.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 11.5z',
  chevron: 'm6 4 4 4-4 4', close: 'm4 4 8 8M12 4l-8 8', edit: 'M10.5 3.2 12.8 5.5 6 12.3 3.3 12.7 3.7 10z', check: 'm3.5 8.5 3 3 6-7'
}
function Glyph({ kind, size = 16 }: { kind: IconKind; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d={iconPaths[kind]} stroke="currentColor" strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round" /></svg>
}

// Recent UNC directories keep their WSL origin; ordinary Windows projects start at the default distro's actual home.
function recentLocation(previous?: string): { distro: string; path: string } | null {
  const match = /^(?:[\\/]{2}\?[\\/]UNC[\\/]|[\\/]{2})(?:wsl\.localhost|wsl\$)[\\/]+([^\\/]+)(?:[\\/]+(.*))?$/i.exec(previous ?? '')
  return match?.[1] ? { distro: match[1], path: '/' + (match[2] ?? '').replace(/\\/g, '/') } : null
}

export function WslBrowser({ browse, previous, answer }: { browse: Browse; previous?: string; answer(path: string | null): void }) {
  useOccludesBrowser()
  const words = getLocale() === 'en' ? en : zh
  const dialog = useRef<HTMLDialogElement>(null)
  const column = useRef<HTMLDivElement>(null)
  const [distros, setDistros] = useState<Distro[] | null>(null)
  const [distro, setDistro] = useState('')
  const [listing, setListing] = useState<WslFolderListing | null>(null)
  const [loading, setLoading] = useState(true)
  const [picking, setPicking] = useState(false)
  const [error, setError] = useState('')
  const [showHidden, setShowHidden] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const sequence = useRef(0)

  const call = async (request: WslFolderRequest): Promise<WslFolderResponse> => {
    try { return await browse(request) } catch { return { kind: 'error', code: 'unavailable' } }
  }
  const visit = async (name: string, path?: string, fallback = false) => {
    const token = ++sequence.current
    setError('')
    setLoading(true)
    let target = path
    if (!target) {
      const home = await call({ kind: 'home', distro: name })
      if (token !== sequence.current) return
      target = home.kind === 'home' ? home.home : '/'
    }
    const result = await call({ kind: 'list', distro: name, path: target })
    if (token !== sequence.current) return
    if (result.kind !== 'list' && fallback && path) {
      // The last folder may no longer exist; open the distro home instead.
      void visit(name)
      return
    }
    if (result.kind === 'list') {
      setListing(result)
      column.current?.scrollTo({ top: 0 })
    } else {
      setListing(null)
      setError(result.kind === 'error' ? words[result.code] : words.unreadable)
    }
    setLoading(false)
  }

  useEffect(() => {
    dialog.current?.showModal()
    const token = ++sequence.current
    void call({ kind: 'distros' }).then((result) => {
      if (token !== sequence.current) return
      if (result.kind !== 'distros') {
        setDistros([])
        setLoading(false)
        setError(result.kind === 'error' ? words[result.code] : words.unavailable)
        return
      }
      setDistros(result.distros)
      const recent = recentLocation(previous)
      const chosen = (recent && result.distros.find((each) => each.name.toLowerCase() === recent.distro.toLowerCase())) ?? result.distros.find((each) => each.isDefault) ?? result.distros[0]
      if (!chosen) { setLoading(false); return }
      setDistro(chosen.name)
      void visit(chosen.name, recent && chosen.name.toLowerCase() === recent.distro.toLowerCase() ? recent.path : undefined, true)
    })
    return () => { sequence.current++; dialog.current?.close() }
  }, [])

  const current = listing?.distro === distro ? listing : null
  const segments = current?.path.split('/').filter(Boolean) ?? []
  const entries = current?.entries.filter((entry) => showHidden || !entry.hidden) ?? []
  const busy = picking || loading
  const dismiss = () => {
    // Verification can stall on a cold or unavailable WSL share. Closing must
    // remain immediate and a late verification result must not select it.
    sequence.current++
    answer(null)
  }
  const change = (name: string) => {
    setDistro(name)
    setListing(null)
    setEditing(null)
    void visit(name)
  }
  const pick = async () => {
    if (!current || busy) return
    setPicking(true)
    setError('')
    const token = ++sequence.current
    const result = await call({ kind: 'pick', distro: current.distro, path: current.path })
    if (token !== sequence.current) return
    if (result.kind === 'pick') answer(result.target)
    else {
      setPicking(false)
      setError(result.kind === 'error' ? words[result.code] : words.unreadable)
    }
  }

  return <dialog ref={dialog} className="dwf-dialog dwf-browser" aria-label={words.title}
    onCancel={(event) => { event.preventDefault(); if (editing !== null) setEditing(null); else dismiss() }}>
    <div className="dwf-bhead">
      <div className="dwf-titlerow">
        <h2 className="dwf-title">{words.title}</h2>
        <select className="dwf-select" value={distro} aria-label={words.distro} disabled={picking || !distros?.length}
          onChange={(event) => change(event.currentTarget.value)}>
          {(distros ?? []).map((entry) => <option key={entry.name} value={entry.name}>{entry.name}</option>)}
        </select>
        <button type="button" className="dwf-iconbtn" aria-label={words.close} title={words.close} onClick={dismiss}><Glyph kind="close" /></button>
      </div>
      <div className="dwf-crumbbar">
        {editing !== null ? <input className="dwf-pathinput" autoFocus spellCheck={false} aria-label={words.edit} value={editing}
          onChange={(event) => setEditing(event.currentTarget.value)} onBlur={() => setEditing(null)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return
            event.preventDefault()
            const target = editing.trim()
            setEditing(null)
            if (target.startsWith('/')) void visit(distro, target)
            else setError(words.invalid)
          }} /> : <>
          {current && <div className="dwf-trail">
            <span className="dwf-crumbseat"><button type="button" className={'dwf-crumb' + (!segments.length ? ' dwf-crumb-last' : '')} disabled={picking} onClick={() => void visit(distro, '/')}>/</button></span>
            {segments.map((part, index) => <span className="dwf-crumbseat" key={index}>
              {index > 0 && <span className="dwf-chev"><Glyph kind="chevron" size={12} /></span>}
              <button type="button" className={'dwf-crumb' + (index === segments.length - 1 ? ' dwf-crumb-last' : '')} disabled={picking}
                onClick={() => void visit(distro, '/' + segments.slice(0, index + 1).join('/'))}>{part}</button>
            </span>)}
          </div>}
          <button type="button" className="dwf-editzone" disabled={picking || !distro} aria-label={words.edit} title={words.edit}
            onClick={() => setEditing(current?.path ?? '/')}><Glyph kind="edit" size={14} /></button>
        </>}
      </div>
    </div>
    <div className="dwf-content">
      {error && <div className="dwf-error" role="alert">{error}</div>}
      <div ref={column} className="dwf-column" aria-busy={loading}>
        {loading && !current ? <div className="dwf-status">{words.loading}</div> : !distros?.length && !error ? <div className="dwf-status">{words.noDistro}</div> : current && !entries.length ? <div className="dwf-status">{words.empty}</div> : null}
        {entries.map((entry) => <button key={entry.path} type="button" disabled={picking} title={entry.name}
          className={'dwf-row' + (entry.hidden ? ' dwf-row-hidden' : '')} onClick={() => void visit(distro, entry.path)}>
          <span className="dwf-row-icon"><Glyph kind="folder" /></span><span className="dwf-row-name">{entry.name}</span>
          <span className="dwf-chev"><Glyph kind="chevron" size={14} /></span>
        </button>)}
      </div>
      {current?.truncated && <div className="dwf-status">{words.truncated}</div>}
      {loading && current && <div className="dwf-float" role="status">{words.loading}</div>}
    </div>
    <div className="dwf-foot">
      <button type="button" className="dwf-toggle" aria-pressed={showHidden} disabled={picking} onClick={() => setShowHidden((value) => !value)}>
        {showHidden && <Glyph kind="check" size={14} />}{words.hidden}
      </button>
      <span className="dwf-gap" />
      {current && <span className="dwf-unc" title={current.target}>{picking ? words.adding : current.target}</span>}
      <button type="button" className="dwf-btn dwf-btn-outline" onClick={dismiss}>{words.cancel}</button>
      <button type="button" className="dwf-btn dwf-btn-primary" disabled={!current || busy} onClick={() => void pick()}>{words.open}</button>
    </div>
  </dialog>
}

let active: ((path: string | null) => void) | null = null
export function openDshWslFolder(browse: Browse, previous?: string): Promise<string | null> {
  active?.(null)
  return new Promise((resolve) => {
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    let settled = false
    const finish = (path: string | null) => {
      if (settled) return
      settled = true
      if (active === finish) active = null
      // Unmount before the next picker or independent confirm dialog may open.
      root.unmount()
      container.remove()
      resolve(path)
    }
    active = finish
    root.render(<WslBrowser browse={browse} previous={previous} answer={finish} />)
  })
}
