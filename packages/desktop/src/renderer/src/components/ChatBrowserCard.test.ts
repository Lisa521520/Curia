import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { describeBrowserPage, type ChatItem } from '@antumi/protocol'
import { BrowserShotView, browserShotClick, ChatBrowserCard, ChatBrowserRun } from './ChatBrowserCard'

const opened = vi.hoisted(() => new Set<string>())
const imageLoad = vi.hoisted(() => ({ near: true, url: 'data:image/png;base64,test' as string | null, failed: false, retries: 0, ids: [] as string[] }))
vi.mock('../appearance', () => ({ isDarkTheme: () => false, onThemeChange: () => () => {} }))
vi.mock('../chat-disclosure', async (original) => ({ ...await original<typeof import('../chat-disclosure')>(), useDisclosure: (key: string) => [opened.has(key), () => {}] }))
vi.mock('../core-store', () => ({
  useCore: () => false, useAgentMemorySupported: () => false, showBrowserTab: vi.fn(), showTerminal: vi.fn()
}))
vi.mock('../near-view', () => ({ useNearView: () => imageLoad.near }))
vi.mock('../attachment-images', () => ({
  useImageLoad: (id: string) => {
    imageLoad.ids.push(id)
    return id
      ? { url: imageLoad.url, failed: imageLoad.failed, retry: () => { imageLoad.retries += 1 } }
      : { url: null, failed: false, retry: () => { imageLoad.retries += 1 } }
  }
}))
vi.mock('./ChatMarkdown', () => ({ LocalImageViewer: () => null }))
vi.mock('./ImageViewer', () => ({ ImageViewer: () => null }))
beforeEach(() => {
  opened.clear()
  imageLoad.near = true
  imageLoad.url = 'data:image/png;base64,test'
  imageLoad.failed = false
  imageLoad.retries = 0
  imageLoad.ids = []
})

type ToolItem = Extract<ChatItem, { kind: 'tool' }>
const tabId = '10dbacd0-d598-495a-997a-498a87d1e70e'
const call = (id: string, changes: Partial<ToolItem> = {}): ToolItem => ({
  id, kind: 'tool', stageId: 'stage', revision: 1, at: 0, name: 'antumi.browser_navigate',
  title: id, input: id, status: 'done', diffs: [],
  output: describeBrowserPage({ id: tabId, title: `Page ${id}`, url: `http://localhost/preview?version=${id}` }, `${id} snapshot`), ...changes
})
const render = (tools: ToolItem[]) => renderToStaticMarkup(createElement(ChatBrowserRun, { tools }))
const shot = (changes: Partial<ToolItem> = {}) => renderToStaticMarkup(createElement(ChatBrowserCard, {
  item: call('shot', { name: 'antumi.browser_screenshot', images: [{ id: `${'a'.repeat(64)}.png`, width: 2, height: 1 }], ...changes })
}))

describe('browser work', () => {
  it('renders a collapsed history and just one latest page for a repeated tab', () => {
    const html = render([call('first'), call('refresh'), call('click', { name: 'antumi.browser_click' })])
    expect(html).toContain('浏览器操作 3 次')
    expect(html.match(/class="chat-browser-tab"/g)).toHaveLength(1)
    expect(html).toContain('Page click')
    expect(html).toContain('preview?version=click')
    expect(html).not.toContain('Page first')
    expect(html).not.toContain('first snapshot')
    expect(html).toContain('aria-expanded="false"')
  })

  it('lets even a single browser operation expand into history', () => {
    expect(render([call('first')])).toContain('浏览器操作 1 次')
    opened.add('run:stage/first')
    opened.add('call:stage/first')
    expect(render([call('first')])).toContain('first snapshot')
  })

  it('retains every historical result without adding tabs when history opens', () => {
    opened.add('run:stage/first')
    opened.add('call:stage/first')
    opened.add('call:stage/refresh')
    const html = render([call('first'), call('refresh')])
    expect(html).toContain('first snapshot')
    expect(html).toContain('refresh snapshot')
    expect(html.match(/class="chat-browser-tab"/g)).toHaveLength(1)
  })

  it('shows separate entry points for different tabs', () => {
    const other = call('other', { output: describeBrowserPage({
      id: '20dbacd0-d598-495a-997a-498a87d1e70e', title: 'Other tab', url: 'http://localhost/'
    }, null) })
    const html = render([call('first'), other, call('refresh')])
    expect(html.match(/class="chat-browser-tab"/g)).toHaveLength(2)
    expect(html).toContain('Other tab')
    expect(html).toContain('Page refresh')
  })

  it('keeps failures and refusals visible without replacing the successful page', () => {
    const html = render([call('first'), call('bad', { status: 'failed', output: 'Navigation failed' }),
      call('denied', { status: 'denied', output: '用户拒绝了访问' })])
    expect(html).toContain('1 项异常')
    expect(html).toContain('1 项已拒绝')
    expect(html).toContain('Page first')
    expect(html.match(/class="chat-browser-tab"/g)).toHaveLength(1)
  })

  it('does not invent an entry point while waiting for permission or the first response', () => {
    const html = render([call('waiting', { status: 'running', output: null })])
    expect(html).toContain('浏览器操作 1 次')
    expect(html).toContain('aria-label="进行中"')
    expect(html).not.toContain('chat-browser-open')
    expect(render([call('gate', { output: '等待用户确认' })])).not.toContain('chat-browser-open')
  })

  it('keeps screenshot images as independent cards, including images returned by navigation', () => {
    for (const name of ['antumi.browser_screenshot', 'antumi.browser_navigate']) {
      const html = shot({ name })
      expect(html).toContain('aria-label="查看截图"')
      expect(html).toContain('<img')
    }
  })
})

