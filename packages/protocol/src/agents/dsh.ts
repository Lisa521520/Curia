// Modified for Curia; see MODIFICATIONS.md.
import type { AgentDescriptor } from './agent-descriptor'

const install = 'npm install -g @deepseek-ai/dsh'

export const dsh: AgentDescriptor = {
  label: 'DeepSeek Harness',
  cli: 'dsh',
  setup: 'provider',
  modes: {
    ask: { label: '请求批准', description: '在项目沙箱内编辑和运行命令；扩大权限前先问你' },
    acceptEdits: { label: '自动批准', description: '在项目里编辑和运行命令；越界操作直接拒绝，不会停下来问' },
    plan: { label: '计划模式', description: '只读探索并提交计划，你批准后才执行' },
    readOnly: { label: '只读', description: '只读和搜索文件，拒绝修改及有副作用的工具' },
    bypass: { label: '完全访问', description: '不限制文件访问，也不请求工具审批' }
  },
  startModes: ['ask', 'acceptEdits', 'plan', 'readOnly'],
  defaultStartMode: 'ask',
  discussionMode: 'readOnly',
  readOnlyMode: 'readOnly',
  capabilities: { unattended: true, bypass: true, autoMode: false, pathMentions: false, optionsWhileBusy: true, skills: true, userMcp: true, modelProviders: ['openai-chat', 'openai-responses', 'anthropic'], accounts: false, managedSteer: true },
  environment: {
    role: '通过 Curia 专用 profile 运行；首次使用时准备随应用提供的运行时插件。',
    install,
    verifyNativeModels: true,
    signIn: '在 DSH 中配置模型服务商，或在 Curia 的服务商设置中添加 API Key'
  },
  usageWhere: '在所用模型服务商处查看',
  translations: { en: {
    modes: {
      ask: { label: 'Ask for approval', description: 'Edit and run commands in project sandboxes; ask before widening permissions' },
      acceptEdits: { label: 'Automatic approval', description: 'Edit and run commands in projects; refuse operations outside them without prompting' },
      plan: { label: 'Plan mode', description: 'Explore read-only and submit a plan; execute after approval' },
      readOnly: { label: 'Read only', description: 'Read and search files; refuse edits and tools with side effects' },
      bypass: { label: 'Full access', description: 'Unrestricted file access without tool approval prompts' }
    },
    environment: {
      role: 'Runs in an Curia profile; prepares the bundled runtime plugin on first use.',
      install,
      verifyNativeModels: true,
      signIn: 'Configure a model provider in DSH, or add an API key in Curia provider settings'
    },
    usageWhere: 'Check with your model provider'
  } }
}
