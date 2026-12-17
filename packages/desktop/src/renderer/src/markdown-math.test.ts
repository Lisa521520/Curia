// Added with lite.196: LaTeX in replies arrives as \[ … \] / \( … \), which remark-math does not read.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import Markdown from 'react-markdown'
import rehypeKatex from 'rehype-katex'
import remarkMath from 'remark-math'
import { describe, expect, it } from 'vitest'
import { normalizeMarkdownMath } from './markdown-math'

const render = (text: string) => renderToStaticMarkup(createElement(Markdown, { remarkPlugins: [remarkMath], rehypePlugins: [rehypeKatex] }, normalizeMarkdownMath(text)))
const visible = (html: string) => html.replace(/<annotation[^>]*>.*?<\/annotation>/gs, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()

describe('normalizeMarkdownMath', () => {
  it('turns the display delimiters agents write into $$ blocks', () => {
    const source = '基本公式\n\n\\[\n\\text{比活力 (U/mg)}=\\frac{\\text{总酶活力 (U)}}{\\text{总蛋白质量 (mg)}}\n\\]\n\n因此'
    const out = normalizeMarkdownMath(source)
    expect(out).toContain('$$\n\\text{比活力 (U/mg)}=\\frac{\\text{总酶活力 (U)}}{\\text{总蛋白质量 (mg)}}\n$$')
    expect(out).not.toContain('\\[')
    expect(out).not.toContain('\\]')
  })

  it('turns inline delimiters into inline $$ math (not single dollars)', () => {
    expect(normalizeMarkdownMath('其中 \\(E=mc^2\\) 与 \\(\\frac{a}{b}\\) 都是公式')).toBe('其中 $$E=mc^2$$ 与 $$\\frac{a}{b}$$ 都是公式')
  })

  it('leaves code spans and fenced blocks as written, and converts real dollar math', () => {
    const source = '`\\[x\\]` and `\\(y\\)`\n\n```latex\n\\[x\\]\n\\(y\\)\n```\n\n$$\na^2+b^2=c^2\n$$\n\n保留 $x+1$ 与 $E=mc^2$。'
    expect(normalizeMarkdownMath(source)).toBe('`\\[x\\]` and `\\(y\\)`\n\n```latex\n\\[x\\]\n\\(y\\)\n```\n\n$$\na^2+b^2=c^2\n$$\n\n保留 $$x+1$$ 与 $$E=mc^2$$。')
  })

  it('does not take \\left[ / \\right] or a \\\\ line break for a delimiter', () => {
    const source = '\\[ \\left[ a \\right] + b \\\\ c \\]'
    expect(normalizeMarkdownMath(source)).toBe('$$\n\\left[ a \\right] + b \\\\ c\n$$')
  })

  it('handles several display formulas with prose between them', () => {
    const source = 'A\n\n\\[\na=1\n\\]\n\nB\n\n\\[\nb=2\n\\]\n\nC'
    expect(normalizeMarkdownMath(source)).toContain('$$\na=1\n$$')
    expect(normalizeMarkdownMath(source)).toContain('$$\nb=2\n$$')
    expect(normalizeMarkdownMath(source)).toMatch(/^A\n\n\$\$\na=1\n\$\$\n\nB\n\n\$\$\nb=2\n\$\$\n\nC$/)
  })

  it('keeps Markdown escaped literal brackets in prose as text', () => {
    expect(normalizeMarkdownMath('见文献\\[1\\]与\\[注\\]；正则 \\[0-9\\] 匹配数字。')).toBe('见文献\\[1\\]与\\[注\\]；正则 \\[0-9\\] 匹配数字。')
    expect(normalizeMarkdownMath('\\[1\\] 这是参考文献说明')).toBe('\\[1\\] 这是参考文献说明')
    expect(normalizeMarkdownMath('空 \\[\\] 结束。')).toBe('空 \\[\\] 结束。')
  })

  it('keeps an inline formula with a strong LaTeX signal, and keeps container prefixes', () => {
    expect(normalizeMarkdownMath('结束符号是 \\[ \\text{结束} \\] 后继续。')).toBe('结束符号是 $$\\text{结束}$$ 后继续。')
    expect(normalizeMarkdownMath('> 公式：\n> \\[\n> a = b\n> \\]\n>\n> 结束')).toContain('> 公式：\n> $$\n> a = b\n> $$\n>\n> 结束')
    expect(normalizeMarkdownMath('- 公式：\n\n  \\[\n  a = b\n  \\]\n\n- 下一条')).toContain('- 公式：\n\n  $$\n  a = b\n  $$\n\n- 下一条')
  })

  it('leaves currency alone and still reads a following $x$ as math', () => {
    expect(normalizeMarkdownMath('价格 $5，另一件 $10。')).toBe('价格 \\$5，另一件 \\$10。')
    expect(normalizeMarkdownMath('价格 $5和$10。')).toBe('价格 \\$5和\\$10。')
    expect(normalizeMarkdownMath('价格 $5-$10 与 US$5；另有 $x$ 公式。')).toBe('价格 \\$5-\\$10 与 US\\$5；另有 $$x$$ 公式。')
    expect(normalizeMarkdownMath('花了 \\$5 买书。')).toBe('花了 \\$5 买书。')
  })

  it('separates adjacent inline spans with an invisible zero-width space, and collapses newlines', () => {
    expect(normalizeMarkdownMath('\\(a\\)\\(b\\)')).toBe('$$a$$\u200b$$b$$')
    expect(normalizeMarkdownMath('其中 \\(a =\n b + c\\) 结束。')).toBe('其中 $$a = b + c$$ 结束。')
  })

  it('wraps bare LaTeX environments and bare mhchem', () => {
    expect(normalizeMarkdownMath('\\begin{aligned}\na &= b\n\\end{aligned}')).toBe('$$\n\\begin{aligned}\na &= b\n\\end{aligned}\n$$')
    expect(normalizeMarkdownMath('硫酸：\\ce{H2SO4}，浓度 \\pu{0.714 mg/mL}。')).toBe('硫酸：$$\\ce{H2SO4}$$，浓度 $$\\pu{0.714 mg/mL}$$。')
    expect(normalizeMarkdownMath('`\\ce{H2SO4}` 与\n\n```\n\\begin{aligned}x\\end{aligned}\n```')).toBe('`\\ce{H2SO4}` 与\n\n```\n\\begin{aligned}x\\end{aligned}\n```')
  })

  it('keeps escaped dollars inside math working through inline $$', () => {
    expect(normalizeMarkdownMath('\\(\\$5\\) 与 $\\$10$ 与 \\(\\text{价格 }\\$5\\)')).toBe('$$\\$5$$ 与 $$\\$10$$ 与 $$\\text{价格 }\\$5$$')
  })
})

describe('KaTeX rendering of a reply', () => {
  it('renders display and inline formulas instead of raw brackets and backslashes', () => {
    const html = render('基本公式\n\n\\[\n\\text{比活力 (U/mg)}=\\frac{\\text{总酶活力 (U)}}{\\text{总蛋白质量 (mg)}}\n\\]\n\n以及 \\(E=mc^2\\)。')
    expect(html).toContain('class="katex-display"')
    expect(html).toMatch(/class="katex"/)
    const text = visible(html)
    expect(text).not.toContain('\\frac')
    expect(text).not.toContain('\\text')
    expect(text).not.toContain('\\[')
    expect(text).not.toContain('\\(')
    expect(text).toContain('比活力')
  })

  it('keeps math-looking text inside code as code', () => {
    const html = render('`\\[x\\]`\n\n```latex\n\\[x\\]\n```\n')
    expect(html).toContain('\\[x\\]')
    expect(html).not.toContain('katex-display')
  })

  it('does not throw on an unknown command while a reply is being written', () => {
    const html = render('\\[\n\\nope{x}\n\\]')
    expect(html).toContain('katex')
  })

  it('keeps existing $$ and $ math working', () => {
    const html = render('$$\na^2+b^2=c^2\n$$\n\n及 $x+1$')
    expect(html).toContain('class="katex-display"')
    expect(html).toMatch(/class="katex"/)
  })

  it('renders bare environments and mhchem', () => {
    expect(htmlFor('\\begin{align*}\na &= b \\\\\nc &= d\n\\end{align*}')).toContain('class="katex-display"')
    expect(htmlFor('\\ce{H2SO4}')).toContain('class="katex"')
    expect(htmlFor('\\pu{0.714 mg/mL}')).toContain('class="katex"')
  })
})

function htmlFor(text: string): string {
  return render(text)
}
