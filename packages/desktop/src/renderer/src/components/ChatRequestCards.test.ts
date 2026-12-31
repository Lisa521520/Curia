// Modified for Curia; see MODIFICATIONS.md.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { ChatItem } from '@antumi/protocol'
import { ChatApprovalCard, ChatQuestionCard, ChatRequestLine, composerFocusLost } from './ChatRequestCards'

vi.mock('../core-store', () => ({ perform: vi.fn() }))
vi.mock('../appearance', () => ({ isDarkTheme: () => false, onThemeChange: () => () => {} }))

type ApprovalItem = Extract<ChatItem, { kind: 'approval' }>
type ToolItem = Extract<ChatItem, { kind: 'tool' }>

const command = 'cd ~/.codex && rg -n session src | head -20'
const approval: ApprovalItem = {
  id: 'a:1', stageId: 'stage', revision: 1, at: 0, kind: 'approval', requestId: '1', tool: 'commandExecution',
  title: command, detail: '子 Agent 的请求：Not in allowlist: rg', toolItemId: 'tool:inner', decisions: ['allow', 'deny'], resolution: null
}
const render = (tool?: ToolItem) => renderToStaticMarkup(createElement(ChatApprovalCard, { conversationId: 'conversation', item: approval, tool }))

describe('approval card', () => {
  it('shows a subagent command in full, since no call in the chat holds it', () => {
    const html = render()
    expect(html).toContain('子 Agent 的请求：Not in allowlist: rg')
    expect(html).toContain(`<pre>${command.replace('&&', '&amp;&amp;')}</pre>`)
  })
  it('names a call to Curia\'s tools as the timeline does, not by the agent\'s title for it', () => {
    const input = JSON.stringify({ agent: 'claude', instruction: '计算 1+2', ref: 'calc-1-plus-2' })
    const item: ApprovalItem = { ...approval, tool: 'antumi.antumi_agent_dispatch', title: 'antumi-antumi_agent_dispatch: antumi_agent_dispatch', detail: null, toolItemId: 'tool:call' }
    const tool: ToolItem = { id: 'tool:call', stageId: 'stage', revision: 1, at: 0, kind: 'tool', name: 'antumi.antumi_agent_dispatch', title: 'antumi: antumi_agent_dispatch', input, status: 'running', output: null, diffs: [] }
    for (const html of [renderToStaticMarkup(createElement(ChatApprovalCard, { conversationId: 'conversation', item, tool })), renderToStaticMarkup(createElement(ChatRequestLine, { item, tool }))]) {
      expect(html).toContain('calc-1-plus-2')
      expect(html).not.toContain('antumi-antumi_agent_dispatch')
    }
  })
  it('knows a call to Curia\'s tools by the call where the request names only an MCP call', () => {
    const input = JSON.stringify({ agent: 'claude', instruction: '计算 1+2', ref: 'calc-1-plus-2' })
    // As Codex asks before any MCP call: the kind for its tool, the raw name for its title.
    const item: ApprovalItem = { ...approval, tool: 'mcpToolCall', title: 'antumi.antumi_agent_dispatch', detail: 'agent: claude\ninstruction: 计算 1+2', toolItemId: 'tool:call' }
    const tool: ToolItem = { id: 'tool:call', stageId: 'stage', revision: 1, at: 0, kind: 'tool', name: 'antumi.antumi_agent_dispatch', title: 'calc-1-plus-2', input, status: 'running', output: null, diffs: [] }
    const card = renderToStaticMarkup(createElement(ChatApprovalCard, { conversationId: 'conversation', item, tool }))
    const line = renderToStaticMarkup(createElement(ChatRequestLine, { item, tool }))
    for (const html of [card, line]) {
      expect(html).toContain('委派智能体')
      expect(html).not.toContain('antumi.antumi_agent_dispatch')
      expect(html).not.toContain('MCP 工具')
    }
    expect(line).toContain('calc-1-plus-2')
  })
  it('keeps another MCP server\'s call as the request names it', () => {
    const item: ApprovalItem = { ...approval, tool: 'mcpToolCall', title: 'github.create_issue', detail: null, toolItemId: 'tool:call' }
    const tool: ToolItem = { id: 'tool:call', stageId: 'stage', revision: 1, at: 0, kind: 'tool', name: 'github.create_issue', title: 'github.create_issue', input: '{}', status: 'running', output: null, diffs: [] }
    const line = renderToStaticMarkup(createElement(ChatRequestLine, { item, tool }))
    expect(line).toContain('MCP 工具')
    expect(line).toContain('github.create_issue')
  })
  it('offers to allow a site always, and says so once answered that way', () => {
    const site = { kind: 'host' as const, values: ['www.zhihu.com'], behavior: 'allow' as const }
    const item: ApprovalItem = {
      ...approval, tool: 'browser_host', title: 'www.zhihu.com', detail: 'https://www.zhihu.com/search?q=agents', toolItemId: null, decisions: ['allow', 'allowForSession', 'deny'],
      choices: [
        { id: 'allow', decision: 'allow', grants: [] },
        { id: 'allowForSession', decision: 'allowForSession', grants: [{ ...site, scope: 'run' }] },
        { id: 'allowAlways', decision: 'allowForSession', grants: [{ ...site, scope: 'user' }] },
        { id: 'deny', decision: 'deny', grants: [] }
      ]
    }
    const card = renderToStaticMarkup(createElement(ChatApprovalCard, { conversationId: 'conversation', item, tool: undefined }))
    expect(card).toContain('允许一次')
    expect(card).toContain('本会话允许')
    expect(card).toContain('始终允许这个网站')
    expect(renderToStaticMarkup(createElement(ChatRequestLine, { item: { ...item, resolution: 'allowedForSession', chosen: 'allowAlways' }, tool: undefined }))).toContain('所有会话都不再询问这个网站')
    expect(renderToStaticMarkup(createElement(ChatRequestLine, { item: { ...item, resolution: 'allowedForSession', chosen: 'allowForSession' }, tool: undefined }))).toContain('本会话不再询问')
  })
  it('takes the command from the call when the chat has it', () => {
    const tool: ToolItem = { id: 'tool:inner', stageId: 'stage', revision: 1, at: 0, kind: 'tool', name: 'commandExecution', title: 'rg', input: 'rg -n session', status: 'running', output: null, diffs: [] }
    expect(render(tool)).toContain('<pre>rg -n session</pre>')
  })
})

