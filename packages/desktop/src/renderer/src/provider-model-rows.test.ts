import { describe, expect, it } from 'vitest'
import type { ProviderModel } from '@antumi/protocol'
import { blankRow, effortsOf, listingSelection, modelsOfRows, reconcileListing, rowOf, rowProblems, withListedRows, withPastedRows, type ListingSelection, type ModelRow } from './provider-model-rows'

const model = (id: string, more: Partial<ProviderModel> = {}): ProviderModel => ({ id, label: null, contextWindow: null, maxOutput: null, efforts: [], ...more })
const typed = (cells: Partial<ModelRow>): ModelRow => ({ ...blankRow(), ...cells })

describe('provider model rows', () => {
  it('turns a model into cells and back without losing what the table does not show', () => {
    const known = model('glm-5.3', { label: 'GLM-5.3', contextWindow: 200_000, maxOutput: 128_000, efforts: ['low', 'high'], reasoningSummaries: false, images: true })
    expect(rowOf(known)).toMatchObject({ id: 'glm-5.3', label: 'GLM-5.3', context: '200k', output: '128k', efforts: 'low, high', images: true })
    expect(modelsOfRows([rowOf(known)], true)).toEqual([known])
  })

  it('reads every cell as typed, the first row of an id winning and empty rows dropped', () => {
    const rows = [typed({ id: ' a ', label: ' A ', context: '1M', output: '', efforts: 'low，high high', images: true }), blankRow(), typed({ id: 'a', context: '8k' })]
    expect(modelsOfRows(rows, true)).toEqual([model('a', { label: 'A', contextWindow: 1_000_000, efforts: ['low', 'high'], images: true })])
  })

  it('keeps a model\'s image support where the table does not set it', () => {
    const row = { ...rowOf(model('v', { images: true })), images: false }
    expect(modelsOfRows([row], false)[0]?.images).toBe(true)
    expect(modelsOfRows([row], true)[0]).not.toHaveProperty('images')
  })

  it('names what is wrong in each row', () => {
    const rows = [typed({ id: 'a', context: '1.5' }), typed({ id: 'a' }), typed({ label: 'no id' }), typed({ id: 'b', efforts: Array.from({ length: 11 }, (_, index) => `e${index}`).join(',') }), blankRow()]
    expect([...rowProblems(rows).values()]).toEqual([['context'], ['duplicate'], ['id'], ['efforts']])
  })

  it('splits efforts on commas, either kind, and spaces', () => {
    expect(effortsOf(' low, medium，high  max ')).toEqual(['low', 'medium', 'high', 'max'])
  })

  it('takes a listed model list in: picked rows keep their place and typed cells, new ones follow, unlisted ones stay', () => {
    const rows = [typed({ id: 'mine', context: '64k' }), typed({ id: 'a', context: '' }), typed({ id: 'b', context: '32k' })]
    const listed = [model('a', { label: 'A', contextWindow: 200_000, images: true }), model('b', { contextWindow: 1_000 }), model('c', { contextWindow: 8_000 })]
    const next = withListedRows(rows, listed, new Set(['a', 'c']))
    expect(next.map((row) => [row.id, row.label, row.context, row.images])).toEqual([['mine', '', '64k', false], ['a', 'A', '200k', true], ['c', '', '8k', false]])
  })

  it('adds pasted ids one a line, skipping those already there and anything after a space', () => {
    const next = withPastedRows([typed({ id: 'a' }), blankRow()], 'a\n b  200k\n\nc\tnote\nb')
    expect(next.map((row) => row.id)).toEqual(['a', 'b', 'c'])
  })
})

