// Modified for Curia; see MODIFICATIONS.md.
import { teamToolsOverCore } from './mcp-team-tools'
import { agentToolsOverCore } from './mcp-agent-tools'
import { bookmarkToolsOverCore } from './mcp-bookmark-tools'
import { squadToolsOverCore, type SquadTools } from './mcp-squad-tools'
import { todoToolsOverCore } from './mcp-todo-tools'
import { conversationMemory, memoryToolsOverCore } from './mcp-memory-tools'
import { pullRequestToolsOverCore } from './mcp-pull-request-tools'
import { managementToolsOverCore } from './mcp-management-tools'
import { askOwnsProcess, processGate } from './mcp-process-gate'
import readline from 'node:readline'
import type { Readable } from 'node:stream'
import { readFile, stat } from 'node:fs/promises'
import { extname, isAbsolute } from 'node:path'
import { z } from 'zod'
import { connectRpc, coreUrl, canDelegate, imageMarker, isPreviewImage, PREVIEW_EXTENSIONS, PREVIEW_FILES_MAX, PREVIEW_LAYOUTS, previewLayout, PreviewInput, PresentInput, SHOW_PREVIEW_TOOL, type PresentedFile, type ChatImage, type Conversation, type PreviewLayout, type RpcConnection } from '@antumi/protocol'
import { readCoreEndpoint, antumiPaths } from '@antumi/protocol/node'
import { AttachmentStore } from './attachment-store'
import { PRESENT_INSTRUCTIONS, PRESENT_TOOL_SPEC, conversationPresentRoots, presentFiles } from './mcp-present'
import { BROWSER_ARGUMENTS, BROWSER_TOOL_SPECS, browserToolsOverCore, type BrowserTools, type ToolOutcome } from './mcp-browser-tools'
import { HISTORY_ARGUMENTS, HISTORY_TOOL_SPECS, historyToolsOverCore, type HistoryTools } from './mcp-history-tools'
import { TERMINAL_ARGUMENTS, TERMINAL_TOOL_SPECS, terminalToolsOverCore, type TerminalTools } from './mcp-terminal-tools'

// A tools-only MCP server over stdio, giving an agent Curia's own tools: showing a file it wrote in
// the chat, the browser Curia hosts, terminals of its own in the app's panel, and, unless the user
// turned it off, reading their history in Curia.
// Messages are newline-delimited JSON-RPC 2.0; stdout is the channel, so logs go to stderr.

const Message = z.object({
  jsonrpc: z.literal('2.0'),
  id: z.union([z.string(), z.number()]).optional(),
  method: z.string(),
  params: z.unknown().optional()
})
const InitializeParams = z.object({ protocolVersion: z.string() })
const CallParams = z.object({ name: z.string(), arguments: z.record(z.string(), z.unknown()).optional() })

// Tools and basic lifecycle are the same in every published MCP revision.
const FALLBACK_PROTOCOL_VERSION = '2025-06-18'

const LAYOUT_NAMES: Record<PreviewLayout, string> = { compare: '并排', tabs: '页签', grid: '网格' }

const PREVIEW_TOOL = {
  name: SHOW_PREVIEW_TOOL,
  title: '在对话里展示网页或图片',
  description:
    '把磁盘上的文件直接展示在用户的对话里：HTML 或 SVG 渲染成页面，用户能看到、能点；' +
    'PNG、JPEG、GIF、WebP 显示成图片，用户点开能放大。做完样稿、原型、图表，或截了图想让用户看时调用；中间产物不要调。' +
    '一个文件用 path。几个相关的（改动前后、几种方案、一组截图）放进 files 一次展示，每个配一句 title；不要分开调多次，也不要自己把图拼成一张。' +
    'layout 可选：compare 并排（2–4 张图）、tabs 一次一个来回切换、grid 缩略图网格；不填就按数量选。一组里有 HTML 时只能是 tabs。' +
    '文件要已经写到磁盘上，用绝对路径。HTML 里可以用相对路径引用同目录的样式和图片；页面跟随用户的浅色/深色主题，不能访问网络。' +
    '要给用户看截图就用它，不要只在回复里写文件路径。',
  inputSchema: {
    type: 'object',
    properties: {
      path: { type: 'string', description: '一个文件时：文件的绝对路径，.html / .htm / .svg，或 .png / .jpg / .jpeg / .gif / .webp' },
      files: {
        type: 'array',
        description: `几个文件时用它代替 path，最多 ${PREVIEW_FILES_MAX} 个，按给用户看的顺序`,
        items: {
          type: 'object',
          properties: {
            path: { type: 'string', description: '文件的绝对路径' },
            title: { type: 'string', description: '这一个的说明，比如「改动前」「方案 A」' }
          },
          required: ['path'],
          additionalProperties: false
        },
        minItems: 1,
        maxItems: PREVIEW_FILES_MAX
      },
      title: { type: 'string', description: '给用户看的标题，可选' },
      layout: { type: 'string', enum: [...PREVIEW_LAYOUTS], description: '几个文件怎么排，可选：compare 并排、tabs 切换、grid 网格' }
    },
    additionalProperties: false
  },
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
} as const

