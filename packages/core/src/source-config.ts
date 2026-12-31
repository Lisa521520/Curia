import { isDeepStrictEqual } from 'node:util'
import { z } from 'zod'
import { SourceId, SourceWritebackConfig, WritebackLane, WritebackOptions } from '@antumi/protocol'
import { readJsonIfExists, writePrivateJson } from '@antumi/protocol/node'

export const InstanceConfig = z.object({
  provider: SourceId,
  instance: SourceId,
  enabled: z.boolean(),
  settings: z.record(z.string(), z.string()),
  // The rules for writing back to issues (docs/SOURCE-WRITEBACK.md); absent, none.
  writeback: SourceWritebackConfig.optional(),
  // Rules for single issue types, and how rules run (docs/SOURCE-AUTOMATION.md). Fields beside
  // writeback, and the file's version unchanged: a core from before them drops them on its next
  // save, where a version it does not know would have it take the whole file for none.
  writebackLanes: z.array(WritebackLane).max(50).optional(),
  writebackOptions: WritebackOptions.optional()
})
export type InstanceConfig = z.infer<typeof InstanceConfig>

const SourcesFile = z.object({ version: z.literal(1), instances: z.array(InstanceConfig) })

const storeKey = (provider: string, instance: string) => JSON.stringify([provider, instance])

// A save may be built from what its caller read before another save landed. Fields the caller
// changed from that read are its intent; fields it left as read keep the newer value.
function merge(base: InstanceConfig, latest: InstanceConfig, next: InstanceConfig): InstanceConfig {
  const before: Record<string, unknown> = { ...base }
  const now: Record<string, unknown> = { ...latest }
  const wanted: Record<string, unknown> = { ...next }
  const merged: Record<string, unknown> = { ...wanted }
  for (const key of new Set([...Object.keys(before), ...Object.keys(now), ...Object.keys(wanted)])) {
    if (!isDeepStrictEqual(wanted[key], before[key])) continue
    if (isDeepStrictEqual(now[key], before[key])) continue
    if (now[key] === undefined) delete merged[key]
    else merged[key] = now[key]
  }
  for (const key of Object.keys(merged)) if (merged[key] === undefined) delete merged[key]
  return InstanceConfig.parse(merged)
}

// Which source instances exist and their non-secret settings. Owner-only anyway: a JQL or a site
// name says something about the user's work.
export class SourceConfigStore {
  private instances: InstanceConfig[] = []
  private chain: Promise<unknown> = Promise.resolve()
  // What each instance was when its last reader read it, to tell later what that reader changed.
  private readonly read = new Map<string, InstanceConfig>()

  constructor(private readonly file: string) {}

  load(): Promise<void> {
    return this.serially(async () => {
      try {
        const raw = await readJsonIfExists(this.file)
        const parsed = raw === undefined ? null : SourcesFile.safeParse(raw)
        if (parsed && !parsed.success) {
          console.error(`[antumi-core] ${this.file} is not a sources file; ignoring it until settings are saved`)
        }
        this.instances = parsed?.success ? parsed.data.instances : []
      } catch (error) {
        console.error(`[antumi-core] cannot read ${this.file}:`, error instanceof Error ? error.message : error)
        this.instances = []
      }
      this.read.clear()
    })
  }

  list(): readonly InstanceConfig[] {
    return this.instances
  }

  get(provider: string, instance: string): InstanceConfig | null {
    const found = this.instances.find((entry) => entry.provider === provider && entry.instance === instance) ?? null
    if (found) this.read.set(storeKey(provider, instance), structuredClone(found))
    return found
  }

  private serially<T>(action: () => Promise<T>): Promise<T> {
    const result = this.chain.catch(() => {}).then(action)
    this.chain = result
    return result
  }

  // The baseline is taken when save is called, before it waits its turn: what the caller read then
  // is what it built its copy from, however long the write takes or whoever reads meanwhile.
  save(config: InstanceConfig): Promise<void> {
    const base = this.read.get(storeKey(config.provider, config.instance))
    return this.serially(async () => {
      const latest = this.instances.find((entry) => entry.provider === config.provider && entry.instance === config.instance)
      const saved = latest && base ? merge(base, latest, config) : config
      const others = this.instances.filter((entry) => entry.provider !== config.provider || entry.instance !== config.instance)
      const instances = [...others, saved]
      await writePrivateJson(this.file, { version: 1, instances })
      this.instances = instances
    })
  }
}
