import { dirname, isAbsolute, normalize } from 'node:path'

// The preview frame may read only within directories the renderer has actually shown a file from.
// A page the agent wrote cannot fetch an arbitrary absolute path (a config or key file) by naming it.
const MAX_DIRS = 1024
const dirs = new Set<string>()

// Config and key files are never served, even if a shown file happens to sit beside them.
const SENSITIVE = /(?:core\.json|credentials\.json|\.env|\.npmrc|\.git-credentials|id_rsa|id_dsa|id_ecdsa|id_ed25519|\.pem|\.key)$/i

export function allowPreviewDir(dir: string): void {
  if (!isAbsolute(dir)) return
  const clean = normalize(dir)
  if (!dirs.has(clean) && dirs.size >= MAX_DIRS) {
    const oldest = dirs.values().next().value
    if (oldest !== undefined) dirs.delete(oldest)
  }
  dirs.add(clean)
}

// real is the resolved absolute path of the requested file.
export function previewPathAllowed(real: string): boolean {
  if (SENSITIVE.test(real)) return false
  let dir = dirname(real)
  for (;;) {
    if (dirs.has(dir)) return true
    const up = dirname(dir)
    if (up === dir) return false
    dir = up
  }
}

export function resetPreviewAllowlist(): void {
  dirs.clear()
}