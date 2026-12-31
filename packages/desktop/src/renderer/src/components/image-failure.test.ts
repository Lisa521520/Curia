// Server-rendered views of the image load states. Effects and clicks do not run here; the hook
// and cache transitions are covered in image-load.test.ts and image-cache.test.ts.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ChatImageStrip } from './ChatImages'
import { ImageViewer } from './ImageViewer'
import { StoredPicture } from './ChatPreviewSet'

const load = vi.hoisted(() => ({ state: { url: null as string | null, failed: false }, retries: 0 }))

vi.hoisted(() => {
  vi.stubGlobal('window', { antumi: undefined, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel' })
})

vi.mock('../attachment-images', () => ({
  useImageLoad: () => ({ ...load.state, retry: () => { load.retries += 1 } }),
  useImageUrl: () => load.state.url,
  copyImageToClipboard: vi.fn(),
  imageFilesOf: () => [],
  uploadImageFiles: async () => []
}))

// The new error label is requested from the root in messages.ts; keep these view tests runnable
// until it lands.
vi.mock('../i18n', async (importActual) => {
  const actual = await importActual<typeof import('../i18n')>()
  return {
    ...actual,
    t: (key: string, values?: Record<string, unknown>) => key === 'ChatImages.imageUnavailable'
      ? '图片不可用'
      : (actual.t as unknown as (key: string, values?: Record<string, unknown>) => string)(key, values)
  }
})

const image = { id: `${'a'.repeat(64)}.png`, name: '', width: 100, height: 100 }

describe('image failure states', () => {
  beforeEach(() => {
    load.state = { url: null, failed: false }
    load.retries = 0
  })

  it('shows an unavailable thumbnail instead of an empty square, with copying disabled', () => {
    load.state = { url: null, failed: true }
    const markup = renderToStaticMarkup(createElement(ChatImageStrip, { images: [image] }))
    expect(markup).toContain('role="alert"')
    expect(markup).toContain('图片不可用')
    expect(markup).toContain('aria-label="图片不可用 · 重试"')
    expect(markup).toMatch(/aria-label="复制图片"[^>]*disabled=""/)
    expect(markup).not.toContain('<img')
  })

  it('keeps the loaded thumbnail and enabled copy action on success', () => {
    load.state = { url: 'blob:thumbnail', failed: false }
    const markup = renderToStaticMarkup(createElement(ChatImageStrip, { images: [image] }))
    expect(markup).toContain('<img src="blob:thumbnail"')
    expect(markup).toContain('aria-label="查看图片"')
    expect(markup).not.toMatch(/aria-label="复制图片"[^>]*disabled=""/)
  })

  it('shows the viewer error and a retry instead of loading forever when the stored image failed', () => {
    load.state = { url: null, failed: true }
    const markup = renderToStaticMarkup(createElement(ImageViewer, { images: [image], index: 0, onIndex: () => {}, onClose: () => {} }))
    expect(markup).toContain('role="alert"')
    expect(markup).toContain('图片打不开：文件不存在，或不是能显示的图片')
    expect(markup).toContain('>重试</button>')
    expect(markup).not.toContain('正在加载…')
  })

  it('still shows loading before the viewer has a URL or a failure', () => {
    const markup = renderToStaticMarkup(createElement(ImageViewer, { images: [image], index: 0, onIndex: () => {}, onClose: () => {} }))
    expect(markup).toContain('正在加载…')
    expect(markup).not.toContain('role="alert"')
    expect(markup).not.toContain('>重试</button>')
  })

  it('shows the viewer image once its URL arrives', () => {
    load.state = { url: 'blob:full', failed: false }
    const markup = renderToStaticMarkup(createElement(ImageViewer, { images: [image], index: 0, onIndex: () => {}, onClose: () => {} }))
    expect(markup).toContain('<img src="blob:full"')
    expect(markup).not.toContain('图片打不开')
    expect(markup).not.toContain('正在加载…')
  })

  it('shows the stored picture error and a retry instead of nothing', () => {
    load.state = { url: null, failed: true }
    const markup = renderToStaticMarkup(createElement(StoredPicture, { image, path: '/tmp/chart.png' }))
    expect(markup).toContain('role="alert"')
    expect(markup).toContain('没能展示这个文件。')
    expect(markup).toContain('>重试</button>')
  })
})