it('offers only one-time approval for the helper, without suggesting a permission mode switch', () => {
  const item: ApprovalItem = { ...approval, decisions: ['allow', 'allowForSession', 'deny'], choices: [
    { id: 'once', decision: 'allow', label: '允许一次', grants: [] },
    { id: 'session', decision: 'allowForSession', label: '本会话都允许', grants: [] },
    { id: 'rule', decision: 'allow', label: '保存规则', grants: [{ kind: 'rules', scope: 'local', behavior: 'allow', values: ['rm'] }] },
    { id: 'deny', decision: 'deny', grants: [] }
  ] }
  const html = renderToStaticMarkup(createElement(ChatApprovalCard, { conversationId: 'helper', item, tool: undefined, singleApproval: true }))
  expect(html).toContain('允许一次')
  expect(html).not.toContain('本会话都允许')
  expect(html).not.toContain('保存规则')
  expect(html).not.toContain('换个权限模式')
})

it('keeps skipping available without advertising Escape in a popup that uses it to collapse', () => {
  const item: Extract<ChatItem, { kind: 'question' }> = {
    id: 'q:1', stageId: 'stage', revision: 1, at: 0, kind: 'question', requestId: 'question',
    questions: [{ id: 'q', header: '', question: 'Which option?', options: [{ label: 'First', description: null }], multiSelect: false }],
    answers: null, resolution: null
  }
  const main = renderToStaticMarkup(createElement(ChatQuestionCard, { conversationId: 'conversation', item }))
  const popup = renderToStaticMarkup(createElement(ChatQuestionCard, { conversationId: 'conversation', item, escapeToSkip: false }))
  expect(main).toContain('<kbd>Esc</kbd>')
  expect(popup).not.toContain('<kbd>Esc</kbd>')
  expect(popup).toContain('不回答')
})


it.each([[2, '3'], [8, '9'], [9, '0'], [10, '0']] as const)('shows a usable Other shortcut after %i options', (count, key) => {
  const options = Array.from({ length: count }, (_, i) => ({ label: String(i), description: null }))
  const item: Extract<ChatItem, { kind: 'question' }> = {
    id: 'q:keys', stageId: 'stage', revision: 1, at: 0, kind: 'question', requestId: 'keys',
    questions: [{ id: 'q', header: '', question: 'Choose', options, multiSelect: false }], answers: null, resolution: null
  }
  const html = renderToStaticMarkup(createElement(ChatQuestionCard, { conversationId: 'conversation', item }))
  expect(html.slice(html.indexOf('class="chat-ask-other"'))).toContain(`class="chat-ask-key">${key}</span>`)
})

