// Where DeepSeek Harness keeps the user's profiles and sessions. Curia must use the home the
// installed dsh launcher actually uses: a wrapper may export a DSH_HOME that differs from ~/.dsh.
import { homedir } from 'node:os'
import path from 'node:path'
import { mkdir } from 'node:fs/promises'
import { z } from 'zod'
import { antumiHome, readJsonIfExists, writePrivateJson } from '@antumi/protocol/node'

const MAX_KNOWN_HOMES = 16
const KnownHomesFile = z.object({
  version: z.literal(1),
  homes: z.array(z.string().min(1).max(4096).refine((home) => path.isAbsolute(home))).max(MAX_KNOWN_HOMES)
})
const knownHomesFile = () => path.join(antumiHome(), 'dsh-homes.json')

export function configuredDshHome(env: NodeJS.ProcessEnv = process.env, home = homedir()): string {
  const configured = env.DSH_HOME?.trim()
  if (!configured) return path.join(home, '.dsh')
  return configured.startsWith('~/') ? path.join(home, configured.slice(2)) : configured
}

function mergedHomes(homes: Iterable<string | null>): string[] {
  const result: string[] = []
  const seen = new Set<string>()
  for (const home of homes) {
    if (!home) continue
    const absolute = path.resolve(home)
    const key = process.platform === 'win32' ? absolute.toLowerCase() : absolute
    if (seen.has(key)) continue
    seen.add(key)
    result.push(absolute)
  }
  return result
}

async function storedDshHomes(file: string): Promise<string[]> {
  try {
    const saved = KnownHomesFile.safeParse(await readJsonIfExists(file))
    return saved.success ? mergedHomes(saved.data.homes) : []
  } catch {
    return []
  }
}

// A read-modify-write queue keeps simultaneous launcher probes from dropping one another's home.
let writingHomes: Promise<unknown> = Promise.resolve()
export function rememberDshHome(home: string): Promise<void> {
  const absolute = path.resolve(home)
  const file = knownHomesFile()
  const writing = writingHomes.catch(() => {}).then(async () => {
    const previous = await storedDshHomes(file)
    const homes = mergedHomes([absolute, ...previous]).slice(0, MAX_KNOWN_HOMES)
    if (homes.length === previous.length && homes.every((each, index) => each === previous[index])) return
    await mkdir(path.dirname(file), { recursive: true, mode: 0o700 })
    await writePrivateJson(file, { version: 1, homes })
  })
  writingHomes = writing.catch(() => {})
  return writing.catch(() => {})
}

// Probing the launcher spawns a CLI process, while session stats and history scans poll every
// couple of seconds. Keep the current answer briefly; a missing CLI or failed probe is retried
// sooner so an install or repair shows up quickly. Stored homes are never cached.
const PROBE_TTL_MS = 20_000
const PROBE_FAILURE_TTL_MS = 5_000
type DshHomeProbe = { key: string; home: string | null; expiresAt: number }
let dshHomeProbe: DshHomeProbe | null = null
let pendingDshHomeProbe: { key: string; probe: Promise<string | null> } | null = null

function dshHomeProbeKey(): string {
  const env = process.env
  return JSON.stringify([
    env.PATH ?? '',
    env.DSH_HOME ?? '',
    env.ANTUMI_HOME ?? '',
    env.LOCALAPPDATA ?? '',
    env.USERPROFILE ?? '',
    env.ProgramFiles ?? '',
    homedir(),
    process.platform,
    process.cwd()
  ])
}

async function probeCurrentDshHome(): Promise<string | null> {
  try {
    // The adapter registry imports dsh-cli and this module at startup; resolve only for a scan/RPC.
    const { requireDsh, resolveDshHome } = await import('./dsh-cli')
    return await resolveDshHome(await requireDsh())
  } catch { /* History remains importable when the CLI is missing or broken. */ }
  return null
}

async function currentDshHome(): Promise<string | null> {
  const key = dshHomeProbeKey()
  if (dshHomeProbe?.key === key && Date.now() < dshHomeProbe.expiresAt) return dshHomeProbe.home
  if (pendingDshHomeProbe?.key === key) return pendingDshHomeProbe.probe
  const probe = probeCurrentDshHome().then((home) => {
    // A probe that finishes after the environment changed must not answer for the new environment.
    if (dshHomeProbeKey() === key) {
      dshHomeProbe = { key, home, expiresAt: Date.now() + (home === null ? PROBE_FAILURE_TTL_MS : PROBE_TTL_MS) }
    }
    return home
  })
  pendingDshHomeProbe = { key, probe }
  try {
    return await probe
  } finally {
    if (pendingDshHomeProbe?.probe === probe) pendingDshHomeProbe = null
  }
}

// Newest launcher first, then recently used homes, with the configured home always available for
// old installations and for imports while no CLI can run. Providers never use this historical set.
export async function knownDshHomes(): Promise<string[]> {
  const current = await currentDshHome()
  const stored = await storedDshHomes(knownHomesFile())
  return mergedHomes([current, ...stored, configuredDshHome()])
}