export type McpTools = {
  planOnly?: boolean
  initialized?: () => Promise<void>
  // The client has its tools: an agent that loads the server alongside its session (OpenCode) can
  // offer them only from then on.
  listed?: () => Promise<void>
  // Checks the file may be shown (it exists, and is a page, an SVG or a picture); throws with the reason if not.
  // Checks a file can be shown; a picture may come back stored, for clients that cannot read the path.
  preview: (path: string) => Promise<ChatImage | null | void>
  previewDirectory?: string
  // Explicit delivery of scoped existing files, metadata only.
  present?: (files: readonly PresentedFile[]) => Promise<PresentedFile[]>
  // The browser tools, there when the server was started for a conversation.
  browser?: BrowserTools
  // The user's bookmarks, there with the browser.
  bookmarks?: ReturnType<typeof bookmarkToolsOverCore>
  // Terminals of the conversation's own in the app's panel, there likewise.
  terminal?: TerminalTools
  // The user's conversations, tasks and group chats, read-only; there unless turned off.
  history?: HistoryTools
  teams?: ReturnType<typeof teamToolsOverCore>
  agents?: ReturnType<typeof agentToolsOverCore>
  squad?: SquadTools
  management?: Awaited<ReturnType<typeof managementToolsOverCore>>
  // The conversation's to-dos, there when the server was started for one.
  todo?: ReturnType<typeof todoToolsOverCore>
  // The memory of the saved agent the conversation runs as, there when it runs with one.
  memory?: ReturnType<typeof memoryToolsOverCore>
  // The task's pull requests, there when core has them and the server serves a conversation.
  pullRequests?: ReturnType<typeof pullRequestToolsOverCore>
  // Before each call: why no tool may be called at all, or null (see processGate).
  gate?: () => Promise<string | null>
  // Before a browser or terminal tool that acts: whether the conversation has since been set to
  // planning or read-only. The user can switch a running chat's mode without restarting this server.
  restricted?: () => Promise<boolean>
}

export type McpResponse = {
  jsonrpc: '2.0'
  id: string | number | null
  result?: unknown
  error?: { code: number; message: string }
}

type McpResult = { content: Array<{ type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string }>; isError: boolean }
type WithCore = <T>(action: (rpc: RpcConnection) => Promise<T>) => Promise<T>

function textResult(text: string, isError = false): McpResult {
  return { content: [{ type: 'text', text }], isError }
}

function outcomeResult(outcome: ToolOutcome): McpResult {
  return {
    content: [...(outcome.image ? [{ type: 'image' as const, data: outcome.image.data, mimeType: outcome.image.mimeType }] : []), { type: 'text', text: outcome.text }],
    isError: outcome.isError ?? false
  }
}

const describe = (error: unknown) => (error instanceof Error ? error.message : String(error))

// What the model may call: the tool as listed, and what a call with its arguments does. Bad
// arguments are the model's to fix, so they come back as a tool error it can read.
type ToolEntry = {
  spec: object & { name: string }
  // History does its own fresh, cancellable ownership check in core, scoped to the turn.
  history?: true
  // A browser or terminal tool that acts, checked once more against `restricted` before it runs.
  guarded?: boolean
  run(args: Record<string, unknown>, signal?: AbortSignal): Promise<McpResult>
}