describe('taking a listed model list after the table changed', () => {
  const listed = [model('a', { contextWindow: 200_000 }), model('b', { contextWindow: 8_000 })]
  const listedIds = ['a', 'b']
  const ids = (rows: readonly ModelRow[]) => rows.map((row) => row.id)
  // What 「使用勾选的 N 个模型」 does: the checks are reapplied to the table as it is at take time.
  const take = (rows: readonly ModelRow[], selection: ListingSelection) => withListedRows(rows, listed, reconcileListing(selection, listedIds, rows).picked)

  it('opens with the listed models already in the table ticked', () => {
    const selection = listingSelection(listedIds, [typed({ id: 'mine' }), typed({ id: 'a' })])
    expect([...selection.picked]).toEqual(['a'])
    expect([...selection.table].sort()).toEqual(['a', 'mine'])
  })

  it('keeps rows added to the table while the listing is open', () => {
    let rows = [typed({ id: 'a' })]
    const opened = listingSelection(listedIds, rows)
    expect([...opened.picked]).toEqual(['a'])
    // The user adds b to the table while the listing is still open.
    rows = [...rows, typed({ id: 'b', label: 'Bee', context: '32k' })]
    const listing = reconcileListing(opened, listedIds, rows)
    // b is ticked in the listing, so taking the list cannot silently drop it.
    expect([...listing.picked].sort()).toEqual(['a', 'b'])
    const taken = take(rows, listing)
    expect(ids(taken)).toEqual(['a', 'b'])
    // What the endpoint tells fills empty cells only; typed cells stay. Save would keep both rows.
    expect(taken.map((row) => [row.id, row.label, row.context])).toEqual([['a', '', '200k'], ['b', 'Bee', '32k']])
    expect(modelsOfRows(taken, false).map((model) => model.id)).toEqual(['a', 'b'])
    // Even the snapshot from before b was added cannot drop it: take checks the current rows.
    expect(ids(take(rows, opened))).toEqual(['a', 'b'])
  })

  it('does not bring back rows removed from the table while the listing is open', () => {
    let rows = [typed({ id: 'a' }), typed({ id: 'b' })]
    const opened = listingSelection(listedIds, rows)
    expect([...opened.picked].sort()).toEqual(['a', 'b'])
    rows = rows.filter((row) => row.id !== 'b')
    const listing = reconcileListing(opened, listedIds, rows)
    expect([...listing.picked]).toEqual(['a'])
    const taken = take(rows, listing)
    expect(ids(taken)).toEqual(['a'])
    expect(modelsOfRows(taken, false).map((model) => model.id)).toEqual(['a'])
    // The stale all-ticked snapshot must not resurrect b either.
    expect(ids(take(rows, opened))).toEqual(['a'])
  })

  it('keeps an unticked row off on take, even after another table edit', () => {
    let rows = [typed({ id: 'a' }), typed({ id: 'b' })]
    const opened = listingSelection(listedIds, rows)
    // The user unticks b in the listing, then edits the table again.
    const unticked = { ...opened, picked: new Set(['a']) }
    rows = [...rows, typed({ id: 'c' })]
    const listing = reconcileListing(unticked, [...listedIds, 'c'], rows)
    expect([...listing.picked].sort()).toEqual(['a', 'c'])
    expect(ids(withListedRows(rows, [...listed, model('c')], listing.picked))).toEqual(['a', 'c'])
  })

  it('ticks a listed row again when the user adds it back to the table', () => {
    let rows = [typed({ id: 'a' }), typed({ id: 'b' })]
    let listing = listingSelection(listedIds, rows)
    rows = rows.filter((row) => row.id !== 'b')
    listing = reconcileListing(listing, listedIds, rows)
    rows = [...rows, typed({ id: 'b' })]
    listing = reconcileListing(listing, listedIds, rows)
    expect([...listing.picked].sort()).toEqual(['a', 'b'])
    expect(ids(take(rows, listing))).toEqual(['a', 'b'])
  })

  it('keeps a newly ticked listed model that is not in the table yet', () => {
    const rows = [typed({ id: 'a' })]
    const opened = listingSelection(['a'], rows)
    const checked = { ...opened, picked: new Set(['a', 'b']) }
    const listing = reconcileListing(checked, listedIds, rows)
    expect([...listing.picked].sort()).toEqual(['a', 'b'])
    expect(ids(take(rows, listing))).toEqual(['a', 'b'])
  })
})
