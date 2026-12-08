import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { ImageViewer } from './ImageViewer'

vi.hoisted(() => {
  vi.stubGlobal('window', { antumi: undefined, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) })
  vi.stubGlobal('navigator', { userAgent: 'Windows', platform: 'Win32' })
})

describe('ImageViewer close control', () => {
  it('renders a dedicated accessible SVG close control independent of the font', () => {
    const markup = renderToStaticMarkup(createElement(ImageViewer, {
      images: [{ id: 'a'.repeat(64) + '.png', name: '', width: 100, height: 100, src: 'blob:fixture' }],
      index: 0, onIndex: () => {}, onClose: () => {}
    }))
    expect(markup).toMatch(/<button[^>]*class="icon-button image-viewer-close"[^>]*aria-label="关闭"[^>]*><svg/)
    expect(markup).not.toContain('>×</button>')
  })
})
