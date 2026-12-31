// Modified for Curia; see MODIFICATIONS.md.
import { z } from 'zod'
import { DSH_RUNTIME_VERSION, DSH_MODES } from '@antumi/protocol'
import type { AcpDialect } from '../acp/acp-dialect'
import { AcpConfig } from '../acp/acp-schema'

const Runtime = z.looseObject({ _meta: z.looseObject({ antumiDshRuntime: z.literal(DSH_RUNTIME_VERSION) }) })
const Models = z.object({ models: z.array(z.object({ value: z.string(), name: z.string(), configOptions: z.array(AcpConfig) })) })
const BUILTINS = new Set(['bash', 'pwsh', 'write', 'edit', 'read', 'read_image', 'grep', 'glob'])

export const dshDialect: AcpDialect = {
  name: 'DeepSeek Harness', idPrefix: 'dsh',
  modes: Object.fromEntries(DSH_MODES.map((mode) => [mode, mode])),
  initializeError: (result) => Runtime.safeParse(result).success ? null : 'DeepSeek Harness 的 Curia 运行时版本不兼容，请重新安装运行时插件',
  models: { method: '_antumi/models', parse: (result) => Models.safeParse(result).data?.models ?? null },
  // The runtime titles a new session with the model its first turn runs on; it needs the user's own
  // text, not the start note Curia prepends on the wire.
  userPromptMeta: (text) => ({ antumiUserPrompt: text }),
  toolName: (_input, name) => name && BUILTINS.has(name) ? null : name?.startsWith('mcp__antumi__') ? `antumi.${name.slice('mcp__antumi__'.length)}` : name ?? null,
  // DSH guards a session with a kernel write lease. When DSH Desktop (or another Curia stage) already
  // holds it, session/resume rejects with SessionAlreadyOwnedError. That session cannot be continued
  // natively right now; let Curia fall back to a handoff in a fresh session instead of failing the send.
  isSessionLostError: (message) => /already owned by an active write handle|session\/writer-held/i.test(message),
  requests: {
    question: '_antumi/question',
    plan: { method: '_antumi/plan', approvalTool: 'plan', runMode: 'acceptEdits', runModeLabel: '自动批准', prompt: '计划已批准，请开始实施。' }
  },
  startNote: (options) => options.extraDirs.length ? `此会话还包含以下项目，请按绝对路径访问；命令分别指定各项目的工作目录：\n${options.extraDirs.map((dir) => `- ${dir}`).join('\n')}` : null
}