function toolTable({ preview, previewDirectory, present, gate, browser, bookmarks, terminal, history, squad, agents, teams, management, todo, memory, pullRequests, planOnly }: McpTools): ToolEntry[] {
  const entries: ToolEntry[] = [
    {
      spec: previewDirectory ? {
        ...PREVIEW_TOOL,
        description: `${PREVIEW_TOOL.description} 预览产物可写入本会话的产物目录 ${previewDirectory}。也可以展示会话内的项目文件。会话外的文件需要用户在预览卡片上明确授权。`
      } : PREVIEW_TOOL,
      run: async (raw) => {
        const args = PreviewInput.safeParse(raw)
        if (!args.success) return textResult(`path 需要是文件的绝对路径；files 是 1–${PREVIEW_FILES_MAX} 个 { path, title }。`, true)
        const { path, files, layout } = args.data
        if (Boolean(path) === Boolean(files)) return textResult('path 和 files 二选一：一个文件用 path，几个用 files。', true)
        // A stored picture rides along as a marker, which the agent's driver turns into the call's image.
        const withImages = (text: string, images: readonly (ChatImage | null | void)[]) =>
          [text, ...images.flatMap((image) => (image ? [imageMarker(image)] : []))].join('\n')
        if (path) {
          try {
            const image = await preview(path)
            return textResult(withImages(isPreviewImage(path)
              ? '已在对话里展示给用户。用户会在这一条下面看到这张图片。'
              : '已在对话里展示给用户，不用再截图。用户会在这一条下面看到页面。', [image]))
          } catch (error) {
            return textResult(`没能展示：${describe(error)}`, true)
          }
        }
        const paths = (files ?? []).map((file) => file.path)
        const shown = await Promise.all(paths.map((each) => preview(each).then((image) => ({ image }), (error: unknown) => ({ refused: `${each}：${describe(error)}` }))))
        const refused = shown.flatMap((each) => ('refused' in each ? [each.refused] : []))
        if (refused.length > 0) return textResult(`没能展示，一个都没放出来：${refused.join('；')}`, true)
        const used = previewLayout(paths, layout ?? null)
        const changed = layout && layout !== used ? `（${LAYOUT_NAMES[layout]}放不下这一组，改成了${LAYOUT_NAMES[used]}）` : ''
        return textResult(withImages(`已在对话里展示给用户：${paths.length} 个文件，${LAYOUT_NAMES[used]}排列${changed}。用户会在这一条下面看到它们。`, shown.map((each) => ('image' in each ? each.image : null))))
      }
    }
  ]
  if (present && gate) {
    const spec = previewDirectory ? { ...PRESENT_TOOL_SPEC, description: `${PRESENT_TOOL_SPEC.description} 产物目录：${previewDirectory}` } : PRESENT_TOOL_SPEC
    entries.push({
      spec,
      run: async (raw) => {
        const args = PresentInput.safeParse(raw)
        if (!args.success) return textResult('files 需要 1–4 个 { path, description? }。', true)
        try {
          const files = await present(args.data.files)
          return textResult(files.map((file) => `Presented ${file.path}`).join('\n'))
        } catch (error) {
          return textResult(`无法交付：${describe(error)}`, true)
        }
      }
    })
  }
  if (browser) {
    for (const { kind, ...spec } of BROWSER_TOOL_SPECS) {
      if (planOnly && !spec.annotations.readOnlyHint) continue
      entries.push({
        spec,
        guarded: !spec.annotations.readOnlyHint,
        run: async (raw) => {
          const args = BROWSER_ARGUMENTS[kind].safeParse(raw)
          if (!args.success) return textResult(`参数不对：${args.error.issues.map((issue) => `${issue.path.join('.') || '参数'} ${issue.message}`).join('；')}`, true)
          return outcomeResult(await browser.call(kind, args.data))
        }
      })
    }
  }
  if (bookmarks) entries.push(...bookmarks)
  if (terminal) {
    for (const { kind, ...spec } of TERMINAL_TOOL_SPECS) {
      if (planOnly && !spec.annotations.readOnlyHint) continue
      entries.push({
        spec,
        guarded: !spec.annotations.readOnlyHint,
        run: async (raw) => {
          const args = TERMINAL_ARGUMENTS[kind].safeParse(raw)
          if (!args.success) return textResult(`参数不对：${args.error.issues.map((issue) => `${issue.path.join('.') || '参数'} ${issue.message}`).join('；')}`, true)
          return outcomeResult(await terminal.call(kind, args.data))
        }
      })
    }
  }
  if (history) {
    for (const { kind, ...spec } of HISTORY_TOOL_SPECS) {
      entries.push({
        spec,
        history: true,
        run: async (raw, signal) => {
          const args = HISTORY_ARGUMENTS[kind].safeParse(raw)
          if (!args.success) return textResult(`参数不对：${args.error.issues.map((issue) => `${issue.path.join('.') || '参数'} ${issue.message}`).join('；')}`, true)
          return outcomeResult(await history.call(kind, args.data, signal))
        }
      })
    }
  }
  if (squad) entries.push(...squad)
  if (agents) entries.push(...agents)
  if (teams) entries.push(...teams)
  if (management) entries.push(...management.filter((entry) => !planOnly || entry.spec.annotations.readOnlyHint))
  // Curia's list, not the checkout: a planning or read-only agent writes to it too.
  if (todo) entries.push(...todo)
  // Likewise what its agent keeps for next time: a planning or read-only agent writes to it too.
  if (memory) entries.push(...memory)
  if (pullRequests) entries.push(...pullRequests.filter((entry) => !planOnly || entry.spec.annotations.readOnlyHint))
  return entries
}

