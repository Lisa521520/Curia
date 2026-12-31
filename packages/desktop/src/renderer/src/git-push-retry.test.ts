import { describe, expect, it } from 'vitest'
import { pushRejectionPlan, pushRetryOutcome, pushRetryStep } from './git-push-retry'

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

describe('a rejected push with the preference remembered', () => {
  it('asks instead of updating when the preference is ask', () => {
    expect(pushRejectionPlan('ask')).toEqual({ action: 'ask', dialog: null })
  })

  for (const method of ['merge', 'rebase'] as const) {
    it(`closes the Push dialog and updates at once when ${method} is remembered`, () => {
      expect(pushRejectionPlan(method)).toEqual({ action: 'update', method, dialog: null })
    })
  }
})

describe('the Push dialog and warning after the remembered update', () => {
  for (const method of ['merge', 'rebase'] as const) {
    it(`closes the Push dialog and stops without pushing when the remembered ${method} update hits conflicts`, () => {
      expect(pushRejectionPlan(method)).toEqual({ action: 'update', method, dialog: null })
      expect(pushRetryOutcome({ state: 'conflicts', incoming: 1 })).toEqual({ step: 'conflicts', dialog: null, warning: 'stopped' })
      expect(pushRetryOutcome({ state: 'conflicts', stash: 'kept' })).toEqual({ step: 'conflicts', dialog: null, warning: 'stopped' })
    })

    it(`closes the Push dialog and keeps the persistent stash warning when the remembered ${method} update stops on a kept stash`, () => {
      expect(pushRejectionPlan(method)).toEqual({ action: 'update', method, dialog: null })
      expect(pushRetryOutcome({ state: 'done', incoming: 1, stash: 'kept' })).toEqual({ step: 'stop', dialog: null, warning: 'keep' })
    })

    it(`closes the Push dialog and retries after a clean remembered ${method} update`, () => {
      expect(pushRejectionPlan(method)).toEqual({ action: 'update', method, dialog: null })
      expect(pushRetryOutcome({ state: 'done', incoming: 1, stash: 'restored' })).toEqual({ step: 'push', dialog: null, warning: 'none' })
    })
  }
})
