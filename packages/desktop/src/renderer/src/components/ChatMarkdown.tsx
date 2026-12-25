// Modified for Curia; see MODIFICATIONS.md.
import { t, tr } from '../i18n'
import { createContext, useContext, useState, type MouseEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import Markdown, { defaultUrlTransform, type Components, type ExtraProps } from 'react-markdown'
import rehypeHighlight from 'rehype-highlight'
import rehypeKatex from 'rehype-katex'
import remarkMath from 'remark-math'
import { remarkPlugins } from '../markdown-syntax'
import { remarkChatLinks } from '../markdown-links'
import { normalizeMarkdownMath } from '../markdown-math'
import { perform, showError, useCore, useFindFileSupported } from '../core-store'
import { canRevealFile, revealFile } from '../desktop-bridge'
import { fileCandidates, fileReference, isAbsolutePath, isImagePath, linkTarget, namedFolders, previewUrl, type FileReference, type LinkTarget } from '../file-links'
import { CopyButton } from './CopyButton'
import { ChatCodeRun, ChatRunnable } from './ChatCodeRun'
import { ChatDiagram } from './ChatDiagram'
import { blockCommand } from '../code-commands'
import { FILE_MANAGER, showChatFile, useFilePreviewSupported } from '../file-actions'
import { useChatFiles } from './ChatContextMenu'
import { ImageViewer, type ViewerImage } from './ImageViewer'
import { ExternalIcon } from './icons'
import { codexVisualizations, conversationReferenceId } from '@antumi/protocol'
import { ConversationReferenceLink } from './ConversationReferenceLink'
import { usePreferences } from '../preferences'
import { openWebPage } from '../browser-state'
import { MarkdownSurface } from './MarkdownSurface'
import { ChatVisualization, type VisualizationScope } from './ChatVisualization'
import { knownNamedFolders, rememberNamedFolders } from '../chat-link-roots'

// The folders a conversation works in, the primary first: where a file a reply names is looked for.
export const ChatRoots = createContext<readonly string[]>([])
// Folders a reply itself names in code (it read files from there), where a file it names beside
// them may also be found when it is not under the conversation's folders.
export const ChatNamedRoots = createContext<readonly string[]>([])

// Files open in the chat inspector; outside a chat, or on older cores, they are revealed.
function FileLink({ reference, code = true, children }: { reference: FileReference; code?: boolean; children: ReactNode }) {
  const roots = useContext(ChatRoots)
  const named = useContext(ChatNamedRoots)
  const searchable = useFindFileSupported()
  const scope = useChatFiles()
  const supported = useFilePreviewSupported()
  const candidates = fileCandidates(reference.path, roots.length ? roots : named)
  if ((!canRevealFile() && !(scope && supported)) || candidates.length === 0) return code ? <code>{children}</code> : <>{children}</>
  // A reply from a former workspace must keep resolving relative paths there.
  const target = scope && roots !== scope.roots && candidates.length === 1 ? { ...reference, path: candidates[0]! } : reference
  const reveal = async () => {
    if (scope) return showChatFile(scope, target, named)
    if (await revealFile(candidates)) return
    const search = [...new Set([...roots, ...named])]
    const found = searchable && search.length > 0 && !isAbsolutePath(reference.path)
      ? await perform((rpc) => rpc.call('projects.findFile', { roots: search, path: reference.path }))
      : null
    if (found && found.length > 0 && await revealFile(found)) return
    showError(t('ChatMarkdown.fileNotFound', { value1: reference.path }))
  }
  return (
    <button
      type="button"
      className={code ? 'chat-file-link' : 'chat-link'}
      title={scope && supported ? t('ChatMarkdown.preview', { value1: reference.path, value2: reference.line ? `:${reference.line}` : '' }) : t('ChatMarkdown.showIn', { FILE_MANAGER: FILE_MANAGER(), value2: reference.path })}
      data-file-path={target.path}
      data-file-line={reference.line ?? undefined}
      onClick={() => void reveal()}
    >
      {code ? <code>{children}</code> : children}
    </button>
  )
}

export type LocalImage = { path: string; src: string }

// An image file a reply names, read through main's preview protocol: one with an absolute path, or
// a relative one under the conversation's primary folder, where the agent works.
function localImage(target: LinkTarget | null, roots: readonly string[]): LocalImage | null {
  if (target?.kind !== 'file' || !isImagePath(target.path) || !canRevealFile()) return null
  const [path] = fileCandidates(target.path, roots)
  return path && isAbsolutePath(path) ? { path, src: previewUrl(path) } : null
}

function viewerImage(image: LocalImage): ViewerImage {
  return { id: image.src, name: image.path, width: 0, height: 0, src: image.src }
}

// The viewer is a modal of its own; portaled, it never ends up inside the paragraph that opened it.
export function LocalImageViewer({ images, index, onIndex, onClose }: {
  images: readonly LocalImage[]
  index: number
  onIndex: (index: number) => void
  onClose: () => void
}) {
  return createPortal(<ImageViewer images={images.map(viewerImage)} index={index} onIndex={onIndex} onClose={onClose} />, document.body)
}

function LocalImageStrip({ images }: { images: readonly LocalImage[] }) {
  const [viewing, setViewing] = useState<number | null>(null)
  const [missing, setMissing] = useState<ReadonlySet<string>>(new Set())
  return (
    <span className="chat-images chat-reply-images">
      {images.map((image, index) =>
        missing.has(image.src) ? (
          <span key={image.src} className="muted chat-image-missing" title={image.path}>{tr('ChatMarkdown.imageIsNoLongerAvailable', { value1: image.path.split(/[\\/]/).at(-1) })}</span>
        ) : (
          <span key={image.src} className="chat-image">
            <button type="button" className="chat-image-button" data-file-path={image.path} title={image.path} aria-label={t('ChatMarkdown.viewImage', { value1: image.path })} onClick={() => setViewing(index)}>
              <img src={image.src} alt="" draggable={false} onError={() => setMissing((current) => new Set(current).add(image.src))} />
            </button>
          </span>
        )
      )}
      {viewing !== null && <LocalImageViewer images={images} index={viewing} onIndex={setViewing} onClose={() => setViewing(null)} />}
    </span>
  )
}

function ImageLink({ image, children }: { image: LocalImage; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className="chat-link" data-file-path={image.path} title={t('ChatMarkdown.viewImage', { value1: image.path })} onClick={() => setOpen(true)}>
        {children}
      </button>
      {open && <LocalImageViewer images={[image]} index={0} onIndex={() => {}} onClose={() => setOpen(false)} />}
    </>
  )
}

// Web links open in the app's own browser panel; modifier-click still hands off to the system one.
function webLinkClick(href: string) {
  return (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
    event.preventDefault()
    void openWebPage(href)
  }
}

// Web links open in the browser, text files in the inspector, images in the viewer.
function ChatLink({ href, title, className, children }: { href?: string; title?: string; className?: string; children: ReactNode }) {
  const roots = useContext(ChatRoots)
  const conversationId = href ? conversationReferenceId(href) : null
  if (conversationId) return <ConversationReferenceLink id={conversationId}>{children}</ConversationReferenceLink>
  const target = href ? linkTarget(href) : null
  const image = localImage(target, roots)
  if (image) return <ImageLink image={image}>{children}</ImageLink>
  if (target?.kind === 'file') return <FileLink reference={target} code={false}>{children}</FileLink>
  const standalone = className?.split(' ').includes('chat-link-standalone')
  return <a href={href} title={title ?? href} className={className} target="_blank" rel="noreferrer" onClick={href ? webLinkClick(href) : undefined}>{standalone ? <><span className="chat-web-link-label">{children}</span><ExternalIcon /></> : children}</a>
}

// An image a reply embeds. One on this machine is shown; one on the web is not fetched, which would
// tell its server the reply was read, but offered as a link.
function ReplyImage({ src, alt }: { src?: string; alt?: string }) {
  const roots = useContext(ChatRoots)
  const target = src ? linkTarget(src) : null
  const image = localImage(target, roots)
  if (image) return <LocalImageStrip images={[image]} />
  if (target?.kind === 'web') return <a href={target.href} title={target.href} target="_blank" rel="noreferrer" onClick={webLinkClick(target.href)}>{tr('ChatMarkdown.image', { value1: alt || target.href })}</a>
  return <>{alt}</>
}

type HastElement = NonNullable<ExtraProps['node']>
type HastChild = HastElement['children'][number]

// Code is coloured by its fence's language; one highlight.js does not know stays plain.
const rehypePlugins = [rehypeHighlight, rehypeKatex]
// Math still typesets while a reply streams (only syntax highlighting waits for the end).
const katexOnly = [rehypeKatex]
const chatRemarkPlugins = [...remarkPlugins, remarkMath, remarkChatLinks]

// Whether the text is final: a reply still streaming draws no diagram, it would redraw at every delta.
const ChatSettled = createContext(true)

function textOf(node: HastElement | HastChild): string {
  if (node.type === 'text') return node.value
  return 'children' in node ? node.children.map(textOf).join('') : ''
}

// Blocks show their own linked images; a paragraph or list item looks only at its inline content.
const BLOCKS = new Set(['p', 'ul', 'ol', 'pre', 'blockquote', 'table', 'div'])

// The images a paragraph's links lead to, shown under it, so the link keeps its place in the sentence.
function LinkedImages({ node }: { node: HastElement | undefined }) {
  const roots = useContext(ChatRoots)
  const found = new Map<string, LocalImage>()
  const walk = (element: HastElement) => {
    for (const child of element.children) {
      if (child.type !== 'element' || BLOCKS.has(child.tagName)) continue
      const href = child.properties.href
      const image = child.tagName === 'a' && typeof href === 'string' ? localImage(linkTarget(href), roots) : null
      if (image) found.set(image.src, image)
      walk(child)
    }
  }
  if (node) walk(node)
  return found.size > 0 ? <LocalImageStrip images={[...found.values()]} /> : null
}

// react-markdown drops what it cannot tell is safe, a.ts:12 and file:// among it; a file is shown
// by Curia rather than followed, so its link is kept, as is a note's, which main opens in Obsidian.
function urlTransform(url: string, windowsPaths: boolean): string {
  if (conversationReferenceId(url)) return url
  const kind = linkTarget(url)?.kind
  if (kind === 'file') {
    // Some replies put a bare drive path in a Markdown link with the leading slash of a file URL.
    return windowsPaths ? url.replace(/^\/(?=[a-z](?::|%3a)[\\/])/i, '') : url
  }
  return kind === 'app' ? url : defaultUrlTransform(url)
}

function languageOf(code: HastElement | undefined): string | null {
  const classes = code?.properties.className
  const fence = Array.isArray(classes) ? classes.map(String).find((name) => name.startsWith('language-')) : undefined
  return fence ? fence.slice('language-'.length) : null
}

// A GitHub alert's kind is assigned by markdown-syntax; its visible label is translated here so
// English replies do not show the Chinese labels the stylesheet used to hard-code.
function alertLabel(kind: unknown): string | undefined {
  switch (kind) {
    case 'note': return t('ChatMarkdown.alertNote')
    case 'tip': return t('ChatMarkdown.alertTip')
    case 'important': return t('ChatMarkdown.alertImportant')
    case 'warning': return t('ChatMarkdown.alertWarning')
    case 'caution': return t('ChatMarkdown.alertCaution')
    default: return undefined
  }
}

// Raw HTML in a reply stays text (react-markdown does not render it without rehype-raw). A web link
// opens a new window, which main hands to the browser for http(s) and refuses otherwise; a file's
// link and image are Curia's to show. A code block carries its language and a copy button above it.
const PLAIN_TEXT_LANGUAGES = new Set(['text', 'plaintext', 'txt'])
// A plain-text fence carries formulas agents wrote by hand: 10^6, cm^(-1), ^{14}C, x^n. Draw the
// exponent as a real superscript; the raw caret text stays on the block for copying.
const EXPONENT = /\^(?:\(([^()\n]+)\)|\{([^{}\n]+)\}|([+-]?[0-9]+)|([A-Za-z]))/g
function PlainFormula({ text }: { text: string }) {
  const parts: ReactNode[] = []
  let last = 0
  for (const match of text.matchAll(EXPONENT)) {
    const at = match.index ?? 0
    if (at > last) parts.push(text.slice(last, at))
    const exponent = (match[1] ?? match[2] ?? match[3] ?? match[4] ?? '').replace(/-/g, '−')
    parts.push(<sup key={at}>{exponent}</sup>)
    last = at + match[0].length
  }
  if (last < text.length) parts.push(text.slice(last))
  return <>{parts}</>
}

const components: Components = {
  a: ({ node: _node, href, title, className, children }) => <ChatLink href={href} title={title} className={className}>{children}</ChatLink>,
  img: ({ node: _node, src, alt }) => <ReplyImage src={typeof src === 'string' ? src : undefined} alt={alt} />,
  p: ({ node, ...props }) => (
    <>
      <p {...props} />
      <LinkedImages node={node} />
    </>
  ),
  li: ({ node, children, ...props }) => (
    <li {...props}>
      {children}
      <LinkedImages node={node} />
    </li>
  ),
  // An alert carries its localized type name for the stylesheet's ::before rule; a plain quote has
  // no data-alert and gets no label.
  blockquote: ({ node, ...props }) => (
    <blockquote {...props} data-alert-label={alertLabel(node?.properties.dataAlert)} />
  ),
  // Inline code is a string with no newline and no language; a block's always ends in one.
  code: ({ node: _node, className, children, ...props }) => {
    const reference = !className && typeof children === 'string' && !children.includes('\n') ? fileReference(children) : null
    if (reference) return <FileLink reference={reference}>{children}</FileLink>
    // A chat code chip carrying Chinese is read as prose: keep its Latin and Chinese on the same face.
    const prose = !className && typeof children === 'string' && !children.includes('\n') && /[\u2E80-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFFEF]/.test(children)
    return <code className={[className, prose ? 'chat-inline-prose' : ''].filter(Boolean).join(' ') || undefined} {...props}>{children}</code>
  },
  pre: ({ node, ...props }) => {
    const code = node?.children.find((child): child is HastElement => child.type === 'element' && child.tagName === 'code')
    const language = languageOf(code)
    const text = code ? textOf(code) : ''
    const command = blockCommand(language, text)
    if (language === 'mermaid') return <SettledDiagram source={text} code={<pre {...props} />} />
    // Lower-cased on the wrapper: text-like fences are set in the reading face (styles.css).
    const plain = language !== null && PLAIN_TEXT_LANGUAGES.has(language.toLowerCase())
    return (
      <div className="chat-code" data-language={(language ?? '').toLowerCase() || undefined}>
        <div className="chat-code-header">
          <span className="chat-code-language">{language ?? ''}</span>
          <span className="chat-code-actions">
            {command && <ChatCodeRun command={command} />}
            <CopyButton text={text.replace(/\n$/, '')} label={t('ChatContextMenu.copyCode')} />
          </span>
        </div>
        <pre className="code__pre" {...props}>{plain ? <code><PlainFormula text={text} /></code> : props.children}</pre>
      </div>
    )
  }
}

function SettledDiagram({ source, code }: { source: string; code: ReactNode }) {
  return useContext(ChatSettled) ? <ChatDiagram source={source} code={code} /> : <div className="chat-code"><div className="chat-code-header"><span className="chat-code-language">mermaid</span></div>{code}</div>
}

// A reply still streaming is left uncoloured: it would be highlighted again at every delta.
// runnable: its shell blocks may be run in the conversation's terminal (see ChatRunScope).
export function ChatMarkdown({ text, highlight = true, runnable = false, visualization }: { text: string; highlight?: boolean; runnable?: boolean; visualization?: VisualizationScope }) {
  const theme = usePreferences((state) => state.markdownTheme)
  const packs = usePreferences((state) => state.markdownThemePacks)
  const windowsPaths = useCore((state) => state.rpc?.home?.windows) ?? (globalThis.window?.antumi?.platform === 'win32')
  const scope = useChatFiles()
  const discovered = namedFolders(text)
  // Remember only once a reply has settled, so prefixes of a path streaming in do not fill the list.
  if (scope && highlight) rememberNamedFolders(scope.conversationId, discovered)
  const named = [...new Set([...discovered, ...(scope ? knownNamedFolders(scope.conversationId) : [])])]
  return (
    <ChatNamedRoots.Provider value={named}>
      <MarkdownSurface theme={theme} packs={packs}>
        <ChatRunnable.Provider value={runnable}>
          <ChatSettled.Provider value={highlight}>
            {(visualization ? codexVisualizations(text, !highlight) : [{ kind: 'markdown' as const, text }]).map((part, index) => part.kind === 'visualization' && visualization
              ? <ChatVisualization key={`${index}:${part.reference.path}`} scope={visualization} reference={part.reference} />
              : part.kind === 'markdown' ? <Markdown key={index} remarkPlugins={chatRemarkPlugins} rehypePlugins={highlight ? rehypePlugins : katexOnly} components={components} urlTransform={(url) => urlTransform(url, windowsPaths)}>{normalizeMarkdownMath(part.text)}</Markdown> : null)}
          </ChatSettled.Provider>
        </ChatRunnable.Provider>
      </MarkdownSurface>
    </ChatNamedRoots.Provider>
  )
}
