// Modified for Curia; see MODIFICATIONS.md.
import { useLayoutEffect, useRef, useState, type ClipboardEvent, type DragEvent, type RefObject } from 'react'
import type { EditorView } from '@codemirror/view'
import { ATTACHMENT_CHUNK_BYTES, IMAGE_MIME_TYPES, MAX_ATTACHMENT_BYTES } from '@antumi/protocol'
import { bytesToBase64 } from './base64'
import { CLIPBOARD_TYPE, heldPastePath, isHeldPaste, pathTarget, placeTargets, shiftMentions, type Mention, type MentionedText, type MentionTarget } from './chat-mentions'
import { useCore } from './core-store'
import { canPathFiles, pathForFile, putDropped } from './desktop-bridge'
import { t } from './i18n'
import { beginComposerWork, finishComposerWork, useComposerPending } from './composer-drafts'

// Past this many characters a paste goes to the agent as a file it reads rather than in the
// message: an agent takes only so much in one message, and the input stays readable.
export const PASTE_AS_FILE_CHARS = 4000

export function pastedLines(text: string): number {
  return text.replace(/\r?\n$/, '').split(/\r\n|\r|\n/).length
}

// The text kept by core as a file of the conversation's, as the input shows it; null where it was not.
async function keepPastedText(conversationId: string, text: string): Promise<MentionTarget | null> {
  const bytes = new TextEncoder().encode(text)
  const { rpc } = useCore.getState()
  if (!rpc || bytes.byteLength > MAX_ATTACHMENT_BYTES) return null
  try {
    const { uploadId } = await rpc.call('attachments.begin', { size: bytes.byteLength })
    for (let offset = 0; offset < bytes.byteLength; offset += ATTACHMENT_CHUNK_BYTES) {
      await rpc.call('attachments.append', { uploadId, offset, data: bytesToBase64(bytes.subarray(offset, offset + ATTACHMENT_CHUNK_BYTES)) })
    }
    const { path } = await rpc.call('attachments.commitText', { uploadId, conversationId })
    return { kind: 'file', path, relative: null, pasted: { lines: pastedLines(text) } }
  } catch {
    return null
  }
}

// A draft's long pastes, by the stand-in path their mention carries until its conversation exists.
// Not saved with the draft: one reloaded without them is caught before it goes (lostPastes).
const held = new Map<string, string>()

export function holdPaste(text: string): MentionTarget {
  const path = heldPastePath(crypto.randomUUID())
  held.set(path, text)
  return { kind: 'file', path, relative: null, pasted: { lines: pastedLines(text) } }
}

export function lostPastes(value: MentionedText): boolean {
  return value.mentions.some(({ target }) => target.kind === 'file' && isHeldPaste(target) && !held.has(target.path))
}

// The draft's held pastes kept for the conversation now made for it. One core did not keep goes in
// as the text it was, so nothing pasted is lost.
export async function keepHeldPastes(conversationId: string, value: MentionedText): Promise<MentionedText> {
  let text = ''
  let at = 0
  let failed = false
  const mentions: Mention[] = []
  for (const mention of [...value.mentions].sort((a, b) => a.start - b.start)) {
    text += value.text.slice(at, mention.start)
    at = mention.end
    const { target } = mention
    const pasted = target.kind === 'file' && isHeldPaste(target) ? held.get(target.path) : undefined
    const kept = pasted === undefined ? target : await keepPastedText(conversationId, pasted)
    if (target.kind === 'file') held.delete(target.path)
    if (kept) {
      const shown = value.text.slice(mention.start, mention.end)
      mentions.push({ start: text.length, end: text.length + shown.length, target: kept })
      text += shown
    } else {
      failed = true
      text += pasted ?? ''
    }
  }
  if (failed) useCore.setState({ error: t('composerFiles.pasteKeptAsText') })
  return { text: text + value.text.slice(at), mentions }
}

const isImage = (file: File) => IMAGE_MIME_TYPES.some((type) => type === file.type)

