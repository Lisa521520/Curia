import { describe, expect, it } from 'vitest'
import { CHAT_SKELETON_DELAY_MS, CHAT_SKELETON_MIN_SHOWN_MS, chatSkeletonDeadline, chatSkeletonStep, freshKeys, type ChatSkeletonEvent, type ChatSkeletonTiming } from './chat-motion'

describe('freshKeys', () => {
  it('marks nothing before the history has arrived', () => {
    expect(freshKeys(null, ['a', 'b'], false).size).toBe(0)
  })

  it('marks what was not shown before', () => {
    expect([...freshKeys(new Set(['a']), ['a', 'b', 'c'], false)]).toEqual(['b', 'c'])
  })

  it('marks the first message of an empty chat', () => {
    expect([...freshKeys(new Set(), ['a'], false)]).toEqual(['a'])
  })

  it('marks nothing when older history was just loaded', () => {
    expect(freshKeys(new Set(['b']), ['a', 'b'], true).size).toBe(0)
  })
})

describe('chat history skeleton timing', () => {
  const ENTER_MS = 260
  const waiting = (since = 1000): ChatSkeletonTiming => ({ phase: 'waiting', since })
  const step = (timing: ChatSkeletonTiming, kind: ChatSkeletonEvent['kind'], at: number): ChatSkeletonTiming => {
    const event: ChatSkeletonEvent = kind === 'pending' ? { kind, at } : kind === 'ready' ? { kind, at } : { kind, at }
    return chatSkeletonStep(timing, event, ENTER_MS)
  }

  it('uses a short delay and a minimum display in the loading-audit range', () => {
    expect(CHAT_SKELETON_DELAY_MS).toBe(150)
    expect(CHAT_SKELETON_MIN_SHOWN_MS).toBe(300)
  })

  it('never shows the skeleton when the history is ready before the delay', () => {
    expect(step(waiting(), 'ready', 1000 + CHAT_SKELETON_DELAY_MS - 1)).toEqual({ phase: 'idle' })
    expect(step(waiting(), 'ready', 1000 + CHAT_SKELETON_DELAY_MS)).toEqual({ phase: 'idle' })
  })

  it('shows the skeleton only when the delay timer fires while the history is still pending', () => {
    expect(chatSkeletonDeadline(waiting())).toBe(1000 + CHAT_SKELETON_DELAY_MS)
    const early = step(waiting(), 'timer', 1000 + CHAT_SKELETON_DELAY_MS - 1)
    expect(early).toEqual(waiting())
    const shown = step(waiting(), 'timer', 1000 + CHAT_SKELETON_DELAY_MS)
    expect(shown).toEqual({ phase: 'shown', since: 1000 + CHAT_SKELETON_DELAY_MS, ready: false })
    expect(chatSkeletonDeadline(shown)).toBeNull()
    expect(step(shown, 'timer', 5000)).toBe(shown)
  })

  it('keeps a shown skeleton at least the minimum before the content enters', () => {
    const shown = step(waiting(), 'timer', 1150)
    const contentReady = step(shown, 'ready', 1200)
    expect(contentReady).toEqual({ phase: 'shown', since: 1150, ready: true })
    expect(chatSkeletonDeadline(contentReady)).toBe(1150 + CHAT_SKELETON_MIN_SHOWN_MS)
    const held = step(contentReady, 'timer', 1150 + CHAT_SKELETON_MIN_SHOWN_MS - 1)
    expect(held).toBe(contentReady)
    const entering = step(held, 'timer', 1150 + CHAT_SKELETON_MIN_SHOWN_MS)
    expect(entering).toEqual({ phase: 'entering', until: 1150 + CHAT_SKELETON_MIN_SHOWN_MS + ENTER_MS })
    expect(chatSkeletonDeadline(entering)).toBe(1150 + CHAT_SKELETON_MIN_SHOWN_MS + ENTER_MS)
    expect(step(entering, 'timer', 1150 + CHAT_SKELETON_MIN_SHOWN_MS + ENTER_MS - 1)).toBe(entering)
    expect(step(entering, 'timer', 1150 + CHAT_SKELETON_MIN_SHOWN_MS + ENTER_MS)).toEqual({ phase: 'idle' })
  })

  it('enters the content as soon as it arrives after the minimum', () => {
    const shown = step(waiting(), 'timer', 1150)
    expect(step(shown, 'ready', 1450)).toEqual({ phase: 'entering', until: 1450 + ENTER_MS })
    expect(step(shown, 'ready', 1600)).toEqual({ phase: 'entering', until: 1600 + ENTER_MS })
  })

  it('does not restart the delay for a history that is already pending', () => {
    expect(step(waiting(), 'pending', 1200)).toEqual(waiting())
    expect(chatSkeletonDeadline(waiting())).toBe(1150)
  })

  it('holds a shown skeleton again when the content goes away during the minimum', () => {
    const contentReady = step(step(waiting(), 'timer', 1150), 'ready', 1200)
    const pendingAgain = step(contentReady, 'pending', 1250)
    expect(pendingAgain).toEqual({ phase: 'shown', since: 1150, ready: false })
    expect(step(pendingAgain, 'ready', 1600)).toEqual({ phase: 'entering', until: 1600 + ENTER_MS })
  })

  it('waits out a fresh delay when a new history becomes pending again', () => {
    const entering: ChatSkeletonTiming = { phase: 'entering', until: 1500 }
    const pendingAgain = step(entering, 'pending', 1600)
    expect(pendingAgain).toEqual({ phase: 'waiting', since: 1600 })
    expect(chatSkeletonDeadline(pendingAgain)).toBe(1600 + CHAT_SKELETON_DELAY_MS)
    expect(step(pendingAgain, 'timer', 1600 + CHAT_SKELETON_DELAY_MS)).toEqual({ phase: 'shown', since: 1600 + CHAT_SKELETON_DELAY_MS, ready: false })
  })
})
