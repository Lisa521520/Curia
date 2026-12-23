// Modified for Curia; see MODIFICATIONS.md.
import { Fragment } from 'react'
import { conversationReferenceParts, validChatReferences, type ChatReference } from '@antumi/protocol'
import { textLinks } from '../text-links'
import { absolutePaths, namedFolders } from '../file-links'
import { rememberNamedFolders } from '../chat-link-roots'
import { canRevealFile, revealFile } from '../desktop-bridge'
import { showChatFile, type ChatFileScope } from '../file-actions'
import { t } from '../i18n'
import { ConversationReferenceLink } from './ConversationReferenceLink'
import { ChatReferenceLink, LinkMark } from './ChatReference'
import { useChatFiles } from './ChatContextMenu'
import { CredentialText } from './CredentialText'
import { credentialParts } from '../credential-display'

// Keep user prose literal, with web addresses, local paths and references drawn as chips that open them.
export function ChatUserText({ text, references }: { text: string; references?: readonly ChatReference[] }) {
  const scope = useChatFiles()
  // The user may paste a folder path to ask about it; replies that name a file from there can use it too.
  if (scope) rememberNamedFolders(scope.conversationId, namedFolders(text))
  const parts = []
  let at = 0
  for (const [index, reference] of validChatReferences(text, references).entries()) {
    parts.push(<LiteralText key={`text:${index}`} text={text.slice(at, reference.start)} scope={scope} />)
    parts.push(<ChatReferenceLink key={`reference:${index}`} target={reference.target} />)
    at = reference.end
  }
  parts.push(<LiteralText key="tail" text={text.slice(at)} scope={scope} />)
  return parts
}

function LiteralText({ text, scope }: { text: string; scope: ChatFileScope | null }) {
  // Parse app-owned links before masking their titles, so a credential within the label
  // cannot split the link syntax and turn a conversation reference into plain text.
  return conversationReferenceParts(text).map((reference, index) => {
    if (reference.kind === 'conversation') return <ConversationReferenceLink key={index} id={reference.id}>{reference.title}</ConversationReferenceLink>
    return <Fragment key={index}>{literalParts(reference.text, scope)}</Fragment>
  })
}

// A path in the user's own prose opens like a file named in a reply: a folder in the files panel, a
// file in its preview.
function UserPathLink({ path, scope }: { path: string; scope: ChatFileScope | null }) {
  return (
    <button
      type="button"
      className="chat-file-link"
      title={t('ChatMarkdown.preview', { value1: path, value2: '' })}
      data-file-path={path}
      onClick={() => {
        if (scope) void showChatFile(scope, { path, line: null })
        else if (canRevealFile()) void revealFile([path])
      }}
    >
      <code>{path}</code>
    </button>
  )
}

type LiteralRange = { start: number; end: number; href?: string; path?: string }

function literalParts(text: string, scope: ChatFileScope | null) {
  // Identify the complete credential ranges before deciding which URLs can be chips.
  // Links intersecting a masked value stay in the literal segment, so neither private-key
  // blocks nor a credential URL is split apart and a truncated address never becomes clickable.
  let offset = 0
  const secrets = credentialParts(text).flatMap((part) => {
    const start = offset
    offset += part.text.length
    return part.kind === 'credential' ? [{ start, end: offset }] : []
  })
  const ranges: LiteralRange[] = []
  let at = 0
  for (const part of textLinks(text)) {
    if (part.kind === 'link') ranges.push({ start: at, end: at + part.href.length, href: part.href })
    at += part.kind === 'text' ? part.text.length : part.href.length
  }
  for (const each of absolutePaths(text)) ranges.push({ start: each.start, end: each.end, path: each.path })
  ranges.sort((a, b) => a.start - b.start || b.end - a.end)
  const linkable = scope !== null || canRevealFile()
  const result = []
  let last = 0
  for (const range of ranges) {
    if (range.start < last) continue
    if (secrets.some((secret) => secret.start < range.end && range.start < secret.end)) continue
    if (range.start > last) result.push(<CredentialText key={last} text={text.slice(last, range.start)} />)
    if (range.href) result.push(<LinkMark key={range.start} href={range.href} />)
    else if (linkable && range.path) result.push(<UserPathLink key={range.start} path={range.path} scope={scope} />)
    else result.push(<CredentialText key={range.start} text={text.slice(range.start, range.end)} />)
    last = range.end
  }
  if (last < text.length) result.push(<CredentialText key={last} text={text.slice(last)} />)
  return result
}
