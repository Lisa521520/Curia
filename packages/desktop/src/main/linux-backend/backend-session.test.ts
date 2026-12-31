import { describe, expect, it } from 'vitest'
import type { CoreEndpoint } from '@antumi/protocol'
import type { BackendLinkEnds } from './backend-link'
import { BackendSession, type BackendSessionParts } from './backend-session'
import type { LinuxBackendPlace } from './linux-backend'

const PLACE: LinuxBackendPlace = { node: '/usr/bin/node', dir: '/d', home: '/home/me', path: '/usr/bin' }
const OPTIONS = { version: '1.0.0' }
const PORT_HERE = 51000
const core = (port: number, pid = 7, version = '1.0.0'): CoreEndpoint => ({ port, token: `t${port}`, pid, protocolVersion: 18, version })

type Options = { version: string }
type Parts = BackendSessionParts<Options, LinuxBackendPlace, string>
type Deferred<T> = { promise: Promise<T>; resolve: (value: T) => void }

function deferred<T>(): Deferred<T> {
  let resolve: (value: T) => void = () => {}
  const promise = new Promise<T>((settle) => { resolve = settle })
  return { promise, resolve }
}

// Core probes answer in whatever order a test chooses; an unqueued probe finds core gone.
function probeQueue(...queued: Array<Deferred<CoreEndpoint | null>>) {
  let asked = 0
  return {
    get asked() { return asked },
    coreEndpoint: () => {
      asked += 1
      const next = queued.shift()
      return next ? next.promise : Promise.resolve<CoreEndpoint | null>(null)
    }
  }
}

function parts(over: Partial<Parts> = {}) {
  const joined: BackendLinkEnds[] = []
  const state: { now: number; running: CoreEndpoint | null; up: boolean; port: number | null } = { now: 100_000, running: core(4100), up: true, port: PORT_HERE }
  const seen = { ensured: 0, asked: 0, replaced: 0, stopped: 0 }
  const made: Parts = {
    ensure: async () => { seen.ensured += 1; return { ok: true, place: PLACE, endpoint: core(4100) } },
    coreEndpoint: async () => { seen.asked += 1; return state.running },
    replaceDaemon: async () => { seen.replaced += 1 },
    link: () => ({
      connect: async (ends) => { joined.push(ends); return state.up },
      corePort: () => (state.up ? state.port : null),
      stop: () => { seen.stopped += 1 }
    }),
    now: () => state.now,
    ...over
  }
  return { made, seen, state, joined }
}

