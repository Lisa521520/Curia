// Added with lite.197: every Markdown / LaTeX form a reply may carry, through the real plugin chain
// (markdown-syntax + remark-math + remark-gfm/alerts/breaks/CJK + rehype-highlight + rehype-katex).
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import Markdown from 'react-markdown'
import rehypeHighlight from 'rehype-highlight'
import rehypeKatex from 'rehype-katex'
import remarkMath from 'remark-math'
import { describe, expect, it } from 'vitest'
import { remarkPlugins } from './markdown-syntax'
import { normalizeMarkdownMath } from './markdown-math'

const render = (source: string, streaming = false) => renderToStaticMarkup(createElement(Markdown, {
  remarkPlugins: [...remarkPlugins, remarkMath],
  rehypePlugins: streaming ? [rehypeKatex] : [rehypeHighlight, rehypeKatex],
}, normalizeMarkdownMath(source)))
const visible = (html: string) => html.replace(/<annotation[^>]*>.*?<\/annotation>/gs, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
const katex = (html: string) => (html.match(/class="katex"/g) ?? []).length
const display = (html: string) => (html.match(/class="katex-display"/g) ?? []).length
const errors = (html: string) => (html.match(/class="katex-error"/g) ?? []).length

describe('Markdown formatting', () => {
  it('renders all six heading levels and inline emphasis, strike and code', () => {
    const html = render('# 一级\n\n## 二级\n\n### 三级\n\n#### 四级\n\n##### 五级\n\n###### 六级\n\n**粗体** *斜体* ***粗斜*** ~~删除~~ `行内`')
    for (const tag of ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'strong', 'em', 'del', 'code']) expect(html).toContain(`<${tag}`)
    expect(visible(html)).toContain('粗斜')
    expect(visible(html)).toContain('删除')
  })

  it('keeps CJK emphasis working next to punctuation', () => {
    const html = render('**加粗：**正文与*斜体：*文字')
    expect(html).toContain('<strong>加粗：</strong>')
    expect(html).toContain('<em>斜体：</em>')
  })

  it('renders nested unordered/ordered lists and task lists', () => {
    const html = render('- 一\n  - 一.一\n- 二\n\n1. 甲\n2. 乙\n\n- [ ] 未完成\n- [x] 已完成')
    expect(html).toContain('<ul>')
    expect(html).toContain('<ol>')
    expect(html).toContain('type="checkbox"')
    expect(html).toContain('checked=""')
    expect(visible(html)).toContain('一.一')
  })

  it('renders GFM tables with header, alignment and rows', () => {
    const html = render('| 左 | 中 | 右 |\n| :--- | :---: | ---: |\n| a | b | c |')
    expect(html).toContain('<table')
    expect(html).toContain('<th')
    expect((html.match(/<td/g) ?? []).length).toBe(3)
    expect(visible(html)).toContain('左 中 右 a b c')
  })

  it('renders GitHub alerts as callouts', () => {
    const html = render('> [!NOTE]\n> 这是一条提示。\n\n> [!WARNING]\n> 注意安全。')
    expect(html).toContain('chat-alert')
    expect(html).toContain('data-alert="note"')
    expect(html).toContain('data-alert="warning"')
    expect(visible(html)).toBe('这是一条提示。 注意安全。')
  })

  it('highlights fenced code and keeps inline code / code fences away from math', () => {
    const html = render('`\\[x\\]` 与 `$x$` 与 `\\(y\\)`\n\n```python\ndef f(x):\n    return x * 2\n```\n\n```latex\n\\[\n\\frac{a}{b}\n\\]\n```\n\n```\n\\ce{H2SO4} $x$\n```')
    expect(html).toContain('language-python')
    expect(html).toContain('hljs')
    expect(html).toContain('\\[x\\]')
    expect(html).toContain('\\frac{a}{b}')
    expect(html).toContain('\\ce{H2SO4}')
    expect(katex(html)).toBe(0)
  })

  it('renders inline, autolink and reference links', () => {
    const html = render('[链接](https://example.com) 和 <https://example.org> 以及 [ref]\n\n[ref]: https://example.net')
    expect(html).toContain('href="https://example.com"')
    expect(html).toContain('href="https://example.org"')
    expect(html).toContain('href="https://example.net"')
  })

  it('keeps raw HTML as text (react-markdown without rehype-raw)', () => {
    const html = render('<b>粗体</b> 与 <div>块</div> 应该当文本显示。')
    expect(html).toContain('&lt;b&gt;')
    expect(html).not.toContain('<b>粗体</b>')
  })

  it('renders horizontal rules, line breaks, blockquotes and escapes', () => {
    const html = render('第一行\n第二行\n\n---\n\n> 引用一\n>\n> 引用二\n\n\\*不是斜体\\* 与 \\# 不是标题')
    expect(html).toContain('<br')
    expect(html).toContain('<hr')
    expect(html).toContain('<blockquote>')
    expect(visible(html)).toContain('*不是斜体* 与 # 不是标题')
    expect(html).not.toContain('<em>不是斜体')
  })

  it('keeps math typesetting while a reply streams (only highlighting waits)', () => {
    const html = render('前 \\(x^2\\) 后\n\n```js\nconst a = 1\n```', true)
    expect(katex(html)).toBe(1)
    expect(html).not.toContain('hljs')
    expect(render('前 \\(x^2\\) 后\n\n```js\nconst a = 1\n```').replace('class="hljs', 'class="hljs')).toContain('hljs')
  })
})

