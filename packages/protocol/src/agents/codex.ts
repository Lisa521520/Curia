// Modified for Curia; see MODIFICATIONS.md.
import type { AgentDescriptor } from './agent-descriptor'
import type { ChatCommand } from '../chat'
import { CODEX_PRICES } from './model-prices'

export const CODEX_CHAT_COMMANDS = {
  compact: { name: 'compact', description: '总结目前的对话，腾出上下文', argumentHint: null, argumentMode: 'none' },
  review: { name: 'review', description: '审查未提交的改动，或与给定分支之间的改动', argumentHint: '[分支]', argumentMode: 'single' }
} as const satisfies Record<string, ChatCommand>

// Its default mode accepts workspace changes and asks before going beyond the project.
export const codex: AgentDescriptor = {
  quotaAutomation: { model: 'gpt-6-luna', resetCredits: true },
  translations: { en: {
    modes: {
      ask: { label: 'Ask for approval', description: 'Ask before every action' },
      acceptEdits: { label: 'Automatic approval', description: 'Work freely in the project; ask before going beyond it' },
      plan: { label: 'Plan mode', description: 'Read code and propose a plan; execute after your approval' },
      readOnly: { label: 'Read only', description: 'Read files without modifying them' },
      bypass: { label: 'Full access', description: 'No approval prompts or sandbox restrictions' }
    },
    environment: { role: 'Runs with `codex app-server` in chat. Other Agents can be used without it.', install: 'npm install -g @openai/codex', signIn: 'Run codex login in a terminal' },
    usageWhere: 'Use in Codex usage settings'
  } },
  label: 'Codex',
  inlineVisualizations: 'codex',
  builtInChatCommands: Object.values(CODEX_CHAT_COMMANDS),
  cli: 'codex',
  setup: 'account',
  modes: {
    ask: { label: '请求批准', description: '每一步都先问你' },
    acceptEdits: { label: '自动批准', description: '在项目里自由修改，越界时才问' },
    plan: { label: '计划模式', description: '只读代码、给出计划，你确认后才动手' },
    readOnly: { label: '只读', description: '只能读，不能修改文件' },
    bypass: { label: '完全访问', description: '什么都不问，也不受沙箱限制' }
  },
  startModes: ['acceptEdits', 'ask', 'plan', 'readOnly'],
  defaultStartMode: 'acceptEdits',
  discussionMode: 'readOnly',
  readOnlyMode: 'readOnly',
  // skills: it reads only .agents/skills under the working folder and ~/.agents/skills, neither of
  // which Curia writes; whether skills.config or skills/list can add a folder is unverified.
  capabilities: { unattended: true, bypass: true, autoMode: false, pathMentions: false, optionsWhileBusy: true, skills: false, userMcp: true, modelProviders: ['openai-responses'], accounts: true, lockdown: { images: true }, managedSteer: true },
  environment: {
    role: '聊天界面以 `codex app-server` 运行它；没装也可以使用其他 Agent。',
    install: 'npm install -g @openai/codex',
    signIn: '在终端里运行 codex login'
  },
  usageWhere: '在 Codex 的用量设置里使用',
  resetTracker: 'codex',
  quickModels: [/-luna$/, /mini/, /nano/],
  prices: CODEX_PRICES
}