describe('screenshot load states', () => {
  const image = { id: `${'a'.repeat(64)}.png`, width: 2, height: 1 }
  const view = (load: { url: string | null; failed: boolean; retry: () => void }, cropped: boolean) =>
    renderToStaticMarkup(createElement(BrowserShotView, { image, load, cropped, onOpen: () => {} }))

  it('does not load or report a failure before a screenshot comes near the view', () => {
    imageLoad.near = false
    imageLoad.url = null
    imageLoad.failed = true
    const html = shot()
    expect(imageLoad.ids).toEqual([''])
    expect(html).not.toContain('<img')
    expect(html).not.toContain('role="alert"')
    expect(html).not.toContain('图片不可用')
    expect(html).toContain('aria-label="查看截图"')
  })

  it('shows a failed screenshot as unavailable with a retry instead of an empty shot', () => {
    imageLoad.url = null
    imageLoad.failed = true
    const html = shot()
    expect(imageLoad.ids).toEqual([image.id])
    expect(html).toContain('role="alert"')
    expect(html).toContain('图片不可用')
    expect(html).toContain('>重试</span>')
    expect(html).toContain('aria-label="图片不可用 · 重试"')
    expect(html).not.toContain('<img')
    expect(html).not.toContain('查看全图')
  })

  it('leaves the shot blank while loading and keeps the cropped hint and labels', () => {
    const html = view({ url: null, failed: false, retry: () => {} }, true)
    expect(html).not.toContain('<img')
    expect(html).not.toContain('role="alert"')
    expect(html).not.toContain('图片不可用')
    expect(html).toContain('data-cropped="true"')
    expect(html).toContain('aria-label="查看完整的长截图"')
    expect(html).toContain('查看全图')
  })

  it('shows unavailable and a retry on a failed cropped shot without the crop overlay', () => {
    const html = view({ url: null, failed: true, retry: () => {} }, true)
    expect(html).toContain('role="alert"')
    expect(html).toContain('图片不可用')
    expect(html).toContain('>重试</span>')
    expect(html).toContain('aria-label="图片不可用 · 重试"')
    expect(html).not.toContain('<img')
    expect(html).not.toContain('data-cropped')
    expect(html).not.toContain('查看全图')
    expect(html).not.toContain('aria-label="查看完整的长截图"')
    expect(html).toContain('class="chat-browser-shot"')
    expect(html).toContain('aspect-ratio')
  })

  it('renders the screenshot and cropped hint once a url arrives', () => {
    const html = view({ url: 'blob:shot', failed: false, retry: () => {} }, true)
    expect(html).toContain('<img src="blob:shot"')
    expect(html).not.toContain('role="alert"')
    expect(html).toContain('data-cropped="true"')
    expect(html).toContain('aria-label="查看完整的长截图"')
    expect(html).toContain('查看全图')
  })

  it('retries a failed screenshot on activation instead of opening the viewer', () => {
    let retries = 0
    let opens = 0
    browserShotClick(true, () => { retries += 1 }, () => { opens += 1 })()
    expect(retries).toBe(1)
    expect(opens).toBe(0)
    browserShotClick(false, () => { retries += 1 }, () => { opens += 1 })()
    expect(retries).toBe(1)
    expect(opens).toBe(1)
  })

  it('loads screenshots with useImageLoad gated by useNearView, not useImageUrl', () => {
    const source = readFileSync(new URL('./ChatBrowserCard.tsx', import.meta.url), 'utf8')
    expect(source).not.toMatch(/useImageUrl\b/)
    expect(source).toContain('useNearView(frame)')
    expect(source).toMatch(/useImageLoad\(near \? image\.id : ''\)/)
    expect(source).toContain('onClick={browserShotClick(failed, retry, onOpen)}')
    expect(source).toContain('ChatImages.imageUnavailable')
    expect(source).toContain('Common.retry')
  })
})
