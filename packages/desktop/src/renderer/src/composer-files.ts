// Modified for Curia; see MODIFICATIONS.md.
import { useLayoutEffect, useRef, type ClipboardEvent, type DragEvent, type RefObject } from 'react'
import type { EditorView } from '@codemirror/view'
import type { ChangeDesc } from '@codemirror/state'
import { ATTACHMENT_CHUNK_BYTES, IMAGE_MIME_TYPES, MAX_ATTACHMENT_BYTES } from '@antumi/protocol'
import { bytesToBase64 } from './base64'
import { CLIPBOARD_TYPE, heldPastePath, isHeldPaste, pathTarget, placeTargets, readMentionedText, shiftMentions, type Mention, type MentionedText, type MentionTarget } from './chat-mentions'
import { useCore } from './core-store'
import { canPathFiles, pathForFile, putDropped } from './desktop-bridge'
import { t } from './i18n'
import { beginComposerWork, draftReferencesFile, finishComposerWork, subscribeComposerDrafts, useComposerPending, type ComposerDraft } from './composer-drafts'
import { beginEditPaste, editReferencesFile } from './message-edits'

// Past this many characters a paste goes to the agent as a file it reads rather than in the
// message: an agent takes only so much in one message, and the input stays readable.
export const PASTE_AS_FILE_CHARS = 4000

// A pending paste follows document edits, never a later selection. If its original selection
// was edited in the meantime, insert beside the new text without deleting any of it.
type PasteRange = { from: number; to: number }
const pendingRanges = new WeakMap<EditorView, Set<PasteRange>>()

export function mapPasteRange(range: PasteRange, changes: ChangeDesc): PasteRange {
  let replace = range.from < range.to
  changes.iterChangedRanges((from, to) => {
    if (from < range.to && to > range.from) replace = false
  })
  const from = changes.mapPos(range.from, replace ? 1 : -1)
  return { from, to: replace ? changes.mapPos(range.to, -1) : from }
}

export function mapPendingPastes(view: EditorView, changes: ChangeDesc): void {
  pendingRanges.get(view)?.forEach((range) => Object.assign(range, mapPasteRange(range, changes)))
}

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

export function isLostPaste(target: MentionTarget): boolean {
  return target.kind === 'file' && isHeldPaste(target) && !held.has(target.path)
}

export function lostPastes(value: MentionedText): boolean {
  return value.mentions.some(({ target }) => isLostPaste(target))
}

export function hasHeldPastes(value: MentionedText): boolean {
  return value.mentions.some(({ target }) => isHeldPaste(target))
}

export function temporaryPasteTexts(value: MentionedText): string[] {
  return value.mentions.flatMap(({ target }) => {
    const text = target.kind === 'file' && isHeldPaste(target) ? held.get(target.path) : undefined
    return text === undefined ? [] : [text]
  })
}

// Keep the guard active across page changes. Only a boolean crosses into the main process.
export function watchTemporaryPastes(change: (active: boolean) => void): () => void {
  let previous: boolean | undefined
  const sync = () => {
    const active = [...held.keys()].some(draftReferencesFile)
    if (active !== previous) change(active)
    previous = active
  }
  sync()
  return subscribeComposerDrafts(sync)
}

export function releaseHeldPastes(value: MentionedText): void {
  for (const { target } of value.mentions) {
    if (target.kind === 'file' && isHeldPaste(target) && !draftReferencesFile(target.path) && !editReferencesFile(target.path)) held.delete(target.path)
  }
}

// User commands can move or repeat their arguments. Keep any temporary paste as an attachment
// until the new conversation exists instead of turning its private id into ordinary text.
export function expandedPastes(expanded: string, original: MentionedText): MentionedText {
  const mentions: Mention[] = []
  const seen = new Set<string>()
  for (const { target } of original.mentions) {
    if (target.kind !== 'file' || !isHeldPaste(target) || seen.has(target.path)) continue
    seen.add(target.path)
    for (let start = expanded.indexOf(target.path); start >= 0; start = expanded.indexOf(target.path, start + target.path.length)) {
      mentions.push({ start, end: start + target.path.length, target })
    }
  }
  return readMentionedText(expanded, mentions.sort((a, b) => a.start - b.start))
}

