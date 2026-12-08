import { describe, expect, it, vi } from 'vitest'
import { Conversation, type ChatItem } from '@antumi/protocol'
import { ComposerPredictions, normalizePredictions, predictionConversationEligible, predictionPrompt } from './composer-prediction'
import type { QuickProvider } from './quick-request'
import { Rejection } from './rejection'

const id = 'cb2b5fd7-dc27-4d44-983c-d1b497c90593'
const conversation = Conversation.parse({ id, title: '采购', titleLocked: false, agent: 'codex', workspacePath: '/tmp/test', projectPaths: [], managedWorkspace: true, sessionId: null, createdAt: 0, updatedAt: 0 })
const base = { id: 'item', stageId: 'stage', revision: 0, at: 0 }
const user: ChatItem = { ...base, kind: 'user', text: '采购清单', images: [] }
const assistant: ChatItem = { ...base, kind: 'assistant', text: '已列出文具清单', streaming: false }
const provider: QuickProvider = { endpoint: { wire: 'openai-chat', baseUrl: 'https://example.invalid', anthropic: null }, apiKey: 'test-only', model: 'test-model', routeKey: 'test-route' }

function fixture(c = conversation, route: QuickProvider | undefined = undefined) {
  const get = vi.fn(() => c)
  const chatPage = vi.fn(() => ({ items: [user, assistant], before: null }))
  const quickProvider = vi.fn(() => route)
  const quickProviderFor = vi.fn(() => route)
  const askPrediction = vi.fn(async () => ({ text: '核对总价\n列出明细', model: 'test-model' }))
  let now = 10000
  const predictions = new ComposerPredictions({ get, chatPage, quickProvider, quickProviderFor }, { askPrediction }, () => now)
  return { predictions, get, chatPage, quickProvider, quickProviderFor, askPrediction, setNow: (value: number) => { now = value } }
}

describe('optional composer text prediction', () => {
  it('limits eligible history and drafts', () => {
    expect(predictionConversationEligible(conversation)).toBe(true)
    expect(predictionConversationEligible({ ...conversation, chat: { turn: 'running' } })).toBe(false)
    expect(predictionConversationEligible({ ...conversation, archivedAt: 1 })).toBe(false)
    expect(predictionConversationEligible({ ...conversation, taskId: id })).toBe(false)
    expect(predictionConversationEligible({ ...conversation, discussionId: id })).toBe(false)
    expect(predictionConversationEligible({ ...conversation, delegation: { open: 1, awaiting: 1, writing: false } })).toBe(false)
    const prompt = predictionPrompt([user, {
      ...base, kind: 'reasoning', text: 'PRIVATE_REASONING', streaming: false
    }, {
      ...user, text: 'PRIVATE_ATTACHMENT', images: [{ id, width: 1, height: 1 }]
    }, {
      ...user, text: 'PRIVATE_UNDELIVERED', delivery: 'undelivered'
    }, assistant], 'next', '')
    expect(prompt).toContain('采购清单')
    expect(prompt).toContain('已列出文具清单')
    expect(prompt).not.toContain('PRIVATE_')
    expect(predictionPrompt([user], 'next', '')).toBeNull()
    expect(predictionPrompt([], 'continue', '已完成。')).toBeNull()
    const bounded = predictionPrompt([{ ...user, text: 'x'.repeat(9000) }], 'continue', '请核对')!
    expect(JSON.parse(bounded.split('\n').at(-1)!).history[0].text).toHaveLength(8000)
  })

  it('normalizes to three unique fragments, not full replies or markdown', () => {
    expect(normalizePredictions('NONE\n1. 条目\n建议先做\n核对金额\n核对金额\n计算总价！\n列出明细\n检查小计\n第四个', 'continue', '帮我')).toEqual(['核对金额', '列出明细', '检查小计'])
  })

  it('uses the selected conversation provider without falling back and rate limits requests', async () => {
    const f = fixture({ ...conversation, agent: 'dsh', modelProvider: id }, provider)
    expect(await f.predictions.predict({ id, mode: 'next', draft: '' })).toEqual({ suggestions: ['核对总价', '列出明细'] })
    expect(f.askPrediction).toHaveBeenCalledWith('dsh', expect.any(String), undefined, provider, undefined)
    f.setNow(11000)
    expect(await f.predictions.predict({ id, mode: 'next', draft: '' })).toEqual({ suggestions: [], retryAfterMs: 4000 })
    expect(f.askPrediction).toHaveBeenCalledTimes(1)
    f.setNow(15000)
    expect(await f.predictions.predict({ id, mode: 'next', draft: '' })).toEqual({ suggestions: ['核对总价', '列出明细'] })
    expect(f.askPrediction).toHaveBeenCalledTimes(2)
    const missing = fixture({ ...conversation, modelProvider: id })
    expect(await missing.predictions.predict({ id, mode: 'next', draft: '' })).toEqual({ suggestions: [] })
    expect(missing.askPrediction).not.toHaveBeenCalled()
  })
  it('reports transient contention without starting another model request or consuming its cooldown', async () => {
    const f = fixture()
    let resolve: (value: { text: string; model: string }) => void = () => {}
    f.askPrediction.mockImplementationOnce(() => new Promise((done) => { resolve = done }))
    const first = f.predictions.predict({ id, mode: 'continue', draft: '检查' })
    expect(await f.predictions.predict({ id, mode: 'continue', draft: '检查账单' })).toEqual({ suggestions: [], retryAfterMs: 2000 })
    expect(f.askPrediction).toHaveBeenCalledTimes(1)
    resolve({ text: '金额', model: 'test-model' })
    await first
    f.setNow(15000)
    f.askPrediction.mockRejectedValueOnce(new Rejection('quick-busy'))
    expect(await f.predictions.predict({ id, mode: 'continue', draft: '检查账单' })).toEqual({ suggestions: [], retryAfterMs: 2000 })
    expect(await f.predictions.predict({ id, mode: 'continue', draft: '检查账单' })).toEqual({ suggestions: ['核对总价', '列出明细'] })
  })

  it('uses draft route selection and never invokes a non-Codex native agent', async () => {
    const f = fixture(conversation, provider)
    expect(await f.predictions.predict({ agent: 'dsh', modelProvider: id, mode: 'continue', draft: '帮我' })).toEqual({ suggestions: ['核对总价', '列出明细'] })
    expect(f.quickProviderFor).toHaveBeenCalledWith(id, 'dsh')
    expect(f.chatPage).not.toHaveBeenCalled()
    const noProvider = fixture()
    expect(await noProvider.predictions.predict({ agent: 'dsh', mode: 'continue', draft: '帮我' })).toEqual({ suggestions: [] })
    expect(noProvider.askPrediction).not.toHaveBeenCalled()
    expect(await noProvider.predictions.predict({ agent: 'codex', account: id, model: 'test-model', mode: 'continue', draft: '帮我' })).toEqual({ suggestions: ['核对总价', '列出明细'] })
    expect(noProvider.askPrediction).toHaveBeenCalledWith('codex', expect.any(String), 'test-model', undefined, id)
  })
})
