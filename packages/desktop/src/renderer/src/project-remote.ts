import type { BackendLocationState } from '../../shared/backend-location'

// A project folder that lives on another machine: in a WSL distro, or on a server over SSH.
// The sidebar names its place beside the project and marks the folder with a globe.
export type ProjectPlace = { kind: 'wsl'; distro: string } | { kind: 'ssh'; host: string }

// \\wsl.localhost\<distro>\... or \\wsl$\<distro>\...: a WSL share a local backend opens from Windows.
const WSL_SHARE = /^\\\\wsl(?:\$|\.localhost)\\([^\\/]+)(?:[\\/]|$)/i

export function wslDistroOfPath(path: string): string | null {
  return WSL_SHARE.exec(path)?.[1] ?? null
}

// Where a project lives: the backend's place when it runs away from this machine, else a WSL
// share the local backend opened by path. A plain local folder has no place to name.
export function projectPlace(
  path: string,
  backend: Pick<BackendLocationState, 'running' | 'chosen'> | null | undefined
): ProjectPlace | null {
  if (backend?.running === 'wsl' && backend.chosen.kind === 'wsl') return { kind: 'wsl', distro: backend.chosen.distro }
  if (backend?.running === 'ssh' && backend.chosen.kind === 'ssh') return { kind: 'ssh', host: backend.chosen.host }
  const distro = wslDistroOfPath(path)
  return distro ? { kind: 'wsl', distro } : null
}
