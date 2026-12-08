import type { AgentKind } from '@antumi/protocol'
import { discussionModelBrand } from '../discussion-model-identity'
import { AgentIcon } from './icons'
import anthropic from '../assets/model-brands/anthropic.svg'
import deepseek from '../assets/model-brands/deepseek.svg'
import google from '../assets/model-brands/google.svg'
import meta from '../assets/model-brands/meta.svg'
import minimax from '../assets/model-brands/minimax.svg'
import mistral from '../assets/model-brands/mistral.svg'
import moonshot from '../assets/model-brands/moonshot.svg'
import openai from '../assets/model-brands/openai.svg'
import qwen from '../assets/model-brands/qwen.svg'
import xai from '../assets/model-brands/xai.svg'
import zhipu from '../assets/model-brands/zhipu.svg'

const artwork: Record<string, string> = { anthropic, deepseek, google, meta, minimax, mistral, moonshot, openai, qwen, xai, zhipu }
const monochrome = new Set(['anthropic', 'moonshot', 'openai', 'xai'])

export function ModelBrandIcon({ agent, model }: { agent: AgentKind | null; model?: string | null }) {
  const brand = agent ? discussionModelBrand(agent, model) : undefined
  const source = brand && artwork[brand]
  if (!brand || !source) return <AgentIcon agent={agent} />
  if (monochrome.has(brand)) return <span className="agent-mark model-brand-mark" data-model-brand={brand} aria-hidden="true" style={{ display: 'inline-block', background: 'currentColor', mask: `url("${source}") center / contain no-repeat` }} />
  return <img className="agent-mark model-brand-mark" data-model-brand={brand} src={source} alt="" aria-hidden="true" />
}
