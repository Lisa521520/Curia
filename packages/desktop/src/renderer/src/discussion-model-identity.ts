import { dshRoute } from './model-provider-choice'
import type { AgentKind } from '@antumi/protocol'

const PUBLIC_MODELS: Record<string, readonly [string, string]> = {
  'gpt-6.2-astra': ['openai', 'GPT-6.2 Astra'], 'gpt-6.2-sol': ['openai', 'GPT-6.2 Sol'],
  'gpt-6.3-astra': ['openai', 'GPT-6.3 Astra'], 'gpt-6-luna': ['openai', 'GPT-6 Luna'],
  'gpt-6-astra': ['openai', 'GPT-6 Astra'], 'gpt-6-sol': ['openai', 'GPT-6 Sol'],
  'gpt-6.1-terra': ['openai', 'GPT-6.1-Terra'], 'gpt-5.6-luna': ['openai', 'GPT-5.6-Luna'],
  'gpt-reserve': ['openai', 'GPT-Reserve (Experimental)'],
  'gpt-5.5': ['openai', 'GPT-5.5'], 'gpt-5.3-codex': ['openai', 'GPT-5.3-Codex'],
  'claude-opus-5-5': ['anthropic', 'Claude Opus 5.5'], 'claude-sonnet-5-5': ['anthropic', 'Claude Sonnet 5.5'],
  'claude-haiku-5-5': ['anthropic', 'Claude Haiku 5.5'], 'claude-fable-5-2': ['anthropic', 'Claude Fable 5.2'],
  'claude-opus-4-8': ['anthropic', 'Claude Opus 4.8'], 'claude-sonnet-4-6': ['anthropic', 'Claude Sonnet 4.6'],
  'gemini-4-carbon': ['google', 'Gemini 4 Carbon'], 'gemini-4-argon': ['google', 'Gemini 4 Argon'],
  'gemini-4-hydrogen': ['google', 'Gemini 4 Hydrogen'], 'gemini-3.8-flash': ['google', 'Gemini 3.8 Flash'],
  'gemini-helium': ['google', 'Gemini Helium'],
  'deepseek-flash': ['deepseek', 'DeepSeek-V4.1-Flash-1017'], 'deepseek-v4-pro': ['deepseek', 'DeepSeek-V4-Pro'],
  'kimi-k3.1-pro': ['moonshot', 'Kimi K3.1 Pro'], 'glm-5.3': ['zhipu', 'GLM-5.3'],
  'qwen4-max': ['qwen', 'Qwen4-Max'], 'qwen3.7-plus': ['qwen', 'Qwen3.7-Plus'],
  'minimax-m2.7': ['minimax', 'minimax-m2.7'], 'grok-4.3': ['xai', 'Grok 4.3'],
  'mistral-large-2512': ['mistral', 'Mistral Large 3'],
};

const modelNamespaces = new Map(Object.entries({openai:'openai',anthropic:'anthropic',google:'google',qwen:'qwen',
  'deepseek-ai':'deepseek',deepseek:'deepseek',moonshotai:'moonshot',moonshot:'moonshot',zai:'zhipu','z-ai':'zhipu',
  thudm:'zhipu',zhipu:'zhipu',minimax:'minimax',minimaxai:'minimax','x-ai':'xai',xai:'xai',mistralai:'mistral',
  mistral:'mistral','meta-llama':'meta',meta:'meta'}));
const modelFamilies: readonly (readonly [string, RegExp])[] = [
  ['openai', /^(?:gpt-\d{1,2}(?:\.\d{1,2}){0,2}(?:o)?|o[1-9])(?:-(?:astra|sol|terra|luna|reserve|pro|mini|nano|codex|spark|max|chat|latest|turbo|preview|extended|\d{4}-\d{2}-\d{2}))*$/],
  ['qwen', /^(?:qwen-?\d{1,2}(?:\.\d{1,2}){0,2}|qwq)(?:-(?:max|plus|flash|turbo|coder|next|vl|omni|instruct|thinking|preview|latest|a?\d{1,4}b|\d{4}|\d{4}-\d{2}-\d{2}))*$/],
  ['anthropic', /^claude-(?:(?:opus|sonnet|haiku|fable)-\d+(?:[-.]\d+)?|\d+(?:[-.]\d+)?-(?:opus|sonnet|haiku|fable))(?:-(?:latest|\d{8}))?$/],
  ['google', /^gemini-(?:\d+(?:\.\d+)?-)?(?:pro|flash|ultra|nano|carbon|argon|hydrogen|helium)(?:-(?:lite|preview|latest|\d{2}-\d{2}|\d{3}))*$/],
  ['deepseek', /^deepseek-(?:chat|reasoner|flash|r1|v\d+(?:\.\d+)?)(?:-(?:flash|pro|exp|speciale|\d{4}))*$/],
  ['moonshot', /^kimi-k\d+(?:\.\d+)?(?:-(?:pro|instruct|thinking|turbo|preview|\d{4}))*$/],
  ['zhipu', /^glm-\d+(?:\.\d+)?(?:-(?:flash|air|plus|turbo|thinking|v))*$/],
  ['minimax', /^minimax-m\d+(?:\.\d+)?(?:-(?:highspeed|lightning|preview))*$/],
  ['xai', /^grok-\d+(?:\.\d+)?(?:-(?:mini|fast|reasoning|non-reasoning|latest|\d{4}))*$/],
  ['mistral', /^(?:mistral|magistral)-(?:large|medium|small)(?:-(?:instruct|latest|\d{4}))*$/],
  ['meta', /^llama-\d+(?:\.\d+)?(?:-(?:a?\d{1,4}b|instruct|vision|scout|maverick|\d+e))*$/],
];

export function discussionModelId(agent: AgentKind, model?: string | null): string | null {
  if (!model) return null
  return agent === 'dsh' ? dshRoute(model)?.model ?? model : model
}

export function discussionModelBrand(agent: AgentKind, model?: string | null): string | undefined {
  const id = discussionModelId(agent, model)
  if (!id) return undefined
  const parts = id.normalize('NFC').trim().toLowerCase().split('/')
  if (parts.length > 2 || parts.length === 2 && !modelNamespaces.has(parts[0]!)) return undefined
  const stem = parts.at(-1)!.replace(/\s+/g, '-')
  const brand = PUBLIC_MODELS[stem]?.[0] ?? modelFamilies.find(([, pattern]) => pattern.test(stem))?.[0]
  return parts.length === 2 && modelNamespaces.get(parts[0]!) !== brand ? undefined : brand
}
