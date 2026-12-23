import { describe, expect, it } from 'vitest'
import { browserDestination, browserSearchUrl, looksLikeBrowserAddress } from './browser-search'

describe('what the browser address bar does with what was typed', () => {
  it('treats schemes, local servers, IPs and dotted hosts as addresses', () => {
    for (const address of ['https://example.com/a?b=1#c', 'http://example.com', 'file:///C:/demo.html', 'about:blank', 'data:text/html,hi', 'localhost:3000', '127.0.0.1:5173/x', 'example.com', 'www.baidu.com/s?wd=x', 'sub.example.co.uk:8080/path']) {
      expect(looksLikeBrowserAddress(address), address).toBe(true)
      expect(browserDestination(address), address).toMatchObject({ search: false })
    }
    expect(browserDestination('example.com').url).toBe('https://example.com')
    expect(browserDestination('localhost:3000').url).toBe('http://localhost:3000')
    expect(browserDestination('https://example.com/a?b=1#c').url).toBe('https://example.com/a?b=1#c')
  })

  it('searches for words, phrases, dotted Chinese text and anything that is not a host', () => {
    for (const query of ['隔膜泵', '真空泵 选型', '酶改造.有哪些', 'V2EX', 'C++', 'example.com 价格', 'justaword']) {
      expect(looksLikeBrowserAddress(query), query).toBe(false)
      expect(browserDestination(query), query).toMatchObject({ search: true })
    }
    expect(browserDestination('隔膜泵').url).toBe(`https://www.bing.com/search?q=${encodeURIComponent('隔膜泵')}`)
    expect(browserDestination('真空泵 选型', 'baidu').url).toBe(`https://www.baidu.com/s?wd=${encodeURIComponent('真空泵 选型')}`)
    expect(browserDestination('vacuum pump', 'google').url).toBe('https://www.google.com/search?q=vacuum%20pump')
  })

  it('searches with the chosen engine and trims the query', () => {
    expect(browserSearchUrl(' 隔膜泵 ', 'bing')).toBe(`https://www.bing.com/search?q=${encodeURIComponent('隔膜泵')}`)
    expect(browserSearchUrl('vacuum pump', 'google')).toBe('https://www.google.com/search?q=vacuum%20pump')
    expect(browserSearchUrl('真空泵', 'baidu')).toBe(`https://www.baidu.com/s?wd=${encodeURIComponent('真空泵')}`)
  })
})