export function createMcpHandler(tools: McpTools) {
  const table = toolTable(tools)
  const specs = table.map((entry) => entry.spec)
  return async (line: string, signal?: AbortSignal): Promise<McpResponse | null> => {
    let raw: unknown
    try {
      raw = JSON.parse(line)
    } catch {
      return { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'parse error' } }
    }
    const message = Message.safeParse(raw)
    if (!message.success) {
      return { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'invalid request' } }
    }
    const { id, method, params } = message.data
    // Notifications (no id), such as notifications/initialized, need no answer.
    if (id === undefined) {
      return null
    }
    const reply = (result: unknown): McpResponse => ({ jsonrpc: '2.0', id, result })
    switch (method) {
      case 'initialize': {
        const requested = InitializeParams.safeParse(params)
        await tools.initialized?.()
        return reply({
          protocolVersion: requested.success ? requested.data.protocolVersion : FALLBACK_PROTOCOL_VERSION,
          capabilities: { tools: {} },
          serverInfo: { name: 'antumi', version: '0.0.0' },
          ...(tools.present && tools.gate ? { instructions: PRESENT_INSTRUCTIONS } : {})
        })
      }
      case 'ping':
        return reply({})
      case 'tools/list': {
        const listed = reply({ tools: specs })
        void tools.listed?.()
        return listed
      }
      case 'tools/call': {
        const call = CallParams.safeParse(params)
        const entry = call.success ? table.find((candidate) => candidate.spec.name === call.data.name) : undefined
        if (!call.success || !entry) {
          return { jsonrpc: '2.0', id, error: { code: -32602, message: `unknown tool` } }
        }
        if (entry.history && signal?.aborted) return null
        const refused = entry.history ? null : await tools.gate?.()
        if (refused) return reply(textResult(refused, true))
        if (entry.guarded) {
          let restricted = false
          try {
            restricted = await tools.restricted?.() ?? false
          } catch {
            // A check that fails counts as restricted: the chat may have been switched while it ran.
            restricted = true
          }
          if (restricted) return reply(textResult('当前为规划或只读模式，不能执行会改动或打开网页的操作；可读工具仍可用。', true))
        }
        const result = await entry.run(call.data.arguments ?? {}, entry.history ? signal : undefined)
        return entry.history && signal?.aborted ? null : reply(result)
      }
      default:
        return { jsonrpc: '2.0', id, error: { code: -32601, message: `method not found: ${method}` } }
    }
  }
}

// A file the agent wants shown: it exists, is a file, and is the kind the desktop renders.
export async function checkPreviewFile(path: string): Promise<void> {
  if (!isAbsolute(path)) throw new Error('要用绝对路径')
  const extension = extname(path).slice(1).toLowerCase()
  if (!PREVIEW_EXTENSIONS.has(extension)) throw new Error('只能展示 .html、.htm、.svg，或 .png、.jpg、.jpeg、.gif、.webp 图片')
  const info = await stat(path).catch(() => null)
  if (!info?.isFile()) throw new Error(`文件不存在：${path}`)
}

