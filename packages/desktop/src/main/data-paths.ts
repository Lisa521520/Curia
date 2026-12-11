import { posix, win32 } from 'node:path'

type CuriaDataPaths = { userData: string; antumiHome: string; dshHome?: string }

// The normal installation deliberately keeps its existing data paths. An explicit
// alternate Chromium profile is also an alternate core and DSH profile, so a
// clean-install check cannot silently reuse the normal user's database/credentials.
export function curiaDataPaths(
  env: NodeJS.ProcessEnv,
  appData: string,
  home: string,
  platform: NodeJS.Platform = process.platform
): CuriaDataPaths {
  const path = platform === 'win32' ? win32 : posix
  const ordinaryUserData = path.join(appData, 'Antumi Lite')
  const ordinaryCore = path.join(home, '.antumi-lite')
  const ordinaryDsh = path.join(home, '.dsh')
  if (env.CURIA_USER_DATA === undefined) {
    return {
      userData: ordinaryUserData,
      antumiHome: env.ANTUMI_HOME?.trim() ? env.ANTUMI_HOME : ordinaryCore,
      ...(env.DSH_HOME !== undefined ? { dshHome: env.DSH_HOME } : {})
    }
  }

  const absolute = (name: string, value: string): string => {
    const trimmed = value.trim()
    // A drive-relative rooted path (\foo on Windows) is not an unambiguous profile path.
    const root = path.parse(trimmed).root
    if (!trimmed || trimmed.includes('\0') || !path.isAbsolute(trimmed) || (platform === 'win32' && /^[/\\]$/.test(root))) {
      throw new Error(`${name} must be an absolute profile path`)
    }
    return path.normalize(trimmed)
  }
  const userData = absolute('CURIA_USER_DATA', env.CURIA_USER_DATA)
  const antumiHome = absolute('ANTUMI_HOME', env.ANTUMI_HOME ?? path.join(userData, 'core-home'))
  const dshHome = absolute('DSH_HOME', env.DSH_HOME ?? path.join(userData, 'dsh-home'))
  const contains = (parent: string, child: string): boolean => {
    const relative = path.relative(parent, child)
    return relative === '' || (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative))
  }
  const overlaps = (a: string, b: string): boolean => contains(a, b) || contains(b, a)
  const protectedPaths = [ordinaryUserData, ordinaryCore, ordinaryDsh, path.join(home, '.antumi')]
  for (const [name, candidate] of [['CURIA_USER_DATA', userData], ['ANTUMI_HOME', antumiHome], ['DSH_HOME', dshHome]] as const) {
    if (protectedPaths.some((ordinary) => overlaps(ordinary, candidate))) {
      throw new Error(`${name} must not overlap an ordinary Curia, Antumi or DSH profile when using CURIA_USER_DATA`)
    }
  }
  if (overlaps(antumiHome, dshHome) || contains(antumiHome, userData) || contains(dshHome, userData)) {
    throw new Error('Curia, core and DSH profile directories must be distinct')
  }
  return { userData, antumiHome, dshHome }
}
