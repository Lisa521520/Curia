import { runInDistro } from './wsl-command'
import { listDistros, type WslDistro, type WslAnswer } from './wsl-distros'
import { parseWslPath, wslUncPath } from './wsl-paths'

type FolderPickerDeps = {
  list: () => Promise<WslAnswer<{ distros: WslDistro[] }>>
  home: (distro: string) => Promise<string | null>
}

const deps: FolderPickerDeps = {
  list: () => listDistros(),
  // The user's explicit WSL choice may open a stopped distro. Ask for its actual home, never
  // assume a distro or Windows username is the same as the Linux username.
  async home(distro) {
    const result = await runInDistro(distro, ['/usr/bin/printenv', 'HOME'], { timeoutMs: 10_000 })
    return result.code === 0 ? result.stdout.trim() : null
  }
}

// Only used when the backend itself is local Windows; a WSL or SSH backend keeps its own native
// path mapping and folder dialog. Null means WSL could not supply a browseable folder.
export async function localWindowsFolderStart(
  source: 'windows' | 'wsl',
  recent: string | null,
  windowsHome: string,
  { list, home }: FolderPickerDeps = deps
): Promise<string | null> {
  const location = recent ? parseWslPath(recent) : null
  if (source === 'windows') return recent && !location ? recent : windowsHome
  const found = await list()
  if (found.status !== 'ok') return null
  const previous = location && found.distros.find((distro) => distro.name.toLowerCase() === location.distro.toLowerCase())
  if (previous && recent) return recent
  const distro = found.distros.find((each) => each.isDefault) ?? found.distros[0]
  if (!distro) return null
  const folder = await home(distro.name).catch(() => null)
  return (folder ? wslUncPath(distro.name, folder) : null) ?? wslUncPath(distro.name, '/')
}