describe('BackendSession.endpoint', () => {
  it('keeps the newest endpoint when an older probe answers late', async () => {
    const first = deferred<CoreEndpoint | null>()
    const second = deferred<CoreEndpoint | null>()
    const probes = probeQueue(first, second)
    const { made, seen, state, joined } = parts({ coreEndpoint: probes.coreEndpoint })
    const session = new BackendSession(OPTIONS, made)
    await session.start()
    joined.length = 0
    state.now += 5000

    const older = session.endpoint()
    const newer = session.endpoint()
    expect(probes.asked).toBe(2)

    const e2 = core(4200, 9, '2.0.0')
    second.resolve(e2)
    expect(await newer).toEqual({ ...e2, port: PORT_HERE })
    expect(joined).toEqual([{ corePort: 4200, browserHost: null }])

    // The older probe comes back with what core used to be: it must neither be believed nor be
    // joined, which would drop the tunnel just brought up for the newer endpoint.
    first.resolve(core(4100, 7))
    expect(await older).toEqual({ ...e2, port: PORT_HERE })
    expect(joined).toEqual([{ corePort: 4200, browserHost: null }])
    expect(session.coreVersion()).toBe('2.0.0')

    // Fresh from the newer answer: the machine is not asked again.
    expect(await session.endpoint()).toEqual({ ...e2, port: PORT_HERE })
    expect(probes.asked).toBe(2)
    expect(seen.ensured).toBe(1)
  })

  it('does not let an older probe that found no core clear the newer endpoint', async () => {
    const first = deferred<CoreEndpoint | null>()
    const second = deferred<CoreEndpoint | null>()
    const probes = probeQueue(first, second)
    const { made, seen, state, joined } = parts({ coreEndpoint: probes.coreEndpoint })
    const session = new BackendSession(OPTIONS, made)
    await session.start()
    joined.length = 0

    // Long enough that a null answer would also ask for the backend to be started again.
    state.now += 30_000
    const older = session.endpoint()
    const newer = session.endpoint()
    expect(probes.asked).toBe(2)

    const e2 = core(4200, 9, '2.0.0')
    second.resolve(e2)
    expect(await newer).toEqual({ ...e2, port: PORT_HERE })
    joined.length = 0

    first.resolve(null)
    expect(await older).toEqual({ ...e2, port: PORT_HERE })
    expect(joined).toEqual([])
    expect(seen.ensured).toBe(1)
    expect(session.coreVersion()).toBe('2.0.0')

    // Still fresh, and no restart was set going by the stale null.
    expect(await session.endpoint()).toEqual({ ...e2, port: PORT_HERE })
    expect(probes.asked).toBe(2)
    expect(seen.ensured).toBe(1)
  })

  it('serves a single probe in sequence and records it fresh from when it answered', async () => {
    const answer = deferred<CoreEndpoint | null>()
    let asked = 0
    const { made, state, joined } = parts({
      coreEndpoint: () => {
        asked += 1
        return asked === 1 ? answer.promise : Promise.resolve(core(4300, 11))
      }
    })
    const session = new BackendSession(OPTIONS, made)
    await session.start()
    expect(joined).toEqual([{ corePort: 4100, browserHost: null }])
    joined.length = 0

    // Known is stale; the probe is asked then, but answers after the clock has moved on.
    state.now += 5000
    const pending = session.endpoint()
    expect(asked).toBe(1)
    state.now += 5000
    const e2 = core(4200, 9)
    answer.resolve(e2)
    expect(await pending).toEqual({ ...e2, port: PORT_HERE })
    expect(joined).toEqual([{ corePort: 4200, browserHost: null }])

    // Two seconds after the answer, not seven: still fresh, so the machine is not asked again.
    state.now += 2000
    joined.length = 0
    expect(await session.endpoint()).toEqual({ ...e2, port: PORT_HERE })
    expect(joined).toEqual([{ corePort: 4200, browserHost: null }])
    expect(asked).toBe(1)
  })

  it('ignores an older probe that answers before the latest one', async () => {
    const first = deferred<CoreEndpoint | null>()
    const second = deferred<CoreEndpoint | null>()
    const probes = probeQueue(first, second)
    const { made, state, joined } = parts({ coreEndpoint: probes.coreEndpoint })
    const session = new BackendSession(OPTIONS, made)
    await session.start()
    joined.length = 0
    state.now += 5000

    const older = session.endpoint()
    const newer = session.endpoint()
    expect(probes.asked).toBe(2)

    // It answers first, but is already out of date: joining what it found would only drop the
    // tunnel the newer probe is about to bring up.
    first.resolve(core(4100, 7))
    expect(await older).toBeNull()
    expect(joined).toEqual([])

    const e2 = core(4200, 9)
    second.resolve(e2)
    expect(await newer).toEqual({ ...e2, port: PORT_HERE })
    expect(joined).toEqual([{ corePort: 4200, browserHost: null }])
  })

  it('keeps what a start found over a probe that began before it', async () => {
    const stale = deferred<CoreEndpoint | null>()
    let ensured = 0
    const { made, state, joined } = parts({
      ensure: async () => {
        ensured += 1
        return { ok: true, place: PLACE, endpoint: ensured === 1 ? core(4100) : core(4300, 12, '3.0.0') }
      },
      coreEndpoint: () => stale.promise
    })
    const session = new BackendSession(OPTIONS, made)
    await session.start()
    joined.length = 0
    state.now += 5000

    const pending = session.endpoint()
    await session.start()
    expect(joined).toEqual([{ corePort: 4300, browserHost: null }])

    // The probe began before start found the new core; its answer is older than what is known.
    stale.resolve(core(4100, 7))
    expect(await pending).toEqual({ ...core(4300, 12, '3.0.0'), port: PORT_HERE })
    expect(joined).toEqual([{ corePort: 4300, browserHost: null }])
    expect(session.coreVersion()).toBe('3.0.0')
  })

  it('does not act on a probe that answers after the session stopped', async () => {
    const probe = deferred<CoreEndpoint | null>()
    const { made, seen, state, joined } = parts({ coreEndpoint: () => probe.promise })
    const session = new BackendSession(OPTIONS, made)
    await session.start()
    joined.length = 0
    state.now += 30_000

    const pending = session.endpoint()
    session.stop()
    probe.resolve(null)
    expect(await pending).toBeNull()
    expect(joined).toEqual([])
    expect(seen.stopped).toBe(1)
    expect(seen.ensured).toBe(1)
  })
})

describe('BackendSession.socksPort', () => {
  it('passes the link\'s proxy port through, and null where the link makes none', async () => {
    expect(await new BackendSession(OPTIONS, parts().made).socksPort()).toBeNull()

    const proxied = parts({ link: () => ({ connect: async () => true, corePort: () => PORT_HERE, socksPort: async () => 41000, stop: () => {} }) })
    const session = new BackendSession(OPTIONS, proxied.made)
    await session.start()
    expect(await session.socksPort()).toBe(41000)

    const none = parts({ link: () => ({ connect: async () => true, corePort: () => PORT_HERE, socksPort: async () => null, stop: () => {} }) })
    const without = new BackendSession(OPTIONS, none.made)
    await without.start()
    expect(await without.socksPort()).toBeNull()

    // A WSL-shaped link says nothing about a proxy at all.
    const silent = new BackendSession(OPTIONS, parts().made)
    await silent.start()
    expect(await silent.socksPort()).toBeNull()
  })
})
