import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { DiscussionAttachmentStrip, discussionAttachmentPayload } from './DiscussionAttachments'

vi.hoisted(() => {
  vi.stubGlobal('window', { antumi: undefined, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel' })
})

const images = [{ id: `${'a'.repeat(64)}.png`, width: 10, height: 10 }]
const files = ['C:\\some folder\\report.pdf']

describe('group chat attachments', () => {
  it('dispatches only attachment IDs and explicit backend paths, leaving old cores unchanged', () => {
    expect(discussionAttachmentPayload(images, files, true)).toEqual({ images: [images[0]!.id], files })
    expect(discussionAttachmentPayload([], [], true)).toEqual({})
    expect(discussionAttachmentPayload(images, files, false)).toEqual({})
  })
  it('draws image and file previews with removable controls only in a draft', () => {
    const draft = renderToStaticMarkup(createElement(DiscussionAttachmentStrip, { images, files, removeImage: () => {}, removeFile: () => {} }))
    expect(draft).toContain('chat-image-button')
    expect(draft).toContain('chat-image-remove')
    expect(draft).toContain('report.pdf')
    expect(draft).toContain('discussion-file-remove')
    const sent = renderToStaticMarkup(createElement(DiscussionAttachmentStrip, { images, files }))
    expect(sent).toContain('chat-image-button')
    expect(sent).toContain('data-file-path')
    expect(sent).toContain('report.pdf')
    expect(sent).not.toContain('chat-image-remove')
    expect(sent).not.toContain('discussion-file-remove')
  })
})
