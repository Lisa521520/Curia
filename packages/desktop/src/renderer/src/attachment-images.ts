// Modified for Curia; see MODIFICATIONS.md.
import { t } from './i18n'
import { useCallback, useEffect, useState } from 'react'
import { ATTACHMENT_CHUNK_BYTES, IMAGE_MIME_TYPES, MAX_ATTACHMENT_BYTES, MAX_IMAGE_NAME_LENGTH, type RpcConnection, type TaskImage } from '@antumi/protocol'
import { base64ToBytes, bytesToBase64 } from './base64'
import { perform, useCore } from './core-store'
import { ImageCache } from './image-cache'

// Images come from core in chunks and are shown through object URLs; nothing loads from the web.
async function loadImage(rpc: RpcConnection, id: string): Promise<string> {
  const info = await rpc.call('attachments.stat', { id })
  const parts: Uint8Array<ArrayBuffer>[] = []
  for (let offset = 0; offset < info.size; offset += ATTACHMENT_CHUNK_BYTES) {
    const length = Math.min(ATTACHMENT_CHUNK_BYTES, info.size - offset)
    parts.push(base64ToBytes((await rpc.call('attachments.read', { id, offset, length })).data))
  }
  return URL.createObjectURL(new Blob(parts, { type: info.mime }))
}

let connectionCache: { rpc: RpcConnection; cache: ImageCache } | null = null
let watchingConnection = false

function cacheFor(rpc: RpcConnection): ImageCache {
  // Start watching only when the first connected viewer actually needs a
  // cache (uploadImageFiles also imports this module without using the cache).
  if (!watchingConnection) {
    watchingConnection = true
    useCore.subscribe((state, previous) => {
      if (state.rpc !== previous.rpc) {
        connectionCache?.cache.retire()
        connectionCache = null
      }
    })
  }
  // Leaving a connection retires idle URLs, and the last release revokes
  // any images that were still mounted or whose loads finish late.
  if (connectionCache?.rpc !== rpc) {
    connectionCache?.cache.retire()
    connectionCache = { rpc, cache: new ImageCache((id) => loadImage(rpc, id), (url) => URL.revokeObjectURL(url)) }
  }
  return connectionCache.cache
}

export type ImageLoadState = { url: string | null; failed: boolean }
export type ImageLoad = ImageLoadState & { retry: () => void }

// The object URL, whether loading failed, and a way to try again. A failure is a state of its
// own: without it a viewer cannot tell a broken image from one still on its way.
export function useImageLoad(id: string): ImageLoad {
  const rpc = useCore((state) => state.rpc)
  const [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState<{ id: string; rpc: RpcConnection; attempt: number; url: string | null; failed: boolean } | null>(null)
  useEffect(() => {
    // No id: the image comes from elsewhere (a file a reply names), not from core.
    if (!id || !rpc || useCore.getState().rpc !== rpc) {
      setLoaded(null)
      return
    }
    const handle = cacheFor(rpc).acquire(id)
    let live = true
    void handle.result.then((result) => {
      if (live && useCore.getState().rpc === rpc) {
        setLoaded({ id, rpc, attempt, ...result })
      }
    })
    return () => {
      live = false
      handle.release()
    }
  }, [id, rpc, attempt])
  const retry = useCallback(() => setAttempt((current) => current + 1), [])
  // A viewer may switch to another image before its request has completed.
  // The previous source must never be shown under the new image's name.
  // Raising the attempt also makes the failed state give way to loading at once.
  const current = loaded?.id === id && loaded.rpc === rpc && loaded.attempt === attempt ? loaded : null
  return { url: current?.url ?? null, failed: current?.failed ?? false, retry }
}

export function useImageUrl(id: string): string | null {
  return useImageLoad(id).url
}

async function clipboardPng(url: string): Promise<Blob> {
  const source = await (await fetch(url)).blob()
  if (source.type === 'image/png') return source
  const bitmap = await createImageBitmap(source)
  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
    const context = canvas.getContext('2d')
    if (!context) throw new Error('cannot create an image canvas')
    context.drawImage(bitmap, 0, 0)
    return await canvas.convertToBlob({ type: 'image/png' })
  } finally {
    bitmap.close()
  }
}

// System clipboards reliably accept PNG. Start the write during the click's user activation and
// let ClipboardItem wait for loading and conversion of JPEG, GIF or WebP images.
export function copyImageToClipboard(url: string): Promise<void> {
  return navigator.clipboard.write([new ClipboardItem({ 'image/png': clipboardPng(url) })])
}

// Only image files count; text or HTML on the clipboard alongside them is left alone.
export function imageFilesOf(data: DataTransfer | null): File[] {
  return [...(data?.files ?? [])].filter((file) => IMAGE_MIME_TYPES.some((type) => type === file.type))
}

// A pasted screenshot is called "image.png"; the image's number says more than that.
function nameOf(file: File): string {
  const base = file.name.replace(/\.[^.]+$/, '')
  return base === 'image' ? '' : base.slice(0, MAX_IMAGE_NAME_LENGTH)
}

export async function uploadImageFiles(files: readonly File[]): Promise<TaskImage[]> {
  const uploaded: TaskImage[] = []
  for (const file of files) {
    if (file.size > MAX_ATTACHMENT_BYTES) {
      useCore.setState({ error: t('attachmentImages.exceeds10mbAndWasNotAdded', { value1: file.name }) })
      continue
    }
    let bytes: Uint8Array<ArrayBuffer>
    try {
      bytes = new Uint8Array(await file.arrayBuffer())
    } catch {
      useCore.setState({ error: t('DiscussionAttachments.cannotAttachFile') })
      continue
    }
    const info = await perform(async (rpc) => {
      const { uploadId } = await rpc.call('attachments.begin', { size: bytes.byteLength })
      for (let offset = 0; offset < bytes.byteLength; offset += ATTACHMENT_CHUNK_BYTES) {
        const data = bytesToBase64(bytes.subarray(offset, offset + ATTACHMENT_CHUNK_BYTES))
        await rpc.call('attachments.append', { uploadId, offset, data })
      }
      return rpc.call('attachments.commit', { uploadId })
    })
    if (info) {
      uploaded.push({ id: info.id, name: nameOf(file), width: info.width, height: info.height })
    }
  }
  return uploaded
}
