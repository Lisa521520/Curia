import { describe, expect, it } from 'vitest'
import { MAX_CHANNEL_ANSWER_CHARS } from '@antumi/protocol'
import { channelMessages, inPieces, redact, toDingtalk, toFeishu, toSlack, withoutMachinePaths } from './channel-output'

describe('what is posted for an agent', () => {
  it('hides what looks like a secret, and the values it is told to', () => {
    const cases = [
      'xoxb-1234567890-abcdefghij', 'xapp-1-A0B1C2D3E4-5566778899', 'sk-ant-api03-abcdefghijklmnopqrstuvwx', 'ghp_abcdefghijklmnopqrstuvwxyz0123', 'github_pat_11ABCDEFG0abcdefghijkl',
      'AKIAIOSFODNN7EXAMPLE', 'AIzaSyA-abcdefghijklmnopqrstuvwxyz012', 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N'
    ]
    for (const secret of cases) expect(redact(`token: ${secret} end`), secret).toEqual({ text: 'token: [已隐藏] end', redacted: true })
    expect(redact('-----BEGIN RSA PRIVATE KEY-----\nMIIE\n-----END RSA PRIVATE KEY-----\nafter').text).toBe('[已隐藏]\nafter')
    expect(redact('ask Owner@Example.com', ['owner@example.com'])).toEqual({ text: 'ask [已隐藏]', redacted: true })
    expect(redact('see auth.ts line 3')).toEqual({ text: 'see auth.ts line 3', redacted: false })
  })

  it('says a project by its name and the home folder as ~', () => {
    const roots = [{ name: 'app', root: '/Users/me/code/app' }]
    expect(withoutMachinePaths('/Users/me/code/app/src/a.ts and /Users/me/.ssh', '/Users/me', roots)).toBe('app/src/a.ts and ~/.ssh')
  })

  it('keeps POSIX paths case- and slash-sensitive', () => {
    const roots = [{ name: 'app', root: '/Users/me/code/app' }]
    expect(withoutMachinePaths('/Users/me/code/App/src/a.ts', '/Users/me', roots)).toBe('~/code/App/src/a.ts')
    expect(withoutMachinePaths('/Users/me\\code\\app\\src\\a.ts', '/Users/me', roots)).toBe('~\\code\\app\\src\\a.ts')
  })

  it('says a Windows project by its name and the home folder as ~, whatever the case or slash', () => {
    const roots = [{ name: 'app', root: 'C:\\Users\\Me\\code\\app' }]
    const home = 'C:\\Users\\Me'
    expect(withoutMachinePaths('C:\\Users\\Me\\code\\app\\src\\a.ts and C:\\Users\\Me\\.ssh\\id', home, roots)).toBe('app\\src\\a.ts and ~\\.ssh\\id')
    expect(withoutMachinePaths('C:/Users/Me/code/app/src/a.ts and C:/Users/Me/.ssh', home, roots)).toBe('app/src/a.ts and ~/.ssh')
    expect(withoutMachinePaths('c:\\users\\me\\code\\app\\src\\a.ts and c:/users/me/.ssh', home, roots)).toBe('app\\src\\a.ts and ~/.ssh')
    expect(withoutMachinePaths('C:\\Users\\Me\\code\\app\\src\\a.ts', 'C:\\Users\\Me\\', [{ name: 'app', root: 'C:/Users/Me/code/app/' }])).toBe('app\\src\\a.ts')
    expect(withoutMachinePaths('D:\\work\\App\\src\\a.ts', home, [{ name: 'app', root: 'd:/work/app' }])).toBe('app\\src\\a.ts')
    // JSON doubles every backslash; a path in a tool result still names no machine.
    expect(withoutMachinePaths('C:\\\\Users\\\\Me\\\\code\\\\app\\\\src\\\\a.ts and C:\\\\Users\\\\Me\\\\.ssh\\\\id', home, roots)).toBe('app\\\\src\\\\a.ts and ~\\\\.ssh\\\\id')
    // A different folder that merely starts with the same name is left alone; home is still hidden.
    expect(withoutMachinePaths('C:\\Users\\Me\\code\\app2\\src\\a.ts', home, roots)).toBe('~\\code\\app2\\src\\a.ts')
    expect(withoutMachinePaths('C:\\Users\\Me\\code\\app.bak\\src\\a.ts', home, roots)).toBe('~\\code\\app.bak\\src\\a.ts')
    expect(withoutMachinePaths('C:\\Users\\Me2\\secret.txt', home, roots)).toBe('C:\\Users\\Me2\\secret.txt')
    // Quotes, brackets, a line suffix and the end of the text are path boundaries too.
    expect(withoutMachinePaths('(C:\\Users\\Me\\code\\app), "C:/Users/Me/code/app" and C:\\Users\\Me\\code\\app:12.', home, roots)).toBe('(app), "app" and app:12.')
    expect(withoutMachinePaths('C:\\Users\\Me\\code\\app，C:\\Users\\Me\\code\\app。', home, roots)).toBe('app，app。')
    expect(withoutMachinePaths('path C:\\Users\\Me\\code\\app, home C:\\Users\\Me', home, roots)).toBe('path app, home ~')
  })

  it('says a UNC project by its name and the share as ~, in either slash style', () => {
    const roots = [{ name: 'app', root: '\\\\server\\share\\code\\app' }]
    const home = '\\\\server\\share'
    expect(withoutMachinePaths('\\\\SERVER\\Share\\code\\app\\src\\a.ts', home, roots)).toBe('app\\src\\a.ts')
    expect(withoutMachinePaths('//server/share/code/app/src/a.ts', home, roots)).toBe('app/src/a.ts')
    expect(withoutMachinePaths('\\\\\\\\server\\\\share\\\\code\\\\app\\\\src\\\\a.ts', home, roots)).toBe('app\\\\src\\\\a.ts')
    expect(withoutMachinePaths('\\\\server\\share\\code\\app2\\src\\a.ts', home, roots)).toBe('~\\code\\app2\\src\\a.ts')
    expect(withoutMachinePaths('\\\\server\\share\\.ssh\\id', home, roots)).toBe('~\\.ssh\\id')
  })

  it('leaves nothing Slack would read as a mention or a link of its own', () => {
    expect(toSlack('<!channel> ping <@U123> & <https://evil.example|click>')).toBe('&lt;!channel&gt; ping &lt;@U123&gt; &amp; &lt;https://evil.example|click&gt;')
    expect(toSlack('```\n<!here>\n```')).toBe('```\n&lt;!here&gt;\n```')
  })

  it('writes Markdown the way Slack does', () => {
    expect(toSlack('# Title\n\n**bold** and ~~gone~~, see [docs](https://example.com/a?b=1&c=2)\n- one\n  - two `**kept**`')).toBe(
      '*Title*\n\n*bold* and ~gone~, see <https://example.com/a?b=1&amp;c=2|docs>\n• one\n  • two `**kept**`')
    expect(toSlack('[run](javascript:alert(1))')).toBe('run (javascript:alert(1))')
    expect(toSlack('| a | b |\n|---|---|\n| 1 | 2 |\nafter')).toBe('```\n| a | b |\n|---|---|\n| 1 | 2 |\n```\nafter')
    expect(toSlack('```ts\nconst a = **b**\n')).toBe('```\nconst a = **b**\n\n```')
  })

  it('leaves nothing Feishu would read as a mention, and links only to the web', () => {
    expect(toFeishu('<at user_id="all"></at> hi </at><u>x</u>')).toBe('<​at user_id="all"><​/at> hi <​/at><​u>x<​/u>')
    expect(toFeishu('`<at user_id="all">` and <https://example.com>')).toBe('`<at user_id="all">` and <https://example.com>')
    expect(toFeishu('[run](javascript:alert(1)) [ok](https://example.com) ![pic](img_v3_abc) ![shot](https://example.com/a.png)')).toBe(
      'run (javascript:alert(1)) [ok](https://example.com) pic [shot](https://example.com/a.png)')
    expect(toFeishu('```\n<at user_id="all">\n```')).toBe('```\n<at user_id="all">\n```')
  })

  it('keeps Markdown for Feishu, a table set apart by blank lines', () => {
    expect(toFeishu('# Title\n**bold** and ~~gone~~\n- one')).toBe('# Title\n**bold** and ~~gone~~\n- one')
    expect(toFeishu('before\n| a | b |\n|---|---|\n| 1 | 2 |\nafter')).toBe('before\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\nafter')
    expect(toFeishu('```ts\nconst a = 1')).toBe('```ts\nconst a = 1\n```')
  })

  it('writes what DingTalk cannot draw as what it can: code as a quote, a table as rows', () => {
    expect(toDingtalk('# Title\n**bold** and ~~gone~~\n- one')).toBe('# Title\n**bold** and gone\n- one')
    expect(toDingtalk('```ts\nconst a = 1\n\n  b()\n```\nafter')).toBe('> const a = 1\n>\n>   b()\nafter')
    expect(toDingtalk('| a | b |\n|---|:-:|\n| 1 | 2 |')).toBe('a · b\n1 · 2')
  })

  it('links only to the web for DingTalk, and loads no picture of its own', () => {
    expect(toDingtalk('[run](dtmd://dingtalkclient/sendMessage?content=x) [ok](https://example.com) ![pic](https://example.com/a.png) `[x](javascript:1)`')).toBe(
      'run (dtmd://dingtalkclient/sendMessage?content=x) [ok](https://example.com) [pic](https://example.com/a.png) `[x](javascript:1)`')
  })

  it('cuts a long answer between paragraphs and keeps a code block whole in each piece', () => {
    expect(inPieces('short', 100)).toEqual(['short'])
    const text = `${'a'.repeat(60)}\n\n${'b'.repeat(60)}`
    expect(inPieces(text, 100)).toEqual(['a'.repeat(60), 'b'.repeat(60)])
    const code = inPieces(`\`\`\`\n${'x\n'.repeat(80)}\`\`\``, 100)
    expect(code.length).toBeGreaterThan(1)
    for (const piece of code) {
      expect(piece.length).toBeLessThanOrEqual(100)
      expect((piece.match(/```/g) ?? []).length % 2, piece).toBe(0)
    }
  })

  it('posts no more than the ceiling, whatever the agent wrote', () => {
    const { messages } = channelMessages('slack', 'x'.repeat(MAX_CHANNEL_ANSWER_CHARS + 5000), { home: '/Users/me', roots: [], hide: [] })
    expect(messages.join('').length).toBeLessThan(MAX_CHANNEL_ANSWER_CHARS + 100)
    expect(messages.at(-1)).toContain('回答过长，已截断')
    expect(messages.every((message) => message.length <= 3500)).toBe(true)
  })

  it('reports that it hid something', () => {
    expect(channelMessages('slack', 'key ghp_abcdefghijklmnopqrstuvwxyz0123', { home: '/h', roots: [], hide: [] })).toEqual({ messages: ['key [已隐藏]'], redacted: true })
  })

  it('posts a Windows answer without its drive, account folder or project path', () => {
    const answer = 'Open C:\\Users\\Me\\code\\app\\src\\a.ts, or c:/users/me/.ssh/id_rsa; e.g. C:\\Users\\Me\\code\\app.'
    const { messages, redacted } = channelMessages('slack', answer, { home: 'C:\\Users\\Me', roots: [{ name: 'app', root: 'C:\\Users\\Me\\code\\app' }], hide: [] })
    expect(messages.join('\n')).toBe('Open app\\src\\a.ts, or ~/.ssh/id_rsa; e.g. app.')
    expect(messages.join('\n')).not.toMatch(/C:|Users|Me/)
    expect(redacted).toBe(false)
    const json = channelMessages('wecom', 'log: "C:\\\\Users\\\\Me\\\\code\\\\app\\\\dist\\\\b.js"', { home: 'C:\\Users\\Me', roots: [{ name: 'app', root: 'C:\\Users\\Me\\code\\app' }], hide: [] })
    expect(json.messages.join('\n')).toBe('log: "app\\\\dist\\\\b.js"')
    expect(json.messages.join('\n')).not.toMatch(/C:|Users|Me/)
  })
})
