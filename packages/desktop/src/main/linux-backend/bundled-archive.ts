// Modified for Curia; see MODIFICATIONS.md.
import { readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod'
import type { LinuxBackendArchive } from './linux-backend'

// The archives pack-linux-backend made, one per architecture, where the installer put them
// (resources/linux-backend). A build without them runs its backend on this machine only.

export type LinuxArch = 'x64' | 'arm64'

const Manifest = z.object({ product: z.literal('Curia'), arch: z.enum(['x64', 'arm64']), file: z.string(), sha256: z.string().regex(/^[a-f0-9]{64}$/), size: z.number().int().positive() })

// What `uname -m` says, as the archive names it; null for one there is none for.
export function linuxArch(machine: string): LinuxArch | null {
  if (machine === 'x86_64') return 'x64'
  if (machine === 'aarch64' || machine === 'arm64') return 'arm64'
  return null
}

// `subfolder` is where under `resources` they are: the installer's, or '' for pack-linux-backend's
// own output folder.
export async function bundledLinuxBackend(resources: string, arch: LinuxArch, subfolder = 'linux-backend'): Promise<LinuxBackendArchive | null> {
  const folder = join(resources, subfolder)
  try {
    const manifest = Manifest.parse(JSON.parse(await readFile(join(folder, `backend-linux-${arch}.json`), 'utf8')))
    if (manifest.arch !== arch || manifest.file !== `backend-linux-${arch}.tar.gz`) return null
    const file = join(folder, manifest.file)
    const info = await stat(file)
    if (!info.isFile() || info.size !== manifest.size) return null
    return { file, sha256: manifest.sha256 }
  } catch {
    return null
  }
}
