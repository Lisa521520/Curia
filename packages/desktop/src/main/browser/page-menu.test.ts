import { describe, expect, it, vi } from 'vitest'
import { pageMenuTemplate, type PageMenuActions, type PageMenuInput } from './page-menu'

const actions = (): PageMenuActions => ({ openLink: vi.fn(), copyLink: vi.fn(), cut: vi.fn(), copy: vi.fn(), paste: vi.fn(), selectAll: vi.fn(), back: vi.fn(), forward: vi.fn(), reload: vi.fn(), print: vi.fn(), devtools: vi.fn() })
const blank: PageMenuInput = { linkURL: '', selectionText: '', isEditable: false, editFlags: { canCut: false, canCopy: false, canPaste: false, canSelectAll: false }, canGoBack: false, canGoForward: false }
const labels = (items: ReturnType<typeof pageMenuTemplate>) => items.map((item) => item.type === 'separator' ? '—' : item.label)

describe('the page right-click menu', () => {
  it('opens a link in a new tab or copies its address, and copies selected text', () => {
    const acts = actions()
    const items = pageMenuTemplate({ ...blank, linkURL: 'https://example.com/a', selectionText: 'read this', editFlags: { ...blank.editFlags, canCopy: true } }, acts, 'zh-CN')
    expect(labels(items)).toEqual(['在新标签页中打开链接', '复制链接地址', '—', '复制', '—', '后退', '前进', '重新加载', '—', '打印…', '—', '开发者工具'])
    const byLabel = (label: string) => items.find((item) => item.type !== 'separator' && item.label === label)
    byLabel('在新标签页中打开链接')?.click?.(null as never, null as never, null as never)
    expect(acts.openLink).toHaveBeenCalledOnce()
    byLabel('复制链接地址')?.click?.(null as never, null as never, null as never)
    expect(acts.copyLink).toHaveBeenCalledOnce()
    byLabel('复制')?.click?.(null as never, null as never, null as never)
    expect(acts.copy).toHaveBeenCalledOnce()
  })

  it('offers cut, copy, paste and select all in a field only when the page allows each', () => {
    const items = pageMenuTemplate({ ...blank, isEditable: true, editFlags: { canCut: false, canCopy: true, canPaste: true, canSelectAll: true } }, actions(), 'en')
    const field = items.filter((item) => item.type !== 'separator' && ['Cut', 'Copy', 'Paste', 'Select all'].includes(String(item.label)))
    expect(field.map((item) => [item.label, item.enabled])).toEqual([['Cut', false], ['Copy', true], ['Paste', true], ['Select all', true]])
    // A link's non-web address is no link to open or copy.
    expect(labels(pageMenuTemplate({ ...blank, linkURL: 'javascript:alert(1)' }, actions(), 'en'))).not.toContain('Open link in new tab')
  })

  it('greys out back and forward when the page has nowhere to go, and has no page copy row without a selection', () => {
    const items = pageMenuTemplate({ ...blank, canGoBack: true }, actions(), 'en')
    const byLabel = (label: string) => items.find((item) => item.type !== 'separator' && item.label === label)
    expect(byLabel('Back')?.enabled).toBe(true)
    expect(byLabel('Forward')?.enabled).toBe(false)
    expect(labels(items)).not.toContain('Copy')
    expect(labels(items)).toContain('Developer tools')
  })
})
