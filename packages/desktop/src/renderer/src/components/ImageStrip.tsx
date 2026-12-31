import { getLocale, t, tr } from '../i18n'
import { useRef } from 'react'
import { IMAGE_MIME_TYPES, imageLabel, type TaskImage } from '@antumi/protocol'
import { useImageLoad, type ImageLoad } from '../attachment-images'

// What pressing a thumbnail does: a failed image retries instead of opening the viewer on a blank one.
export function thumbnailClick(failed: boolean, retry: () => void, onOpen: () => void): () => void {
  return failed ? retry : onOpen
}

// The thumbnail for a load state, split from the hook so each state can be rendered in a test.
export function ThumbnailView({
  image,
  index,
  load,
  onOpen,
  onRemove
}: {
  image: TaskImage
  index: number
  load: ImageLoad
  onOpen: () => void
  onRemove?: () => void
}) {
  const { url, failed, retry } = load
  const label = imageLabel(image, index, getLocale())
  return (
    <figure className="image-thumb">
      <button
        type="button"
        className="image-thumb-button"
        aria-label={failed ? `${t('ChatImages.imageUnavailable')} · ${t('Common.retry')}` : t('ImageStrip.view', { label: label })}
        style={failed ? { cursor: 'pointer' } : undefined}
        onClick={thumbnailClick(failed, retry, onOpen)}
      >
        {url ? (
          <img src={url} alt="" draggable={false} />
        ) : failed ? (
          <span
            className="muted"
            style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, width: '100%', height: '100%', padding: '14px 4px 4px', lineHeight: 1.25, textAlign: 'center' }}
          >
            <span role="alert">{t('ChatImages.imageUnavailable')}</span>
            <span className="link-button" aria-hidden="true" style={{ marginLeft: 0 }}>{t('Common.retry')}</span>
          </span>
        ) : (
          <span className="image-thumb-placeholder" />
        )}
        <span className="image-thumb-number" aria-hidden="true">
          {index + 1}
        </span>
      </button>
      <figcaption className="image-thumb-name" title={image.name || label}>
        {image.name || t('ImageStrip.image', { value1: index + 1 })}
      </figcaption>
      {onRemove && (
        <button type="button" className="image-thumb-remove" aria-label={t('ImageStrip.remove', { label: label })} data-tooltip={t('ChatQuoteCards.remove')} onClick={onRemove}>
          ×
        </button>
      )}
    </figure>
  )
}

function Thumbnail({
  image,
  index,
  onOpen,
  onRemove
}: {
  image: TaskImage
  index: number
  onOpen: () => void
  onRemove?: () => void
}) {
  const load = useImageLoad(image.id)
  return <ThumbnailView image={image} index={index} load={load} onOpen={onOpen} onRemove={onRemove} />
}

// A row of numbered thumbnails: the task's own images, or (read-only) an issue's.
export function ImageStrip({
  images,
  uploading = 0,
  onOpen,
  onAddFiles,
  onRemove
}: {
  images: readonly TaskImage[]
  uploading?: number
  onOpen: (index: number) => void
  onAddFiles?: (files: File[]) => void
  onRemove?: (id: string) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <div className="image-strip">
      {images.map((image, index) => (
        <Thumbnail
          key={image.id}
          image={image}
          index={index}
          onOpen={() => onOpen(index)}
          onRemove={onRemove && (() => onRemove(image.id))}
        />
      ))}
      {uploading > 0 && (
        <span className="image-uploading" role="status">{tr('ChatImages.uploadingImages', { uploading: uploading })}</span>
      )}
      {onAddFiles && (
        <>
          <button
            type="button"
            className="chip chip-add-button"
            data-tooltip={t('ImageStrip.youCanAlsoPasteOrDragThemHere')}
            data-tooltip-align="start"
            onClick={() => input.current?.click()}
          >{t('ImageStrip.addImages')}</button>
          <input
            ref={input}
            type="file"
            hidden
            multiple
            accept={IMAGE_MIME_TYPES.join(',')}
            onChange={(event) => {
              const files = [...(event.target.files ?? [])]
              // Cleared so choosing the same file again still fires a change.
              event.target.value = ''
              if (files.length > 0) {
                onAddFiles(files)
              }
            }}
          />
        </>
      )}
    </div>
  )
}
