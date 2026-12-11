// Modified for Curia; see MODIFICATIONS.md.
import { t, getLocale } from '../i18n'
import { useCallback, useRef, useState } from 'react'
import { ContextMenu, MenuItem, type MenuPoint } from './ContextMenu'
import { ListIcon } from './icons'
import { historyMatches, type HistoryMessage, type HistoryMessageSource } from '../chat-history-index'

export type SentMessage = HistoryMessageSource

export function ChatMessageList({ messages, hasOlder = false, loading = false, failed = false, onOpen, onJump }: {
  messages: readonly HistoryMessage[]
  hasOlder?: boolean
  loading?: boolean
  failed?: boolean
  onOpen?: () => void
  onJump: (key: string) => void
}) {
  const button = useRef<HTMLButtonElement>(null)
  const [at, setAt] = useState<MenuPoint | null>(null)
  const [query, setQuery] = useState('')
  const close = useCallback(() => setAt(null), [])
  if (messages.length < 2 && !hasOlder) return null
  const label = t('ChatHistory.turns')
  const normalized = query.trim().toLocaleLowerCase()
  const indexed = messages.map((message, index) => ({ ...message, index: index + 1 })).reverse()
  const shown = indexed.filter((message) => historyMatches(message, normalized))
  return <>
    <button ref={button} type="button" className="tool-button" aria-label={label} data-tooltip={label} aria-haspopup="menu" aria-expanded={at !== null}
      onClick={() => {
        const box = button.current?.getBoundingClientRect()
        if (at) close()
        else if (box) {
          setQuery(''); setAt({ x: box.right, y: box.top }); onOpen?.()
        }
      }}>
      <ListIcon />
    </button>
    {at && <ContextMenu at={at} align="end" above trigger={button.current} width={360} label={label} onClose={close}>
      <div className="chat-picker-heading">{label} · {messages.length}{loading ? '+' : ''}</div>
      <input className="chat-history-search" data-menu-search aria-label={t('ChatHistory.search')} placeholder={t('ChatHistory.search')} value={query} onChange={(event) => setQuery(event.target.value)} />
      <div className="chat-history-turns">
        {shown.map((message) => <MenuItem key={message.key}
          label={`${message.index}. ${message.text || t('ChatComposer.imagesOnly')}`}
          hint={new Date(message.at).toLocaleString(getLocale(), { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
          onSelect={() => { close(); onJump(message.key) }} />)}
        {loading && <div className="chat-picker-heading" role="status">{t('ChatHistory.loading')}</div>}
        {failed && <MenuItem label={t('ChatHistory.retry')} onSelect={() => onOpen?.()} />}
        {!loading && !failed && !shown.length && <div className="chat-picker-heading">{t('ChatHistory.noTurns')}</div>}
      </div>
    </ContextMenu>}
  </>
}
