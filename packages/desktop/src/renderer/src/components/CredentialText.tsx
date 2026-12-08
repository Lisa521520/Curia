import { Fragment, useState, type ReactNode } from 'react'
import { credentialParts } from '../credential-display'
import { t } from '../i18n'
import './credential-text.css'

function HiddenValue({ value, masked, interactive }: { value: string; masked: string; interactive: boolean }) {
  // The exact revealed value is remembered, not just its position in a changing message.
  const [revealed, reveal] = useState<string | null>(null)
  const shown = interactive && revealed === value
  const label = t(shown ? 'CredentialText.hide' : 'CredentialText.show')
  return (
    <span className="credential-display">
      <span className="credential-value">{shown ? value : masked}</span>
      {interactive && <button type="button" className="credential-toggle" aria-label={label} data-tooltip={label} aria-pressed={shown} onClick={() => reveal(shown ? null : value)}>
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
          <circle cx="12" cy="12" r="2.5" />
          {shown && <path d="m3 3 18 18" />}
        </svg>
      </button>}
    </span>
  )
}

export function CredentialText({ text, plain = (value) => value, interactive = true }: { text: string; plain?: (value: string) => ReactNode; interactive?: boolean }) {
  return credentialParts(text).map((part, index) => part.kind === 'text'
    ? <Fragment key={index}>{plain(part.text)}</Fragment>
    : <HiddenValue key={index} value={part.text} masked={part.masked} interactive={interactive} />)
}
