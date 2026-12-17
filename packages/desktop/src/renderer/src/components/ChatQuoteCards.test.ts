import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { QuoteCards, QuotePreview } from './ChatQuoteCards'

const quotes = [
  { id: '1', source: null, text: '选段原文', note: '我的备注' },
  { id: '2', source: null, text: '另一段', note: '' }
]
const noop = () => {}

it('shows the pending count and clear action while keeping passages collapsed', () => {
  const html = renderToStaticMarkup(createElement(QuotePreview, {
    quotes, onNote: noop, onText: noop, onRemove: noop, onClear: noop, onDone: noop
  }))
  expect(html).toContain('2 条注释')
  expect(html).toContain('aria-haspopup="dialog" aria-expanded="false"')
  expect(html).toContain('清除所有注释')
  expect(html).not.toContain('选段原文')
  expect(html).not.toContain('我的备注')
})

it('leaves the original inline plan feedback available', () => {
  const html = renderToStaticMarkup(createElement(QuoteCards, {
    quotes, onNote: noop, onRemove: noop, onDone: noop
  }))
  expect(html).toContain('选段原文')
  expect(html).toContain('我的备注')
  expect(html).not.toContain('条注释')
})
