import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ModelProviderProbe } from '@antumi/protocol'
import { keepProbe, probeFor, probeProvider, useProviderProbes } from './provider-probes'

const core = vi.hoisted(() => ({
  providers: [] as { id: string; revision: number }[],
  perform: vi.fn()
}))

vi.mock('./core-store', () => ({
  perform: core.perform,
  useCore: { getState: () => ({ modelProviders: core.providers }) }
}))

const ok: ModelProviderProbe = { ok: true, checks: [], at: 1 }
const refused: ModelProviderProbe = { ok: false, checks: [{ wire: 'openai-chat', model: 'gpt', ok: false, status: 401, message: 'bad key', latencyMs: 3 }], at: 2 }

function deferred() {
  let resolve!: (value: ModelProviderProbe | null) => void
  const promise = new Promise<ModelProviderProbe | null>((done) => { resolve = done })
  return { promise, resolve }
}

// Queues the next probe answer and returns the handle to release it.
function answer(value: ModelProviderProbe | null) {
  const pending = deferred()
  core.perform.mockImplementationOnce(() => pending.promise)
  return pending
}

const record = () => useProviderProbes.getState().probes.p

beforeEach(() => {
  core.providers = [{ id: 'p', revision: 1 }]
  core.perform.mockReset()
  useProviderProbes.setState({ probes: {} }, true)
})

describe('provider probes across edits', () => {
  it('keeps a running answer for an edit that skips a retest', async () => {
    const probe = answer(ok)
    const running = probeProvider('p')
    expect(probeFor(record(), 1)).toBe('running')
    // A name edit saved without a retest: revision 1 -> 2.
    core.providers = [{ id: 'p', revision: 2 }]
    keepProbe('p', 1, 2)
    expect(probeFor(record(), 2)).toBe('running')
    expect(probeFor(record(), 1)).toBeUndefined()
    probe.resolve(ok)
    await running
    expect(record()).toEqual({ revision: 2, result: ok })
    expect(probeFor(record(), 2)).toEqual(ok)
    expect(probeFor(record(), 2)).not.toBe('running')
  })

  it('carries the running answer through several edits that skip a retest, and a failed check still lands', async () => {
    const probe = answer(refused)
    const running = probeProvider('p')
    for (const [from, to] of [[1, 2], [2, 3], [3, 4]] as const) {
      core.providers = [{ id: 'p', revision: to }]
      keepProbe('p', from, to)
    }
    expect(probeFor(record(), 4)).toBe('running')
    probe.resolve(refused)
    await running
    expect(record()).toEqual({ revision: 4, result: refused })
    expect(probeFor(record(), 4)).toEqual(refused)
    expect(probeFor(record(), 3)).toBeUndefined()
  })

  it('moves a finished result to the edited revision when a retest is not needed', () => {
    useProviderProbes.setState({ probes: { p: { revision: 1, result: ok } } })
    keepProbe('p', 1, 2)
    expect(record()).toEqual({ revision: 2, result: ok })
    keepProbe('p', 2, 3)
    expect(record()).toEqual({ revision: 3, result: ok })
    // A save whose previous revision does not match leaves the result where it was.
    keepProbe('p', 1, 2)
    expect(record()).toEqual({ revision: 3, result: ok })
    // A result never describes a later edit it was not kept for.
    expect(probeFor(record(), 4)).toBeUndefined()
  })

  it('drops the probe when the test fails, so the provider reads as untested', async () => {
    const probe = answer(null)
    const running = probeProvider('p')
    keepProbe('p', 1, 2)
    probe.resolve(null)
    await running
    expect(record()).toBeUndefined()
    expect(probeFor(record(), 2)).toBeUndefined()
  })

  it('never lets an older probe overwrite a newer result, even when the older one fails', async () => {
    const older = answer(refused)
    const olderRun = probeProvider('p')
    // Saved with a retest while the first probe is still in flight.
    core.providers = [{ id: 'p', revision: 2 }]
    const newer = answer(ok)
    const newerRun = probeProvider('p')
    expect(record()).toMatchObject({ revision: 2, result: 'running' })
    newer.resolve(ok)
    await newerRun
    expect(record()).toEqual({ revision: 2, result: ok })
    older.resolve(null)
    await olderRun
    expect(record()).toEqual({ revision: 2, result: ok })
  })

  it('does not start a second probe for a revision already being tested, including after a kept edit', async () => {
    const probe = answer(ok)
    const running = probeProvider('p')
    await probeProvider('p')
    expect(core.perform).toHaveBeenCalledTimes(1)
    // The kept edit moved the same running probe to revision 2; a test for it is still that probe.
    core.providers = [{ id: 'p', revision: 2 }]
    keepProbe('p', 1, 2)
    await probeProvider('p')
    expect(core.perform).toHaveBeenCalledTimes(1)
    probe.resolve(ok)
    await running
    expect(record()).toEqual({ revision: 2, result: ok })
  })

  it('shows only the answer for the revision the provider has now', () => {
    expect(probeFor({ revision: 2, result: ok }, 2)).toEqual(ok)
    expect(probeFor({ revision: 1, result: ok }, 2)).toBeUndefined()
    expect(probeFor({ revision: 2, result: 'running', request: 1 }, 2)).toBe('running')
    expect(probeFor({ revision: 2, result: 'running', request: 1 }, 3)).toBeUndefined()
    expect(probeFor(undefined, 2)).toBeUndefined()
  })
})
