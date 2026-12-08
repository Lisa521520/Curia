import { useEffect, useMemo, useRef, useState } from 'react'
import { t } from '../i18n'
import { itemKey, type ChatPage } from '../chat-state'
import { historyJobs, historySummary, mergeHistory, readOlderHistory, type HistoryIndex, type HistoryMessageSource } from '../chat-history-index'
import { backgroundLabel, bareCommand, stoppedAtLimitText } from '../background-work'
import { ChatMessageList } from './ChatMessageList'
import { ClockIcon, ChevronRightIcon } from './icons'
import { Popover } from './Popover'
import { BackgroundStopButton } from './BackgroundStopButton'
import { ChatToolIcon } from './ChatToolIcon'
import { ToolStatus } from './ChatToolCard'
import type { ChatItem } from '@antumi/protocol'
import './chat-history-panels.css'

const EMPTY: HistoryIndex = { messages: [], jobs: [] }
type LoadState = 'idle' | 'loading' | 'done' | 'failed'

export function ChatHistoryPanels({ before, items, sent, readPage, onJump }: {
  readPage: (before: string) => Promise<ChatPage | null>
  before: string | null
  items: readonly ChatItem[]
  sent: readonly HistoryMessageSource[]
  onJump: (key: string) => void
}) {
  const [older, setOlder] = useState<HistoryIndex>(EMPTY)
  const [state, setState] = useState<LoadState>('idle')
  const request = useRef<AbortController | null>(null)
  const loaded = useRef<string | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  const load = () => {
    if (!before || loaded.current === before || request.current) return
    const controller = new AbortController()
    request.current = controller
    setState('loading')
    void readOlderHistory(before, readPage, controller.signal).then((index) => {
      if (!controller.signal.aborted) {
        setOlder(index); setState('done'); loaded.current = before
      }
    }, () => {
      if (!controller.signal.aborted) setState('failed')
    }).finally(() => { if (request.current === controller) request.current = null })
  }
  const current = useMemo(() => ({ jobs: historyJobs(items), messages: sent.map(historySummary) }), [items, sent])
  const history = useMemo(() => mergeHistory(before ? older : EMPTY, current), [older, before, current])
  const loading = state === 'loading'
  const failed = state === 'failed'
  return <>
    <ChatBackgroundJobs jobs={history.jobs} hasOlder={Boolean(before)} loading={loading} failed={failed} onOpen={load} />
    <ChatMessageList messages={history.messages} hasOlder={Boolean(before)} loading={loading} failed={failed} onOpen={load} onJump={onJump} />
  </>
}

function ChatBackgroundJobs({ jobs, hasOlder, loading, failed, onOpen }: {
  jobs: HistoryIndex['jobs']; hasOlder: boolean; loading: boolean; failed: boolean; onOpen: () => void
}) {
  const [open, setOpen] = useState(false)
  const [expanded, setExpanded] = useState<string | null>(null)
  if (!jobs.length && !hasOlder) return null
  const running = jobs.filter((job) => job.status === 'running')
  const ended = jobs.filter((job) => job.status !== 'running').reverse()
  const render = (list: HistoryIndex['jobs']) => list.map((job) => {
    const key = itemKey(job)
    const selected = expanded === key
    return <div className="chat-job" key={key}>
      <div className="chat-job-row">
        <button className="chat-job-toggle" type="button" aria-expanded={selected} onClick={() => setExpanded(selected ? null : key)}>
          <ChatToolIcon name={job.name} display={job.display} status={job.status} />
          <span className="chat-job-label">{backgroundLabel(job)}</span>
          <ToolStatus status={job.status} since={job.at} />
          <span className="chat-job-chevron" data-open={selected}><ChevronRightIcon /></span>
        </button>
        <BackgroundStopButton tool={job} />
      </div>
      {selected && <div className="chat-job-detail">
        {job.input && <div className="chat-job-command mono">{bareCommand(job.input)}</div>}
        {job.execution?.exitCode != null && <div className="muted">exit {job.execution.exitCode}</div>}
        {job.stopReason === 'timeLimit' && <div className="muted">{stoppedAtLimitText(job)}</div>}
        {job.stopReason === 'user' && <div className="muted">{t('backgroundWork.stoppedByYou')}</div>}
        {job.output ? <pre className="chat-job-output">{job.output}</pre> : <div className="muted">{t('ChatHistory.noOutput')}</div>}
      </div>}
    </div>
  })
  return <span className="menu-anchor chat-job-anchor">
    <button type="button" className="tool-button" aria-label={t('ChatHistory.backgroundJobs')} data-tooltip={t('ChatHistory.backgroundJobs')} aria-haspopup="dialog" aria-expanded={open} onClick={() => { setOpen(!open); if (!open) onOpen() }}>
      <ClockIcon />
      {!!running.length && <span className="tool-button-badge" aria-hidden="true">{running.length}</span>}
    </button>
    {open && <Popover label={t('ChatHistory.backgroundJobs')} side="above" align="end" onClose={() => setOpen(false)}>
      <div className="chat-job-list">
        {running.length > 0 && <div className="chat-picker-heading">{t('ChatHistory.running')} · {running.length}</div>}
        {render(running)}
        {ended.length > 0 && <div className="chat-picker-heading">{t('ChatHistory.ended')} · {ended.length}</div>}
        {render(ended)}
        {loading && <div className="chat-picker-heading" role="status">{t('ChatHistory.loading')}</div>}
        {failed && <button className="link-button" onClick={onOpen}>{t('ChatHistory.retry')}</button>}
        {!loading && !failed && !jobs.length && <div className="chat-picker-heading">{t('ChatHistory.noJobs')}</div>}
      </div>
    </Popover>}
  </span>
}
