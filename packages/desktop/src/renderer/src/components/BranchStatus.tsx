// Modified for Curia; see MODIFICATIONS.md.
import { t, tr } from '../i18n'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { RpcError, type ProjectHead } from '@antumi/protocol'
import { useCore } from '../core-store'
import { reasonText } from '../labels'
import { ConversationBranches } from './ConversationBranches'
import { Popover } from './Popover'
import { ArrowDownIcon, ArrowUpIcon, BranchIcon, CheckIcon, CopyIcon, FolderIcon } from './icons'
import { projectName } from './ProjectPicker'

export type BranchTarget = { kind: 'task' | 'conversation'; id: string }

// A failed branch/changes read says why, in the app's words for that reason, instead of
// looking like an empty panel. Callers show this beside a retry.
export function loadErrorText(failure: unknown): string {
  const message = failure instanceof Error ? failure.message : ''
  if (failure instanceof RpcError && failure.reason) {
    const text = reasonText(failure.reason, message).trim()
    if (text) return text
  }
  return message.trim() || t('labels.gitOperationFailed')
}

type ProjectHeadsState = { heads: ProjectHead[]; loading: boolean; error: string | null }

// Asked again on open, when the window regains focus, whenever the task or conversation changes
// (every agent turn and exit) and when the panel opens. An older core without the method shows
// nothing; a failed read stays distinct from "not loaded yet" and from "no heads".
export function useProjectHeadsState(target: BranchTarget, updatedAt: number, opened: number): ProjectHeadsState {
  const gitRevision = useCore((state) => state.gitRevision)
  const rpc = useCore((state) => state.rpc)
  const key = `${target.kind}:${target.id}`
  const [state, setState] = useState<{ key: string; heads: ProjectHead[]; error: string | null }>({ key: '', heads: [], error: null })
  const [focusCount, setFocusCount] = useState(0)
  useEffect(() => {
    const onFocus = () => setFocusCount((count) => count + 1)
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [])
  useEffect(() => {
    if (!rpc) return
    let current = true
    const { kind, id } = target
    const request = kind === 'task' ? rpc.call('tasks.branches', { id }) : rpc.call('conversations.branches', { id })
    void request.then(
      (found) => {
        if (current) setState({ key, heads: found, error: null })
      },
      (failure: unknown) => {
        if (current) setState({ key, heads: [], error: loadErrorText(failure) })
      }
    )
    return () => {
      current = false
    }
  }, [rpc, key, updatedAt, focusCount, opened, gitRevision])
  const settled = state.key === key
  return { heads: settled ? state.heads : [], loading: !settled, error: settled ? state.error : null }
}

export function useProjectHeads(target: BranchTarget, updatedAt: number, opened: number): ProjectHead[] {
  return useProjectHeadsState(target, updatedAt, opened).heads
}

function headLabel(head: ProjectHead): string {
  if (!head.branch) return t('BranchStatus.noGitBranch')
  return head.detached ? t('BranchStatus.detachedHead', { value1: head.branch }) : head.branch
}

// The compact chip sits between the header's toolbar buttons. Until the first branch read settles,
// hold its slot with a quiet, non-interactive disc so the buttons beside it do not move when the
// chip arrives. A failed read and a non-compact chip keep their old absence.
export function shouldReserveBranchSlot({ compact, loading, error }: { compact: boolean; loading: boolean; error: string | null }): boolean {
  return compact && loading && error === null
}

// A `.tool-button` is 30px square, and branches use the app's quiet skeleton fill and pulse. The
// box stays the same size as the chip; only the visible disc is smaller than the button.
function BranchChipPlaceholder() {
  return (
    <span className="conversation-branch-placeholder" aria-hidden="true" style={{ display: 'inline-grid', placeItems: 'center', width: 30, height: 30, flex: 'none' }}>
      <span className="chat-skeleton-row" style={{ width: 24, height: 24, borderRadius: '999px' }} />
    </span>
  )
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1500)
    return () => clearTimeout(timer)
  }, [copied])
  return (
    <button
      type="button"
      className="icon-button branch-status-copy"
      aria-label={copied ? t('BranchStatus.copied') : t('BranchStatus.copyBranchName')}
      title={copied ? t('BranchStatus.copied') : t('BranchStatus.copyBranchName')}
      data-copied={copied || undefined}
      onClick={() => void navigator.clipboard.writeText(text).then(() => setCopied(true), () => {})}
    >
      {copied ? <CheckIcon /> : <CopyIcon />}
    </button>
  )
}

// The checked-out branch as a chip like the header's; a folder outside git gets plain words.
export function BranchChip({ branch, detached = false }: { branch: string | null; detached?: boolean }) {
  if (!branch) return <span className="branch-status-nogit">{t('BranchStatus.noGit')}</span>
  return (
    <span className="branch-status-branch" title={detached ? t('BranchStatus.detachedHead_145', { branch: branch }) : branch}>
      <BranchIcon />
      <span className="mono">{branch}</span>
      {detached && <span className="branch-status-detached">{t('BranchStatus.detached')}</span>}
    </span>
  )
}

// A project's name row: its folder, the accent's when it is the primary, and its branch.
export function ProjectRow({ path, branch, detached, children }: { path: string; branch: string | null; detached?: boolean; children?: ReactNode }) {
  return (
    <div className="branch-status-row">
      <span className="branch-status-name" title={path}>
        <FolderIcon />
        <span>{projectName(path)}</span>
      </span>
      <BranchChip branch={branch} detached={detached} />
      {children}
    </div>
  )
}

