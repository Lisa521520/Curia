import { describe, expect, it } from 'vitest'
import { delegationConversationTitle } from './delegation-title'

const profile = { name: 'Kimi K3.1 Pro' }
describe('delegation conversation title', () => {
  it('uses the member and actual task rather than the shared prompt preamble', () => {
    expect(delegationConversationTitle({ profile, teamMember: { memberName: 'Moonshot · Kimi K3.1 Pro' }, instruction: '调研自动换液设备，\n比较适用范围。' } as never))
      .toBe('调研自动换液设备，比较适用范围。')
  })
  it('prefers the user original or latest words over background and goals', () => {
    expect(delegationConversationTitle({ profile, teamMember: null, instruction: '背景：很长的背景。原话：「蛋白纯化换液怎么办」\n目标：独立给出完整方案。' } as never))
      .toBe('蛋白纯化换液怎么办')
    expect(delegationConversationTitle({ profile, teamMember: null, instruction: '背景：经过几轮讨论。用户最新两条消息：「实验室准备买了」「准备买蛋白纯化系统」\n目标：给出选购建议。' } as never))
      .toBe('准备买蛋白纯化系统')
  })

  it('distinguishes members and falls back for blank instructions', () => {
    expect(delegationConversationTitle({ profile, teamMember: null, instruction: '   ' } as never)).toBe('委派任务')
  })
})
