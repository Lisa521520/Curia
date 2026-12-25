import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { SiteIcon } from './BrowserHistory'

describe('browser site icons', () => {
  it('draws the letter fallback instead of requesting a blocked remote favicon', () => {
    const html = renderToStaticMarkup(createElement(SiteIcon, { url: 'https://biohub.ai/esm/protein/atlas' }))
    expect(html).toContain('data-letter')
    expect(html).not.toContain('<img')
  })

  it('draws a globe for an address with no leading letter', () => {
    const html = renderToStaticMarkup(createElement(SiteIcon, { url: 'http://127.0.0.1:3000' }))
    expect(html).toContain('data-globe')
  })
})