// The same check, and a picture put in the attachment store too: a phone, which cannot read the
// computer's files, shows it from there, and so does the desktop once the file is gone. One the store
// will not take (too many pixels) still shows from its path.
export function storingPreview(attachments: Pick<AttachmentStore, 'put'>): (path: string) => Promise<ChatImage | null> {
  return async (path) => {
    await checkPreviewFile(path)
    if (!isPreviewImage(path)) return null
    try {
      const info = await attachments.put(await readFile(path))
      return { id: info.id, width: info.width, height: info.height }
    } catch {
      return null
    }
  }
}

function scopedPreview(withCore: WithCore, attachments: Pick<AttachmentStore, 'put'>, conversationId: string) {
  return (path: string) => withCore(async (rpc) => {
    if (!isPreviewImage(path)) {
      await rpc.call('previews.check', { conversationId, path })
      return null
    }
    const file = await rpc.call('previews.read', { conversationId, path })
    if (!file) throw new Error('找不到可预览的文件')
    try {
      const info = await attachments.put(Buffer.from(file.data, 'base64'))
      return { id: info.id, width: info.width, height: info.height }
    } catch {
      return null
    }
  })
}

// A conversation is read-only when its workspace is, when it is a group chat member (it only talks),
// when its stage may only plan, or when the user chose planning or read-only for the chat.
type ConversationLimits = Pick<Conversation, 'workspaceReadOnly' | 'discussionId' | 'planOnly'> & {
  chatOptions?: { permissionMode?: string | null }
}

export function conversationReadOnly(conversation: ConversationLimits): boolean {
  return Boolean(conversation.workspaceReadOnly || conversation.discussionId || conversation.planOnly)
    || ['plan', 'readOnly'].includes(conversation.chatOptions?.permissionMode ?? '')
}

// A group chat member only talks: like a read-only workspace it gets no tool that acts, and no to-dos,
// since its findings go to the group's summary, not onto a list of the user's. A chat set to planning
// or read-only keeps its to-dos (and memory): they are the user's, not the workspace's.
export function conversationToolLimits(conversation: ConversationLimits & Pick<Conversation, 'parentConversationId'>): { readOnly: boolean; todos: boolean } {
  const member = Boolean(conversation.discussionId)
  return { readOnly: conversationReadOnly(conversation), todos: !member && !conversation.parentConversationId }
}

