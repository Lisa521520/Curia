// Modified for Curia; see MODIFICATIONS.md.
import { Fragment } from 'react'
import { conversationReferenceParts, validChatReferences, type ChatReference } from '@antumi/protocol'
import { textLinks } from '../text-links'
import { ConversationReferenceLink } from './ConversationReferenceLink'
import { ChatReferenceLink, LinkMark } from './ChatReference'
import { CredentialText } from './CredentialText'
import { credentialParts } from '../credential-display'

// Keep user prose literal, with web addresses and references drawn as chips that open them.
export function ChatUserText({ text, references }: { text: string; references?: readonly ChatReference[] }) {
  const parts = []
  let at = 0
  for (const [index, reference] of validChatReferences(text, references).entries()) {
    parts.push(<LiteralText key={`text:${index}`} text={text.slice(at, reference.start)} />)
    parts.push(<ChatReferenceLink key={`reference:${index}`} target={reference.target} />)
    at = reference.end
  }
  parts.push(<LiteralText key="tail" text={text.slice(at)} />)
  return parts
}

function LiteralText({ text }: { text: string }) {
  // Parse app-owned links before masking their titles, so a credential within the label
  // cannot split the link syntax and turn a conversation reference into plain text.
  return conversationReferenceParts(text).map((reference, index) => {
    if (reference.kind === 'conversation') return <ConversationReferenceLink key={index} id={reference.id}>{reference.title}</ConversationReferenceLink>
    return <Fragment key={index}>{literalParts(reference.text)}</Fragment>
  })
}

function literalParts(text: string) {
  // Identify the complete credential ranges before deciding which URLs can be chips.
  // Links intersecting a masked value stay in the literal segment, so neither private-key
  // blocks nor a credential URL is split apart and a truncated address never becomes clickable.
  let offset = 0
  const secrets = credentialParts(text).flatMap((part) => {
    const start = offset
    offset += part.text.length
    return part.kind === 'credential' ? [{ start, end: offset }] : []
  })
  const result = []
  let at = 0, literalStart = 0, secret = 0
  for (const part of textLinks(text)) {
    const start = at
    at += part.kind === 'text' ? part.text.length : part.href.length
    if (part.kind !== 'link') continue
    while (secrets[secret] && secrets[secret]!.end <= start) secret++
    const range = secrets[secret]
    if (range && range.start < at) continue
    if (start > literalStart) result.push(<CredentialText key={literalStart} text={text.slice(literalStart, start)} />)
    result.push(<LinkMark key={start} href={part.href} />)
    literalStart = at
  }
  if (literalStart < text.length) result.push(<CredentialText key={literalStart} text={text.slice(literalStart)} />)
  return result
}
