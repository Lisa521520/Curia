import { z } from 'zod'

const Job = z.looseObject({
  id: z.string(), owner: z.string(), kind: z.enum(['bash', 'pwsh']),
  status: z.enum(['running', 'stopping', 'completed', 'failed', 'killed']),
  detail: z.string().optional(),
  output: z.object({ earliest: z.number().int().nonnegative(), total: z.number().int().nonnegative() })
})
const Output = z.object({ chunks: z.array(z.object({ text: z.string(), channel: z.string().optional() })), lossy: z.boolean().optional() })
type Registry = {
  get(id: string, owner: string): unknown
  readAt(id: string, from: number, owner: string): unknown
  events: { subscribe(filter: { owner: string }, listen: (event: unknown) => void): unknown }
}
export type DshJobSnapshot = { callId: string; status: 'running' | 'done' | 'failed' | 'interrupted'; output: string }
const MAX_OUTPUT = 48000

// The ACP result marks which native shell job was explicitly handed to the background;
// a matching, owned registry record is required. All later states/outputs come from the
// registry observer, never the model-facing status text or its consuming read cursor.
export function createJobObserver(registry: Registry, owner: string, publish: (snapshot: DshJobSnapshot) => void) {
  const tracked = new Map<string, { callId: string; kind: 'bash' | 'pwsh'; output: string; timer?: ReturnType<typeof setTimeout>; last?: string }>()
  let closed = false
  const refresh = (id: string, view?: unknown) => {
    const entry = tracked.get(id)
    if (!entry || closed) return
    const parsed = Job.safeParse(view ?? registry.get(id, owner))
    if (!parsed.success || parsed.data.owner !== owner || parsed.data.kind !== entry.kind || parsed.data.id !== id) return
    const job = parsed.data
    try {
      const read = Output.safeParse(registry.readAt(id, 0, owner))
      if (read.success) {
        const text = read.data.chunks.map((chunk) => chunk.text).join('')
        entry.output = (read.data.lossy || text.length > MAX_OUTPUT ? '[…]\n' : '') + text.slice(-MAX_OUTPUT)
      }
    } catch { /* Removed: keep the last observed native output. */ }
    const status = job.status === 'completed' ? 'done' : job.status === 'failed' ? 'failed' : job.status === 'killed' ? 'interrupted' : 'running'
    const snapshot: DshJobSnapshot = { callId: entry.callId, status, output: entry.output + (job.detail ? '\n' + job.detail : '') }
    const key = JSON.stringify(snapshot)
    if (entry.last !== key) { entry.last = key; publish(snapshot) }
    if (status !== 'running') {
      clearTimeout(entry.timer)
      tracked.delete(id)
    }
  }
  const disposer = registry.events.subscribe({ owner }, (value) => {
    const event = z.looseObject({ type: z.string(), id: z.string().optional(), owner: z.string().optional(), job: Job.optional() }).safeParse(value)
    if (!event.success || closed) return
    const id = event.data.job?.id ?? event.data.id
    if (!id || (event.data.job?.owner ?? event.data.owner) !== owner) return
    const entry = tracked.get(id)
    if (!entry) return
    if (event.data.type === 'output') {
      if (!entry.timer) entry.timer = setTimeout(() => { entry.timer = undefined; try { refresh(id) } catch {} }, 180)
    } else {
      try { refresh(id, event.data.job) } catch {}
    }
  })
  return {
    track(callId: string, kind: 'bash' | 'pwsh', output: string) {
      const pattern = new RegExp('^started background job (' + kind + '-[a-f0-9]{16})$|\\[still running after \\d+ms; moved to background job (' + kind + '-[a-f0-9]{16})\\]$')
      const match = pattern.exec(output.trim())
      const id = match?.[1] ?? match?.[2]
      if (!id || tracked.has(id)) return
      try {
        const view = Job.safeParse(registry.get(id, owner))
        if (!view.success || view.data.owner !== owner || view.data.kind !== kind || view.data.id !== id) return
        tracked.set(id, { callId, kind, output: '' })
        refresh(id, view.data)
      } catch { /* No owned registry record: no job is claimed. */ }
    },
    close() {
      closed = true
      for (const entry of tracked.values()) clearTimeout(entry.timer)
      tracked.clear()
      if (typeof disposer === 'function') disposer()
    }
  }
}

export function jobRegistry(value: unknown): Registry | null {
  if (!value || typeof value !== 'object') return null
  const registry = value as Partial<Registry>
  return typeof registry.get === 'function' && typeof registry.readAt === 'function' && typeof registry.events?.subscribe === 'function' ? registry as Registry : null
}
