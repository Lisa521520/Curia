// Modified for Curia; see MODIFICATIONS.md.
import { describe, expect, it } from 'vitest'
import { mentionChoice, mentionPhase, mentionRequestKey, mentionValue, requestMention, type MentionAnswer } from './chat-mention-menu'

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

describe('mention source loading', () => {
  it('keeps a rejected projects read as a failure with a retry, not as an empty list', async () => {
    const rpc = {}
    let answer: MentionAnswer<string[]> | null = null
    let calls = 0
    const receive = (next: MentionAnswer<string[]>) => { answer = next }
    const key = mentionRequestKey([rpc], 0)

    requestMention(key, answer, async () => { calls++; throw new Error('offline') }, receive)
    await tick()
    expect(calls).toBe(1)
    expect(mentionPhase(answer, key)).toBe('failed')
    expect(mentionValue(answer, key)).toBeNull()

    // The failure is settled: it stays visible with its retry rather than asking in a loop.
    requestMention(key, answer, async () => { calls++; return ['/work/other'] }, receive)
    await tick()
    expect(calls).toBe(1)
    expect(mentionPhase(answer, key)).toBe('failed')

    // Retry asks under a new attempt and reads as loading until the answer arrives.
    const retry = mentionRequestKey([rpc], 1)
    expect(mentionPhase(answer, retry)).toBe('loading')
    requestMention(retry, answer, async () => { calls++; return ['/work/curia'] }, receive)
    expect(mentionPhase(answer, retry)).toBe('loading')
    await tick()
    expect(calls).toBe(2)
    expect(mentionPhase(answer, retry)).toBe('ready')
    expect(mentionValue(answer, retry)).toEqual(['/work/curia'])
  })

  it('keeps an answer that is really empty as ready, so it shows no matches rather than an error', async () => {
    const rpc = {}
    const key = mentionRequestKey([rpc], 0)
    let answer: MentionAnswer<string[]> | null = null
    requestMention(key, answer, async () => [], (next) => { answer = next })
    await tick()
    expect(mentionPhase(answer, key)).toBe('ready')
    expect(mentionValue(answer, key)).toEqual([])
  })

  it('asks projects again after a reconnect and after the menu closes and reopens', async () => {
    const first = {}
    const reconnected = {}
    let answer: MentionAnswer<string[]> | null = null
    let calls = 0
    const load = async () => { calls++; return ['/work/curia'] }
    const firstKey = mentionRequestKey([first], 0)

    requestMention(firstKey, answer, load, (next) => { answer = next })
    await tick()
    expect(calls).toBe(1)
    // The same connection while the menu stays open keeps the settled answer and does not ask again.
    requestMention(firstKey, answer, load, (next) => { answer = next })
    expect(calls).toBe(1)

    // A new connection is a new source: loading, then asked again even though the last answer was ready.
    const nextKey = mentionRequestKey([reconnected], 0)
    expect(nextKey).not.toBe(firstKey)
    expect(mentionPhase(answer, nextKey)).toBe('loading')
    requestMention(nextKey, answer, load, (next) => { answer = next })
    await tick()
    expect(calls).toBe(2)
    expect(mentionValue(answer, nextKey)).toEqual(['/work/curia'])

    // Closing the menu drops the projects answer, so reopening asks again for the same connection.
    answer = null
    expect(mentionPhase(answer, nextKey)).toBe('loading')
    requestMention(nextKey, answer, load, (next) => { answer = next })
    await tick()
    expect(calls).toBe(3)
  })

  it('treats a failed agents and teams read as a failure to retry, not as empty lists', async () => {
    const rpc = {}
    const profiles = {}
    const squads = {}
    let answer: MentionAnswer<{ agents: readonly string[]; squads: readonly string[] }> | null = null
    let calls = 0
    const key = mentionRequestKey([rpc, 'scope', profiles, squads], 0)
    requestMention(key, answer, async () => { calls++; throw new Error('offline') }, (next) => { answer = next })
    await tick()
    expect(mentionPhase(answer, key)).toBe('failed')
    expect(mentionValue(answer, key)).toBeNull()

    const retry = mentionRequestKey([rpc, 'scope', profiles, squads], 1)
    requestMention(retry, answer, async () => { calls++; return { agents: ['reviewer'], squads: [] } }, (next) => { answer = next })
    await tick()
    expect(calls).toBe(2)
    expect(mentionPhase(answer, retry)).toBe('ready')
    expect(mentionValue(answer, retry)).toEqual({ agents: ['reviewer'], squads: [] })
    // Updated profiles are a new source too, so core is asked for its targets again.
    expect(mentionRequestKey([rpc, 'scope', {}, squads], 0)).not.toBe(key)
  })

  it('ignores an answer that arrives after the request was superseded', async () => {
    const rpc = {}
    const key = mentionRequestKey([rpc], 0)
    let answer: MentionAnswer<string[]> | null = null
    let release: (value: string[]) => void = () => {}
    const cancel = requestMention(key, answer, () => new Promise<string[]>((resolve) => { release = resolve }), (next) => { answer = next })
    cancel()
    release(['/work/stale'])
    await tick()
    expect(answer).toBeNull()
  })
})

describe('mention choice keys', () => {
  const enabled = { key: 'agent:1', disabled: false }
  const disabled = { key: 'agent:2', disabled: true }

  it('lets Enter send and Tab move focus on when no row can be picked', () => {
    expect(mentionChoice('Enter', [], 0)).toEqual({ action: 'pass' })
    expect(mentionChoice('Tab', [], 0)).toEqual({ action: 'close-and-pass' })
    expect(mentionChoice('Enter', [disabled], 0)).toEqual({ action: 'pass' })
    expect(mentionChoice('Tab', [disabled], 0)).toEqual({ action: 'close-and-pass' })
  })

  it('picks an enabled active row with Enter or Tab, and keeps the Tab flag for opening folders', () => {
    expect(mentionChoice('Enter', [enabled], 0)).toEqual({ action: 'pick', entry: enabled, tab: false })
    expect(mentionChoice('Tab', [enabled], 0)).toEqual({ action: 'pick', entry: enabled, tab: true })
    expect(mentionChoice('Enter', [enabled, disabled], 0)).toEqual({ action: 'pick', entry: enabled, tab: false })
  })

  it('does not pick a disabled row the highlight moved on to', () => {
    expect(mentionChoice('Enter', [enabled, disabled], 1)).toEqual({ action: 'pass' })
    expect(mentionChoice('Tab', [enabled, disabled], 1)).toEqual({ action: 'close-and-pass' })
  })
})
