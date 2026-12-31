import { create } from 'zustand'
import type { ModelProviderProbe } from '@antumi/protocol'
import { perform, useCore } from './core-store'

// `revision` is what the result describes. While a probe runs it is what the answer would
// describe, so an edit that skips a retest can move it forward; `request` tells that probe apart
// from an older one, so a late answer (or failure) never lands on a newer probe or edit.
export type Probe =
  | { revision: number; result: ModelProviderProbe }
  | { revision: number; result: 'running'; request: number }
export const useProviderProbes = create<{ probes: Record<string, Probe> }>()(() => ({ probes: {} }))
let nextRequest = 1

// What the provider list shows: only a result (or a running test) for the revision it has now.
export function probeFor(probe: Probe | undefined, revision: number): ModelProviderProbe | 'running' | undefined {
  return probe?.revision === revision ? probe.result : undefined
}

// An edit a test would not tell apart (a name, the agents, a model's limits) keeps the last result.
// A probe already running is kept too, moved to the edited revision: its answer describes the
// edited provider just as well, and must be shown once it arrives instead of being dropped.
export function keepProbe(id: string, from: number, to: number): void {
  useProviderProbes.setState(({ probes }) => {
    const probe = probes[id]
    if (probe === undefined || probe.revision !== from) return { probes }
    return { probes: { ...probes, [id]: probe.result === 'running' ? { ...probe, revision: to } : { revision: to, result: probe.result } } }
  })
}

// Results survive navigation, but never describe a later edit of the provider.
export async function probeProvider(id: string): Promise<void> {
  const provider = useCore.getState().modelProviders.find((entry) => entry.id === id)
  if (!provider) return
  const { revision } = provider
  const current = useProviderProbes.getState().probes[id]
  if (current?.revision === revision && current.result === 'running') return
  const request = nextRequest++
  useProviderProbes.setState(({ probes }) => ({ probes: { ...probes, [id]: { revision, result: 'running', request } } }))
  const result = await perform((rpc) => rpc.call('modelProviders.probe', { id }))
  useProviderProbes.setState(({ probes }) => {
    const running = probes[id]
    // Only this probe's answer counts: a newer probe, a newer result or an edit that was not kept
    // has replaced it. An edit that was kept moved `revision` forward, so answer for that one.
    if (running?.result !== 'running' || running.request !== request) return { probes }
    const { [id]: _previous, ...rest } = probes
    return { probes: result ? { ...rest, [id]: { revision: running.revision, result } } : rest }
  })
}
