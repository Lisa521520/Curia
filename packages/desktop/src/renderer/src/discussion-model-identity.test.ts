import { describe, expect, it } from 'vitest'
import { discussionModelBrand, discussionModelId } from './discussion-model-identity'

describe('discussion model identity', () => {
  it.each([
    ['kimi-k3.1-pro', 'moonshot'],
    ['deepseek-flash', 'deepseek'],
    ['qwen4-max', 'qwen'],
    ['gpt-6.2-sol', 'openai'],
    ['anthropic/claude-sonnet-4-6', 'anthropic']
  ])('recognizes the selected model %s across a DSH route', (id, brand) => {
    const route = JSON.stringify(['antumi-custom-123', id])
    expect(discussionModelId('dsh', route)).toBe(id)
    expect(discussionModelBrand('dsh', route)).toBe(brand)
  })

  it('does not identify opaque aliases or mismatched namespaces', () => {
    expect(discussionModelBrand('dsh', JSON.stringify(['kimi-provider', 'opaque']))).toBeUndefined()
    expect(discussionModelBrand('dsh', 'private/gpt-6.2-sol')).toBeUndefined()
    expect(discussionModelBrand('dsh', 'openai/qwen4-max')).toBeUndefined()
    expect(discussionModelBrand('dsh', null)).toBeUndefined()
  })
})