// A server started for a conversation has the browser tools, acting for that conversation alone;
// one without has the preview tool alone. `history` adds the tools that read the user's history.
// Each call connects anew, so a core restart between calls is harmless.
export async function serveMcp(home: string | undefined, conversationId?: string, planOnly = false, initialized?: () => Promise<void>, history = false, todos = true, listed?: () => Promise<void>): Promise<void> {
  const withCore = async <T>(work: (rpc: RpcConnection) => Promise<T>, signal?: AbortSignal): Promise<T> => {
    const endpoint = await readCoreEndpoint(home)
    if (!endpoint) {
      throw new Error('Curia core 没有运行')
    }
    const rpc = await connectRpc(coreUrl(endpoint), undefined, { signal })
    try {
      signal?.throwIfAborted()
      return await work(rpc)
    } finally {
      rpc.close()
    }
  }
  const scope = conversationId ? await withCore(async (rpc) => {
    const conversation = await rpc.call('conversations.get', { id: conversationId })
    const run = rpc.features.includes('squads') ? await rpc.call('squads.roster', { id: conversationId }) : null
    return { ...conversationToolLimits(conversation), run, features: rpc.features, delegate: rpc.features.includes('agent-profiles') && canDelegate(conversation, Boolean(run)), memory: await conversationMemory(rpc, conversationId) }
  }) : null
  const readOnly = planOnly || Boolean(scope?.readOnly)
  // Switching a running chat to planning or read-only may leave this server up: check the live
  // conversation again before a browser or terminal tool that acts. If core cannot tell, assume restricted.
  const restricted = conversationId ? async (): Promise<boolean> => {
    try {
      return conversationReadOnly(await withCore((rpc) => rpc.call('conversations.get', { id: conversationId })))
    } catch {
      return true
    }
  } : undefined
  const attachments = new AttachmentStore(antumiPaths(home).attachments)
  const previewDirectory = conversationId && scope?.features.includes('scoped-agent-previews')
    ? await withCore((rpc) => rpc.call('previews.directory', { conversationId }))
    : null
  const handle = createMcpHandler({
    planOnly: readOnly,
    ...(restricted ? { restricted } : {}),
    ...(conversationId ? { gate: processGate(() => withCore((rpc) => askOwnsProcess(rpc, conversationId, process.pid))) } : {}),
    ...(conversationId ? { management: await managementToolsOverCore(withCore, conversationId, readOnly) } : {}),
    ...(conversationId && scope?.run ? { squad: squadToolsOverCore(withCore, conversationId, scope.run) } : {}),
    ...(conversationId && scope?.delegate && scope.features.includes('squad-calls') ? { teams: teamToolsOverCore(withCore, conversationId) } : {}),
    ...(conversationId && scope?.delegate ? { agents: agentToolsOverCore(withCore, conversationId, scope.features) } : {}),
    initialized,
    ...(listed ? { listed } : {}),
    ...(conversationId && previewDirectory
      ? { preview: scopedPreview(withCore, attachments, conversationId), previewDirectory: previewDirectory.path }
      : { preview: storingPreview(attachments) }),
    ...(conversationId ? {
      present: (files: readonly PresentedFile[]) => withCore(async (rpc) => {
        const conversation = await rpc.call('conversations.get', { id: conversationId })
        return presentFiles(files, conversation.workspacePath, conversationPresentRoots(conversation, antumiPaths(home).sessions, previewDirectory?.path))
      }),
      browser: browserToolsOverCore(withCore, conversationId, attachments),
      bookmarks: bookmarkToolsOverCore(withCore),
      terminal: terminalToolsOverCore(withCore, conversationId),
      ...(todos && scope?.todos !== false ? { todo: todoToolsOverCore(withCore, conversationId) } : {}),
      ...(scope?.memory ? { memory: memoryToolsOverCore(withCore, conversationId) } : {}),
      ...(scope?.features.includes('pull-requests') ? { pullRequests: pullRequestToolsOverCore(withCore, conversationId) } : {})
    } : {}),
    ...(history && conversationId ? { history: historyToolsOverCore(withCore, conversationId, process.pid) } : {})
  })
  await serveMcpLines(process.stdin, handle, (response) => process.stdout.write(JSON.stringify(response) + '\n'), Boolean(history && conversationId))
}

const Cancellation = z.object({ requestId: z.union([z.string(), z.number()]) })

// Continue to handle tools in order. Observe the matching history cancellation out of band
// because the loop is waiting for the current tool's result.
export async function serveMcpLines(
  input: Readable, handle: ReturnType<typeof createMcpHandler>,
  write: (response: McpResponse) => void, trackHistory: boolean
): Promise<void> {
  const lines = readline.createInterface({ input, crlfDelay: Number.POSITIVE_INFINITY })
  const pending = new Map<string | number, { line: string; controller: AbortController }>()
  const byLine = new Map<string, string | number>()
  if (trackHistory) {
    lines.on('line', (line) => {
      let raw: unknown
      try { raw = JSON.parse(line) } catch { return }
      const message = Message.safeParse(raw)
      if (!message.success) return
      const { id, method, params } = message.data
      if (method === 'notifications/cancelled' && id === undefined) {
        const cancel = Cancellation.safeParse(params)
        if (cancel.success) pending.get(cancel.data.requestId)?.controller.abort()
        return
      }
      if (method !== 'tools/call' || id === undefined || pending.has(id)) return
      const call = CallParams.safeParse(params)
      if (!call.success || !HISTORY_TOOL_SPECS.some((each) => each.name === call.data.name)) return
      pending.set(id, { line, controller: new AbortController() })
      byLine.set(line, id)
    })
    lines.on('close', () => pending.forEach(({ controller }) => controller.abort()))
  }
  for await (const line of lines) {
    if (!line.trim()) continue
    const id = byLine.get(line)
    const tracked = id === undefined ? undefined : pending.get(id)
    try {
      const response = await handle(line, tracked?.controller.signal)
      if (response) write(response)
    } finally {
      if (tracked && id !== undefined) {
        byLine.delete(tracked.line)
        pending.delete(id)
      }
    }
  }
}
