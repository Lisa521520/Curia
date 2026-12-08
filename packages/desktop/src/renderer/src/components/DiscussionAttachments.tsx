import { useEffect, useState, type ClipboardEvent, type DragEvent } from 'react'
import { IMAGE_MIME_TYPES, MAX_CHAT_IMAGES, MAX_DISCUSSION_FILES, RpcError, type ChatImage } from '@antumi/protocol'
import { canPathFiles, pathForFile, putDropped } from '../desktop-bridge'
import { useCore } from '../core-store'
import { t } from '../i18n'
import { pathTarget } from '../chat-mentions'
import { ChatReferenceLink, ReferenceMark } from './ChatReference'
import { ChatImageStrip } from './ChatImages'
import { fitChatImage } from '../image-fit'
import { uploadImageFiles } from '../attachment-images'
import { discussionDrafts, useDiscussionDraft } from '../discussion-drafts'
import { CloseIcon } from './icons'
import './discussion-attachments.css'

export function discussionAttachmentPayload(images: readonly ChatImage[], files: readonly string[], enabled: boolean) {
  return enabled ? { ...(images.length ? { images: images.map((image) => image.id) } : {}), ...(files.length ? { files: [...files] } : {}) } : {}
}

// Group chat uses the same image upload as single chat and keeps ordinary files as explicit backend paths.
export function useDiscussionAttachments({ draftKey, enabled, locked }: {
  draftKey: string; enabled: boolean; locked: boolean
}) {
  const { data: { images, files }, uploading, putting } = useDiscussionDraft(draftKey)
  const [missing, setMissing] = useState<readonly string[]>([])
  const rpc = useCore((state) => state.rpc)
  // Only metadata for the saved references is checked; no file content is read or uploaded.
  useEffect(() => {
    if (!enabled || !rpc) return
    let current = true
    const verify = async () => {
      const invalid: string[] = []
      await Promise.all(images.map(async (image) => {
        try { await rpc.call('attachments.stat', { id: image.id }) }
        catch (error) { if (error instanceof RpcError && error.reason === 'attachment-not-found') invalid.push(image.id) }
      }))
      if (rpc.features.includes('file-preview')) await Promise.all(files.map(async (path) => {
        try {
          const resolved = await rpc.call('files.resolve', { roots: [path], path })
          if (!resolved || resolved.kind !== 'file') invalid.push(path)
        } catch { /* A disconnected backend is not a missing file. */ }
      }))
      if (current) {
        setMissing(invalid)
        if (invalid.length) useCore.setState({ error: t('DiscussionAttachments.cannotAttachFile') })
      }
    }
    void verify()
    return () => { current = false }
  }, [enabled, rpc, images, files])
  const fileSupport = enabled && canPathFiles()
  const add = (picked: File[]) => {
    if (!enabled || locked || !picked.length || discussionDrafts.get(draftKey).busy) return
    const pictures = picked.filter((file) => IMAGE_MIME_TYPES.some((type) => type === file.type))
    const current = discussionDrafts.get(draftKey)
    const epoch = discussionDrafts.epoch(draftKey)
    const live = () => discussionDrafts.epoch(draftKey) === epoch
    const imageAvailable = Math.max(0, MAX_CHAT_IMAGES - current.data.images.length - current.uploading)
    if (pictures.length > imageAvailable) useCore.setState({ error: t('ChatImages.upToImagesPerMessage', { MAX_CHAT_IMAGES }) })
    const acceptedImages = pictures.slice(0, imageAvailable)
    if (acceptedImages.length) {
      discussionDrafts.runtime(draftKey, (entry) => ({ uploading: entry.uploading + acceptedImages.length }))
      void (async () => {
        try {
          const uploaded = await uploadImageFiles(await Promise.all(acceptedImages.map((file) => fitChatImage(file).catch(() => file))))
          if (live()) discussionDrafts.update(draftKey, (data) => {
            const known = new Set(data.images.map((image) => image.id))
            return { ...data, images: [...data.images, ...uploaded.flatMap(({ id, width, height }) => {
              if (known.has(id)) return []
              known.add(id)
              return [{ id, width, height }]
            })].slice(0, MAX_CHAT_IMAGES) }
          })
        } catch { useCore.setState({ error: t('DiscussionAttachments.cannotAttachFile') }) }
        finally { if (live()) discussionDrafts.runtime(draftKey, (entry) => ({ uploading: entry.uploading - acceptedImages.length })) }
      })()
    }
    const documents = picked.filter((file) => !pictures.includes(file))
    if (!documents.length) return
    if (!fileSupport) { useCore.setState({ error: t('DiscussionAttachments.cannotAttachFile') }); return }
    const available = MAX_DISCUSSION_FILES - current.data.files.length - current.putting
    if (documents.length > available) useCore.setState({ error: t('DiscussionAttachments.tooManyFiles', { count: MAX_DISCUSSION_FILES }) })
    const accepted = documents.slice(0, Math.max(0, available))
    if (!accepted.length) return
    discussionDrafts.runtime(draftKey, (entry) => ({ putting: entry.putting + accepted.length }))
    void Promise.all(accepted.map(async (file) => {
      try {
        const path = pathForFile(file)
        if (path) return path
        const upload = putDropped(file)
        if (upload) {
          const answer = await upload
          if ('path' in answer) return answer.path
          useCore.setState({ error: answer.error })
          return null
        }
      } catch { /* A failed selection must not appear as an attached file. */ }
      useCore.setState({ error: t('DiscussionAttachments.cannotAttachFile') })
      return null
    })).then((paths) => {
      if (!live()) return
      discussionDrafts.update(draftKey, (data) => ({ ...data, files: [...new Set([...data.files, ...paths.filter((path): path is string => path !== null)])].slice(0, MAX_DISCUSSION_FILES) }))
      discussionDrafts.runtime(draftKey, (entry) => ({ putting: entry.putting - accepted.length }))
    })
  }
  const onDragOver = (event: DragEvent) => {
    if (enabled && event.dataTransfer.types.includes('Files')) event.preventDefault()
  }
  const onDropCapture = (event: DragEvent) => {
    if (!enabled || !event.dataTransfer.types.includes('Files')) return
    event.preventDefault()
    if (locked) return
    const items = [...event.dataTransfer.items]
    if (items.some((item) => item.kind === 'file' && item.webkitGetAsEntry?.()?.isDirectory)) {
      useCore.setState({ error: t('DiscussionAttachments.cannotAttachFolder') })
      return
    }
    add([...event.dataTransfer.files])
  }
  const onPasteCapture = (event: ClipboardEvent) => {
    if (!enabled || locked || !event.clipboardData.files.length) return
    event.preventDefault()
    add([...event.clipboardData.files])
  }
  return {
    images, files, uploading, putting, fileSupport, add,
    invalid: missing.some((id) => images.some((image) => image.id === id) || files.includes(id)),
    removeImage: (id: string) => discussionDrafts.update(draftKey, (data) => ({ ...data, images: data.images.filter((image) => image.id !== id) })),
    removeFile: (path: string) => discussionDrafts.update(draftKey, (data) => ({ ...data, files: data.files.filter((file) => file !== path) })),
    onDragOver, onDropCapture, onPasteCapture
  }
}

export function DiscussionAttachmentStrip({ images = [], files = [], uploading = 0, putting = 0, removeImage, removeFile }: {
  images?: readonly ChatImage[]; files?: readonly string[]; uploading?: number; putting?: number
  removeImage?: (id: string) => void; removeFile?: (path: string) => void
}) {
  return <>
    <ChatImageStrip images={images} uploading={uploading} onRemove={removeImage} />
    {(files.length > 0 || putting > 0) && <div className="discussion-file-strip">
      {files.map((path) => {
        const target = pathTarget(path, 'file', null)
        return <span key={path} className="discussion-file-item">
          {removeFile ? <ReferenceMark target={target} /> : <ChatReferenceLink target={target} />}
          {removeFile && <button type="button" className="discussion-file-remove" title={t('DiscussionAttachments.removeFile')} aria-label={t('DiscussionAttachments.removeFile')} onClick={() => removeFile(path)}><CloseIcon /></button>}
        </span>
      })}
      {putting > 0 && <span role="status" className="image-uploading">{t('DiscussionAttachments.uploadingFiles', { count: putting })}</span>}
    </div>}
  </>
}
