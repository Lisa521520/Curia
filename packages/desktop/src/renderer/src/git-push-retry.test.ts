import { describe, expect, it } from 'vitest'
import { pushRetryStep } from './git-push-retry'

describe('pushing again after an update', () => {
  it('pushes again only after a clean update', () => {
    expect(pushRetryStep({ state: 'done', incoming: 1 })).toBe('push')
    expect(pushRetryStep({ state: 'done', incoming: 1, stash: 'restored' })).toBe('push')
    expect(pushRetryStep({ state: 'done', incoming: 0 })).toBe('push')
  })

  it('stops on a stash that would not apply back, leaving its persistent warning in place', () => {
    expect(pushRetryStep({ state: 'done', incoming: 1, stash: 'kept' })).toBe('stop')
    expect(pushRetryStep({ state: 'done', incoming: 0, stash: 'kept' })).toBe('stop')
  })

  it('reports conflicts instead of pushing while the operation is unfinished', () => {
    expect(pushRetryStep({ state: 'conflicts', incoming: 1 })).toBe('conflicts')
    expect(pushRetryStep({ state: 'conflicts', stash: 'kept' })).toBe('conflicts')
  })
})
