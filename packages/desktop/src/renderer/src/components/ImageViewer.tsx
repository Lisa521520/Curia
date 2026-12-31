// Modified for Curia; see MODIFICATIONS.md.
import { getLocale, t } from '../i18n'
import { useEffect, useId, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { imageLabel, MAX_IMAGE_NAME_LENGTH, type TaskImage } from '@antumi/protocol'
import { useImageLoad } from '../attachment-images'
import { useOccludesBrowser } from '../browser-occlusion'
import { clampPan, FITTED, fitScale, MAX_SCALE, MIN_SCALE, overhangs, scaleOf, turn, ZOOM_STEP, zoomBy, type ImageView, type Point, type Size } from '../image-view'
import { CloseIcon, RotateLeftIcon, RotateRightIcon, ZoomInIcon, ZoomOutIcon } from './icons'
import './image-viewer-motion.css'

// A wheel notch is about 100 pixels of delta; a trackpad pinch arrives as small ones with ctrlKey.
const WHEEL_ZOOM = 0.0015
const PINCH_ZOOM = 0.01

// A continuous gesture can interrupt a button zoom. Start from what is actually on screen, rather
// than from the button's target size. A quarter-turn still uses the viewer's discrete orientation.
function visibleView(element: HTMLElement, view: ImageView, natural: Size, stage: Size): ImageView {
  if (element.dataset.viewMotion !== 'zoom') return view
  const image = element.querySelector('img')
  if (!image) return view
  const transform = getComputedStyle(image).transform
  if (transform === 'none') return view
  const matrix = new DOMMatrixReadOnly(transform)
  const scale = Math.hypot(matrix.a, matrix.b)
  const angle = view.turns * Math.PI / 2
  if (!scale || Math.abs(matrix.a / scale - Math.cos(angle)) > 0.001 || Math.abs(matrix.b / scale - Math.sin(angle)) > 0.001) return view
  const zoom = scale / fitScale(natural, stage, view.turns)
  return { ...view, zoom, pan: clampPan({ x: matrix.e + natural.width / 2, y: matrix.f + natural.height / 2 }, natural, stage, { ...view, zoom }) }
}

// An image kept in core, or with `src`, one read from elsewhere (a file a reply names), whose size
// is learned as it loads.
export type ViewerImage = TaskImage & { src?: string }

// One image, fitted to the window, then zoomed, turned and dragged about; the neighbours a keypress away. `onRename` makes the name
// editable; without it (an issue's images) the viewer is read-only.
export function ImageViewer({
  images,
  index,
  note,
  onIndex,
  onClose,
  onRename
}: {
  images: readonly ViewerImage[]
  index: number
  note?: string
  onIndex: (index: number) => void
  onClose: () => void
  onRename?: (id: string, name: string) => void
}) {
  useOccludesBrowser()
  const dialog = useRef<HTMLDialogElement>(null)
  const ids = useId()
  const image = images[index]
  const storedLoad = useImageLoad(image && !image.src ? image.id : '')
  const url = image?.src ?? storedLoad.url
  const [name, setName] = useState(image?.name ?? '')
  const [loaded, setLoaded] = useState<{ width: number; height: number } | null>(null)
  const [imageFailed, setImageFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const stageRef = useRef<HTMLDivElement>(null)
  const [stage, setStage] = useState<Size>({ width: 0, height: 0 })
  const [view, setView] = useState<ImageView>(FITTED)
  const [viewMotion, setViewMotion] = useState<'zoom' | 'rotate' | null>(null)
  const motion = useRef(false)
  const currentView = useRef(view)
  currentView.current = view
  const stopViewMotion = () => { motion.current = false; setViewMotion(null) }
  const [drag, setDrag] = useState<{ pointer: number; from: Point; pan: Point } | null>(null)
  const natural: Size | null = image && image.width > 0 ? { width: image.width, height: image.height } : loaded
  // What the wheel listener, attached once, reads.
  const sizes = useRef({ natural, stage })
  sizes.current = { natural, stage }

  useEffect(() => {
    const element = dialog.current
    if (element && !element.open) {
      element.showModal()
    }
    return () => element?.close()
  }, [])

  useEffect(() => {
    setName(image?.name ?? '')
  }, [image?.id, image?.name])

  useEffect(() => {
    setLoaded(null)
    setImageFailed(false)
    stopViewMotion()
    setView(FITTED)
  }, [url, attempt, image?.id])

  useEffect(() => {
    const element = stageRef.current
    if (!element) return
    const observer = new ResizeObserver(() => {
      const next = { width: element.clientWidth, height: element.clientHeight }
      if (sizes.current.stage.width !== next.width || sizes.current.stage.height !== next.height) {
        stopViewMotion()
        setStage(next)
      }
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  // Zooms toward the pointer. Attached by hand: React's wheel listener is passive, and a pinch left
  // to the page would zoom the whole window.
  useEffect(() => {
    const element = stageRef.current
    if (!element) return
    const onWheel = (event: WheelEvent) => {
      const { natural, stage } = sizes.current
      if (!natural) return
      event.preventDefault()
      const bounds = element.getBoundingClientRect()
      const at = { x: event.clientX - bounds.left - bounds.width / 2, y: event.clientY - bounds.top - bounds.height / 2 }
      const factor = Math.exp(-event.deltaY * (event.ctrlKey ? PINCH_ZOOM : WHEEL_ZOOM))
      const rebased = motion.current ? visibleView(element, currentView.current, natural, stage) : undefined
      stopViewMotion()
      setView((view) => zoomBy(rebased ?? view, factor, natural, stage, at))
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => element.removeEventListener('wheel', onWheel)
  }, [])

  if (!image) {
    return null
  }
  // A stored image that cannot be read is a failure even before any <img> exists to report one.
  const failed = imageFailed || (!image.src && storedLoad.failed)
  const retry = () => {
    setImageFailed(false)
    setLoaded(null)
    stopViewMotion()
    setView(FITTED)
    // Remount the <img> even when the URL stays the same, so a failed decode is tried again.
    setAttempt((current) => current + 1)
    if (!image.src) storedLoad.retry()
  }
  const go = (step: number) => onIndex((index + step + images.length) % images.length)
  const scale = natural ? scaleOf(view, natural, stage) : 1
  const changeView = (change: (view: ImageView) => ImageView, kind: 'zoom' | 'rotate' = 'zoom') => {
    motion.current = true
    setViewMotion(kind)
    setView(change)
  }
  const zoom = (factor: number) => natural && changeView((view) => zoomBy(view, factor, natural, stage))
  const rotate = (by: 1 | -1) => changeView((view) => turn(view, by), 'rotate')
  const fit = () => changeView((view) => ({ ...view, zoom: 1, pan: { x: 0, y: 0 } }))
  const movable = natural !== null && overhangs(natural, stage, view)
  const startDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!movable || !natural || event.button !== 0 || event.target !== event.currentTarget.querySelector('img')) return
    const current = visibleView(event.currentTarget, view, natural, stage)
    stopViewMotion()
    setView(current)
    event.currentTarget.setPointerCapture(event.pointerId)
    setDrag({ pointer: event.pointerId, from: { x: event.clientX, y: event.clientY }, pan: current.pan })
  }
  const moveDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag || drag.pointer !== event.pointerId || !natural) return
    const pan = { x: drag.pan.x + event.clientX - drag.from.x, y: drag.pan.y + event.clientY - drag.from.y }
    setView((view) => ({ ...view, pan: clampPan(pan, natural, stage, view) }))
  }
  // A double click toggles between fitted and the image's own size, at the point clicked.
  const toggleActualSize = (event: ReactMouseEvent<HTMLImageElement>) => {
    if (!natural) return
    if (view.zoom !== 1) {
      fit()
      return
    }
    const bounds = stageRef.current?.getBoundingClientRect()
    const at = bounds ? { x: event.clientX - bounds.left - bounds.width / 2, y: event.clientY - bounds.top - bounds.height / 2 } : undefined
    changeView((view) => zoomBy(view, 1 / fitScale(natural, stage, view.turns), natural, stage, at))
  }
  const commitName = () => {
    if (onRename && name.trim() !== image.name) {
      onRename(image.id, name.trim())
    }
  }

  return (
    <dialog
      ref={dialog}
      className="image-viewer"
      aria-labelledby={`${ids}-title`}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => event.target === dialog.current && onClose()}
      onKeyDown={(event) => {
        if (event.target instanceof HTMLInputElement) {
          return
        }
        if (event.key === 'ArrowLeft') {
          go(-1)
        } else if (event.key === 'ArrowRight') {
          go(1)
        } else if (event.key === '+' || event.key === '=') {
          zoom(ZOOM_STEP)
        } else if (event.key === '-') {
          zoom(1 / ZOOM_STEP)
        } else if (event.key === '0') {
          fit()
        } else if (event.key === 'r' || event.key === 'R') {
          rotate(event.shiftKey ? -1 : 1)
        }
      }}
    >
      <header className="image-viewer-header">
        <span id={`${ids}-title`} className="image-viewer-title">
          {imageLabel({ name: '' }, index, getLocale())}
          <span className="muted"> / {images.length}</span>
        </span>
        {onRename ? (
          <input
            className="input image-viewer-name"
            value={name}
            placeholder={t('ImageViewer.nameThisImageOptional')}
            maxLength={MAX_IMAGE_NAME_LENGTH}
            aria-label={t('ImageViewer.imageName')}
            onChange={(event) => setName(event.target.value)}
            onBlur={commitName}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.currentTarget.blur()
              }
            }}
          />
        ) : (
          <span className="image-viewer-name-static">{image.name}</span>
        )}
        {note && <span className="muted image-viewer-note">{note}</span>}
        <button type="button" className="icon-button image-viewer-close" aria-label={t('Common.close')} title={t('Common.close')} onClick={onClose}>
          <CloseIcon />
        </button>
      </header>
      <div
        ref={stageRef}
        className="image-viewer-stage"
        data-movable={movable || undefined}
        data-dragging={drag ? true : undefined}
        data-view-motion={viewMotion ?? undefined}
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={() => setDrag(null)}
        onPointerCancel={() => setDrag(null)}
      >
        {images.length > 1 && (
          <button type="button" className="image-viewer-step" aria-label={t('ImageViewer.previousImage')} onClick={() => go(-1)}>
            ‹
          </button>
        )}
        {failed ? (
          <div role="alert" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
            <span className="muted">{t('ImageViewer.cannotOpenImageFileDoesNotExistOr')}</span>
            <button type="button" className="link-button" onClick={retry}>{t('Common.retry')}</button>
          </div>
        ) : url ? (
          <img
            key={attempt}
            src={url}
            alt={image.name || imageLabel(image, index, getLocale())}
            draggable={false}
            style={natural ? {
              width: natural.width,
              height: natural.height,
              transform: `translate(-50%, -50%) translate(${view.pan.x}px, ${view.pan.y}px) rotate(${view.turns * 90}deg) scale(${scale})`
            } : { visibility: 'hidden' }}
            onLoad={(event) => setLoaded({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}
            onError={() => setImageFailed(true)}
            onDoubleClick={toggleActualSize}
          />
        ) : (
          <span className="muted">{t('ImageViewer.loading')}</span>
        )}
        {images.length > 1 && (
          <button type="button" className="image-viewer-step" aria-label={t('ImageViewer.nextImage')} onClick={() => go(1)}>
            ›
          </button>
        )}
      </div>
      <footer className="image-viewer-footer">
        <div className="image-viewer-tools" role="toolbar" aria-label={t('ImageViewer.zoomAndRotate')}>
          <button type="button" className="icon-button" aria-label={t('ImageViewer.zoomOut')} data-tooltip={t('ImageViewer.zoomOut_1114')} disabled={!natural || scale <= MIN_SCALE} onClick={() => zoom(1 / ZOOM_STEP)}>
            <ZoomOutIcon />
          </button>
          <button type="button" className="image-viewer-scale" aria-label={t('ImageViewer.fitToWindow')} data-tooltip={t('ImageViewer.fitToWindow0')} disabled={!natural} onClick={fit}>
            {Math.round(scale * 100)}%
          </button>
          <button type="button" className="icon-button" aria-label={t('ChatImages.zoomIn')} data-tooltip={t('ImageViewer.zoomIn')} disabled={!natural || scale >= MAX_SCALE} onClick={() => zoom(ZOOM_STEP)}>
            <ZoomInIcon />
          </button>
          <span className="image-viewer-tools-gap" />
          <button type="button" className="icon-button" aria-label={t('ImageViewer.rotateLeft')} data-tooltip={t('ImageViewer.rotateLeftShiftR')} disabled={!natural} onClick={() => rotate(-1)}>
            <RotateLeftIcon />
          </button>
          <button type="button" className="icon-button" aria-label={t('ImageViewer.rotateRight')} data-tooltip={t('ImageViewer.rotateRightR')} disabled={!natural} onClick={() => rotate(1)}>
            <RotateRightIcon />
          </button>
        </div>
        <span className="muted">{natural && `${natural.width} × ${natural.height}`}</span>
      </footer>
    </dialog>
  )
}
