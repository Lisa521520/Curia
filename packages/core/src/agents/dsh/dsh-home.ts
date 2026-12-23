// Where DeepSeek Harness keeps the user's profiles and sessions. Curia must use the home the
// installed dsh launcher actually uses: a wrapper may export a DSH_HOME that differs from ~/.dsh.
import { homedir } from 'node:os'
import path from 'node:path'

export function configuredDshHome(env: NodeJS.ProcessEnv = process.env, home = homedir()): string {
  const configured = env.DSH_HOME?.trim()
  if (!configured) return path.join(home, '.dsh')
  return configured.startsWith('~/') ? path.join(home, configured.slice(2)) : configured
}