// The headings the projects list under, in the status panel and the inspectors alike.
export function ProjectGroups<T extends { path: string }>({ items, children }: { items: readonly T[]; children: (item: T, primary: boolean) => ReactNode }) {
  const [primary, ...extras] = items
  if (!primary) return null
  return (
    <>
      <div className="branch-status-heading">{t('BranchStatus.primaryProject')}</div>
      {children(primary, true)}
      {extras.length > 0 && (
        <div className="branch-status-heading">{tr('BranchStatus.additionalProject', { value1: <span className="branch-status-heading-count">{extras.length}</span> })}</div>
      )}
      {extras.map((each) => children(each, false))}
    </>
  )
}

// One line: the working tree (dot + count), the distance from the upstream, and its name. Each
// part is left out when an older core did not send its field.
function StatusLine({ head }: { head: ProjectHead }) {
  const parts: ReactNode[] = []
  if (head.changes !== undefined) {
    parts.push(
      <span key="changes" className="branch-status-stat" data-dirty={head.changes > 0 || undefined}>
        <i className="branch-status-dot" aria-hidden="true" />
        {head.changes === 0 ? t('BranchStatus.clean') : t('BranchStatus.changes', { value1: head.changes })}
      </span>
    )
  }
  if (head.upstream === null && !head.detached) parts.push(<span key="track" className="branch-status-stat">{t('BranchStatus.noUpstreamBranch')}</span>)
  if (head.upstream) {
    const ahead = head.ahead ?? 0
    const behind = head.behind ?? 0
    if (ahead > 0) parts.push(<span key="ahead" className="branch-status-stat" aria-label={t('BranchStatus.commitsAhead', { ahead: ahead })}><ArrowUpIcon />{ahead}</span>)
    if (behind > 0) parts.push(<span key="behind" className="branch-status-stat" aria-label={t('BranchStatus.commitsBehind', { behind: behind })}><ArrowDownIcon />{behind}</span>)
    if (ahead === 0 && behind === 0) parts.push(<span key="synced" className="branch-status-stat">{t('BranchStatus.upToDate')}</span>)
    parts.push(<span key="upstream" className="branch-status-upstream mono" title={head.upstream}>{head.upstream}</span>)
  }
  if (parts.length === 0) return null
  return <div className="branch-status-line">{parts}</div>
}

function Project({ head, primary, actions }: { head: ProjectHead; primary: boolean; actions?: (head: ProjectHead) => ReactNode }) {
  return (
    <section className="branch-status-project" data-primary={primary || undefined} aria-label={projectName(head.path)}>
      <ProjectRow path={head.path} branch={head.branch} detached={head.detached}>
        {head.branch && <CopyButton text={head.branch} />}
      </ProjectRow>
      {head.branch && <StatusLine head={head} />}
      {head.branch && actions?.(head)}
    </section>
  )
}

// Every project's branch, uncommitted changes and distance from its upstream, the primary first
// under its own heading; `actions` adds what can be done in each.
export function BranchStatusDetails({ heads, actions }: { heads: readonly ProjectHead[]; actions?: (head: ProjectHead) => ReactNode }) {
  if (heads.length === 0) return null
  return (
    <div className="branch-status">
      <ProjectGroups items={heads}>
        {(head, primary) => <Project key={head.path} head={head} primary={primary} actions={actions} />}
      </ProjectGroups>
      {heads.some((each) => each.upstream) && <p className="branch-status-note">{t('BranchStatus.aheadBehindIsBasedOnTheLastFetched')}</p>}
    </div>
  )
}

// Even a primary folder without Git must leave the other repos' status accessible.
export function BranchStatus({ target, updatedAt, compact = false }: { target: BranchTarget; updatedAt: number; compact?: boolean }) {
  const [opened, setOpened] = useState(0)
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const { heads, loading, error } = useProjectHeadsState(target, updatedAt, opened)
  const head = compact ? heads.find((each) => each.branch) : heads[0]
  // The header mounts this only for a conversation with projects, so an unsettled first read holds a
  // slot for the branch chip it is about to show.
  if (!head) return shouldReserveBranchSlot({ compact, loading, error }) ? <BranchChipPlaceholder /> : null
  const dirty = heads.some((each) => (each.changes ?? 0) > 0)
  const label = compact
    ? [t('BranchStatus.gitStatus'), projectName(head.path), headLabel(head), dirty ? t('BranchStatus.withUncommittedChanges') : ''].filter(Boolean).join(' · ')
    : t('BranchStatus.primaryProjectViewGitStatus', { value1: projectName(head.path), value2: headLabel(head), value3: dirty ? t('BranchStatus.withUncommittedChanges') : '' })
  return (
    <span className="menu-anchor">
      <button
        type="button"
        className={compact ? 'tool-button conversation-branch-control' : 'project-branch branch-chip'}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={label}
        data-tooltip={compact ? label : undefined}
        data-dirty={dirty || undefined}
        onClick={() => {
          if (!open) setOpened((count) => count + 1)
          setOpen((current) => !current)
        }}
      >
        {compact ? <BranchIcon /> : headLabel(head)}
      </button>
      {open && (
        <Popover label={t('BranchStatus.gitStatus')} onClose={close}>
          {target.kind === 'conversation'
            ? <ConversationBranches id={target.id} heads={heads} onChanged={() => setOpened((count) => count + 1)} />
            : <BranchStatusDetails heads={heads} />}
        </Popover>
      )}
    </span>
  )
}
