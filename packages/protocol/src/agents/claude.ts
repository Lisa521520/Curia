import type { AgentDescriptor } from './agent-descriptor'
import { CLAUDE_PRICES } from './model-prices'

export const claude: AgentDescriptor = {
  quotaAutomation: { model: 'haiku', resetCredits: false },
  translations: { en: {
    modes: {
      ask: { label: 'Ask for approval', description: 'Ask before editing files or running commands' },
      acceptEdits: { label: 'Automatic approval', description: 'Edit files directly; ask before running commands' },
      plan: { label: 'Plan mode', description: 'Read code and propose a plan; execute after your approval' },
      auto: { label: 'Automatic', description: 'Let the model decide which actions need approval' },
      bypass: { label: 'Full access', description: 'No approval prompts or restrictions' }
    },
    environment: { role: 'Runs with `claude -p` in chat. Other Agents can be used without it.', install: 'npm install -g @anthropic-ai/claude-code', signIn: 'Run claude in a terminal and follow the sign-in steps' },
    usageWhere: 'Use at claude.ai or in Claude Desktop Settings → Usage'
  } },
  label: 'Claude Code',
  cli: 'claude',
  setup: 'account',
  modes: {
    ask: { label: '请求批准', description: '改文件、运行命令前都先问你' },
    acceptEdits: { label: '自动批准', description: '改文件不再问，运行命令仍会问' },
    plan: { label: '计划模式', description: '只读代码、给出计划，你确认后才动手' },
    auto: { label: '自动判断', description: '由模型判断哪些操作要先问你' },
    bypass: { label: '完全访问', description: '什么都不问，也不受限制' }
  },
  startModes: ['ask', 'acceptEdits', 'plan'],
  defaultStartMode: 'auto',
  discussionMode: 'plan',
  readOnlyMode: 'ask',
  // Its classifier decides what needs asking; edits alone where the model lacks it.
  unattendedModes: ['auto', 'acceptEdits'],
  capabilities: { unattended: true, bypass: true, autoMode: true, pathMentions: true, optionsWhileBusy: true, skills: true, userMcp: true, modelProviders: ['anthropic'], accounts: true, lockdown: { images: true }, managedSteer: true },
  environment: {
    role: '聊天界面以 `claude -p` 运行它；没装也可以只用 Codex。',
    install: 'npm install -g @anthropic-ai/claude-code',
    signIn: '在终端里运行 claude，按提示登录'
  },
  usageWhere: '在 claude.ai 网页版或 Claude Desktop 的 设置 → Usage 里使用',
  resetTracker: 'claude',
  quickModels: [/^haiku$/],
  // <config dir>/projects/<project>/memory/*.md, whichever account's config dir it runs in.
  memoryFiles: /[\\/]projects[\\/][^\\/]+[\\/]memory[\\/][^\\/]+\.md$/,
  prices: CLAUDE_PRICES
}
