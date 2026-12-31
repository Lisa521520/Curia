// Server-rendered thumbnail views for each image-load state. Effects and clicks do not run in SSR;
// the hook's load transitions live in image-load.test.ts, and click routing is checked through
// thumbnailClick, which ThumbnailView wires to the thumbnail button.
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ImageStrip, ThumbnailView, thumbnailClick } from './ImageStrip'

const load = vi.hoisted(() => ({ state: { url: null as string | null, failed: false }, ids: [] as string[] }))

vi.mock('../attachment-images', () => ({
  useImageLoad: (id: string) => {
    load.ids.push(id)
    return { ...load.state, retry: () => {} }
  }
}))

const image = { id: `${'a'.repeat(64)}.png`, name: 'Diagram', width: 100, height: 100 }
const renderStrip = (props: Partial<Parameters<typeof ImageStrip>[0]> = {}) =>
  renderToStaticMarkup(createElement(ImageStrip, { images: [image], onOpen: () => {}, ...props }))
const renderThumb = (state: { url: string | null; failed: boolean }) =>
  renderToStaticMarkup(createElement(ThumbnailView, { image, index: 0, load: { ...state, retry: () => {} }, onOpen: () => {} }))

describe('image strip load states', () => {
  beforeEach(() => {
    load.state = { url: null, failed: false }
    load.ids = []
  })

  it('keeps the placeholder while loading and leaves add, remove and uploading in place', () => {
    const html = renderStrip({ uploading: 1, onAddFiles: () => {}, onRemove: () => {} })
    expect(load.ids).toEqual([image.id])
    expect(html).toContain('class="image-thumb-placeholder"')
    expect(html).not.toContain('<img')
    expect(html).not.toContain('role="alert"')
    expect(html).toContain('aria-label="查看图 1 Diagram"')
    expect(html).toContain('class="image-thumb-number"')
    expect(html).toMatch(/class="image-thumb-number"[^>]*>1<\/span>/)
    expect(html).toContain('Diagram')
    expect(html).toContain('aria-label="移除图 1 Diagram"')
    expect(html).toContain('添加图片')
    expect(html).toContain('image-uploading')
    expect(html).toContain('正在上传')
  })

  it('shows unavailable and a retry on the thumbnail instead of a placeholder', () => {
    load.state = { url: null, failed: true }
    const html = renderStrip({ uploading: 1, onAddFiles: () => {}, onRemove: () => {} })
    expect(html).toContain('role="alert"')
    expect(html).toContain('图片不可用')
    expect(html).toContain('>重试</span>')
    expect(html).toContain('aria-label="图片不可用 · 重试"')
    expect(html).not.toContain('<img')
    expect(html).not.toContain('image-thumb-placeholder')
    expect(html).toContain('class="image-thumb-number"')
    expect(html).toMatch(/class="image-thumb-number"[^>]*>1<\/span>/)
    expect(html).toContain('Diagram')
    expect(html).toContain('aria-label="移除图 1 Diagram"')
    expect(html).toContain('添加图片')
    expect(html).toContain('正在上传')
  })

  it('renders the image once its url arrives', () => {
    load.state = { url: 'blob:thumb', failed: false }
    const html = renderStrip()
    expect(html).toContain('<img src="blob:thumb"')
    expect(html).not.toContain('role="alert"')
    expect(html).not.toContain('图片不可用')
    expect(html).toContain('aria-label="查看图 1 Diagram"')
  })

  it('renders the exported thumbnail view from an explicit load state', () => {
    const loading = renderThumb({ url: null, failed: false })
    expect(loading).toContain('image-thumb-placeholder')
    expect(loading).not.toContain('role="alert"')
    const failed = renderThumb({ url: null, failed: true })
    expect(failed).toContain('role="alert"')
    expect(failed).toContain('图片不可用')
    expect(failed).toContain('>重试</span>')
    expect(failed).toContain('aria-label="图片不可用 · 重试"')
    const loaded = renderThumb({ url: 'blob:thumb', failed: false })
    expect(loaded).toContain('<img src="blob:thumb"')
  })

  it('retries a failed thumbnail on activation and opens the viewer otherwise', () => {
    let retries = 0
    let opens = 0
    thumbnailClick(true, () => { retries += 1 }, () => { opens += 1 })()
    expect(retries).toBe(1)
    expect(opens).toBe(0)
    thumbnailClick(false, () => { retries += 1 }, () => { opens += 1 })()
    expect(retries).toBe(1)
    expect(opens).toBe(1)
  })

  it('uses useImageLoad in the component source, not useImageUrl', () => {
    const source = readFileSync(new URL('./ImageStrip.tsx', import.meta.url), 'utf8')
    expect(source).not.toMatch(/useImageUrl\b/)
    expect(source).toMatch(/useImageLoad\(image\.id\)/)
    expect(source).toContain('onClick={thumbnailClick(failed, retry, onOpen)}')
    expect(source).toContain('ChatImages.imageUnavailable')
    expect(source).toContain('Common.retry')
  })
})