// The draft's held pastes kept for the conversation now made for it. One core did not keep goes in
// as the text it was, so nothing pasted is lost.
export async function keepHeldPastes(conversationId: string, value: MentionedText): Promise<MentionedText | null> {
  // A pasted copy may use the same id more than once. Snapshot before uploading, since the
  // original draft can be submitted in another view while this request is still in flight.
  const pending = new Map<string, string>()
  for (const { target } of value.mentions) {
    if (target.kind !== 'file' || !isHeldPaste(target)) continue
    const contents = held.get(target.path)
    if (contents === undefined) {
      useCore.setState({ error: t('composerFiles.pasteLost') })
      return null
    }
    pending.set(target.path, contents)
  }
  if (!pending.size) return value
  const uploaded = new Map<string, MentionTarget | null>()
  for (const [path, contents] of pending) {
    const target = await keepPastedText(conversationId, contents)
    if (target && isHeldPaste(target)) {
      useCore.setState({ error: t('composerFiles.pasteLost') })
      return null
    }
    uploaded.set(path, target)
  }
  let text = ''
  let at = 0
  let failed = false
  const mentions: Mention[] = []
  for (const mention of [...value.mentions].sort((a, b) => a.start - b.start)) {
    text += value.text.slice(at, mention.start)
    at = mention.end
    const { target } = mention
    const temporary = target.kind === 'file' && isHeldPaste(target)
    const kept = temporary ? uploaded.get(target.path) : target
    if (kept) {
      const shown = value.text.slice(mention.start, mention.end)
      mentions.push({ start: text.length, end: text.length + shown.length, target: kept })
      text += shown
    } else {
      failed = true
      if (temporary) text += pending.get(target.path)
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
export function useComposerFiles({ conversationId, draftId, editPasting, cwd, input, setValue, addImages, images, mentions, pastes, readOnly }: {
  conversationId: string | null
  // Undefined means the independent historical-message editor, not the ordinary composer.
  draftId?: string | null
  editPasting?: number
  cwd: string | null
  input: RefObject<EditorView | null>
  setValue: (change: (current: MentionedText) => MentionedText) => void
  addImages: (files: File[]) => void
  images: boolean
  mentions: boolean
  pastes: boolean
  readOnly: boolean
}) {
  const pending = useComposerPending(draftId)
  const pasting = editPasting ?? pending.pasting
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

  // The original draft owns the result. If its editor went away, append to that draft only.
  const beginPasting = () => {
    const editor = input.current
    const selection = editor?.state.selection.main
    const range = selection && { from: selection.from, to: selection.to }
    if (editor && range) {
      const ranges = pendingRanges.get(editor) ?? new Set<PasteRange>()
      ranges.add(range)
      pendingRanges.set(editor, ranges)
    }
    if (draftId === undefined) return { editor, range, finish: conversationId ? beginEditPaste(conversationId) : null }
    const work = beginComposerWork(draftId, 'pasting', 1)
    return { editor, range, finish: (change: (draft: ComposerDraft) => ComposerDraft) => finishComposerWork(work, change) }
  }
  const finishPasting = ({ editor, range, finish }: ReturnType<typeof beginPasting>, targets: readonly MentionTarget[], fallback?: string): boolean => {
    if (editor && range) pendingRanges.get(editor)?.delete(range)
    const view = input.current === editor ? editor : null
    const current = view?.state.selection.main
    const moveCaret = current && current.from === range?.from && current.to === range.to
    if (!finish) return false
    const accepted = finish((draft) => {
      if (!targets.length && fallback === undefined) return draft
      const selection = view?.state.doc.toString() === draft.text ? range : null
      const from = selection?.from ?? draft.text.length
      const to = selection?.to ?? from
      if (targets.length) {
        const placed = placeTargets(draft, from, to, targets)
        if (moveCaret) caret.current = placed.caret
        return { ...draft, ...placed.value }
      }
      const text = draft.text.slice(0, from) + fallback + draft.text.slice(to)
      const at = from + (fallback?.length ?? 0)
      if (moveCaret) caret.current = at
      return { ...draft, text, mentions: shiftMentions(draft.mentions, draft.text, text, at) }
    })
    if (accepted && view?.hasFocus) view.focus()
    return accepted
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
      if (target) finishPasting(work, [target])
      // A cancelled history edit or a discarded draft no longer receives the fallback.
      else if (finishPasting(work, [], text)) useCore.setState({ error: t('composerFiles.pasteKeptAsText') })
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
