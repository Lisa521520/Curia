// Modified for Curia; see MODIFICATIONS.md.
import { describe, expect, it, vi } from 'vitest'

vi.hoisted(() => {
  vi.stubGlobal('window', { antumi: undefined, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) })
  vi.stubGlobal('navigator', { userAgent: 'Mac', platform: 'MacIntel' })
})

const {
  chosenDependencies,
  addDependency,
  removeDependency,
  dependenciesAfterFailure
} = await import('./DependencyPicker')

describe('dependency picks while a save is on its way', () => {
  it('builds the second pick on the first so neither dependency is dropped', () => {
    const saved = ['A']
    let pending: readonly string[] | null = null
    const sent: string[][] = []
    const pick = (next: string[]) => {
      pending = next
      sent.push(next)
    }
    // The first save has not answered yet, so the task still shows `saved`.
    pick(addDependency(chosenDependencies(saved, pending), 'B'))
    pick(addDependency(chosenDependencies(saved, pending), 'C'))
    expect(sent).toEqual([['A', 'B'], ['A', 'B', 'C']])
    expect(sent[1]).toEqual(expect.arrayContaining(['A', 'B', 'C']))
  })

  it('does not bring back a dependency removed just before another was added', () => {
    const saved = ['A', 'B']
    let pending: readonly string[] | null = null
    pending = removeDependency(chosenDependencies(saved, pending), 'B')
    pending = addDependency(chosenDependencies(saved, pending), 'C')
    expect(pending).toEqual(['A', 'C'])
    expect(pending).not.toContain('B')
  })

  it('keeps a later pick when an earlier save fails, and rolls back the failed latest one', () => {
    const saved = ['A']
    const first = addDependency(chosenDependencies(saved, null), 'B')
    const second = addDependency(chosenDependencies(saved, first), 'C')
    // The first save fails while the second pick is already the latest: the second stays.
    expect(dependenciesAfterFailure(second, first)).toBe(second)
    // The latest save fails: show what the task has again, so the same pick can be tried again.
    const rolledBack = dependenciesAfterFailure(second, second)
    expect(rolledBack).toBeNull()
    expect(chosenDependencies(saved, rolledBack)).toEqual(['A'])
    expect(addDependency(chosenDependencies(saved, rolledBack), 'C')).toEqual(['A', 'C'])
  })
})