it('wraps question tab labels for ellipsis and keeps the full label in a tooltip', () => {
  const item: Extract<ChatItem, { kind: 'question' }> = {
    id: 'q:tabs', stageId: 'stage', revision: 1, at: 0, kind: 'question', requestId: 'tabs',
    questions: [
      { id: 'a', header: '检查结算模块在所有边界条件下的错误处理', question: '第一问？', options: [{ label: '是', description: null }], multiSelect: false },
      { id: 'b', header: '第二问', question: '第二问？', options: [{ label: '否', description: null }], multiSelect: false }
    ],
    answers: null, resolution: null
  }
  const html = renderToStaticMarkup(createElement(ChatQuestionCard, { conversationId: 'conversation', item }))
  expect(html).toContain('title="检查结算模块在所有边界条件下的错误处理"')
  expect(html).toContain('<span class="chat-ask-tab-label">检查结算模块在所有边界条件下的错误处理</span>')
  expect(html).toContain('class="chat-ask-count muted">1/2</span>')
})

it('keeps the full pending question in its tooltip and card, not as a duplicate timeline sentence', () => {
  const item: Extract<ChatItem, { kind: 'question' }> = {
    id: 'q:copy', stageId: 'stage', revision: 1, at: 0, kind: 'question', requestId: 'copy',
    questions: [{ id: 'q', header: '', question: '请选择输出形式', options: [{ label: '报告', description: null }], multiSelect: false }],
    answers: null, resolution: null
  }
  const history = renderToStaticMarkup(createElement(ChatRequestLine, { item }))
  const card = renderToStaticMarkup(createElement(ChatQuestionCard, { conversationId: 'conversation', item }))
  expect(history).toContain('title="待回答：请选择输出形式"')
  expect(history).toContain('>等你回答</div>')
  expect(history).not.toContain('下方回答')
  expect(card).toContain('请选择输出形式')
  const answered = renderToStaticMarkup(createElement(ChatRequestLine, { item: { ...item, resolution: 'answered', answers: { q: ['报告'] } } }))
  expect(answered).not.toContain('chat-ask-receipt-title')
  expect(answered).toContain('报告')
})

it('labels each request card with its request id so focus can tell the answered card from the next one', () => {
  const question: Extract<ChatItem, { kind: 'question' }> = {
    id: 'q:id', stageId: 'stage', revision: 1, at: 0, kind: 'question', requestId: 'question-id',
    questions: [{ id: 'q', header: '', question: 'Choose', options: [{ label: 'One', description: null }], multiSelect: false }],
    answers: null, resolution: null
  }
  expect(render()).toContain('data-request-id="1"')
  expect(renderToStaticMarkup(createElement(ChatQuestionCard, { conversationId: 'conversation', item: question }))).toContain('data-request-id="question-id"')
})

it('keeps only the selected question, note or reply tab in the Tab order', () => {
  const item: Extract<ChatItem, { kind: 'question' }> = {
    id: 'q:roving', stageId: 'stage', revision: 1, at: 0, kind: 'question', requestId: 'roving',
    questions: [
      { id: 'a', header: '第一问', question: '第一问？', options: [{ label: '是', description: null }], multiSelect: false },
      { id: 'b', header: '第二问', question: '第二问？', options: [{ label: '否', description: null }], multiSelect: false }
    ],
    answers: null, resolution: null
  }
  const tabs = renderToStaticMarkup(createElement(ChatQuestionCard, { conversationId: 'conversation', item })).match(/<button[^>]*role="tab"[^>]*>/g) ?? []
  expect(tabs).toHaveLength(4)
  expect(tabs[0]).toContain('aria-selected="true"')
  expect(tabs[0]).toContain('tabindex="0"')
  for (const tab of tabs.slice(1)) {
    expect(tab).toContain('aria-selected="false"')
    expect(tab).toContain('tabindex="-1"')
  }
})

it('only restores composer focus when the answered card went away or kept it, never from the next card', () => {
  expect(composerFocusLost('first', { body: true, requestId: null })).toBe(true)
  expect(composerFocusLost('first', { body: false, requestId: 'first' })).toBe(true)
  expect(composerFocusLost('first', { body: false, requestId: 'second' })).toBe(false)
  expect(composerFocusLost('first', { body: false, requestId: null })).toBe(false)
})
