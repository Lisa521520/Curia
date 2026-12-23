import { t } from '../i18n'
import type { ChatQuote } from '../chat-quotes'
import { useCallback, useState } from 'react'
import { CloseIcon, PencilIcon, QuoteIcon, TrashIcon } from './icons'
import { Popover } from './Popover'
import './chat-quote-preview.css'

// The passages quoted into the next message, above the input: each with a line for what the
// user says about it, and a way to drop it. Enter in that line goes on to the message.
export function QuoteCards({ quotes, onNote, onRemove, onDone }: {
  quotes: readonly ChatQuote[]
  onNote: (id: string, note: string) => void
  onRemove: (id: string) => void
  onDone: () => void
}) {
  return (
    <ul className="chat-quotes" aria-label={t('ChatQuoteCards.quotedPassage')}>
      {quotes.map((quote) => (
        <li key={quote.id} className="chat-quote-card">
          <span className="chat-quote-icon" aria-hidden="true"><QuoteIcon /></span>
          <div className="chat-quote-body">
            <p className="chat-quote-text" title={quote.text}>{quote.text}</p>
            <input
              className="chat-quote-note"
              value={quote.note}
              placeholder={t('ChatQuoteCards.commentOnThisPassageOptional')}
              aria-label={t('ChatQuoteCards.commentOnThisQuote')}
              onChange={(event) => onNote(quote.id, event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  onDone()
                }
              }}
            />
          </div>
          <button type="button" className="chat-quote-remove" aria-label={t('ChatQuoteCards.removeQuote')} data-tooltip={t('ChatQuoteCards.remove')} data-tooltip-side="top-end" onClick={() => onRemove(quote.id)}>
            <CloseIcon />
          </button>
        </li>
      ))}
    </ul>
  )
}

type QuotePreviewProps = {
  quotes: readonly ChatQuote[]
  onNote: (id: string, note: string) => void
  onText: (id: string, text: string) => void
  onRemove: (id: string) => void
  onClear: () => void
  onDone: () => void
}

type EditedQuote = Pick<ChatQuote, 'id' | 'text' | 'note'>

// Ordinary chat keeps pending quotes in a small disclosure. Editing uses local
// fields so cancelling the preview cannot change the text that will be sent.
export function QuotePreview({ quotes, onNote, onText, onRemove, onClear, onDone }: QuotePreviewProps) {
  const [open, setOpen] = useState(false)
  const [edit, setEdit] = useState<EditedQuote | null>(null)
  const close = useCallback(() => {
    setOpen(false)
    setEdit(null)
  }, [])
  if (!quotes.length) return null
  const count = t('ChatQuoteCards.annotationsCount', { count: quotes.length })
  return (
    <div className="chat-quote-preview menu-anchor">
      <button type="button" className="chat-quote-preview-trigger" aria-haspopup="dialog" aria-expanded={open}
        aria-label={t('ChatQuoteCards.showQuotedPassages', { count: quotes.length })}
        title={t('ChatQuoteCards.showQuotedPassages', { count: quotes.length })}
        onClick={() => open ? close() : setOpen(true)}>
        <QuoteIcon />{count}
      </button>
      <button type="button" className="chat-quote-remove" aria-label={t('ChatQuoteCards.clearAnnotations')}
        onClick={() => { close(); onClear(); onDone() }}>
        <CloseIcon />
      </button>
      {open && <Popover label={count} onClose={close} side="above">
        <ol className="chat-quote-preview-list" aria-label={t('ChatQuoteCards.quotedPassage')}>
          {quotes.map((quote, index) => (
            <li className="chat-quote-preview-row" key={quote.id}>
              <span className="chat-quote-preview-index" aria-hidden="true">{index + 1}.</span>
              {edit?.id === quote.id ? (
                <form className="chat-quote-preview-editor" onSubmit={(event) => {
                  event.preventDefault()
                  const text = edit.text.trim()
                  if (!text) return
                  onText(quote.id, text)
                  onNote(quote.id, edit.note)
                  close()
                  onDone()
                }}>
                  <label>
                    {t('ChatQuoteCards.selectedText')}
                    <textarea className="input" value={edit.text} autoFocus
                      onChange={(event) => setEdit({ ...edit, text: event.target.value })} />
                  </label>
                  <input className="input" value={edit.note}
                    placeholder={t('ChatQuoteCards.commentOnThisPassageOptional')}
                    aria-label={t('ChatQuoteCards.commentOnThisQuote')}
                    onChange={(event) => setEdit({ ...edit, note: event.target.value })} />
                  <div className="chat-quote-preview-actions">
                    <button type="button" className="button" onClick={() => { close(); onDone() }}>{t('Common.cancel')}</button>
                    <button type="submit" className="button primary" disabled={!edit.text.trim()}>{t('Common.save', { value1: '' })}</button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="chat-quote-preview-copy">
                    <span className="muted">{t('ChatQuoteCards.selectedText')}</span>
                    <p>{quote.text}</p>
                    {quote.note && <p className="muted">{quote.note}</p>}
                  </div>
                  <div className="chat-quote-preview-actions">
                    <button type="button" className="chat-quote-remove" aria-label={t('ChatQuoteCards.editSelectedText')}
                      onClick={() => setEdit({ id: quote.id, text: quote.text, note: quote.note })}><PencilIcon /></button>
                    <button type="button" className="chat-quote-remove" aria-label={t('ChatQuoteCards.removeQuote')}
                      onClick={() => {
                        onRemove(quote.id)
                        if (quotes.length === 1) { close(); onDone() }
                      }}><TrashIcon /></button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ol>
      </Popover>}
    </div>
  )
}