// Files dropped on the composer and long pastes. Images go to `addImages` where the agent takes
// them; any other file or folder becomes a mention of its path, where the drop landed. A long paste
// becomes a mention of the file core keeps it in; the message waits for it (`pasting`). A draft
// (no `conversationId` yet) holds it instead, for keepHeldPastes once the conversation is made.
export function useComposerFiles({ conversationId, draftId, cwd, input, setValue, addImages, images, mentions, pastes, readOnly }: {
  conversationId: string | null
  // Undefined means the independent historical-message editor, not the ordinary composer.
  draftId?: string | null
  cwd: string | null
  input: RefObject<EditorView | null>
  setValue: (change: (current: MentionedText) => MentionedText) => void
  addImages: (files: File[]) => void
  images: boolean
  mentions: boolean
  pastes: boolean
  readOnly: boolean
}) {
  const [localPasting, setLocalPasting] = useState(0)
  const pending = useComposerPending(draftId)
  const pasting = draftId === undefined ? localPasting : pending.pasting
  const caret = useRef<number | null>(null)
  useLayoutEffect(() => {
    if (caret.current === null || !input.current) return
    input.current.dispatch({ selection: { anchor: Math.min(caret.current, input.current.state.doc.length) } })
    caret.current = null
  })

  const place = (targets: readonly MentionTarget[], at: number | null) => {
    const selection = input.current?.state.selection.main
    setValue((current) => {
      const from = Math.min(at ?? selection?.from ?? current.text.length, current.text.length)
      const to = at === null ? Math.min(selection?.to ?? from, current.text.length) : from
      const placed = placeTargets(current, from, to, targets)
      caret.current = placed.caret
      return placed.value
    })
    input.current?.focus()
  }

  // The asynchronous operation is owned by its original draft, not by the editor that happened to
  // start it. Use the caret if that editor is still mounted and current; otherwise append without
  // disturbing the editor of another conversation.
  const beginPasting = () => {
    if (draftId === undefined) { setLocalPasting((count) => count + 1); return null }
    return beginComposerWork(draftId, 'pasting', 1)
  }
  const finishPasting = (work: ReturnType<typeof beginPasting>, targets: readonly MentionTarget[], fallback?: string) => {
    if (!work) {
      setLocalPasting((count) => count - 1)
      const view = input.current
      if (!view) return
      if (targets.length) return place(targets, null)
      if (fallback !== undefined) {
        const { from, to } = view.state.selection.main
        view.dispatch({ changes: { from, to, insert: fallback }, selection: { anchor: from + fallback.length }, userEvent: 'input.paste' })
      }
      return
    }
    const view = input.current
    const accepted = finishComposerWork(work, (draft) => {
      if (!targets.length && fallback === undefined) return draft
      const selection = view?.state.doc.toString() === draft.text ? view.state.selection.main : null
      const from = selection?.from ?? draft.text.length
      const to = selection?.to ?? from
      if (targets.length) {
        const placed = placeTargets(draft, from, to, targets)
        if (view) caret.current = placed.caret
        return { ...draft, ...placed.value }
      }
      const text = draft.text.slice(0, from) + fallback + draft.text.slice(to)
      const at = from + (fallback?.length ?? 0)
      if (view) caret.current = at
      return { ...draft, text, mentions: shiftMentions(draft.mentions, draft.text, text, at) }
    })
    if (accepted && view?.hasFocus) view.focus()
  }

  const onPasteCapture = (event: ClipboardEvent) => {
    const data = event.clipboardData
    if (!pastes || readOnly || event.defaultPrevented || data.types.includes(CLIPBOARD_TYPE)) return
    const text = data.getData('text/plain')
    if (text.length <= PASTE_AS_FILE_CHARS) return
    event.preventDefault()
    if (conversationId === null) return place([holdPaste(text)], null)
    const work = beginPasting()
    void keepPastedText(conversationId, text).then((target) => {
      if (target) return finishPasting(work, [target])
      // Nothing pasted is lost: it goes in as the text it was.
      useCore.setState({ error: t('composerFiles.pasteKeptAsText') })
      finishPasting(work, [], text)
    })
  }

  const onDragOver = (event: DragEvent) => {
    if ((images || mentions) && event.dataTransfer.types.includes('Files')) event.preventDefault()
  }

  // Whether anything was taken: what was not stays with the event it came in. A backend with no
  // path to this machine's files (a server) gets them put there first (docs/REMOTE.md), and they
  // come in at the caret once they are.
  const take = (entries: readonly { file: File; directory: boolean }[], at: () => number | null): boolean => {
    const pictures = images ? entries.filter((entry) => !entry.directory && isImage(entry.file)).map((entry) => entry.file) : []
    const targets: MentionTarget[] = []
    const puts: Promise<MentionTarget | null>[] = []
    for (const entry of mentions ? entries : []) {
      if (pictures.includes(entry.file)) continue
      const kind = entry.directory ? 'directory' : 'file'
      const path = pathForFile(entry.file)
      const put = path ? null : putDropped(entry.file)
      if (path) targets.push(pathTarget(path, kind, cwd))
      else if (put) puts.push(put.then((answer) => {
        if ('path' in answer) return pathTarget(answer.path, kind, cwd)
        useCore.setState({ error: answer.error })
        return null
      }, () => {
        useCore.setState({ error: t('DiscussionAttachments.cannotAttachFile') })
        return null
      }))
    }
    if (pictures.length === 0 && targets.length === 0 && puts.length === 0) return false
    if (pictures.length > 0) addImages(pictures)
    if (targets.length > 0) place(targets, at())
    if (puts.length > 0) {
      const work = beginPasting()
      void Promise.all(puts).then((answers) => {
        const put = answers.filter((target): target is MentionTarget => target !== null)
        finishPasting(work, put)
      })
    }
    return true
  }

  // In capture, before the input's own drop, which would put a file's text in.
  const onDropCapture = (event: DragEvent) => {
    if (readOnly) return
    const dropped = [...event.dataTransfer.items].flatMap((item) => {
      const file = item.kind === 'file' ? item.getAsFile() : null
      return file ? [{ file, directory: item.webkitGetAsEntry()?.isDirectory ?? false }] : []
    })
    if (take(dropped, () => input.current?.posAtCoords({ x: event.clientX, y: event.clientY }, false) ?? null)) event.preventDefault()
  }

  // Files from the ＋ menu's picker, taken as a drop is, at the caret.
  const addPicked = (picked: readonly File[]) => {
    if (!readOnly) take(picked.map((file) => ({ file, directory: false })), () => null)
  }

  return { pasting, onPasteCapture, onDragOver, onDropCapture, addPicked, picksFiles: mentions && canPathFiles() }
}