describe('LaTeX delimiters and contexts', () => {
  it('renders display and inline formulas', () => {
    const html = render('基本公式\n\n\\[\n\\text{比活力 (U/mg)}=\\frac{\\text{总酶活力 (U)}}{\\text{总蛋白质量 (mg)}}\n\\]\n\n以及 \\(E=mc^2\\)。')
    expect(display(html)).toBe(1)
    expect(katex(html)).toBe(2)
    expect(errors(html)).toBe(0)
    expect(visible(html)).not.toContain('\\frac')
    expect(visible(html)).not.toContain('\\(')
  })

  it('supports $$ blocks, same-line $$, single-$ and multi-line \\( \\) inline math', () => {
    const html = render('块\n\n$$\na^2+b^2=c^2\n$$\n\n同线 $$x=1$$ 与 $y^2$ 与多行 \\(a =\n b + c\\)。')
    expect(display(html)).toBe(1)
    expect(katex(html)).toBe(4)
    expect(errors(html)).toBe(0)
  })

  it('keeps display formulas inside loose, tight and ordered list items', () => {
    const loose = render('- 公式：\n\n  \\[\n  a = b + c\n  \\]\n\n- 下一条')
    expect(loose).toMatch(/<li>[\s\S]*class="katex-display"[\s\S]*<\/li>/)
    const tight = render('- 公式：\n  \\[\n  a = b + c\n  \\]\n- 下一条')
    expect(tight).toMatch(/<li>[\s\S]*class="katex-display"[\s\S]*<\/li>/)
    expect((tight.match(/<li>/g) ?? []).length).toBe(2)
    const ordered = render('1. 第一步\n\n   \\[\n   x = 1\n   \\]\n\n2. 第二步')
    expect(ordered).toMatch(/<li>[\s\S]*class="katex-display"[\s\S]*<\/li>/)
    expect(ordered).toContain('<ol>')
  })

  it('keeps display formulas inside blockquotes and alerts', () => {
    const quote = render('> 公式：\n> \\[\n> a = b + c\n> \\]\n>\n> 结束')
    expect(quote).toMatch(/<blockquote>[\s\S]*class="katex-display"[\s\S]*<\/blockquote>/)
    expect(visible(quote)).not.toContain('&gt; a')
    const alert = render('> [!NOTE]\n> 公式 \\(x^2\\) 与\n>\n> \\[\n> y = x^2\n> \\]\n>\n> 完。')
    expect(alert).toContain('chat-alert')
    expect(katex(alert)).toBe(2)
    expect(display(alert)).toBe(1)
  })

  it('renders inline math in headings, bold, tables, links, blockquotes and task lists', () => {
    const html = render('### 标题中的 \\(\\alpha\\)\n\n**加粗中的 \\(y^3\\)**\n\n| 名称 | 公式 |\n| --- | --- |\n| 平方 | \\(a^2\\) |\n| 分式 | $\\frac{1}{2}$ |\n\n> 引用中的 \\(z\\)\n\n[公式 \\(x^2\\)](https://example.com)\n\n- [ ] 计算 \\(x+1\\)\n- [x] 验证 \\(y\\)')
    expect(html).toMatch(/<h3>[\s\S]*class="katex"[\s\S]*<\/h3>/)
    expect(html).toMatch(/<strong>[\s\S]*class="katex"[\s\S]*<\/strong>/)
    expect(html).toMatch(/<td[^>]*>[\s\S]*class="katex"[\s\S]*<\/td>/)
    expect(html).toMatch(/<blockquote>[\s\S]*class="katex"[\s\S]*<\/blockquote>/)
    expect(html).toMatch(/<a [^>]*href="https:\/\/example.com"[\s\S]*class="katex"[\s\S]*<\/a>/)
    expect(html).toContain('type="checkbox"')
    expect(katex(html)).toBe(8)
    expect(errors(html)).toBe(0)
  })

  it('renders aligned blocks with Chinese \\text, tags, boxed, symbols and matrices', () => {
    const aligned = render('\\[\n\\begin{aligned}\n\\text{比活力} &= \\frac{\\text{总酶活力}}{\\text{总蛋白质量}} \\\\\n&= \\frac{200{,}000}{280{,}000} \\\\\n&= 0.714\\ \\text{mg/mL}\n\\end{aligned}\n\\]')
    expect(display(aligned)).toBe(1)
    expect(errors(aligned)).toBe(0)
    expect(visible(aligned)).toContain('比活力')
    expect(visible(aligned)).toContain('mg/mL')
    const mixed = render('\\[\n\\boxed{E = mc^2} \\tag{1}\n\\]\n\n\\[\n\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix},\\quad \\sqrt[3]{x},\\quad \\lim_{x\\to0}\\frac{\\sin x}{x}=1,\\quad \\int_0^1 x^2\\,dx,\\quad \\binom{n}{k},\\quad \\vec{v},\\quad \\overline{AB},\\quad \\overset{!}{=},\\quad \\operatorname{rank}(A)\n\\]')
    expect(display(mixed)).toBe(2)
    expect(errors(mixed)).toBe(0)
    const spacing = render('\\[\n\\left[ \\frac{a}{b} \\right] + \\left( c \\right) \\\\[4pt]\n\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}\n\\]')
    expect(display(spacing)).toBe(1)
    expect(errors(spacing)).toBe(0)
  })

  it('renders bare LaTeX environments without \\[ \\] delimiters', () => {
    const envs: Record<string, string> = {
      align: '\\begin{align}\na &= b \\\\\nc &= d\n\\end{align}',
      'align*': '\\begin{align*}\na &= b \\\\\nc &= d\n\\end{align*}',
      'alignat{2}': '\\begin{alignat}{2}\na &= b & c &= d\n\\end{alignat}',
      'alignat*{2}': '\\begin{alignat*}{2}\na &= b & c &= d\n\\end{alignat*}',
      'alignedat{2}': '\\begin{alignedat}{2}\na &= b & c &= d\n\\end{alignedat}',
      aligned: '\\begin{aligned}\na &= b \\\\\nc &= d\n\\end{aligned}',
      gather: '\\begin{gather}\na = b \\\\\nc = d\n\\end{gather}',
      'gather*': '\\begin{gather*}\na = b \\\\\nc = d\n\\end{gather*}',
      gathered: '\\begin{gathered}\na = b \\\\\nc = d\n\\end{gathered}',
      equation: '\\begin{equation}\nE = mc^2\n\\end{equation}',
      'equation*': '\\begin{equation*}\nE = mc^2\n\\end{equation*}',
      cases: '\\begin{cases}\nx & x>0 \\\\\n-x & x\\le 0\n\\end{cases}',
      dcases: '\\begin{dcases}\nx & x>0 \\\\\n-x & x\\le 0\n\\end{dcases}',
      rcases: '\\begin{rcases}\nx & x>0 \\\\\n-x & x\\le 0\n\\end{rcases}',
      matrix: '\\begin{matrix}\na & b \\\\\nc & d\n\\end{matrix}',
      pmatrix: '\\begin{pmatrix}\na & b \\\\\nc & d\n\\end{pmatrix}',
      bmatrix: '\\begin{bmatrix}\na & b \\\\\nc & d\n\\end{bmatrix}',
      Bmatrix: '\\begin{Bmatrix}\na & b \\\\\nc & d\n\\end{Bmatrix}',
      vmatrix: '\\begin{vmatrix}\na & b \\\\\nc & d\n\\end{vmatrix}',
      Vmatrix: '\\begin{Vmatrix}\na & b \\\\\nc & d\n\\end{Vmatrix}',
      smallmatrix: '\\begin{smallmatrix}\na & b \\\\\nc & d\n\\end{smallmatrix}',
      array: '\\begin{array}{cc}\na & b \\\\\n\\hline\nc & d\n\\end{array}',
      CD: '\\begin{CD}\nA @>>> B\n\\end{CD}',
      split: '\\begin{split}\na &= b \\\\\nc &= d\n\\end{split}',
    }
    for (const [env, source] of Object.entries(envs)) {
      const html = render(source)
      expect(katex(html), env).toBe(1)
      expect(display(html), env).toBe(1)
      expect(errors(html), env).toBe(0)
      expect(visible(html), env).not.toContain('\\begin')
    }
  })

  it('keeps environments inside blockquotes and list items', () => {
    const quote = render('> 推导：\n> \\begin{aligned}\n> a &= b \\\\\n> c &= d\n> \\end{aligned}\n> 结束')
    expect(quote).toMatch(/<blockquote>[\s\S]*class="katex-display"[\s\S]*<\/blockquote>/)
    const list = render('- 推导：\n  \\begin{aligned}\n  a &= b \\\\\n  c &= d\n  \\end{aligned}\n- 下一项')
    expect(list).toMatch(/<li>[\s\S]*class="katex-display"[\s\S]*<\/li>/)
    expect(errors(quote + list)).toBe(0)
    const cell = render('| 名称 | 公式 |\n| --- | --- |\n| 分段 | \\begin{cases} x & x>0 \\\\ -x & x\\le 0 \\end{cases} |')
    expect(cell).toContain('<table')
    expect(cell).toMatch(/<td[^>]*>[\s\S]*class="katex"[\s\S]*<\/td>/)
    expect(errors(cell)).toBe(0)
    const inline = render('- 分段函数 \\begin{cases} x & x>0 \\\\ -x & x\\le 0 \\end{cases} 结束')
    expect(katex(inline)).toBe(1)
    expect(errors(inline)).toBe(0)
  })

  it('renders bare and wrapped mhchem chemistry and units', () => {
    const html = render('硫酸：\\ce{H2SO4}，以及 \\(\\ce{CO2 + H2O -> H2CO3}\\)。\n\n\\[\n\\ce{2H2 + O2 -> 2H2O}\n\\]\n\n浓度 \\pu{0.714 mg/mL} 与 \\(\\pu{200 U/mL}\\)。\n\n| 物质 | 化学式 |\n| --- | --- |\n| 硫酸 | \\ce{H2SO4} |\n\n**\\ce{NaCl}** 溶液\n\n\\[\n\\ce{CH3COOH <=> CH3COO- + H+}\n\\]')
    expect(html).toContain('class="katex"')
    expect(errors(html)).toBe(0)
    expect(visible(html)).not.toContain('\\ce')
    expect(visible(html)).not.toContain('\\pu')
    expect(visible(html)).toContain('NaCl')
    expect(visible(html)).toContain('0.714 mg')
    expect(katex(html)).toBeGreaterThanOrEqual(8)
  })

  it('keeps escaped literal brackets, regex brackets and empty brackets as text', () => {
    const html = render('见文献\\[1\\]与\\[注\\]；正则 \\[0-9\\] 匹配数字。\n\n\\[1\\] 这是参考文献说明\n\n空 \\[\\] 结束。')
    expect(katex(html)).toBe(0)
    expect(visible(html)).toContain('[1]')
    expect(visible(html)).toContain('[注]')
    expect(visible(html)).toContain('[0-9]')
    expect(visible(html)).toContain('[]')
  })

  it('leaves currency alone while reading math around it', () => {
    const html = render('价格 $5，另一件 $10。价格 $5-$10 与 $5 - $10 与 $5.00–$10.00，US$5；另有 $x$ 公式。花了 \\$5 买书。')
    expect(visible(html)).toContain('$5，另一件 $10')
    expect(visible(html)).toContain('$5-$10')
    expect(visible(html)).toContain('$5.00–$10.00')
    expect(visible(html)).toContain('US$5')
    expect(visible(html)).toContain('花了 $5 买书')
    expect(katex(html)).toBe(1)
    expect(errors(html)).toBe(0)
  })

  it('handles adjacent inline spans and escaped dollars inside math', () => {
    const adjacent = render('\\(a\\)\\(b\\) 与 $c$$d$ 与 $e$-$f$')
    expect(katex(adjacent)).toBe(6)
    expect(errors(adjacent)).toBe(0)
    expect(visible(adjacent)).toContain('a')
    const dollar = render('\\(\\$5\\) 与 \\(\\text{价格 }\\$5\\) 与 $\\$10$。')
    expect(katex(dollar)).toBe(3)
    expect(errors(dollar)).toBe(0)
    expect(visible(dollar)).toContain('$5')
    expect(visible(dollar)).toContain('价格')
  })

  it('leaves unclosed delimiters as text instead of failing', () => {
    const html = render('未闭合 \\[ x=1 与未闭合 \\( y=2 结束。')
    expect(katex(html)).toBe(0)
    expect(errors(html)).toBe(0)
    expect(visible(html)).toContain('[ x=1')
    expect(visible(html)).toContain('( y=2')
  })

  it('renders inline math inside a heading/mixed prose and keeps code untouched', () => {
    const text = '质量浓度 \\(c = \\frac{m}{V}\\)，所以 \\(m = c \\cdot V\\)；若 \\(c=0.714\\ \\text{mg/mL}\\)，\\(V=1\\ \\text{mL}\\)，则 \\(m=0.714\\ \\text{mg}\\)。`\\(x\\)`'
    const html = render(text)
    expect(katex(html)).toBe(5)
    expect(errors(html)).toBe(0)
    expect(visible(html)).toContain('质量浓度')
    expect(html).toContain('<code>\\(x\\)</code>')
  })
})
